"""Sérialiseurs de la couche fondation ``core``.

FG368 — forme de sortie des jobs planifiés (lecture seule, infra globale).
FG369 — forme de sortie des modèles de workflow installables (catalogue).

CRX12 — champ de relation AUTO-SCOPÉ société (primitive plateforme)
--------------------------------------------------------------------

Constat de l'audit CRM (L3, 02/09/2026) : un ``PrimaryKeyRelatedField`` NU
(queryset non scopé, ex. ``Lead.objects.all()``) laisse un client rattacher son
objet à une ligne d'une AUTRE société — et, pire, sert d'ORACLE D'EXISTENCE
(l'erreur « objet inexistant » vs « ok » révèle si l'id existe chez le voisin).
``TenantMixin`` scope le queryset de la VUE, jamais celui des relations
DÉCLARÉES dans le sérialiseur : le trou est structurel, pas ponctuel.

Trois pièces, à composer selon le besoin :

* :class:`CompanyScopedPrimaryKeyRelatedField` — un ``PrimaryKeyRelatedField``
  dont ``get_queryset()`` est re-filtré sur ``request.user.company`` DÈS LORS que
  le modèle cible porte un champ de relation ``company``. Un id hors société
  devient donc un ``ValidationError`` « objet inexistant » standard — le même
  message que pour un id réellement inexistant, donc AUCUN oracle. Utilisable
  seul, y compris avec ``many=True`` (le ``ManyRelatedField`` de DRF délègue au
  ``child_relation``, qui est bien notre classe).
* :func:`scope_related_field` — promeut SUR PLACE un ``PrimaryKeyRelatedField``
  déjà construit (ou le ``child_relation`` d'un ``ManyRelatedField``) en sa
  version scopée. Utile pour re-scoper un champ déclaré à la main sans réécrire
  ses arguments.
* :class:`CompanyScopedRelationsMixin` /
  :class:`CompanyScopedModelSerializer` — base-serializer OPTIONNELLE :
  ``serializer_related_field`` pointe la classe scopée (donc toutes les
  relations AUTO-CONSTRUITES depuis ``Meta.fields`` le sont) ET ``get_fields``
  promeut les relations DÉCLARÉES à la main. Un champ déjà spécialisé (sous-
  classe métier de ``PrimaryKeyRelatedField``) n'est JAMAIS touché.

Non-régression : sans requête dans le contexte (rendu serveur/interne, shell,
tâche Celery) ou pour un superuser SANS société (acteur plateforme supporté, cf.
``core.mixins.TenantMixin``), le queryset est renvoyé INCHANGÉ — comportement
byte-identique à un ``PrimaryKeyRelatedField`` nu. Un superuser AVEC société est
scopé, exactement comme le fait ``TenantMixin`` pour les listes.

``core`` reste FONDATION : aucun import d'app métier ici.
"""
import re

from django.core.exceptions import FieldDoesNotExist
from django.db import models
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers

from .champs_stricts import (
    BooleenStrict, ChaineStricte, ChampsStrictsMixin, ChampsStrictsSansDecimalMixin,
    IdInconnu404Mixin)
from .conflit_etat import ConflitEtat
from .parseurs import ListeJSON, ObjetJSON

from .models import (
    ApiUsagePlan,
    BackgroundJob,
    BackupRun,
    BrandedTemplate,
    ChangelogEntry,
    ConsentRecord,
    Dashboard,
    DataSubjectRequest,
    DeletionRecord,
    FormulaireChampReutilisable,
    FormulaireDefinition,
    MatriceApprobation,
    ModuleToggle,
    OutboxEvent,
    PaymentTransaction,
    RegistreTraitement,
    SavedQuery,
    ScheduledExport,
    TenantTheme,
    TenantUsageSnapshot,
    WorkflowDefinition,
    WorkflowStepDefinition,
)


# ─────────────────────────────────────────────────────────────────────────────
# CRX12 — Relations auto-scopées société
# ─────────────────────────────────────────────────────────────────────────────

def model_is_company_scoped(model) -> bool:
    """Vrai si ``model`` porte une RELATION ``company`` (modèle multi-tenant).

    Un simple champ texte nommé ``company`` (cas théorique) n'est pas une
    frontière tenant : on exige ``is_relation``.
    """
    if model is None:
        return False
    try:
        field = model._meta.get_field('company')
    except (FieldDoesNotExist, AttributeError):
        return False
    return bool(getattr(field, 'is_relation', False))


def request_company_id(context):
    """Id de société de l'utilisateur de la requête, ou ``None``.

    ``None`` signifie « ne rien scoper » : pas de requête (rendu interne,
    shell, tâche de fond), utilisateur anonyme, ou superuser plateforme SANS
    société — les trois acteurs pour lesquels ``TenantMixin`` ne restreint pas
    non plus.
    """
    request = (context or {}).get('request')
    user = getattr(request, 'user', None) if request is not None else None
    if user is None or not getattr(user, 'is_authenticated', False):
        return None
    return getattr(user, 'company_id', None)


class CompanyScopedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """``PrimaryKeyRelatedField`` re-scopé sur la société de la requête.

    Le queryset déclaré est filtré par ``company_id=request.user.company_id``
    quand — et seulement quand — le modèle cible porte une relation
    ``company``. Un id appartenant à une autre société est alors REFUSÉ avec le
    message d'erreur standard « objet inexistant » de DRF : indiscernable d'un
    id qui n'existe pas, donc aucun oracle d'existence inter-tenant.

    Fonctionne à l'identique en ``many=True`` : ``many_init`` de DRF construit
    un ``ManyRelatedField`` dont le ``child_relation`` est une instance de cette
    classe, et c'est lui qui résout chaque id.
    """

    def __init__(self, **kwargs):
        # DRF n'exige un ``queryset`` que si ``get_queryset`` n'est PAS
        # surchargé (``relations.method_overridden``). Comme on le surcharge,
        # l'assertion d'origine est désactivée : on la ré-affirme ici pour ne
        # pas perdre le garde-fou (un champ inscriptible sans queryset échouerait
        # sinon très tard, avec un message obscur).
        super().__init__(**kwargs)
        assert self.queryset is not None or kwargs.get('read_only'), (
            'CompanyScopedPrimaryKeyRelatedField exige un argument `queryset` '
            '(ou read_only=True).'
        )

    def get_queryset(self):
        queryset = super().get_queryset()
        if queryset is None:
            return queryset
        company_id = request_company_id(self.context)
        if company_id is None:
            return queryset
        if not model_is_company_scoped(queryset.model):
            return queryset
        return queryset.filter(company_id=company_id)


def scope_related_field(field):
    """Promeut SUR PLACE un champ de relation en sa version scopée société.

    Accepte un ``PrimaryKeyRelatedField`` ou un ``ManyRelatedField`` (dont le
    ``child_relation`` est alors promu). Renvoie ``True`` si une promotion a eu
    lieu.

    Prudence VOLONTAIRE : seul un champ dont le type est EXACTEMENT
    ``PrimaryKeyRelatedField`` est promu. Une sous-classe métier (validation
    propre, ``get_queryset`` maison, champ déjà scopé…) est laissée intacte —
    on ne remplace jamais un comportement écrit à la main. La promotion se fait
    par réaffectation de ``__class__`` : la classe cible est une sous-classe
    directe qui n'ajoute AUCUN attribut d'instance, donc l'objet (queryset,
    ``source``, ``required``, messages d'erreur, liaison au parent) est conservé
    tel quel — c'est la seule façon de re-scoper un champ déjà construit sans
    ré-inventer ses arguments d'origine.
    """
    child = getattr(field, 'child_relation', None)
    if child is not None:
        return scope_related_field(child)
    if type(field) is not serializers.PrimaryKeyRelatedField:
        return False
    if getattr(field, 'read_only', False) or field.queryset is None:
        return False
    if not model_is_company_scoped(field.queryset.model):
        return False
    field.__class__ = CompanyScopedPrimaryKeyRelatedField
    return True


class CompanyScopedRelationsMixin:
    """Re-scope automatiquement les relations inscriptibles du sérialiseur.

    Deux leviers complémentaires :

    * ``serializer_related_field`` — les relations AUTO-CONSTRUITES par
      ``ModelSerializer`` depuis ``Meta.fields`` naissent déjà scopées ;
    * ``get_fields()`` — les relations DÉCLARÉES à la main
      (``x = serializers.PrimaryKeyRelatedField(queryset=...)``) sont promues
      via :func:`scope_related_field`.

    Seules les relations dont le modèle cible porte ``company`` sont touchées ;
    ``company_scoped_relations_exclude`` permet d'exempter nommément un champ
    (cas rare et documenté : une relation VOLONTAIREMENT inter-société, comme un
    référentiel global).
    """

    serializer_related_field = CompanyScopedPrimaryKeyRelatedField

    #: Noms de champs à NE PAS re-scoper (exemption nommée, à documenter).
    company_scoped_relations_exclude: tuple = ()

    def get_fields(self):
        fields = super().get_fields()
        exclude = set(self.company_scoped_relations_exclude or ())
        for name, field in fields.items():
            if name in exclude:
                continue
            scope_related_field(field)
        return fields


class CompanyScopedModelSerializer(CompanyScopedRelationsMixin,
                                   serializers.ModelSerializer):
    """``ModelSerializer`` dont toutes les relations sont scopées société.

    Base OPTIONNELLE (CRX12) : un sérialiseur existant peut soit en hériter,
    soit poser le mixin, soit n'utiliser que
    :class:`CompanyScopedPrimaryKeyRelatedField` champ par champ. Les trois
    voies donnent la même garantie ; le choix dépend du volume de relations.
    """


class ScheduledJobSerializer(serializers.Serializer):
    """Job planifié normalisé (cf. ``core.jobs.list_jobs``)."""
    name = serializers.CharField()
    task = serializers.CharField()
    schedule = serializers.CharField(allow_blank=True)
    enabled = serializers.BooleanField()
    source = serializers.CharField()
    last_run = serializers.CharField(allow_null=True, required=False)


class WorkflowTemplateStepSerializer(serializers.Serializer):
    """Étape d'un modèle de workflow (FG369, lecture seule)."""
    ordre = serializers.IntegerField()
    nom = serializers.CharField()
    type_approbation = serializers.CharField()
    sla_heures = serializers.IntegerField(allow_null=True)
    role_requis = serializers.CharField(allow_blank=True)
    escalade_vers = serializers.CharField(allow_blank=True)
    # NTWFL31 — formulaire NTWFL12 livré AVEC le modèle ({code, nom, schema,
    # champs_conditionnels}). Absent des modèles qui n'en portent pas : la clé
    # est alors simplement omise de la sortie (``required=False``).
    formulaire = serializers.JSONField(required=False)


class WorkflowTemplateSerializer(serializers.Serializer):
    """Modèle de workflow installable (FG369, catalogue — lecture seule)."""
    code = serializers.CharField()
    nom = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    nb_etapes = serializers.IntegerField()
    steps = WorkflowTemplateStepSerializer(many=True)


class WorkflowStepDefinitionSerializer(
    IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
    CompanyScopedRelationsMixin, serializers.ModelSerializer
):
    """WIR51 — étape (modèle) d'un ``WorkflowDefinition``.

    Utilisée à la fois IMBRIQUÉE dans ``WorkflowDefinitionSerializer``
    (``definition`` alors imposée par le parent, jamais lue du corps) et en
    AUTONOME via ``WorkflowStepDefinitionViewSet`` (``definition`` fournie et
    validée company-scope pour interdire l'accroche à une définition d'un
    autre tenant).

    ERR-ENF11-FUZZ-CORE — en autonome, une ``definition`` (ou un
    ``formulaire``, une ``etape_alternative_si_echec``) bien formée mais
    inexistante ou d'une autre société répond 404 « objet inexistant » (plus
    400) : la requête est conforme, c'est la ressource qui manque."""

    class Meta:
        model = WorkflowStepDefinition
        fields = [
            'id', 'definition', 'ordre', 'nom', 'type_approbation',
            'sla_heures', 'role_requis', 'escalade_vers',
            'calendrier_ouvre', 'condition_transition',
            'etape_alternative_si_echec', 'groupe_parallele', 'formulaire',
        ]
        read_only_fields = ['id']
        extra_kwargs = {'definition': {'required': False}}
        # La contrainte d'unicité (definition, ordre) génère sinon un
        # `UniqueTogetherValidator` qui FORCE `definition` requis au niveau
        # champ (ignorant `required: False`, erreur `code='required'`) — ce qui
        # cassait la création IMBRIQUÉE où le parent impose `definition` via
        # `_sync_steps`. On le retire : l'unicité reste garantie par la
        # contrainte DB + la renumérotation 1..n de `_sync_steps`.
        validators = []

    def validate_definition(self, value):
        request = self.context.get('request')
        if (value is not None and request is not None
                and getattr(request.user, 'company_id', None)
                and value.company_id != request.user.company_id):
            raise serializers.ValidationError(
                'Définition hors de votre société.')
        return value

    def validate(self, attrs):
        # En autonome (viewset des étapes), la définition est obligatoire à la
        # création (une étape sans définition n'a pas de rattachement) ;
        # imbriquée, elle est imposée par le parent (`_sync_steps`). Le viewset
        # autonome pose `require_definition` dans le contexte : signal fiable,
        # contrairement à `self.parent` qui n'est pas toujours lié lors d'une
        # validation imbriquée `many=True`.
        if (self.context.get('require_definition') and self.instance is None
                and not attrs.get('definition')):
            raise serializers.ValidationError(
                {'definition': 'Ce champ est obligatoire.'})
        return attrs


# ERR-ENF11-FUZZ-CORE — création AUTONOME d'une étape (viewset des étapes) :
# ``definition`` y est obligatoire (``validate`` le refusait déjà) ; le schéma
# la publie désormais requise sous un composant distinct (l'étape imbriquée
# garde ``definition`` facultative, imposée par le parent).
@extend_schema_serializer(component_name='WorkflowEtapeAutonome')
class WorkflowStepDefinitionAutonomeSerializer(WorkflowStepDefinitionSerializer):
    class Meta(WorkflowStepDefinitionSerializer.Meta):
        extra_kwargs = {'definition': {'required': True}}


#: ERR-ENF11-FUZZ-CORE — règles NTWFL9 publiées sur le corps des écritures
#: de ``workflow-definitions`` (``core.openapi_erreurs.EXTENSION_CORPS_RESSERRE``) :
#: ``steps`` fourni = au moins une étape, et une étape déclarée MANUELLE
#: désigne un rôle requis non blanc ; à la CRÉATION ``steps`` est requis.
ETAPES_PUBLIEES = {'properties': {'steps': {'minItems': 1, 'items': {'anyOf': [
    {'properties': {'type_approbation': {'enum': ['auto', 'role']}}},
    {'required': ['role_requis'],
     'properties': {'role_requis': {'type': 'string', 'pattern': r'\S'}}},
]}}}}
CREATION_PUBLIEE = {**ETAPES_PUBLIEES, 'required': ['steps']}


class WorkflowDefinitionSerializer(
    IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
    CompanyScopedRelationsMixin, serializers.ModelSerializer
):
    """WIR51 — définition de workflow (chaîne d'approbation multi-étapes) +
    ses étapes imbriquées.

    ``company`` n'est JAMAIS lue du corps (imposée côté serveur via
    ``TenantMixin``). ``code`` (identifiant stable, unique par société) est
    DÉRIVÉ du ``nom`` côté serveur et reste en lecture seule. Les étapes sont
    créées / remplacées intégralement depuis la liste imbriquée ``steps``
    (renumérotées 1..n dans l'ordre du tableau)."""

    steps = WorkflowStepDefinitionSerializer(many=True, required=False)
    # api-fuzz-full 24/10 — ``steps[].formulaire``/``definition`` bien formés
    # mais inexistants (ou d'une autre société) : 404, comme au premier niveau.
    ids_inconnus_imbriques = True

    class Meta:
        model = WorkflowDefinition
        # NTWFL26 — ``version``/``definition_precedente`` (NTWFL25) exposés en
        # LECTURE SEULE : l'historique d'une lignée se lit, il ne s'écrit que
        # via ``core.workflow.editer_etapes_definition`` (fork serveur).
        fields = [
            'id', 'code', 'nom', 'description', 'actif', 'steps',
            'version', 'definition_precedente',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'code', 'version', 'definition_precedente',
            'created_at', 'updated_at',
        ]

    def validate(self, attrs):
        """NTWFL9 — au moins une étape, pas de boucle infinie via
        ``etape_alternative_si_echec``, chaque étape manuelle a un rôle
        requis. Validé SEULEMENT quand ``steps`` est RÉELLEMENT fourni
        (remplacement des étapes) — une mise à jour qui n'y touche pas (ex.
        renommer la définition) ne revalide pas des étapes inchangées, cf.
        ``_sync_steps``/``WorkflowsScreen.jsx`` (PACT124). Une CRÉATION sans
        ``steps`` du tout est traitée comme « 0 étape » (toujours rejetée)."""
        from core import workflow as core_workflow
        if 'steps' in attrs:
            # ENF49 — validé sur l'ordre ENREGISTRÉ (position 1..n,
            # ``_materialiser_etapes``), jamais sur l'``ordre`` envoyé : un
            # ``ordre`` permuté cachait une boucle réellement stockée.
            erreurs = core_workflow.valider_definition_steps(
                [{**s, 'ordre': i} for i, s in enumerate(attrs['steps'], 1)])
            if erreurs:
                raise serializers.ValidationError({'steps': erreurs})
        elif self.instance is None:
            raise serializers.ValidationError({'steps': [
                'Une définition de workflow doit comporter au moins une '
                'étape.']})
        return attrs

    def create(self, validated_data):
        steps_data = validated_data.pop('steps', [])
        validated_data['code'] = self._derive_code(
            validated_data.get('company'), validated_data.get('nom', ''))
        definition = WorkflowDefinition.objects.create(**validated_data)
        self._sync_steps(definition, steps_data)
        return definition

    def update(self, instance, validated_data):
        steps_data = validated_data.pop('steps', None)
        for attr in ('nom', 'description', 'actif'):
            if attr in validated_data:
                setattr(instance, attr, validated_data[attr])
        instance.save()
        # Remplacement intégral des étapes UNIQUEMENT si `steps` est fourni.
        # NTWFL25 — délègue à `core.workflow.editer_etapes_definition` :
        # mute en place une définition jamais instanciée, sinon FORKE une
        # nouvelle version (les instances en cours/terminées gardent la
        # structure qu'elles ont réellement exécutée). L'appelant reçoit
        # donc la définition CIBLE, potentiellement pas `instance`.
        if steps_data is not None:
            from core import workflow as core_workflow
            instance, _forkee = core_workflow.editer_etapes_definition(
                instance, steps_data)
        return instance

    @staticmethod
    def _sync_steps(definition, steps_data):
        for i, step in enumerate(steps_data):
            step = dict(step)
            step.pop('definition', None)  # imposée par le parent, jamais du corps
            step.pop('ordre', None)       # renumérotée 1..n (unicité garantie)
            WorkflowStepDefinition.objects.create(
                definition=definition, ordre=i + 1, **step)

    @staticmethod
    def _derive_code(company, nom):
        from django.utils.text import slugify
        base = (slugify(nom) or 'workflow').replace('-', '_')[:60]
        code = base
        n = 2
        while WorkflowDefinition.objects.filter(
                company=company, code=code).exists():
            code = ('%s_%d' % (base, n))[:64]
            n += 1
        return code


#: ERR-ENF11-FUZZ-CORE — un champ de formulaire porte un « nom » non vide OU
#: une « ref » (id de champ réutilisable >= 1) : schéma publié de l'élément.
_ITEM_FORMULAIRE = {
    'type': 'object', 'additionalProperties': True,
    'anyOf': [
        {'required': ['nom'],
         'properties': {'nom': {'type': 'string', 'minLength': 1}}},
        {'required': ['ref'],
         'properties': {'ref': {'type': 'integer', 'minimum': 1}}},
    ],
}


def _champ_formulaire_valide(champ):
    """La règle de ``_ITEM_FORMULAIRE``, côté serveur."""
    if not isinstance(champ, dict):
        return False
    nom, ref = champ.get('nom'), champ.get('ref')
    return ((isinstance(nom, str) and nom.strip() != '')
            or (isinstance(ref, int) and not isinstance(ref, bool)
                and ref >= 1))


class MatriceApprobationSerializer(
    ChampsStrictsMixin, CompanyScopedRelationsMixin,
    serializers.ModelSerializer
):
    """NTWFL1 — matrice d'approbation d'entreprise unifiée.

    ``company`` imposée côté serveur (``TenantMixin``). ``chaine_paliers`` est
    validée en forme (liste de dicts avec ``palier``/``role_requis``) — le
    contenu métier (rôle réellement habilité) reste déclaratif, sans contrôle
    cross-app depuis ``core``.

    NTWFL33 — ``avertissements`` est un champ de SORTIE : il signale, sans
    jamais bloquer l'écriture, les autres règles actives de portée exactement
    identique (résolution ambiguë). Coût : une requête indexée par ligne
    renvoyée (``core_matappr_co_typ_act_idx``) ; la liste par société est
    volontairement non paginée car petite."""

    avertissements = serializers.SerializerMethodField()
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle). Montants en CHAÎNE
    # décimale comme publiés (``ChampsStrictsMixin`` : ``montant_min: 0``
    # était converti en silence ; aucun écran n'écrit cette table).
    chaine_paliers = ListeJSON(element=dict, required=False)

    class Meta:
        model = MatriceApprobation
        fields = [
            'id', 'type_objet', 'departement', 'montant_min', 'montant_max',
            'chaine_paliers', 'actif', 'avertissements', 'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_avertissements(self, obj) -> list[str]:
        """NTWFL33 — avertissements de conflit de portée (jamais bloquants)."""
        return obj.avertissements_de_conflit()

    def validate_type_objet(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError(
                'Le champ « Type d\'objet » est requis.')
        return value

    def validate_chaine_paliers(self, value):
        if value in (None, ''):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError(
                'Le champ « Chaîne de paliers » doit être une liste.')
        for i, palier in enumerate(value, start=1):
            if not isinstance(palier, dict):
                raise serializers.ValidationError(
                    f'Palier {i} : doit être un objet '
                    '{palier, nombre_approbateurs_requis, role_requis}.')
        return value

    def validate(self, attrs):
        montant_min = attrs.get(
            'montant_min',
            getattr(self.instance, 'montant_min', None))
        montant_max = attrs.get(
            'montant_max',
            getattr(self.instance, 'montant_max', None))
        if (montant_min is not None and montant_max is not None
                and montant_min > montant_max):
            # api-fuzz-full 24/10 — deux montants conformes dont l'ORDRE
            # (relation inexprimable au schéma) s'oppose : 409.
            raise ConflitEtat({
                'montant_min': [
                    'Le montant minimum ne peut pas dépasser le montant '
                    'maximum.'],
            })
        return attrs


class FormulaireDefinitionSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                                     serializers.ModelSerializer):
    """NTWFL12 — formulaire dynamique rattachable à une étape de workflow.

    ``company`` imposée côté serveur (``TenantMixin``). ``schema``/
    ``champs_conditionnels`` restent des JSON opaques pour ``core`` (le
    frontend — ``FormBuilder.jsx``/``DynamicForm.jsx`` — porte la
    validation de FORME détaillée ; ici, une vérification minimale de
    structure suffit à éviter un schéma manifestement cassé)."""
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    schema = ListeJSON(element=dict, items=_ITEM_FORMULAIRE, required=False)
    champs_conditionnels = ObjetJSON(required=False)

    class Meta:
        model = FormulaireDefinition
        fields = [
            'id', 'code', 'nom', 'schema', 'champs_conditionnels', 'actif',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_schema(self, value):
        if value in (None, ''):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError(
                'Le champ « Schéma » doit être une liste de champs.')
        for i, champ in enumerate(value, start=1):
            # NTWFL13 — une entrée « ref » (champ réutilisable, bibliothèque
            # partagée) n'a pas son propre « nom » : il est résolu EN DIRECT
            # depuis FormulaireChampReutilisable (voir
            # core.selectors.resoudre_champs_formulaire), jamais dupliqué ici.
            if not _champ_formulaire_valide(champ):
                raise serializers.ValidationError(
                    f"Champ {i} : doit être un objet avec au moins « nom » "
                    "ou « ref ».")
        return value

    def to_representation(self, instance):
        """NTWFL13 — développe les entrées ``{"ref": id}`` du schéma stocké
        en lisant EN DIRECT ``FormulaireChampReutilisable`` (jamais une copie
        figée) : modifier un champ réutilisable met à jour son libellé
        PARTOUT où il est référencé, sans réécrire aucun ``FormulaireDefinition``."""
        data = super().to_representation(instance)
        from core.selectors import resoudre_champs_formulaire
        data['schema'] = resoudre_champs_formulaire(
            instance.schema, instance.company)
        return data


class FormulaireChampReutilisableSerializer(
    ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin,
    serializers.ModelSerializer
):
    """NTWFL13 — champ de bibliothèque réutilisable entre formulaires."""
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    options = ListeJSON(required=False)

    class Meta:
        model = FormulaireChampReutilisable
        fields = ['id', 'nom', 'type', 'options', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']


class DashboardSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                          serializers.ModelSerializer):
    """FG381 — dashboard sans-code sauvegardé.

    ``company`` et ``owner`` ne sont JAMAIS lus du corps : ``company`` est
    imposée côté serveur (TenantMixin) et ``owner`` est positionné à
    l'utilisateur courant à la création (voir la vue).
    """
    # ERR-ENF11-FUZZ-CORE — objet JSON publié et exigé (``null`` était
    # conforme au schéma ``{}`` puis refusé par le champ de modèle non nul).
    layout = ObjetJSON(required=False)
    # api-fuzz #956 — booléen JSON réel (``0`` était converti en silence).
    partage = BooleenStrict(required=False)

    class Meta:
        model = Dashboard
        fields = [
            'id', 'titre', 'description', 'layout', 'partage', 'owner',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'owner', 'created_at', 'updated_at']


class PaymentTransactionSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                                   serializers.ModelSerializer):
    """FG370 — transaction de paiement carte en ligne (CMI / Payzone).

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur). Le statut, la
    référence PSP et l'URL de redirection sont en lecture seule : ils ne
    bougent que via le flux de paiement (``core.payment``), jamais par PATCH
    direct. La cible (facture) est désignée de façon générique par
    ``content_type``/``object_id``.

    AUD806 — ``montant``, ``content_type`` et ``object_id`` restaient
    MODIFIABLES jusqu'à la capture : un PATCH avant capture repointait la
    transaction sur une AUTRE facture de la même société — l'argent de Dupont
    soldait la facture d'Alami. Ces trois champs sont désormais figés dès que
    la transaction a quitté ``STATUT_INITIE`` (une transaction déjà envoyée au
    PSP ne change plus ni de montant ni de cible) ; corriger une cible se fait
    en créant une nouvelle transaction.
    """
    #: AUD806 — champs figés après l'initiation auprès du PSP.
    _CHAMPS_FIGES_APRES_INITIATION = ('montant', 'content_type', 'object_id')
    # ERR-ENF11-FUZZ-CORE — vide tant que le PSP n'a pas répondu : le schéma
    # ``format: uri`` d'un URLField était violé par ``""`` (réponse hors schéma).
    redirect_url = serializers.CharField(read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = [
            'id', 'provider', 'montant', 'devise', 'statut', 'external_ref',
            'redirect_url', 'payeur_email', 'content_type', 'object_id',
            'paye_le', 'detail', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'statut', 'external_ref', 'redirect_url', 'paye_le',
            'detail', 'created_at', 'updated_at',
        ]

    def validate(self, attrs):
        """AUD806 — refus EXPLICITE, jamais un champ silencieusement
        ignoré : un opérateur qui croit avoir repointé la transaction doit le
        savoir. Les champs restent donc écrivables au SCHÉMA (création) et
        c'est l'ÉTAT de l'instance qui décide — d'où un 409 ``ConflitEtat``
        (ERR-ENF11-FUZZ-CORE : le corps est conforme, un 400 le disait
        invalide)."""
        attrs = super().validate(attrs)
        instance = self.instance
        if instance is not None and instance.statut != (
                PaymentTransaction.STATUT_INITIE):
            interdits = [nom for nom in self._CHAMPS_FIGES_APRES_INITIATION
                         if nom in attrs]
            if interdits:
                raise ConflitEtat(
                    "Transaction déjà envoyée au fournisseur de paiement, "
                    f"champ(s) figé(s) : {', '.join(interdits)}. "
                    "Créez une nouvelle transaction.")
        return attrs


class SavedQuerySerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                           serializers.ModelSerializer):
    """FG382 — requête d'analyse ad-hoc sauvegardée.

    ``company`` et ``owner`` ne sont JAMAIS lus du corps (imposés côté serveur).
    """
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    spec = ObjetJSON(required=False)

    class Meta:
        model = SavedQuery
        fields = [
            'id', 'titre', 'dataset', 'spec', 'partage', 'owner',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'owner', 'created_at', 'updated_at']


class ScheduledExportSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                                serializers.ModelSerializer):
    """FG383 — extrait planifié vers SFTP/S3.

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur). Le résultat de
    la dernière exécution est en lecture seule.

    NTDATA30 : ``mode``/``champ_curseur`` sont configurables ;
    ``dernier_curseur`` est posé par le RUNNER et reste en lecture seule (une
    borne saisie à la main ferait sauter des lignes).
    """
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    spec = ObjetJSON(required=False)
    # APFS103 — créateur posé serveur (hors schéma), jamais réécrit à la modification.
    created_by = serializers.HiddenField(default=serializers.CurrentUserDefault())

    class Meta:
        model = ScheduledExport
        fields = [
            'id', 'titre', 'dataset', 'spec', 'format', 'destination', 'cron', 'created_by',
            'actif', 'mode', 'champ_curseur', 'dernier_curseur',
            'derniere_execution_le', 'dernier_statut',
            'dernier_detail', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'dernier_curseur', 'derniere_execution_le', 'dernier_statut',
            'dernier_detail', 'created_at', 'updated_at',
        ]

    def validate_dataset(self, value):
        """APFS103/ADRG76 — le créateur doit avoir le droit d'EXPORT du module du jeu (403 sinon)."""
        from core import data_explorer
        try:
            data_explorer.exiger_export_dataset(value, getattr(self.context.get('request'), 'user', None))
        except data_explorer.DatasetInconnu:
            pass  # jeu inconnu : comportement d'avant (l'exécution le signale, 409)
        return value

    def update(self, instance, validated_data):
        validated_data.pop('created_by', None)
        return super().update(instance, validated_data)


class DeletionRecordSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """FG388 — entrée de corbeille (lecture seule + restauration via action).

    ``model_label`` expose le type de la cible (app.modele) sans révéler de
    modèle métier côté core.
    """
    model_label = serializers.SerializerMethodField()

    class Meta:
        model = DeletionRecord
        fields = [
            'id', 'label', 'model_label', 'object_id', 'deleted_by',
            'restored_at', 'created_at',
        ]
        read_only_fields = fields

    def get_model_label(self, obj) -> str:  # ENF11 — type au schéma
        ct = obj.content_type
        return f'{ct.app_label}.{ct.model}' if ct else ''


class ModuleToggleSerializer(ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """FG391 — état d'activation d'un module par société (LECTURE SEULE).

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur).

    AUD815 — TOUS les champs sont en lecture seule : la bascule d'un module
    passe exclusivement par ``/core/modules/{key}/activer|desactiver/``
    (``core.feature_flags``), seul chemin qui applique la fermeture de
    dépendances et émette ``module_toggled`` (journal d'installation ODY25).
    Ce sérialiseur ne sert donc plus qu'au rendu.
    """
    class Meta:
        model = ModuleToggle
        fields = ['id', 'module', 'actif', 'raison',
                  'created_at', 'updated_at']
        read_only_fields = ['id', 'module', 'actif', 'raison',
                            'created_at', 'updated_at']


class TenantThemeSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                            serializers.ModelSerializer):
    """FG392 — thème white-label par société.

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur, OneToOne).
    """
    # ENF8 — le thème par défaut (société sans ligne) n'est pas encore
    # enregistré : id / horodatages valent null.
    id = serializers.IntegerField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True, allow_null=True)
    updated_at = serializers.DateTimeField(read_only=True, allow_null=True)
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    extra = ObjetJSON(required=False)

    class Meta:
        model = TenantTheme
        fields = [
            'id', 'logo_url', 'couleur_primaire', 'couleur_secondaire',
            'domaine', 'nom_affichage', 'extra', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class BrandedTemplateSerializer(
    ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin,
    serializers.ModelSerializer
):
    """FG393 — modèle brandé éditable (PDF/email/WhatsApp).

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur). ``variables``
    expose les placeholders détectés dans le corps (aide à l'éditeur).
    """
    variables = serializers.SerializerMethodField()
    # ERR-ENF11-FUZZ-CORE — booléen JSON strict (``actif: 0`` était accepté).
    actif = BooleenStrict(required=False)

    class Meta:
        model = BrandedTemplate
        fields = [
            'id', 'kind', 'code', 'nom', 'sujet', 'corps', 'actif',
            'variables', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'variables', 'created_at', 'updated_at']

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_variables(self, obj):
        from .templating import variables_utilisees
        return variables_utilisees(f'{obj.sujet}\n{obj.corps}')


@extend_schema_field({'type': 'string',
                      'anyOf': [{'format': 'ipv4'}, {'format': 'ipv6'}]})
class AdresseIP(serializers.IPAddressField):
    """ERR-ENF11-FUZZ-CORE — adresse IPv4 OU IPv6 publiée comme telle :
    drf-spectacular rend un ``IPAddressField`` « both » en texte libre, que le
    serveur refusait ensuite (400 sur une requête conforme au schéma)."""


# ERR-ENF11-FUZZ-CORE — composant OpenAPI distinct : le nom par défaut
# « ConsentRecord » entrait en collision avec ``apps.adsengine`` (PUB75) et le
# schéma publiait SES champs (client_nom…) pour ``core/consent-records/`` :
# un corps conforme y était refusé (subject_identifier/purpose requis).
@extend_schema_serializer(component_name='ConsentementTraitement')
class ConsentRecordSerializer(ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """FG394 — entrée du registre de consentement.

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur).

    AUD809 — DÉFENSE EN PROFONDEUR derrière l'append-only du ViewSet : les
    champs de PREUVE du double opt-in (``granted``, ``occurred_at``,
    ``version_texte``, ``ip_confirmation``) ne sont écrivables qu'à la CRÉATION.
    Un retrait de consentement s'enregistre par une NOUVELLE ligne
    ``granted=False`` — jamais en réécrivant la preuve d'une ligne existante,
    ce qui reviendrait à fabriquer (ou détruire) une preuve légale.
    """
    # Écrits à la création, jamais modifiables ensuite : DRF n'expose plus de
    # PUT/PATCH sur ce ViewSet (append-only), et si un futur chemin d'écriture
    # apparaissait, ces champs resteraient figés sur une ligne existante.
    _CHAMPS_PREUVE = ('granted', 'occurred_at', 'version_texte',
                      'ip_confirmation')
    ip_confirmation = AdresseIP(
        required=False, allow_null=True, label='IP de confirmation',
        help_text='IP du clic de confirmation (double opt-in), preuve '
                  'loi 09-08.')

    class Meta:
        model = ConsentRecord
        fields = [
            'id', 'subject_identifier', 'purpose', 'granted', 'source',
            'occurred_at', 'version_texte', 'ip_confirmation',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            for nom in self._CHAMPS_PREUVE:
                if nom in fields:
                    fields[nom].read_only = True
        return fields


class DataSubjectRequestSerializer(
    ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin,
    serializers.ModelSerializer
):
    """FG394 — demande de personne concernée (accès / effacement).

    ``company`` n'est JAMAIS lu du corps. Le statut et le résultat sont en
    lecture seule : ils ne bougent que via le traitement (``core.dsr``).
    """
    # ERR-ENF11-FUZZ-CORE — JSON typé et non nul (``null`` était conforme au
    # schéma ``{}`` puis refusé par le champ de modèle).
    pieces = ListeJSON(required=False)

    class Meta:
        model = DataSubjectRequest
        fields = [
            'id', 'subject_identifier', 'kind', 'statut', 'resultat',
            'traitee_le', 'created_at', 'updated_at',
            # NTGRC3 — échéance légale (posée serveur, jamais modifiable) et
            # pièces du dossier (références seules, jamais leur contenu).
            'date_echeance', 'pieces',
        ]
        read_only_fields = [
            'id', 'statut', 'resultat', 'traitee_le',
            'created_at', 'updated_at', 'date_echeance',
        ]


class RegistreTraitementSerializer(
    ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin,
    serializers.ModelSerializer
):
    """XPLT23 — registre des traitements CNDP (loi 09-08).

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur).
    """
    actif = BooleenStrict(required=False)  # ERR-ENF11-FUZZ-CORE (`0` refusé)

    class Meta:
        model = RegistreTraitement
        fields = [
            'id', 'code', 'finalite', 'base_legale', 'categories_donnees',
            'categories_personnes', 'destinataires', 'duree_conservation',
            'numero_recepisse', 'date_recepisse', 'actif',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class BackupRunSerializer(ChampsStrictsMixin, CompanyScopedRelationsMixin,
                          serializers.ModelSerializer):
    """FG395 — opération de sauvegarde/restauration (libre-service).

    ``company`` et ``declenche_par`` ne sont JAMAIS lus du corps (imposés côté
    serveur). Le statut, le manifeste, l'horodatage de fin et le détail sont en
    lecture seule : ils ne bougent que via le runner (``core.backup``).
    """
    # ERR-ENF11-FUZZ-CORE — liste de NOMS de datasets, non nulle : un élément
    # non textuel (``[{}]``) levait TypeError (500) dans ``core.backup``.
    datasets = ListeJSON(element=str, required=False)
    # ADCG40 — une société ne crée ni ne transforme qu'un export / une
    # restauration : db_dump / restore_drill sont des runs SYSTÈME (400 sur kind).
    kind = serializers.ChoiceField(required=False, choices=[
        c for c in BackupRun.KIND_CHOICES if c[0] in (BackupRun.KIND_EXPORT, BackupRun.KIND_RESTORE)])

    class Meta:
        model = BackupRun
        fields = [
            'id', 'kind', 'mode', 'statut', 'datasets', 'cron', 'artifact_ref',
            'object_key', 'bytes_taille',
            'manifest', 'declenche_par', 'termine_le', 'detail',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'statut', 'manifest', 'declenche_par', 'termine_le', 'detail',
            'object_key', 'bytes_taille',
            'created_at', 'updated_at',
        ]


class ApiUsagePlanSerializer(ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """FG398 — plan de tarif/quota API d'une société.

    ``company`` n'est JAMAIS lu du corps (imposée côté serveur, OneToOne).
    """
    actif = BooleenStrict(required=False)  # ERR-ENF11-FUZZ-CORE (`0` refusé)

    class Meta:
        model = ApiUsagePlan
        fields = [
            'id', 'code', 'quota_par_minute', 'quota_par_jour',
            'quota_par_mois', 'actif', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class ChangelogEntrySerializer(ChampsStrictsSansDecimalMixin, CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """FG399 — note de version (journal des nouveautés).

    Modèle GLOBAL au produit (pas de portée société). ``lu`` indique si
    l'utilisateur courant a accusé lecture de la note (calculé en contexte).
    """
    lu = serializers.SerializerMethodField()

    class Meta:
        model = ChangelogEntry
        fields = [
            'id', 'titre', 'corps', 'version', 'categorie', 'publie',
            'publie_le', 'lu', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'lu', 'created_at', 'updated_at']

    def get_lu(self, obj) -> bool:  # ENF11 — booléen au schéma
        lus = (self.context or {}).get('entries_lues')
        if lus is None:
            return False
        return obj.pk in lus


class TenantUsageSnapshotSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """NTPLT6 — sortie lecture seule d'un instantané d'usage par tenant."""

    company_nom = serializers.CharField(
        source='company.nom', read_only=True, default=None)

    class Meta:
        model = TenantUsageSnapshot
        fields = [
            'id', 'company', 'company_nom', 'jour', 'lignes_par_table',
            'octets_minio', 'nb_requetes_api', 'nb_taches_celery',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields


#: ACAL1247 — clé de CACHE interne d'un job (``<domaine>:job:<id>[...]``), pas
#: un livrable : jamais servie par ``core/jobs-status/``.
_CLE_JOB_INTERNE = re.compile(r'^[\w.-]+:job:')
#: … et clé portant une CIBLE métier (``<domaine>:job:<id>:<type>:<id>``) : le
#: lanceur peut ne plus avoir la portée sur la cible — motif d'échec neutre.
_CLE_JOB_CIBLE = re.compile(r'^[\w.-]+:job:\d+:[\w.-]+:\d+$')
MOTIF_ECHEC_NEUTRE = 'Le calcul a échoué.'


class BackgroundJobSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """NTPLT29 — sortie lecture seule d'un job de fond avec progression.

    ACAL1247 — ``result_file_key`` n'est servi que s'il désigne un livrable
    (clé MinIO) : une clé de cache interne « …:job:… » sort vide. Le motif
    d'échec d'un job dont la clé porte une cible métier (ex. un calepinage
    recalculé hors de la portée du rôle) sort neutre : le détail reste derrière
    la vue métier, qui juge la portée (``core`` n'importe aucune app)."""

    class Meta:
        model = BackgroundJob
        fields = [
            'id', 'kind', 'statut', 'progress_pct', 'result_file_key',
            'message_erreur', 'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        cle = data.get('result_file_key') or ''
        if _CLE_JOB_INTERNE.match(cle):
            data['result_file_key'] = ''
            if _CLE_JOB_CIBLE.match(cle) and data.get('message_erreur'):
                data['message_erreur'] = MOTIF_ECHEC_NEUTRE
        return data


class OutboxEventSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """NTPLT9/10 — sortie lecture seule d'un événement outbox (superviseur)."""

    class Meta:
        model = OutboxEvent
        fields = [
            'id', 'company', 'event_name', 'event_id', 'payload', 'statut',
            'tentatives', 'prochaine_tentative', 'occurred_at',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields


class ChampsTexteBooleenStricts:
    """Mixin de ``ModelSerializer`` : les champs texte du modèle naissent
    ``ChaineStricte`` et ses booléens ``BooleenStrict`` — un entier dans un
    champ texte ou ``1``/``"true"`` dans un booléen répondent 400 au lieu
    d'être convertis en silence (ENF11, constat api-fuzz « accepted
    schema-violating request »). À placer AVANT ``ModelSerializer``."""

    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: ChaineStricte,
        models.TextField: ChaineStricte,
        models.BooleanField: BooleenStrict,
    }

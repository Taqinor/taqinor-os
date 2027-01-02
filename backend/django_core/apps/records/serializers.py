import logging
from datetime import date

from django.contrib.contenttypes.models import ContentType
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.mixins import SameCompanyFKSerializerMixin
from core.champs_stricts import (
    ChampsStrictsSansDecimalMixin, IdInconnu404Mixin, TexteLie)
from core.jetons import SansJetonMixin
from core.texte_libre import SansMontantMixin
from core.user_display import NomDuCompte

from .models import (
    Activity, ActivityType, Attachment, Comment, Follower, Tag, TaggedItem,
    ALLOWED_TARGETS,
)
from .selectors import nom_lu

logger = logging.getLogger(__name__)


class CibleIntrouvable(ValueError):
    """ENF7 — la cible est bien formée (type autorisé) mais n'existe pas (ou pas
    dans la société de l'appelant) : les vues répondent 404 ; un type non
    autorisé ou une forme invalide reste un ``ValueError`` simple (400)."""


def module_refuse(user, app_label, ecriture=False):
    """APFS20 — True si ``user`` (rôle fin, non administrateur) ne porte aucun
    code du module de ``app_label`` (lecture) ou aucun code d'écriture de ce
    module (écriture) — la règle d'``IsResponsableOrAdmin``. Compte hérité,
    administrateur, module sans code : False (inchangé)."""
    if (user is None or not getattr(user, 'role_id', None)
            or getattr(user, 'is_superuser', False)
            or getattr(user, 'is_admin_role', False)):
        return False
    from authentication.permissions import MODULE_DES_APPS, codes_du_module
    du_module = codes_du_module(MODULE_DES_APPS.get(app_label, app_label))
    if not du_module:
        return False
    codes = du_module & set(user.role.permissions or [])
    return not (user._role_grants_write(codes) if ecriture else codes)


def resolve_target(model_label, object_id, company, user=None, ecriture=False):
    """('crm.lead', 12, company) -> (ContentType, instance) ou lève ValueError.

    Vérifie que le modèle est autorisé ET que l'objet appartient à la société.
    Cible inexistante ou hors société : ``CibleIntrouvable`` (sous-classe de
    ``ValueError`` — les appelants qui rattrapent ``ValueError`` restent
    inchangés).
    """
    try:
        app_label, model = str(model_label).lower().split('.', 1)
    except ValueError:
        raise ValueError('Cible invalide.')
    if (app_label, model) not in ALLOWED_TARGETS:
        raise ValueError('Type de cible non autorisé.')
    try:
        ct = ContentType.objects.get(app_label=app_label, model=model)
    except ContentType.DoesNotExist:
        raise CibleIntrouvable('Type de cible inconnu.')
    # ERR56 — un `id` inexistant ou de mauvais type (ex. non numérique pour une
    # PK entière) doit produire une 400 propre, jamais un 500 : les appelants ne
    # rattrapent que ValueError, donc on convertit DoesNotExist / TypeError en
    # ValueError ici.
    try:
        obj = ct.get_object_for_this_type(pk=object_id)
    except ct.model_class().DoesNotExist:
        raise CibleIntrouvable('Cible introuvable.')
    except (ValueError, TypeError):
        raise ValueError('Cible invalide.')
    obj_company = getattr(obj, 'company_id', None)
    # AUD416 — une cible à ``company_id IS NULL`` était traitée comme PARTAGÉE
    # entre toutes les sociétés : le ``not in (None, company.id)`` la laissait
    # passer pour n'importe quel appelant. Or 13 des 39 cibles autorisées ont un
    # ``company`` nullable au niveau du SCHÉMA (crm.client, crm.lead,
    # stock.produit, ged.document, sav.ticket, ventes.devis…) — aucun chemin
    # applicatif connu n'en produit aujourd'hui, mais AUCUNE contrainte de base
    # ne l'empêche. Une telle ligne devenait une cible où deux sociétés
    # attachaient notes et pièces jointes sans le savoir. Un objet sans société
    # n'a pas de propriétaire légitime : il est refusé pour TOUT appelant.
    if obj_company is None:
        raise CibleIntrouvable('Cible sans société — non exploitable.')
    if company is not None and obj_company != company.id:
        raise CibleIntrouvable('Cible hors de votre société.')
    # NOTE (AUD416) — le volet « symétrique » (refuser aussi ``company is
    # None``) n'est délibérément PAS appliqué : ``records.views._scoped`` accorde
    # explicitement au superuser SANS société d'attache une lecture de
    # plateforme, et le refuser ici casserait ce chemin sans fermer la fuite
    # auditée (qui vient toujours d'une cible sans société, désormais close pour
    # tout le monde).
    # ACVI6 — ``crm.lead`` hors portée, ou sans droit CRM pour un rôle fin : absent.
    # ACVI106 — portée propriétaire ET périmètre d'entités (``portee_leads``).
    if user is not None and (app_label, model) == ('crm', 'lead'):
        from apps.crm.selectors import portee_leads
        from core.permissions import _user_has_or_legacy
        droit = 'crm_modifier' if ecriture else 'crm_voir'
        if ((getattr(user, 'role', None) is not None
             and not _user_has_or_legacy(user, droit))
                or not portee_leads(type(obj).objects.filter(pk=obj.pk),
                                    user).exists()):
            raise CibleIntrouvable('Cible introuvable.')
    # APFS20 — toute cible : le droit du MODULE de la cible (lecture : un code
    # du module ; écriture : un code d'écriture), comme les écrans du module.
    if module_refuse(user, app_label, ecriture):
        raise CibleIntrouvable('Cible introuvable.')
    # Et la portée de la fiche elle-même : ce qui répond 404 à l'écran répond
    # 404 ici (devis d'un collègue, chantier d'une autre équipe…).
    from .portee_fiches import fiche_hors_portee
    if fiche_hors_portee(user, (app_label, model), obj.pk):
        raise CibleIntrouvable('Cible introuvable.')
    return ct, obj


def activity_state(due_date, done):
    """État Odoo de l'activité : done / overdue / today / upcoming / none."""
    if done:
        return 'done'
    if not due_date:
        return 'none'
    today = date.today()
    if due_date < today:
        return 'overdue'
    if due_date == today:
        return 'today'
    return 'upcoming'


class ActivityTypeSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
                             SameCompanyFKSerializerMixin,
                             serializers.ModelSerializer):
    # ASEC6 — l'enchaînement ne désigne jamais le type d'une autre société.
    same_company_fields = ('type_suivant',)

    class Meta:
        model = ActivityType
        # ZSAL1 — type_suivant/mode_enchainement/delai_jours additifs.
        fields = ['id', 'nom', 'icone', 'ordre', 'delai_defaut_jours',
                  'est_systeme', 'type_suivant', 'mode_enchainement',
                  'delai_jours']
        read_only_fields = ['est_systeme']


class ActivitySerializer(SansMontantMixin, IdInconnu404Mixin,
                         ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                         serializers.ModelSerializer):
    # ASEC6 — utilisateur assigné et type bornés à la société de la requête
    # (primitive AUD601/ACAL298 : un id étranger = « objet inexistant », 400).
    same_company_fields = ('assigned_to', 'activity_type')
    # ERR-ENF11-FUZZ-RECORDS — ``activity_type`` est NULLABLE (entrées de
    # chatter, ARC8) : sans ``allow_null`` DRF OMETTAIT ces deux clés (champ
    # en lecture seule à source nulle) alors que le schéma les déclare
    # requises -> « Response violates schema » sur toute liste en contenant.
    activity_type_nom = serializers.CharField(
        source='activity_type.nom', read_only=True, allow_null=True)
    activity_type_icone = serializers.CharField(
        source='activity_type.icone', read_only=True, allow_null=True)
    # ``TexteLie`` : un PATCH (partial) OMETTAIT la clé quand l'assigné est nul.
    assigned_to_nom = TexteLie(
        source='assigned_to.username', read_only=True, default=None, allow_null=True)
    state = serializers.SerializerMethodField()
    # Cible lisible : "crm.lead" + id (pour les liens du cockpit).
    target_model = serializers.SerializerMethodField()
    target_label = serializers.SerializerMethodField()
    # QX25be — téléphone de la cible (lead/client) pour rendre « Mes activités »
    # ACTIONNABLE (tel:/wa.me sur chaque ligne). Résolu via un sélecteur crm,
    # jamais un import de ``apps.crm.models`` ici. None si indisponible.
    target_phone = serializers.SerializerMethodField()
    # CONC — échéance affichée par l'écran qui modifie (facultatif).
    echeance_attendue = serializers.DateField(
        write_only=True, required=False, allow_null=True)

    class Meta:
        model = Activity
        fields = [
            'id', 'activity_type', 'activity_type_nom', 'activity_type_icone',
            'summary', 'note', 'due_date', 'assigned_to', 'assigned_to_nom',
            'done', 'done_at', 'done_by', 'auto_relance', 'state',
            'personnelle', 'object_id', 'target_model', 'target_label',
            'target_phone', 'created_at', 'echeance_attendue',
        ]
        read_only_fields = ['done', 'done_at', 'done_by', 'auto_relance',
                            'object_id', 'created_at']

    def create(self, validated_data):
        validated_data.pop('echeance_attendue', None)
        return super().create(validated_data)

    @extend_schema_field(OpenApiTypes.STR)
    def get_state(self, obj):
        return activity_state(obj.due_date, obj.done)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_target_model(self, obj):
        ct = obj.content_type
        if ct is None:
            return None
        return f'{ct.app_label}.{ct.model}'

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_target_label(self, obj):
        # XKB4 — un à-faire personnel n'a pas de cible métier.
        if obj.content_type_id is None:
            return None
        target = obj.content_object
        if target is None:
            return None
        for attr in ('nom', 'reference', 'titre'):
            val = getattr(target, attr, None)
            if val:
                prenom = getattr(target, 'prenom', '') or ''
                return f'{val} {prenom}'.strip() if attr == 'nom' else str(val)
        return str(target)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_target_phone(self, obj):
        """QX25be — téléphone de la cible (lead/client), via un sélecteur crm.

        Best-effort : None si la cible n'est pas un lead/client crm, si
        introuvable, ou si aucun téléphone. Company déduite du contexte requête
        (jamais du corps). Ne lève jamais."""
        ct = obj.content_type
        if ct is None or ct.app_label != 'crm':
            return None
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is None:
            return None
        # ALEC34 — le numéro de la cible est une donnée personnelle du client.
        if not getattr(request.user, 'can_view_client_pii', True):
            return None
        # ERR-PERF-CRM-N1 — carte EN LOT posée par une liste (« Ma file ») :
        # mêmes valeurs que l'appel unitaire ci-dessous, sans requête par ligne.
        carte = self.context.get('target_phone_map')
        if carte is not None:
            return carte.get((ct.model, obj.object_id))
        try:
            from apps.crm import selectors as crm_selectors
            model = ct.model
            if model == 'lead':
                rows = crm_selectors.lead_contact_identifiers(
                    company, [obj.object_id])
                return (rows[0]['telephone'] or None) if rows else None
            if model == 'client':
                client = crm_selectors.get_company_client(
                    company, obj.object_id)
                if client is not None:
                    return (getattr(client, 'telephone', '') or None)
        except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
            logger.warning(
                "serializers.ActivitySerializer.get_target_phone : erreur ignorée (mode dégradé)",
                exc_info=True)
            return None
        return None


class ChatterActivitySerializer(SansJetonMixin, SansMontantMixin,
                                serializers.ModelSerializer):
    """ARC8/ARC9 — enveloppe de LECTURE uniforme d'une entrée de chatter.

    Sérialise une ``records.Activity`` portant une entrée de chatter (``kind``
    renseigné) dans le format commun ``kind/field/field_label/old_value/
    new_value/body/user/created_at`` — le MÊME contrat que consomme le frontend
    (VX23 ChatterTimeline) quelle que soit l'app source. ``UniformChatter-
    Serializer`` (ARC9) réutilise ces mêmes clés pour les 13 modèles maison, si
    bien qu'un seul composant front lit toutes les timelines."""

    user_username = serializers.CharField(
        source='created_by.username', read_only=True, default=None, allow_null=True)
    target_model = serializers.SerializerMethodField()

    class Meta:
        model = Activity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'user_username', 'object_id', 'target_model', 'created_at',
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_target_model(self, obj):
        ct = obj.content_type
        if ct is None:
            return None
        return f'{ct.app_label}.{ct.model}'


class UniformChatterSerializer(SansJetonMixin, serializers.Serializer):
    """ARC9 — enveloppe de LECTURE uniforme, agnostique du modèle source.

    Étape 1 (additive) de la convergence des 13 chatters historiques : un
    sérialiseur COMMUN qui projette n'importe quel modèle ``*Activity`` maison
    (crm.LeadActivity, sav.TicketActivity, contrats.ContratActivity…) — ou une
    ``records.Activity`` de chatter — vers un format unique consommé par le
    frontend (VX23 ChatterTimeline).

    Les modèles maison ne partagent pas exactement les mêmes noms de champs
    (``message`` vs ``body``, ``auteur`` vs ``user``, ``date_creation`` vs
    ``created_at``, ``type`` vs ``kind``…) : le selector de chaque app cible
    normalise ses lignes en dictionnaires portant CES clés-ci avant
    sérialisation (voir ``apps/crm/selectors.lead_chatter_envelope``,
    ``apps/sav/selectors.ticket_chatter_envelope``,
    ``apps/contrats/selectors.contrat_chatter_envelope``). AUCUNE table n'est
    modifiée — pure projection de lecture. Voir
    ``docs/decisions/chatter-convergence.md`` pour l'étape 2 (gate fondateur)."""

    id = serializers.IntegerField(read_only=True)
    kind = serializers.CharField(read_only=True)
    field = serializers.CharField(read_only=True, allow_null=True,
                                  allow_blank=True)
    field_label = serializers.CharField(read_only=True, allow_null=True,
                                        allow_blank=True)
    old_value = serializers.CharField(read_only=True, allow_null=True,
                                      allow_blank=True)
    new_value = serializers.CharField(read_only=True, allow_null=True,
                                      allow_blank=True)
    body = serializers.CharField(read_only=True, allow_null=True,
                                 allow_blank=True)
    user_username = serializers.CharField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)
    # App + modèle source (ex. 'crm.leadactivity') pour tracer l'origine.
    source = serializers.CharField(read_only=True, required=False)


class AttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_nom = NomDuCompte(source='uploaded_by', default=None)
    url = serializers.SerializerMethodField()
    photo_figee = serializers.SerializerMethodField()
    peut_retirer = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = [
            'id', 'filename', 'size', 'mime', 'phase', 'uploaded_by',
            'uploaded_by_nom', 'created_at', 'url', 'photo_figee', 'peut_retirer',
        ]
        # ENF17 — liste LITTÉRALE (même contenu que ``fields``) : la garde
        # check_fk_scoping lit un littéral ; ``read_only_fields = fields``
        # la laissait croire ``uploaded_by`` inscriptible. Aucun champ n'est
        # écrit par ce sérialiseur (pièce posée par l'action d'upload).
        read_only_fields = [
            'id', 'filename', 'size', 'mime', 'phase', 'uploaded_by',
            'uploaded_by_nom', 'created_at', 'url', 'photo_figee', 'peut_retirer',
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_url(self, obj):
        # B1 — endpoint Django MÊME ORIGINE (chemin relatif résolu contre
        # l'origine courante : nginx → Django). Le cookie d'auth est envoyé
        # automatiquement. On ne renvoie plus l'URL présignée MinIO, dont
        # l'hôte interne n'est pas joignable depuis le navigateur.
        return f'/api/django/records/attachments/{obj.id}/download/'

    @extend_schema_field({'type': 'string', 'nullable': True})
    def get_photo_figee(self, obj):
        # D-CHL5-96 — pourquoi cette photo ne se retire plus par l'équipe (un
        # document signé la porte), ``None`` si elle est libre. La règle est
        # celle du serveur (``installations.photos_pv``), lue une seule fois
        # pour toute la liste.
        if not hasattr(self, '_figees'):
            liste = getattr(self.parent, 'instance', None)
            self._figees = self._raisons([obj] if liste is None else liste)
        return self._figees.get(obj.pk)

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_peut_retirer(self, obj):
        # DT-29 — même règle que le refus du serveur (``corbeille_pieces``).
        from .corbeille_pieces import peut_retirer
        return peut_retirer(obj, getattr(self.context.get('request'), 'user', None))

    @staticmethod
    def _raisons(pieces):
        chantiers = [
            piece for piece in pieces if piece.content_type_id
            and ContentType.objects.get_for_id(piece.content_type_id).app_label == 'installations']
        if not chantiers:
            return {}
        from apps.installations.photos_pv import photos_figees
        return {pk: figee.raison for pk, figee in photos_figees(chantiers).items()}

    def to_representation(self, instance):
        # Un montant écrit dans le nom du fichier : masqué pour un compte
        # interne sans le droit des prix, en clair pour qui l'a déposé.
        donnees = super().to_representation(instance)
        requete = self.context.get('request')
        donnees['filename'] = nom_lu(instance, getattr(requete, 'user', None))
        return donnees


class CommentSerializer(SansMontantMixin, ChampsStrictsSansDecimalMixin,
                        serializers.ModelSerializer):
    """FG7 — Commentaire générique avec @mentions."""
    author_username = serializers.CharField(
        source='author.username', read_only=True, default=None, allow_null=True)
    author_display = serializers.SerializerMethodField()
    target_model = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = [
            'id', 'body', 'author', 'author_username', 'author_display',
            'object_id', 'target_model', 'resolved', 'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id', 'author', 'author_username', 'author_display',
            'object_id', 'target_model', 'created_at', 'updated_at',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_author_display(self, obj):
        if obj.author is None:
            return None
        name = f'{obj.author.first_name} {obj.author.last_name}'.strip()
        return name or obj.author.username

    @extend_schema_field(OpenApiTypes.STR)
    def get_target_model(self, obj):
        ct = obj.content_type
        return f'{ct.app_label}.{ct.model}'


class TagSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """FG9 — Tag du vocabulaire partagé."""
    class Meta:
        model = Tag
        # company posée côté serveur.
        fields = ['id', 'nom', 'couleur', 'created_at']
        read_only_fields = ['id', 'created_at']


class TaggedItemSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
                           SameCompanyFKSerializerMixin,
                           serializers.ModelSerializer):
    """FG9 — Association tag ↔ enregistrement."""
    # ENF17 — la création passe par ``get_company_object`` (vue) ; le PUT/PATCH
    # générique du ModelViewSet, lui, résolvait ``tag`` sans borne société.
    same_company_fields = ('tag',)
    tag_nom = serializers.CharField(source='tag.nom', read_only=True)
    tag_couleur = serializers.CharField(source='tag.couleur', read_only=True)

    class Meta:
        model = TaggedItem
        fields = ['id', 'tag', 'tag_nom', 'tag_couleur', 'object_id', 'created_at']
        read_only_fields = ['id', 'tag_nom', 'tag_couleur', 'object_id', 'created_at']


class FollowerSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """XKB34 — abonnement d'un utilisateur à un enregistrement."""
    user_username = serializers.CharField(
        source='user.username', read_only=True, default=None, allow_null=True)
    target_model = serializers.SerializerMethodField()

    class Meta:
        model = Follower
        fields = ['id', 'user', 'user_username', 'sous_type', 'object_id',
                  'target_model', 'created_at']
        read_only_fields = ['id', 'user', 'user_username', 'object_id',
                            'target_model', 'created_at']

    @extend_schema_field(OpenApiTypes.STR)
    def get_target_model(self, obj):
        ct = obj.content_type
        return f'{ct.app_label}.{ct.model}'

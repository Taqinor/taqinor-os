import datetime
import re
from zoneinfo import ZoneInfo

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers

from authentication.selectors import peut_se_connecter
from core.mixins import SameCompanyFKSerializerMixin
from core.champs_stricts import (
    MOTIF_NON_BLANC_SANS_NUL, ChampsStrictsSansDecimalMixin, EntierStrict,
    IdInconnu404Mixin,
)
from core.conflit_etat import ConflitEtat
from apps.records.champs_stricts import (
    ChampsStrictsBornesMixin, DecimalLitteral, RegexStricte,
)

from apps.parametres.texte_modele import refus_accolade

from .gabarit import accorde
from .models import (
    Annonce,
    Holiday,
    MessageAccueil,
    Notification,
    NotificationPreference,
    NotificationRoutingRule,
    WhatsAppTemplate,
    WorkingHoursConfig,
)
from .types_evenements import EventType


def nom_de(compte):
    """« Nadia Lahlou » ; l'identifiant à défaut, vide sans compte."""
    return (compte.get_full_name() or compte.username) if compte else ''


class NotificationSerializer(serializers.ModelSerializer):
    event_label = serializers.CharField(
        source='get_event_type_display', read_only=True)
    # VX208 — taxonomie STATIQUE (`severity.py`, aucune migration) exposée en
    # lecture : sévérité (tri/liseré critique), catégorie (groupement
    # frontend) et `is_action` (compteur ACTIONS rouge vs INFOS point gris —
    # un `DIGEST` n'est JAMAIS une action).
    severity = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    is_action = serializers.SerializerMethodField()
    # VX212(a) — « pourquoi je reçois ça » : raison courte + libellé FR,
    # vide si non classée (comportement historique).
    reason_label = serializers.SerializerMethodField()
    # NT-08/NT-09 — la page qui s'ouvre vraiment (``liens.lien_a_ouvrir``).
    link = serializers.SerializerMethodField()
    # ENF8 — ``reason`` vaut '' quand non classée : pas une valeur d'énum.
    reason = serializers.CharField(read_only=True)
    # NT-11 — la personne qui a fait le geste, pour son avatar.
    auteur_nom = serializers.SerializerMethodField()
    title = serializers.SerializerMethodField()
    body = serializers.SerializerMethodField()
    phrase = serializers.SerializerMethodField()
    # NT-21 — à citer pour lui répondre depuis la cloche.
    auteur_compte = serializers.CharField(
        source='auteur.username', read_only=True, default='')

    class Meta:
        model = Notification
        # company + recipient posés côté serveur — jamais lus du corps.
        fields = [
            'id', 'event_type', 'event_label', 'title', 'body', 'link',
            'read', 'read_at', 'created_at',
            'severity', 'category', 'is_action', 'reason', 'reason_label',
            'objet', 'phrase', 'auteur_nom', 'auteur_compte',
            'occurrences', 'retenue_le', 'rappels', 'programmee_pour',
        ]
        read_only_fields = [
            'id', 'event_type', 'event_label', 'title', 'body', 'link',
            'read_at', 'created_at', 'severity', 'category', 'is_action',
            'reason', 'reason_label', 'objet', 'phrase', 'auteur_nom', 'auteur_compte',
            'occurrences', 'retenue_le', 'rappels', 'programmee_pour',
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_reason_label(self, obj):
        from .gabarit import raison_de
        return raison_de(obj.event_type, obj.reason)

    @extend_schema_field(OpenApiTypes.STR)
    def get_title(self, obj):
        return accorde(obj.event_type, obj.title)

    @extend_schema_field(OpenApiTypes.STR)
    def get_phrase(self, obj):
        return accorde(obj.event_type, obj.phrase)

    @extend_schema_field(OpenApiTypes.STR)
    def get_body(self, obj):
        if obj.event_type != EventType.SECURITY_ALERT:
            return accorde(obj.event_type, obj.body)
        from authentication.appareils import sans_chaine_brute
        return sans_chaine_brute(obj.body)

    @extend_schema_field(OpenApiTypes.STR)
    def get_auteur_nom(self, obj):
        return nom_de(obj.auteur)

    @extend_schema_field(OpenApiTypes.STR)
    def get_link(self, obj):
        from .liens import lien_a_ouvrir
        request = self.context.get('request')
        return lien_a_ouvrir(
            getattr(request, 'user', None) or obj.recipient,
            obj.event_type, obj.link or (
                '/mes-appareils' if 'appareil inconnu' in obj.title else ''))

    @extend_schema_field(OpenApiTypes.STR)
    def get_severity(self, obj):
        from . import severity as severity_module
        return severity_module.severity_of(obj.event_type)

    @extend_schema_field(OpenApiTypes.STR)
    def get_category(self, obj):
        from . import severity as severity_module
        return severity_module.category_of(obj.event_type)

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_action(self, obj):
        from . import severity as severity_module
        return severity_module.is_action(obj.event_type)


class LectureSerializer(serializers.Serializer):
    """Par où la personne est entrée, quand ce n'est pas la cloche."""
    par = serializers.RegexField('^(push|email)$', required=False)


class EncoreDuesSerializer(serializers.Serializer):
    """NT-22 — les notifications qu'un appareil affiche."""
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2147483647),
        max_length=200)


class NotificationPreferenceSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    event_label = serializers.CharField(
        source='get_event_type_display', read_only=True)

    class Meta:
        model = NotificationPreference
        # company + user posés côté serveur — jamais lus du corps.
        fields = ['id', 'event_type', 'event_label', 'in_app', 'whatsapp', 'email', 'push']
        read_only_fields = ['id', 'event_label']

    def validate_event_type(self, value):
        if value not in EventType.values:
            raise serializers.ValidationError("Type d'événement inconnu.")
        return value


class NotificationRoutingRuleSerializer(IdInconnu404Mixin,
                                        ChampsStrictsBornesMixin,
                                        SameCompanyFKSerializerMixin,
                                        serializers.ModelSerializer):
    """FG4 — Serializer des règles de routage (admin seulement)."""
    # ENF17 — l'utilisateur ciblé d'une AUTRE société = id absent ; ENF11 —
    # id absent (inconnu OU d'une autre société, même réponse) = 404.
    same_company_fields = ('target_user', 'target_company_role')
    cible_nom = serializers.SerializerMethodField()
    event_label = serializers.CharField(
        source='get_event_type_display', read_only=True)
    # CI #997 fuzz : une règle ciblant un utilisateur n'a pas de rôle — le
    # libellé est ``null`` (publié nullable, plus « string » seul).
    target_role_label = serializers.CharField(
        source='get_target_role_display', read_only=True, allow_null=True)

    class Meta:
        model = NotificationRoutingRule
        # company posée côté serveur (TenantMixin + perform_create).
        fields = [
            'id', 'event_type', 'event_label',
            'target_role', 'target_role_label', 'target_user',
            'target_company_role', 'cible_nom', 'enabled', 'created_at',
        ]
        read_only_fields = ['id', 'event_label', 'target_role_label', 'created_at']

    def get_cible_nom(self, regle) -> str:
        """La personne ou le rôle visé ; vide pour un niveau d'accès."""
        if regle.target_user_id:
            return nom_de(regle.target_user)
        if regle.target_company_role_id:
            return f'Rôle {regle.target_company_role.nom}'
        return ''

    def validate_event_type(self, value):
        # APAR21 — seule la liste UNIQUE des événements routables est
        # acceptée (une règle sur un événement notifié directement à une
        # personne serait sans effet).
        from .services import EVENEMENTS_ROUTABLES
        if value not in EVENEMENTS_ROUTABLES:
            raise serializers.ValidationError(
                f'Événement non routable : « {value} » est notifié '
                'directement à une personne, une règle serait sans effet.')
        return value

    def validate(self, data):
        # ENF11 (nocturne 15/10) — en MODIFICATION, la cible EN PLACE compte (un
        # PATCH ``{}`` d'une règle valide était refusé) ; une règle qui perdrait
        # toute cible est un refus d'état (409).
        instance = self.instance
        champs = ('target_role', 'target_user', 'target_company_role')
        # Nommer un destinataire REMPLACE celui en place : sans cela, passer
        # d'un niveau d'accès à un rôle de la société répondait 400.
        if instance is not None and any(data.get(c) for c in champs):
            for champ in champs:
                data.setdefault(champ, None)
        role, cible, metier = (
            data.get(champ, getattr(instance, champ, None)) for champ in champs)
        if metier and (role or cible):
            raise serializers.ValidationError(
                'Choisissez un seul destinataire pour la règle.')
        if data.get('target_user') and data['target_user'].portee != 'interne':
            raise serializers.ValidationError(
                {'target_user': 'Choisissez une personne de votre équipe.'})
        if not (role or cible or metier):
            message = 'Une règle de routage doit cibler soit un rôle, soit un utilisateur.'
            if instance is not None:
                from core.conflit_etat import ConflitEtat
                raise ConflitEtat(message)
            raise serializers.ValidationError(message)
        self._refuser_un_double(data, role, cible, metier)
        return data

    def _refuser_un_double(self, data, role, cible, metier):
        """Deux règles pareilles : en supprimer une laisserait croire le
        groupe retiré alors qu'il reste prévenu."""
        request = self.context.get('request')
        type_ = data.get('event_type', getattr(self.instance, 'event_type', None))
        if request is not None and NotificationRoutingRule.objects.filter(
                company=request.user.company, event_type=type_,
                target_role=role, target_user=cible,
                target_company_role=metier).exclude(
                    pk=getattr(self.instance, 'pk', None)).exists():
            raise ConflitEtat('Cette règle existe déjà.')


#: ENF11 (nocturne 15/10, phase stateful) — la forme que ``DecimalLitteral``
#: accepte (``-?[0-9]+(.[0-9]+)?``) bornée par le champ (4 chiffres dont 2
#: décimales) : le motif générique publiait aussi « .0 » / « 8. », refusés
#: en 400 (« conforme refusée »). Même patron que monitoring.
MOTIF_HEURES_PAR_JOUR = r'^-?0*[0-9]{1,2}(\.[0-9]{1,2})?$'


@extend_schema_field({'type': 'string', 'format': 'decimal',
                      'pattern': MOTIF_HEURES_PAR_JOUR})
class _HeuresParJourLitteral(DecimalLitteral):
    """``DecimalLitteral`` dont le motif publié est celui qu'il accepte."""


# ERR-ENF11-FUZZ-NOTIFICATIONS — ``list`` sert UN objet (singleton société) :
# sans ``many=False`` drf-spectacular publiait un tableau pour le GET.
@extend_schema_serializer(many=False)
class WorkingHoursConfigSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """FG5 — Sérializer de la configuration des jours ouvrés (singleton société)."""
    # ERR-ENF11-FUZZ-NOTIFICATIONS — sans ligne en base, GET renvoie les défauts
    # avec ``id``/``updated_at`` à ``null`` : le schéma doit le dire. Entier et
    # décimal STRICTS (le schéma déclare integer / string décimale).
    id = serializers.IntegerField(read_only=True, allow_null=True)
    updated_at = serializers.DateTimeField(read_only=True, allow_null=True)
    working_days = EntierStrict(min_value=0, max_value=32767, required=False)
    hours_per_day = _HeuresParJourLitteral(
        max_digits=4, decimal_places=2, required=False)

    class Meta:
        model = WorkingHoursConfig
        # company posée côté serveur — jamais acceptée du corps.
        fields = ['id', 'working_days', 'hours_per_day', 'updated_at']
        read_only_fields = ['id', 'updated_at']


class HolidaySerializer(ChampsStrictsBornesMixin, serializers.ModelSerializer):
    """FG5 — Sérializer des jours fériés."""

    class Meta:
        model = Holiday
        # company posée côté serveur — jamais acceptée du corps.
        fields = ['id', 'date', 'nom', 'recurrent_annuel', 'created_at']
        read_only_fields = ['id', 'created_at']


class WhatsAppTemplateSerializer(ChampsStrictsBornesMixin, serializers.ModelSerializer):
    """XMKT25 — Registre des gabarits BSP + cycle d'approbation Meta."""
    statut_approbation_label = serializers.CharField(
        source='get_statut_approbation_display', read_only=True)
    categorie_label = serializers.CharField(
        source='get_categorie_display', read_only=True)

    class Meta:
        model = WhatsAppTemplate
        # company posée côté serveur — jamais acceptée du corps.
        fields = [
            'id', 'name', 'body_fr', 'language', 'active',
            'statut_approbation', 'statut_approbation_label', 'motif_rejet',
            'categorie', 'categorie_label', 'groupe',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'statut_approbation', 'statut_approbation_label',
            'motif_rejet', 'categorie_label', 'created_at', 'updated_at',
        ]

    def validate_body_fr(self, valeur):
        """Une accolade seule est refusée ; Meta écrit ses mots ``{{1}}``."""
        reste = re.sub(r'\{\{\s*\w+\s*\}\}', '', valeur or '')
        refus = refus_accolade(reste)
        seul = re.search(r'\{\s*(\w*)\s*\}', reste)
        if not refus and seul:
            refus = (f'« {seul.group()} » partirait tel quel. '
                     f"Écrivez {{{{{seul.group(1) or '1'}}}}}.")
        if refus:
            raise ConflitEtat({'body_fr': [refus.replace(
                '{reference}', '{{1}}')]})
        return valeur


_CASABLANCA = ZoneInfo('Africa/Casablanca')


class JourCasablanca(serializers.DateField):
    """Un jour sans heure à l'écran : ``heure`` à Casablanca en base."""

    def __init__(self, heure, **kwargs):
        self.heure = heure
        super().__init__(required=False, allow_null=True, **kwargs)

    def to_internal_value(self, data):
        return datetime.datetime.combine(
            super().to_internal_value(data), self.heure, tzinfo=_CASABLANCA)

    def to_representation(self, value):
        try:
            value = value.astimezone(_CASABLANCA)
        except OverflowError:  # dernière heure de l'an 9999
            pass
        return super().to_representation(value.date())


def _jour(instant):
    return instant.astimezone(_CASABLANCA).date()


def _controler_jour_publication(instant, stocke):
    """Jamais un jour passé ; un jour déjà enregistré reste accepté."""
    if instant is None or (stocke and _jour(stocke) == _jour(instant)):
        return
    maintenant = timezone.now()
    if instant > maintenant:
        return
    raise serializers.ValidationError({'jour_publication': (
        'Il est plus de 8 h : choisissez un autre jour, ou publiez maintenant.'
        if _jour(instant) == _jour(maintenant)
        else 'Choisissez un jour à venir.')})


def _controler_jour_fin(fin, depart, stocke):
    """Le dernier jour suit le départ ; sans départ prévu, jamais un jour
    passé."""
    if fin is None:
        return
    if depart is not None:
        if _jour(fin) > _jour(depart):
            return
        message = 'Le dernier jour doit suivre le jour de publication.'
    elif (stocke and _jour(stocke) == _jour(fin)) or (
            _jour(fin) >= _jour(timezone.now())):
        return
    else:
        message = 'Choisissez un jour à venir.'
    raise serializers.ValidationError({'jour_fin': message})


class AnnonceSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                        ChampsStrictsBornesMixin,
                        serializers.ModelSerializer):
    """XKB5 — Annonces internes ciblées et programmées."""
    same_company_fields = ('cible_roles', 'cible_personnes')
    cible_type_label = serializers.CharField(
        source='get_cible_type_display', read_only=True)
    auteur_username = serializers.CharField(
        source='auteur.username', read_only=True, default='')
    auteur_nom = serializers.SerializerMethodField()
    is_expiree = serializers.SerializerMethodField()
    lus_count = serializers.SerializerMethodField()
    # NT-53 — les rôles ou les personnes visés, en toutes lettres.
    cible_noms = serializers.SerializerMethodField()
    # NT-52 — MON accusé de lecture, le même après rechargement.
    lu_par_moi = serializers.SerializerMethodField()
    # ENF11 (api-fuzz-full) — dates rendues en UTC (``…Z``) : le fuseau local
    # rendait le décalage historique ``-00:30:20`` des dates anciennes, invalide
    # en RFC 3339 (la réponse violait son schéma).
    date_publication = serializers.DateTimeField(
        required=False, allow_null=True,
        default_timezone=datetime.timezone.utc)
    date_expiration = serializers.DateTimeField(
        required=False, allow_null=True,
        default_timezone=datetime.timezone.utc)
    # L'écran choisit des jours : départ à 8 h.
    jour_publication = JourCasablanca(
        datetime.time(8), source='date_publication')
    jour_fin = JourCasablanca(
        datetime.time(23, 59, 59), source='date_expiration')

    class Meta:
        model = Annonce
        # company + auteur posés côté serveur — jamais acceptés du corps.
        fields = [
            'id', 'titre', 'corps', 'auteur', 'auteur_username', 'auteur_nom',
            'cible_type', 'cible_type_label', 'cible_role',
            'cible_roles', 'cible_personnes', 'cible_noms', 'lu_par_moi',
            'cible_departement_nom', 'date_publication', 'date_expiration',
            'jour_publication', 'jour_fin',
            'publiee', 'date_publication_effective', 'epinglee',
            'lecture_obligatoire', 'is_expiree', 'lus_count',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'auteur', 'auteur_username', 'publiee',
            'date_publication_effective', 'is_expiree', 'lus_count',
            'created_at', 'updated_at',
        ]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if 'jour_publication' in self.initial_data:
            _controler_jour_publication(
                attrs.get('date_publication'),
                getattr(self.instance, 'date_publication', None))
        if {'jour_publication', 'jour_fin'} & set(self.initial_data):
            stocke = getattr(self.instance, 'date_expiration', None)
            _controler_jour_fin(
                attrs.get('date_expiration', stocke),
                attrs.get('date_publication', getattr(
                    self.instance, 'date_publication', None)),
                stocke)
        return attrs

    @extend_schema_field(OpenApiTypes.STR)
    def get_auteur_nom(self, obj):
        return nom_de(obj.auteur)

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_cible_noms(self, obj):
        if obj.cible_type == Annonce.Cible.ROLE:
            return sorted(r.nom for r in obj.cible_roles.all())
        if obj.cible_type == Annonce.Cible.PERSONNES:
            return sorted(nom_de(u) for u in obj.cible_personnes.all())
        return []

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_expiree(self, obj):
        return obj.is_expiree()

    @extend_schema_field(OpenApiTypes.INT)
    def get_lus_count(self, obj):
        return len(obj.lectures.all())

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_lu_par_moi(self, obj):
        request = self.context.get('request')
        return request is not None and any(
            x.utilisateur_id == request.user.pk for x in obj.lectures.all())


class MessageAccueilSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                               ChampsStrictsBornesMixin,
                               serializers.ModelSerializer):
    """MSGACC1 — message d'accueil (PAS une notification, cf. models.py).

    ``company``/``auteur`` posés côté serveur (perform_create) — jamais
    acceptés du corps. ``destinataire`` validé par champ : actif ET de la
    MÊME société que l'auteur (règle fondateur multi-tenant)."""
    # ENF11 — destinataire inconnu OU d'une autre société : 404 (même réponse,
    # aucun oracle) ; destinataire désactivé : 409 (état, pas une forme).
    same_company_fields = ('destinataire',)
    # Motif publié au schéma : un corps fait de blancs est refusé (400) — le
    # schéma l'annonçait valide (``minLength: 1``).
    corps = RegexStricte(MOTIF_NON_BLANC_SANS_NUL)
    visible_a_partir_de = serializers.DateTimeField(
        default_timezone=datetime.timezone.utc)
    auteur_nom = serializers.CharField(
        source='auteur.username', read_only=True, default='')
    destinataire_nom = serializers.CharField(
        source='destinataire.username', read_only=True, default='')

    class Meta:
        model = MessageAccueil
        fields = [
            'id', 'destinataire', 'destinataire_nom', 'auteur', 'auteur_nom',
            'visible_a_partir_de', 'corps', 'lu_le', 'created_at',
        ]
        read_only_fields = [
            'id', 'auteur', 'auteur_nom', 'destinataire_nom', 'lu_le', 'created_at',
        ]

    def validate_destinataire(self, value):
        if not peut_se_connecter(value):
            raise ConflitEtat("Ce destinataire n'est pas actif.")
        request = self.context.get('request')
        company_id = getattr(getattr(request, 'user', None), 'company_id', None)
        if company_id is not None and value.company_id != company_id:
            raise serializers.ValidationError(
                "Ce destinataire n'appartient pas à votre société.")
        return value

    def validate_corps(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError('Le corps du message est requis.')
        return value

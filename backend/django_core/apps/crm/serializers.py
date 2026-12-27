from decimal import ROUND_HALF_UP, Decimal, InvalidOperation  # noqa: F401

from django.db.models import BooleanField as ModelBooleanField  # noqa: F401
from django.db.models import CharField as ModelCharField  # noqa: F401
from django.db.models import DecimalField as ModelDecimalField  # noqa: F401
from django.db.models import TextField as ModelTextField  # noqa: F401
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.validators import UniqueValidator  # noqa: F401

from core.champs_stricts import (  # noqa: F401
    BooleenStrict, ChaineStricte, ChampsStrictsBornesMixin, ChampsStrictsMixin,
    DecimalSouple, IdInconnu404Mixin,
)
from core.conflit_etat import ConflitEtat  # noqa: F401
from core.jetons import SansJetonMixin  # noqa: F401
from core.parseurs import ObjetJSON
from core.mixins import SameCompanyFKSerializerMixin, VerrouOptimisteSerializerMixin  # noqa: F401
from core.serializers import (  # noqa: F401
    model_is_company_scoped,
    request_company_id,
    scope_related_field,
)
from drf_spectacular.drainage import set_override  # noqa: F401

from .champs_lead import (  # noqa: F401
    LienMaps, ListeJours, ListeMois, PeriodeFacture, ReleveConso, TrancheDeclaree,
    schema_cos_phi,
)
from .params_requete import UniciteEn409Mixin
from .champs_api import (  # noqa: F401
    MAPPING_DATE_HEURE_RFC3339, MAPPING_TEXTE_STRICT, CoordonneeGps,
    DateHeureRfc3339,
)
from .models import (  # noqa: F401
    Appointment, Client, Lead, LeadActivity, PointContact, SavedView, SiteProfile,
    WebsiteLeadPayload,
)
from .devis_auto import (  # noqa: F401
    catalogue_ci, champs_manquants_detail, champs_requis, message_manquants,
    mode_pompe_du_lead, source_conso, visite_avant_devis,
    leads_a_point_eau_valide, visite_point_eau_avant_devis)
from .scoring import compute_score, score_label, score_reasons  # noqa: F401
import logging
from apps.customfields.serializers import ChampsPersonnalisesField  # noqa: F401
from .serializers_communs import (  # noqa: F401
    LEAD_PII_FIELDS, PII_MASQUE, pii_masquee_pour, masquer_pii_dict,
    _CurrentCompanyDefault, _CompanyScopedRelationsMixin, LEAD_INTROUVABLE,
    _LeadEnPorteeMixin, CLIENT_INTROUVABLE, _ClientEnPorteeMixin,
    _CompanyScopedUniqueValidator, _scope_unique_validators, LeadDecimalField,
    MOTIF_JOURS_IRRIGATION, _JoursIrrigationField, _PuissanceKwField,
    CosPhiLead, CHAMPS_LEAD_EXACTS,
)
from .serializers_journal import (  # noqa: F401
    masquer_valeurs_chatter, LeadActivitySerializer,
)
from .serializers_referentiels import (  # noqa: F401
    _tag_en_usage, _motif_en_usage, LeadTagSerializer, MotifPerteSerializer,
    CanalSerializer, WebsiteLeadPayloadSerializer,
)
from .serializers_lead import (  # noqa: F401
    _LIBELLES_SEGMENT, _SEGMENTS_PRO, _message_incoherence,
    incoherence_segment, _MSG_JOURS_IRRIGATION, _MSG_PUISSANCE_SOUSCRITE,
    LeadSerializer,
)

logger = logging.getLogger(__name__)


def nom_affichable_lead(lead) -> str:
    """Le nom affiché d'un lead dans la file (« Nom Prénom ») — ``lead_nom``
    de ``RelanceEtapeSerializer``, partagé avec le bloc « Contrôle du suivi »
    (``controle_suivi.py``) : une seule règle, jamais deux qui divergent."""
    if lead is None:
        return ''
    return f'{lead.nom} {lead.prenom or ""}'.strip()


def nom_affichable_responsable(user) -> str | None:
    """Le nom affiché du RESPONSABLE d'un lead — ``lead_owner_nom`` de
    ``RelanceEtapeSerializer`` (prénom + nom, login en dernier recours),
    ``None`` sans responsable. Partagé avec ``controle_suivi.py`` : aucun
    prénom en dur."""
    from core.user_display import nom_affiche
    return nom_affiche(user)


# DC12 — Profil site/énergie réutilisable par client ─────────────────────────

class SiteProfileSerializer(UniciteEn409Mixin, _ClientEnPorteeMixin,
                            ChampsStrictsMixin, serializers.ModelSerializer):
    """DC12 — profil site/énergie réutilisable, attaché au client.

    Société posée CÔTÉ SERVEUR (HiddenField — jamais lue du corps de requête,
    multi-tenant). Le client référencé doit appartenir à la même société
    (validate_client). Une seule fiche par client (OneToOne).

    CI #997 api-fuzz : décimaux / textes / booléens STRICTS (``ChampsStrictsMixin``)
    — un nombre JSON pour un décimal-chaîne (``pompe_debit_m3h: 0``) est un 400,
    et ``""`` (non renseigné) est publié au schéma d'un décimal nullable."""
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    gps_lat = CoordonneeGps(90)
    gps_lng = CoordonneeGps(180)

    class Meta:
        model = SiteProfile
        fields = [
            'id', 'company', 'client',
            'facture_hiver', 'facture_ete', 'ete_differente',
            'conso_mensuelle_kwh', 'tranche_onee', 'raccordement',
            'regularisation_8221', 'type_installation',
            'pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h',
            'type_toiture', 'surface_toiture_m2', 'orientation',
            'inclinaison_deg', 'ombrage', 'ombrage_notes',
            'gps_lat', 'gps_lng',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate_client(self, value):
        req = self.context.get('request')
        if req and value and value.company_id != req.user.company_id:
            raise serializers.ValidationError('Client inconnu.')
        return value


# FG36 — Modèles de messages WhatsApp/SMS ─────────────────────────────────────


# QJ20 — Rendez-vous (visites commerciales/techniques) ───────────────────────

class AppointmentSerializer(_LeadEnPorteeMixin, serializers.ModelSerializer):
    """QJ20 — Rendez-vous sur un lead.

    La société est posée côté serveur (HiddenField depuis l'utilisateur courant
    — multi-tenant, jamais lu du corps de requête). Le lead doit appartenir à la
    même société (validate_lead).
    ``statut_display`` et ``lead_nom`` sont en lecture seule pour l'UI.
    """
    serializer_field_mapping = MAPPING_DATE_HEURE_RFC3339  # ENF11
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)
    # D-CHL5-74 — création seulement : confirme le remplacement de la visite posée.
    replanifier = serializers.BooleanField(required=False, write_only=True)

    class Meta:
        model = Appointment
        fields = [
            'id', 'company', 'lead', 'lead_nom',
            'scheduled_at', 'statut', 'statut_display',
            'notes', 'reminder_sent', 'created_by',
            'date_creation', 'date_modification', 'replanifier',
        ]
        read_only_fields = ['reminder_sent', 'created_by',
                            'date_creation', 'date_modification']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance is not None:
            self.fields.pop('replanifier', None)

    def validate_lead(self, value):
        req = self.context.get('request')
        if req and value.company_id != getattr(req.user, 'company_id', None):
            raise serializers.ValidationError('Lead inconnu.')
        return value


# ── FG39 — ObjectifCommercial / KPI Target ────────────────────────────────────


# ── FG242 — Suivi des concurrents sur deals perdus ────────────────────────────


class PointContactSerializer(IdInconnu404Mixin, ChampsStrictsBornesMixin,
                             _LeadEnPorteeMixin, serializers.ModelSerializer):
    """FG204 — point de contact du parcours multi-touch d'un lead.

    La société est posée côté serveur (HiddenField depuis l'utilisateur courant
    — multi-tenant, jamais lue du corps de requête) ; ``saisi_par`` est forcé
    dans ``perform_create``. Le lead doit appartenir à la même société
    (validate_lead). ``date_contact`` est optionnel à la saisie (défaut : now).
    """
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    saisi_par = serializers.PrimaryKeyRelatedField(read_only=True)
    saisi_par_nom = serializers.SerializerMethodField()
    canal_libelle = serializers.CharField(
        source='get_canal_display', read_only=True)
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)
    date_contact = DateHeureRfc3339(required=False)

    class Meta:
        model = PointContact
        fields = [
            'id', 'company', 'lead', 'lead_nom',
            'canal', 'canal_libelle', 'source', 'date_contact', 'ordre',
            'detail', 'cout',
            'saisi_par', 'saisi_par_nom', 'saisi_le', 'date_modification',
        ]
        read_only_fields = [
            'saisi_par', 'saisi_le', 'date_modification',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_saisi_par_nom(self, obj):
        return getattr(obj.saisi_par, 'username', None)

    def validate_lead(self, value):
        req = self.context.get('request')
        if req and value.company_id != getattr(req.user, 'company_id', None):
            raise serializers.ValidationError('Lead inconnu.')
        return value

    def validate_cout(self, value):
        # Coût optionnel mais jamais négatif (garde Decimal explicite en plus du
        # validateur modèle, pour un message clair côté API).
        if value is not None and value < 0:
            raise serializers.ValidationError(
                'Le coût ne peut pas être négatif.')
        return value

    def validate_date_contact(self, value):
        # Si non fourni, retombe sur maintenant (le champ a un default côté
        # serveur via perform_create ; ici on accepte simplement la valeur).
        return value


# ── ZSAL2 — Plans d'activité ─────────────────────────────────────────────────


# ── ZSAL3 — Équipes commerciales (admin CRUD ; le dashboard « Mes équipes »
# lit stats_equipe() séparément, voir views.equipes_statistiques) ────────────


# ── NTCRM4 — Catégories de forecast ──────────────────────────────────────────


# ── NTCRM10 — Plan de compte ─────────────────────────────────────────────────
# ARC8 — l'historique (chatter) d'un PlanCompte est sérialisé par
# records.serializers.ChatterActivitySerializer (records.Activity), plus aucun
# serializer *Activity maison ici.


# ── NTCRM12 — Playbooks de vente par étape ───────────────────────────────────


# ── LB48 — Vues enregistrées par compte ────────────────────────────────────

class SavedViewSerializer(UniciteEn409Mixin, ChampsStrictsMixin,
                          serializers.ModelSerializer):
    """LB48 — vue enregistrée personnelle (filtres + disposition d'une page).

    ``company`` n'est PAS exposé : toujours posé côté serveur
    (``SavedViewViewSet.perform_create`` — jamais lu du corps de requête),
    comme ``MessageTemplateSerializer``. ``user`` est un ``HiddenField``
    (jamais lisible/écrivable par le client — ``write_only`` implicite) posé
    depuis l'utilisateur courant : nécessaire pour que le validateur
    d'unicité auto-généré par DRF sur la contrainte ``(user, page, name)``
    s'active (DRF n'ajoute le ``UniqueTogetherValidator`` que si TOUS les
    champs de la contrainte sont représentés dans le serializer — sans ce
    champ cachée, un doublon lèverait une ``IntegrityError`` (500) au lieu
    d'un 400 propre).
    """
    user = serializers.HiddenField(default=serializers.CurrentUserDefault())
    # Nocturne 24/10 : un NUL dans le JSON libre est retiré (jsonb le refuse :
    # 500) ; ``ObjetJSON`` publie ``type: object``.
    payload = ObjetJSON(required=False)

    class Meta:
        model = SavedView
        fields = ['id', 'page', 'name', 'rank', 'payload', 'created_at', 'user']
        read_only_fields = ['created_at']

    def validate_user(self, value):
        # ENF17 — `user` est un `HiddenField` (utilisateur courant, jamais
        # lu du corps) : filet même-société, au cas où le défaut changerait.
        request = self.context.get('request')
        company_id = getattr(getattr(request, 'user', None), 'company_id', None)
        if (company_id is not None
                and getattr(value, 'company_id', company_id) != company_id):
            raise serializers.ValidationError('Utilisateur introuvable.')
        return value


# ── QJ-EQUIPE-2 (14/09/2026) — visiteurs externes + registre appareils équipe ──

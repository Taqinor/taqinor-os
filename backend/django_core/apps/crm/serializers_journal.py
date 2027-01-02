"""Sérialiseurs du journal d'un lead (chatter), de ses rendez-vous et de ses
points de contact, déplacés de ``serializers.py``."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import ChampsStrictsBornesMixin, IdInconnu404Mixin
from core.jetons import SansJetonMixin

from .champs_api import MAPPING_DATE_HEURE_RFC3339, DateHeureRfc3339
from .serializers_communs import (
    LEAD_PII_FIELDS, PII_MASQUE, _CurrentCompanyDefault, _LeadDeLaSocieteMixin,
    _LeadEnPorteeMixin, pii_masquee_pour,
)
from .models import Appointment, LeadActivity, PointContact


def masquer_valeurs_chatter(field, old_value, new_value, user):
    """Renvoie ``(old_value, new_value)`` masqués si ``field`` est une PII du
    lead et que ``user`` n'a pas le droit de la voir.

    Fonction PARTAGÉE par ``LeadActivitySerializer`` et par l'enveloppe
    uniforme (``selectors.lead_chatter_envelope``) : une seule règle, jamais
    deux implémentations qui divergent.
    """
    if not pii_masquee_pour(user):
        return old_value, new_value
    if (field or '') not in LEAD_PII_FIELDS:
        return old_value, new_value
    return (PII_MASQUE if old_value else old_value,
            PII_MASQUE if new_value else new_value)


class LeadActivitySerializer(SansJetonMixin, serializers.ModelSerializer):
    user_nom = serializers.SerializerMethodField()
    # VX111 — pièce jointe optionnelle sur une note (photo prise depuis
    # mobile). Même forme d'URL que AttachmentSerializer.get_url (proxy
    # Django même origine, jamais MinIO direct) — pas de sérialiseur imbriqué
    # pour rester compatible avec la structure plate consommée par
    # ChatterTimeline côté frontend.
    attachment_url = serializers.SerializerMethodField()
    attachment_filename = serializers.SerializerMethodField()
    attachment_mime = serializers.SerializerMethodField()

    class Meta:
        model = LeadActivity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'outcome', 'bulk', 'pinned', 'user_nom', 'created_at',
            'attachment_url', 'attachment_filename', 'attachment_mime',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        from core.user_display import nom_affiche
        return nom_affiche(obj.user)

    def _piece(self, obj):
        """La pièce de la note, sauf si elle est à la corbeille (DT-08)."""
        piece = obj.attachment if obj.attachment_id else None
        return None if piece is None or piece.is_deleted else piece

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_url(self, obj):
        if self._piece(obj) is None:
            return None
        return f'/api/django/records/attachments/{obj.attachment_id}/download/'

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_filename(self, obj):
        return getattr(self._piece(obj), 'filename', None)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_mime(self, obj):
        return getattr(self._piece(obj), 'mime', None)

    def to_representation(self, instance):
        """CRX19 — masque ``old_value``/``new_value`` quand l'entrée porte sur
        une PII du lead et que l'utilisateur n'a pas ``client_pii_voir``.

        Ici et NULLE PART AILLEURS : les trois surfaces qui servent le chatter
        (``historique``, ``chatter_recent``, enveloppe ARC9) héritent donc du
        masquage par construction. Sans ``context['request']`` (rendu interne),
        rien n'est masqué — comportement historique."""
        data = super().to_representation(instance)
        request = self.context.get('request') if hasattr(self, 'context') \
            else None
        user = getattr(request, 'user', None) if request is not None else None
        data['old_value'], data['new_value'] = masquer_valeurs_chatter(
            data.get('field'), data.get('old_value'), data.get('new_value'),
            user)
        return data


# QJ20 — Rendez-vous (visites commerciales/techniques)
class AppointmentSerializer(_LeadEnPorteeMixin, _LeadDeLaSocieteMixin,
                            serializers.ModelSerializer):
    """QJ20 — Rendez-vous sur un lead.

    La société est posée côté serveur (HiddenField depuis l'utilisateur courant
    — multi-tenant, jamais lu du corps de requête). Le lead doit appartenir à la
    même société (``scoped_relations``).
    ``statut_display`` et ``lead_nom`` sont en lecture seule pour l'UI.
    """
    scoped_relations = ('lead',)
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


class PointContactSerializer(IdInconnu404Mixin, ChampsStrictsBornesMixin,
                             _LeadEnPorteeMixin, _LeadDeLaSocieteMixin,
                             serializers.ModelSerializer):
    """FG204 — point de contact du parcours multi-touch d'un lead.

    La société est posée côté serveur (HiddenField depuis l'utilisateur courant
    — multi-tenant, jamais lue du corps de requête) ; ``saisi_par`` est forcé
    dans ``perform_create``. Le lead doit appartenir à la même société
    (``scoped_relations``). ``date_contact`` est optionnel à la saisie (défaut : now).
    """
    scoped_relations = ('lead',)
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

"""Sérialiseur du journal d'un lead (chatter), déplacé de ``serializers.py``."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.jetons import SansJetonMixin

from .serializers_communs import LEAD_PII_FIELDS, PII_MASQUE, pii_masquee_pour
from .models import LeadActivity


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

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_url(self, obj):
        if not obj.attachment_id:
            return None
        return f'/api/django/records/attachments/{obj.attachment_id}/download/'

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_filename(self, obj):
        return getattr(obj.attachment, 'filename', None)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_attachment_mime(self, obj):
        return getattr(obj.attachment, 'mime', None)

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

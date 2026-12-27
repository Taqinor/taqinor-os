"""Sérialiseurs des référentiels CRM et des payloads d'intake, déplacés de
``serializers.py``."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.conflit_etat import ConflitEtat

from .champs_api import MAPPING_TEXTE_STRICT
from .models import WebsiteLeadPayload


def _tag_en_usage(company, nom):
    """Nombre de leads dont le champ texte ``tags`` référence ce libellé.

    ``Lead.tags`` est un texte libre séparé par des virgules ; on compte les
    leads qui portent ce libellé comme jeton (insensible à la casse)."""
    from .models import Lead
    nom = (nom or '').strip()
    if not nom:
        return 0
    cible = nom.casefold()
    n = 0
    for raw in Lead.objects.filter(
            company=company, tags__icontains=nom).values_list('tags', flat=True):
        if any((t or '').strip().casefold() == cible
               for t in (raw or '').split(',')):
            n += 1
    return n


def _motif_en_usage(company, nom):
    """Nombre de leads dont ``motif_perte`` (texte libre) vaut ce libellé."""
    from .models import Lead
    nom = (nom or '').strip()
    if not nom:
        return 0
    return Lead.objects.filter(
        company=company, motif_perte__iexact=nom).count()


class LeadTagSerializer(serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads référençant cette étiquette — l'UI désactive la
    # suppression et propose l'archivage si > 0 (L780).
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import LeadTag
        model = LeadTag
        fields = ['id', 'nom', 'couleur', 'archived', 'en_usage']

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return _tag_en_usage(obj.company, obj.nom)


class MotifPerteSerializer(serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads utilisant ce motif de perte (L779).
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import MotifPerte
        model = MotifPerte
        # PUB28 — est_junk distingue un motif JUNK (numéro invalide, spam/bot…)
        # d'un motif de perte commercial réel (prix, concurrent…).
        fields = ['id', 'nom', 'archived', 'est_junk', 'en_usage']

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return _motif_en_usage(obj.company, obj.nom)


class CanalSerializer(serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads utilisant ce canal — l'UI désactive la suppression si > 0.
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import Canal
        model = Canal
        fields = ['id', 'cle', 'libelle', 'ordre', 'protege', 'archived', 'en_usage']
        read_only_fields = ['protege']

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        from .models import Lead
        return Lead.objects.filter(company=obj.company, canal=obj.cle).count()

    def validate_cle(self, value):
        # La clé d'un canal protégé (ex. 'site_web') ne peut pas être renommée :
        # le webhook du site web en dépend.
        if self.instance and self.instance.protege and value != self.instance.cle:
            # ENF11 : l'état du canal s'oppose, le corps est conforme.
            raise ConflitEtat({'cle': ["La clé d'un canal protégé ne peut pas être modifiée."]})
        return value


class WebsiteLeadPayloadSerializer(serializers.ModelSerializer):
    """QX16 — surface LECTURE SEULE des payloads bruts d'intake, pour que
    « jamais perdre un lead » (webhooks.py) soit vérifiable/actionnable, pas
    juste une promesse en commentaire. Le rejeu s'effectue via l'action
    ``replay`` du viewset (jamais depuis ce sérialiseur, jamais un champ
    modifiable ici).

    CRX2 — ``source``/``source_display`` disent de quel intake vient la ligne
    (site web ou Meta Lead Ads) : sans eux, l'écran ne pourrait pas expliquer
    ce qu'un rejeu va faire."""
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)
    source_display = serializers.CharField(
        source='get_source_display', read_only=True)

    class Meta:
        model = WebsiteLeadPayload
        fields = [
            'id', 'company', 'source', 'source_display', 'payload',
            'remote_addr', 'received_at', 'processed', 'error', 'lead',
            'lead_nom',
        ]
        read_only_fields = [
            'id', 'company', 'source', 'source_display', 'payload',
            'remote_addr', 'received_at', 'processed', 'error', 'lead',
            'lead_nom',
        ]

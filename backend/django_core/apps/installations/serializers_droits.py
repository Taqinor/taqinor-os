"""Droits servis au DÉTAIL d'un chantier : l'écran lit la règle du serveur, il
ne la devine pas. Chaque clé lit la règle portée par la vue ; hors vue ⇒ False
(liste vide pour ``etapes_offertes``).
``serializers._CLES_DETAIL_SEULEMENT`` les retire des autres réponses."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


class EtapeOfferteSerializer(serializers.Serializer):
    statut = serializers.CharField()
    passe_outre = serializers.BooleanField()
    motif_reouverture = serializers.BooleanField()


class DroitsDuDetailMixin(serializers.Serializer):
    # ACHT1432 — CE compte peut-il remplir les cases de terrain de CE chantier
    # (``InstallationViewSet.peut_remplir_le_chantier``).
    peut_remplir = serializers.SerializerMethodField()
    # RF-4 — CE compte peut-il lire ``confirmation-date-pose/`` ? Règle même de
    # la route (``ChantierFicheMixin.peut_lire_la_confirmation``).
    peut_lire_confirmation = serializers.SerializerMethodField()
    # Les étapes que CE compte peut demander (``etapes_offertes``) ; vide pour
    # qui le PATCH refuse (``InstallationViewSet.peut_modifier_le_chantier``).
    etapes_offertes = serializers.SerializerMethodField()

    @extend_schema_field(serializers.BooleanField())
    def get_peut_remplir(self, obj):
        regle = getattr(self.context.get('view'), 'peut_remplir_le_chantier', None)
        return bool(regle(obj)) if regle is not None else False

    @extend_schema_field(serializers.BooleanField())
    def get_peut_lire_confirmation(self, obj):
        regle = getattr(self.context.get('view'), 'peut_lire_la_confirmation', None)
        return bool(regle()) if regle is not None else False

    @extend_schema_field(EtapeOfferteSerializer(many=True))
    def get_etapes_offertes(self, obj):
        vue = self.context.get('view')
        regle = getattr(vue, 'peut_modifier_le_chantier', None)
        if regle is None or not regle(obj):
            return []
        from .etapes_offertes import etapes_offertes
        return etapes_offertes(obj, vue.request.user)

"""Droits servis au DÉTAIL d'un chantier : l'écran lit la règle du serveur, il
ne la devine pas. Chaque clé lit la règle portée par la vue ; hors vue ⇒ False.
``serializers._CLES_DETAIL_SEULEMENT`` les retire des autres réponses."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .champs_detail import ComplementDetail


class DroitsDuDetailMixin(serializers.Serializer):
    # ACHT1432 — CE compte peut-il remplir les cases de terrain de CE chantier
    # (``InstallationViewSet.peut_remplir_le_chantier``).
    peut_remplir = serializers.SerializerMethodField()
    # RF-4 — CE compte peut-il lire ``confirmation-date-pose/`` ? Règle même de
    # la route (``ChantierFicheMixin.peut_lire_la_confirmation``).
    peut_lire_confirmation = serializers.SerializerMethodField()

    # Numéros de série relevés et attendus ; ``None`` = compte sans ce droit.
    series_chantier = ComplementDetail()

    # Une valeur par écriture de la fiche : faux ⇔ la route refuse (403 ou 404).
    ecritures = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField(child=serializers.BooleanField()))
    def get_ecritures(self, obj):
        from .ecritures_ouvertes import ecritures_du_chantier
        request = self.context.get('request')
        return ecritures_du_chantier(obj, request.user) if request is not None else {}

    @extend_schema_field(serializers.BooleanField())
    def get_peut_remplir(self, obj):
        regle = getattr(self.context.get('view'), 'peut_remplir_le_chantier', None)
        return bool(regle(obj)) if regle is not None else False

    @extend_schema_field(serializers.BooleanField())
    def get_peut_lire_confirmation(self, obj):
        regle = getattr(self.context.get('view'), 'peut_lire_la_confirmation', None)
        return bool(regle()) if regle is not None else False

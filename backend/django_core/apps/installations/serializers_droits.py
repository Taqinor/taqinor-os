"""Droits servis au DÉTAIL d'un chantier : l'écran lit la règle du serveur, il
ne la devine pas. Chaque clé lit la règle portée par la vue ; hors vue ⇒ False.
``serializers._CLES_DETAIL_SEULEMENT`` les retire des autres réponses."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


class DroitsDuDetailMixin(serializers.Serializer):
    # ACHT1432 — CE compte peut-il remplir les cases de terrain de CE chantier
    # (``InstallationViewSet.peut_remplir_le_chantier``).
    peut_remplir = serializers.SerializerMethodField()
    # RF-4 — CE compte peut-il lire ``confirmation-date-pose/`` ? Règle même de
    # la route (``ChantierFicheMixin.peut_lire_la_confirmation``).
    peut_lire_confirmation = serializers.SerializerMethodField()

    # P410-04 / P411-02 — CE compte peut-il lever, ajouter une réserve ? Les
    # gardes mêmes des routes (``permissions.la_route_accepte``), comme la réception.
    peut_lever_reserve = serializers.SerializerMethodField()
    peut_ajouter_reserve = serializers.SerializerMethodField()

    def _route_acceptee(self, action):
        from .permissions import la_route_accepte
        vue = self.context.get('view')
        # Clés du détail du chantier seulement : une autre vue ne porte pas ces routes.
        return hasattr(vue, action) and la_route_accepte(vue, action, vue.request.user)

    @extend_schema_field(serializers.BooleanField())
    def get_peut_lever_reserve(self, obj):
        return self._route_acceptee('lever_reserve')

    @extend_schema_field(serializers.BooleanField())
    def get_peut_ajouter_reserve(self, obj):
        return self._route_acceptee('reserves')

    @extend_schema_field(serializers.BooleanField())
    def get_peut_remplir(self, obj):
        regle = getattr(self.context.get('view'), 'peut_remplir_le_chantier', None)
        return bool(regle(obj)) if regle is not None else False

    @extend_schema_field(serializers.BooleanField())
    def get_peut_lire_confirmation(self, obj):
        regle = getattr(self.context.get('view'), 'peut_lire_la_confirmation', None)
        return bool(regle()) if regle is not None else False

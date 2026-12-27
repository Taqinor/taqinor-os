"""Droits servis au DÉTAIL d'un chantier : l'écran lit la règle du serveur, il
ne la devine pas. Chaque clé lit la règle portée par la vue ; hors vue ⇒ False
(liste vide pour ``etapes_offertes``).
``serializers._CLES_DETAIL_SEULEMENT`` les retire des autres réponses."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.permissions import garder_le_non_lu

from .champs_detail import ComplementDetail
from .portee_demandes_achat import CLES_DU_BUREAU, lit_toutes_les_demandes


class EtapeOfferteSerializer(serializers.Serializer):
    statut = serializers.CharField()
    passe_outre = serializers.BooleanField()
    motif_reouverture = serializers.BooleanField()


class NumeroDuJournalMixin(serializers.Serializer):
    """Le numéro du client recopié au journal, masqué comme sur la fiche."""

    def to_representation(self, instance):
        from .activity import CITE_TELEPHONE, corps_lu
        data = super().to_representation(instance)
        if instance.field == CITE_TELEPHONE:
            data['body'] = corps_lu(instance, getattr(self.context.get('request'), 'user', None))
        return data


class SansSecretsDAchatMixin(serializers.Serializer):
    """Demande d'achat et ses lignes : ni fournisseur suggéré ni prix pour qui
    n'achète pas et ne gère pas le magasin."""

    def _au_bureau(self):
        user = getattr(self.context.get('request'), 'user', None)
        return user is None or lit_toutes_les_demandes(user)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not self._au_bureau():
            for cle in CLES_DU_BUREAU:
                data.pop(cle, None)
        return data

    def update(self, instance, validated_data):
        if not self._au_bureau():
            garder_le_non_lu(validated_data, CLES_DU_BUREAU[:2])
        return super().update(instance, validated_data)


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

    # Numéros de série relevés et attendus ; ``None`` = compte sans ce droit.
    series_chantier = ComplementDetail()
    # D-CHL5-87 — ``{type: phrase}`` : attestations au nom de l'ancien client.
    attestations_a_reemettre = ComplementDetail()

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

    @extend_schema_field(EtapeOfferteSerializer(many=True))
    def get_etapes_offertes(self, obj):
        vue = self.context.get('view')
        regle = getattr(vue, 'peut_modifier_le_chantier', None)
        if regle is None or not regle(obj):
            return []
        from .etapes_offertes import etapes_offertes
        return etapes_offertes(obj, vue.request.user)

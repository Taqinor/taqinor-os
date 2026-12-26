"""Les quantités d'un article dans la fiche et la liste produits.

Les champs sont déclarés ici et mêlés à ``ProduitSerializer`` ; chaque nombre
vient de ``quantites.py``, lu une fois par sérialisation (pas de N+1). Des
quantités seulement : aucun prix.
"""
from drf_spectacular.utils import extend_schema_field, inline_serializer
from rest_framework import serializers

from .profil_article import ChampsProfilArticle
from .quantites import ETATS, Quantites, cible_a_proposer, etat_stock, lecteur_en_lot

_SOURCES = inline_serializer('StockSourceEnCommande', many=True, fields={
    'bon_commande_id': serializers.IntegerField(),
    'reference': serializers.CharField(),
    'fournisseur_nom': serializers.CharField(allow_null=True),
    'quantite_restante': serializers.IntegerField(),
    'date_livraison_prevue': serializers.DateField(allow_null=True),
    'date_confirmee_fournisseur': serializers.DateField(allow_null=True),
})


class ChampsQuantitesProduit(ChampsProfilArticle):
    quantite_en_route = serializers.SerializerMethodField()
    quantite_en_brouillon = serializers.SerializerMethodField()
    quantite_mise_de_cote = serializers.SerializerMethodField()
    etat_stock = serializers.SerializerMethodField()

    def _societe(self):
        request = self.context.get('request')
        return getattr(getattr(request, 'user', None), 'company', None)

    def _memo(self, nom, lire):
        """Un agrégat société, lu une fois et gardé sur l'instance."""
        if not hasattr(self, nom):
            setattr(self, nom, lire(self._societe()))
        return getattr(self, nom)

    def _mots(self, obj):
        lire = self._memo('_lecteur', lambda c: lecteur_en_lot(c) if c else None)
        return lire(obj) if lire else Quantites(obj.quantite_stock, 0, 0)

    def _sources_map(self):
        from .selectors import bcf_sources_en_commande_map
        return self._memo('_sources', lambda c: bcf_sources_en_commande_map(c) if c else {})

    def _profils_index(self):
        """ASTK207 — profils saisonniers actifs indexés une fois."""
        from .services import profils_saisonniers_index
        return self._memo('_profils', lambda c: profils_saisonniers_index(c) if c else ({}, {}))

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_reservee(self, obj):
        return self._mots(obj).promis

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_disponible(self, obj):
        return self._mots(obj).disponible

    @extend_schema_field(serializers.BooleanField())
    def get_is_low_stock_disponible(self, obj):
        # N14 — alerte sur le DISPONIBLE (promis et mis de côté retirés).
        if not obj.seuil_alerte or obj.seuil_alerte <= 0:
            return False
        mots = self._mots(obj)
        return not mots.sans_seuil and mots.disponible <= obj.seuil_alerte

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_en_commande(self, obj):
        return self._mots(obj).en_route

    @extend_schema_field(_SOURCES)
    def get_bcf_sources_en_commande(self, obj):
        return self._sources_map().get(obj.id, [])

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_en_route(self, obj):
        return self._mots(obj).en_route

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_en_brouillon(self, obj):
        return self._mots(obj).en_brouillon

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_mise_de_cote(self, obj):
        return self._mots(obj).mis_de_cote

    def _seuil_et_cible(self, obj):
        from .services import seuil_effectif_produit
        societe = self._societe()
        if societe is None:
            return obj.seuil_alerte, None
        return seuil_effectif_produit(societe, obj, index=self._profils_index())

    @extend_schema_field(serializers.ChoiceField(choices=ETATS, allow_null=True))
    def get_etat_stock(self, obj):
        return etat_stock(self._mots(obj), self._seuil_et_cible(obj)[0])

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_quantite_suggeree(self, obj):
        # ASTK207 — la fonction partagée ; agrégats déjà en mémoire.
        from .services import quantite_suggeree_nette
        societe = self._societe()
        if societe is None:
            return None
        mots = self._mots(obj)
        cible = cible_a_proposer(mots, *self._seuil_et_cible(obj))
        if cible is None:
            return 0
        return quantite_suggeree_nette(
            societe, obj, disponible=mots.disponible,
            en_commande=mots.deja_commande, cible=cible)

"""Sérialiseurs du comptage tournant : la feuille et ses lignes (FG324, ASTK281).

``quantite_theorique`` et ``ecart`` sont servis ``null`` tant que la ligne n'est
pas comptée : on compte sans connaître l'attendu."""
from django.db.models import Model
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import (
    BooleenStrict, ChaineUneLigne, ChampsStrictsSansDecimalMixin, IdInconnu404Mixin, TexteLie,
)
from core.mixins import SameCompanyFKSerializerMixin

from apps.stock.profil_article import noms_courts

from .models import ComptageLigne, SessionComptage
from .nom_client import NomPersonneLu
from .selectors_rangement import rangements_du_depot


def _lignes_servies(racine):
    """Toutes les lignes de la réponse en cours (feuilles préchargées)."""
    objets = [racine] if isinstance(racine, Model) else list(racine or ())
    for objet in objets:
        if isinstance(objet, ComptageLigne):
            yield objet
        elif isinstance(objet, SessionComptage):
            yield from objet.lignes.all()


def _nom_court(serialiseur, ligne):
    """Lu en une fois pour toutes les lignes servies, pas ligne par ligne."""
    noms = serialiseur.context.setdefault('noms_courts', {})
    if ligne.produit_id not in noms:
        ids = {li.produit_id for li in _lignes_servies(serialiseur.root.instance)}
        ids.add(ligne.produit_id)
        noms.update(noms_courts(ligne.session.company_id, ids - {None}))
    return noms.get(ligne.produit_id) or ligne.designation


def _rangement(serialiseur, ligne):
    """Le casier du dépôt : rien sur la feuille d'un autre lieu."""
    lieu = ligne.session.emplacement
    if ligne.produit_id is None or (lieu is not None and not lieu.is_principal):
        return None
    societe = ligne.session.company_id
    cache = serialiseur.context.setdefault('rangements', {})
    if societe not in cache:
        cache[societe] = rangements_du_depot(societe)
    return cache[societe].get(ligne.produit_id)


class ComptageLigneSerializer(SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """FG324 - ligne de comptage (SKU + theorique snapshot + comptee + ecart)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('produit',)
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    quantite_theorique = serializers.IntegerField(read_only=True, allow_null=True)
    ecart = serializers.IntegerField(read_only=True, allow_null=True)  # ENF11 : null tant que non comptée
    compte_par = NomPersonneLu()
    sku = TexteLie(source='produit.sku', read_only=True, default=None, allow_null=True)
    unite = TexteLie(source='produit.unite_stock', read_only=True, default=None, allow_null=True)
    nom_court = serializers.SerializerMethodField()
    rangement = serializers.SerializerMethodField()
    # Ce que l'écran avait lu : un comptage n'en écrase jamais un autre en silence.
    compte_le_lu = serializers.DateTimeField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = ComptageLigne
        fields = [
            'id', 'session', 'produit', 'produit_nom', 'designation',
            'quantite_theorique', 'quantite_comptee', 'compte', 'ecart',
            'compte_par', 'compte_le', 'compte_le_lu', 'raison', 'raison_note',
            'applique_le', 'sku', 'nom_court', 'rangement', 'unite',
        ]
        read_only_fields = ['session', 'compte_par', 'compte_le', 'applique_le']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_nom_court(self, obj):
        return _nom_court(self, obj)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_rangement(self, obj):
        return _rangement(self, obj)

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        if instance.session.statut != SessionComptage.Statut.TERMINE:  # close : la case dite telle quelle
            donnees['compte'] = instance.est_comptee
        if instance.quantite_comptee is None:
            donnees['quantite_theorique'] = None
        return donnees


class SessionComptageSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                                serializers.ModelSerializer):
    """FG324 - session de comptage tournant. Reference/societe/`created_by`
    poses COTE SERVEUR ; le statut avance via `demarrer`/`terminer` ; les
    lignes sont generees serveur (action `generer-lignes`)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('emplacement',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    classe_abc_display = serializers.CharField(
        source='get_classe_abc_display', read_only=True, default=None, allow_null=True)
    emplacement_nom = TexteLie(
        source='emplacement.nom', read_only=True, default=None, allow_null=True)
    lignes = ComptageLigneSerializer(many=True, read_only=True)
    # Ouvrir une feuille prête à compter (création seule).
    avec_les_articles = BooleenStrict(write_only=True, required=False)
    allee = ChaineUneLigne(required=False, allow_blank=True, max_length=20)
    # Calculés sur les lignes préchargées : aucune requête par ligne.
    comptes = serializers.SerializerMethodField()
    total = serializers.SerializerMethodField()
    ecarts = serializers.SerializerMethodField()

    class Meta:
        model = SessionComptage
        fields = [
            'id', 'reference', 'intitule', 'emplacement', 'emplacement_nom',
            'classe_abc', 'classe_abc_display', 'statut', 'statut_display',
            'date_planifiee', 'note', 'comptes', 'total', 'ecarts', 'lignes',
            'created_by', 'date_creation', 'date_modification',
            'avec_les_articles', 'allee',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]

    @extend_schema_field(OpenApiTypes.INT)
    def get_comptes(self, obj):
        return sum(1 for ligne in obj.lignes.all() if ligne.est_comptee)

    @extend_schema_field(OpenApiTypes.INT)
    def get_total(self, obj):
        return len(obj.lignes.all())

    @extend_schema_field(OpenApiTypes.INT)
    def get_ecarts(self, obj):
        return sum(1 for ligne in obj.lignes.all() if ligne.est_comptee and ligne.ecart)

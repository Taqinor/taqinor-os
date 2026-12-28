"""Gestes de stock du terrain (L5 Stock, contrat D8 à D13).

« Charger » et « Rendre » DÉPLACENT du matériel entre le dépôt et une
camionnette : le total de la société ne change pas, chaque ligne s'écrit par
un ``TransfertStock`` (jamais un mouvement). Un geste ne se modifie ni ne
s'efface : on l'annule par le geste inverse, lié.

Tables à part, sans champ ajouté aux tables existantes : une société qui n'a
fait aucun geste garde exactement son comportement d'avant.
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel


class GesteStock(TenantModel):
    """Un geste groupé : plusieurs articles, un départ, une arrivée."""

    class Type(models.TextChoices):
        CHARGEMENT = 'chargement', 'Chargement'
        RETOUR = 'retour', 'Retour'
        ANNULATION = 'annulation', 'Annulation'

    type = models.CharField(max_length=20, choices=Type.choices)
    reference = models.CharField(max_length=50)
    source = models.ForeignKey(
        'stock.EmplacementStock', on_delete=models.PROTECT, related_name='gestes_partants')
    destination = models.ForeignKey(
        'stock.EmplacementStock', on_delete=models.PROTECT, related_name='gestes_arrivants')
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='gestes_stock')
    intervention = models.ForeignKey(
        'installations.Intervention', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='gestes_stock')
    remis_a = models.CharField(max_length=150, blank=True, default='')
    note = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='gestes_stock')
    # Le geste que celui-ci annule ; l'inverse se lit par ``annule_par``.
    annulation_de = models.OneToOneField(
        'self', on_delete=models.PROTECT, null=True, blank=True, related_name='annule_par')

    class Meta:
        verbose_name = 'Geste de stock'
        verbose_name_plural = 'Gestes de stock'
        ordering = ['-created_at', '-id']
        constraints = [models.UniqueConstraint(
            fields=['company', 'reference'], name='stock_geste_reference_uniq')]
        indexes = [models.Index(fields=['company', 'installation'], name='idx_geste_co_chantier')]

    def __str__(self):
        return f'{self.reference} ({self.type})'


class LigneGeste(models.Model):
    """Un article d'un geste, avec les soldes lus juste après."""

    class Etat(models.TextChoices):
        BON = 'bon', 'Bon'
        ABIME = 'abime', 'Abîmé'

    geste = models.ForeignKey(
        # on_delete: ligne du geste — n'existe pas sans lui
        GesteStock, on_delete=models.CASCADE, related_name='lignes')
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT, related_name='lignes_geste')
    quantite = models.PositiveIntegerField()
    etat = models.CharField(max_length=10, choices=Etat.choices, default=Etat.BON)
    note = models.CharField(max_length=255, blank=True, default='')
    numeros_serie = models.JSONField(default=list, blank=True)
    # {numéro: chantier} promis avant ce chargement, pour que son annulation le rende.
    promis_avant = models.JSONField(default=dict, blank=True)
    transfert = models.OneToOneField(
        'stock.TransfertStock', on_delete=models.PROTECT, null=True, blank=True, related_name='ligne_geste')
    reste_source = models.IntegerField(default=0)
    reste_destination = models.IntegerField(default=0)
    en_tout = models.IntegerField(default=0)

    class Meta:
        verbose_name = 'Ligne de geste de stock'
        verbose_name_plural = 'Lignes de geste de stock'
        ordering = ['geste_id', 'id']

    def __str__(self):
        return f'{self.geste_id} : {self.quantite} × {self.produit_id}'


class EchangeNumero(TenantModel):
    """« Prendre celui-ci » : le numéro que le chantier a pris à la place d'un
    autre. Une ligne par échange, écrite avec lui ; jamais modifiée ni effacée."""

    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT, related_name='echanges_numero')
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='echanges_numero')
    numero_pris = models.CharField(max_length=120)
    numero_rendu = models.CharField(max_length=120)
    par = models.ForeignKey(
        # on_delete: la trace reste si le compte disparaît
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+')

    class Meta:
        verbose_name = 'Échange de numéro'
        verbose_name_plural = 'Échanges de numéro'
        ordering = ['created_at', 'id']

    def __str__(self):
        return f'{self.numero_pris} à la place de {self.numero_rendu}'


class ContexteMouvement(TenantModel):
    """Ce qu'un ``MouvementStock`` ne sait pas dire de lui-même : son chantier,
    son lieu, les soldes par lieu juste après, et le mouvement qu'il annule."""

    mouvement = models.OneToOneField(
        # on_delete: décrit CE mouvement — n'existe pas sans lui
        'stock.MouvementStock', on_delete=models.CASCADE, related_name='contexte')
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='mouvements_stock_contexte')
    emplacement = models.ForeignKey(
        'stock.EmplacementStock', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='mouvements_contexte')
    # [{"emplacement_id": 1, "nom": "Dépôt principal", "quantite": 5}, …]
    soldes = models.JSONField(default=list, blank=True)
    annulation_de = models.OneToOneField(
        'stock.MouvementStock', on_delete=models.PROTECT,
        null=True, blank=True, related_name='contexte_annulation')

    class Meta:
        verbose_name = 'Contexte de mouvement'
        verbose_name_plural = 'Contextes de mouvement'

    def __str__(self):
        return f'Contexte du mouvement {self.mouvement_id}'


class PointAVerifier(TenantModel):
    """Ce qui est passé quand même et qu'un responsable doit regarder (D10, D12)."""

    class Type(models.TextChoices):
        SORTIE_AU_DELA = 'sortie_au_dela', 'Sortie au-delà du disponible'
        CHARGEMENT_AU_DELA = 'chargement_au_dela', 'Chargement au-delà du disponible'
        RETOUR_AU_DELA = 'retour_au_dela', 'Retour au-delà de ce qui restait à rendre'
        RETOUR_A_CONTROLER = 'retour_a_controler', 'Retour à contrôler'
        TROP_RECU = 'trop_recu', 'Reçu en trop'

    type = models.CharField(max_length=30, choices=Type.choices)
    message = models.CharField(max_length=300)
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT, related_name='points_a_verifier')
    quantite = models.IntegerField(default=0)
    emplacement = models.ForeignKey(
        'stock.EmplacementStock', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='points_a_verifier')
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='points_a_verifier_stock')
    ligne_geste = models.ForeignKey(
        LigneGeste, on_delete=models.SET_NULL, null=True, blank=True, related_name='points')
    mouvement = models.ForeignKey(
        'stock.MouvementStock', on_delete=models.SET_NULL, null=True, blank=True, related_name='points')
    reception = models.ForeignKey(
        'achats.ReceptionFournisseur', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='points_a_verifier')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='points_a_verifier_crees')
    regle_le = models.DateTimeField(null=True, blank=True)
    regle_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='points_a_verifier_regles')
    decision = models.CharField(max_length=20, blank=True, default='')
    note_reglement = models.CharField(max_length=300, blank=True, default='')

    class Meta:
        verbose_name = 'Point à vérifier'
        verbose_name_plural = 'Points à vérifier'
        ordering = [models.F('regle_le').desc(nulls_first=True), '-created_at', '-id']
        indexes = [models.Index(fields=['company', 'regle_le'], name='idx_point_co_regle')]

    def __str__(self):
        return self.message


class ProfilLieu(TenantModel):
    """Ce qu'un lieu est (camionnette ou non) et l'équipe qui la conduit.

    Absent : un lieu secondaire dont le nom commence par « Camionnette » en est
    une (``apps.stock.lieux.est_camionnette``)."""

    emplacement = models.OneToOneField(
        # on_delete: décrit CE lieu — n'existe pas sans lui
        'stock.EmplacementStock', on_delete=models.CASCADE, related_name='profil')
    est_camionnette = models.BooleanField(default=False)
    equipe = models.ForeignKey(
        'installations.Equipe', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='camionnettes_stock')

    class Meta:
        verbose_name = 'Profil de lieu'
        verbose_name_plural = 'Profils de lieu'

    def __str__(self):
        return f'Profil du lieu {self.emplacement_id}'


class PreparationChargement(TenantModel):
    """« Prêt » : l'article d'un chantier posé à part au dépôt avant de partir.
    Une marque, jamais un mouvement ; effacée par le chargement."""

    installation = models.ForeignKey(
        # on_delete: prépare CE chantier — n'existe pas sans lui
        'installations.Installation', on_delete=models.CASCADE, related_name='preparations_chargement')
    produit = models.ForeignKey(
        # on_delete: marque sans valeur propre, l'article supprimé n'est plus à préparer
        'stock.Produit', on_delete=models.CASCADE, related_name='preparations_chargement')
    par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='preparations_chargement')

    class Meta:
        verbose_name = 'Préparation de chargement'
        verbose_name_plural = 'Préparations de chargement'
        ordering = ['created_at', 'id']
        constraints = [models.UniqueConstraint(
            fields=['company', 'installation', 'produit'], name='stock_preparation_chargement_uniq')]

    def __str__(self):
        return f'{self.produit_id} prêt pour {self.installation_id}'


class PropositionEcartee(TenantModel):
    """« Pas cette fois » : la proposition de commande d'un article, tue
    jusqu'à la prochaine baisse (``propositions.py``)."""

    produit = models.OneToOneField(
        # on_delete: ne décrit que CET article — n'existe pas sans lui
        'stock.Produit', on_delete=models.CASCADE, related_name='proposition_ecartee')
    disponible = models.IntegerField()
    quantite = models.PositiveIntegerField()
    ecartee_le = models.DateTimeField()
    ecartee_par = models.ForeignKey(
        # on_delete: l'écart reste si le compte disparaît
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+')

    class Meta:
        verbose_name = 'Proposition écartée'
        verbose_name_plural = 'Propositions écartées'

    def __str__(self):
        return f'Proposition écartée : {self.produit_id}'


class ProfilArticle(TenantModel):
    """Ce que les écrans du stock ajoutent à une fiche : son nom court. Vide :
    le nom complet est servi."""

    produit = models.OneToOneField(
        # on_delete: décrit CET article — n'existe pas sans lui
        'stock.Produit', on_delete=models.CASCADE, related_name='profil_stock')
    nom_court = models.CharField(max_length=60, blank=True, default='')
    # « Ne plus prévenir » : choix écrit, distinct d'un seuil jamais réglé.
    sans_seuil = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Profil d'article"
        verbose_name_plural = "Profils d'article"

    def __str__(self):
        return self.nom_court or f'Profil de {self.produit_id}'


class EtapeDemarrage(TenantModel):
    """Où en est une étape du démarrage guidé : qui l'a commencée, qui l'a finie, quand."""

    class Cle(models.TextChoices):
        ARTICLES = 'articles', 'Vos articles'
        LIEUX = 'lieux', 'Vos lieux'
        COMPTAGE = 'comptage', 'Premier comptage'
        SEUILS = 'seuils', 'Seuils'

    cle = models.CharField(max_length=10, choices=Cle.choices)
    # Dernier fichier d'articles lu (étape « Vos articles » seulement).
    fichier = models.CharField(max_length=255, blank=True, default='')
    lus = models.PositiveIntegerField(null=True, blank=True)
    commence_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    commence_le = models.DateTimeField(null=True, blank=True)
    termine_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    termine_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Étape du démarrage'
        verbose_name_plural = 'Étapes du démarrage'
        constraints = [models.UniqueConstraint(
            fields=['company', 'cle'], name='stock_etape_demarrage_uniq')]

    def __str__(self):
        return self.get_cle_display()


class ImportDemarrage(TenantModel):
    """Un import d'articles fait depuis le démarrage guidé, annulable en entier."""

    job = models.ForeignKey(
        # on_delete: le journal de l'application d'import peut être purgé, l'import reste annulable
        'dataimport.ImportJob', on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    fichier = models.CharField(max_length=255, blank=True, default='')
    ecrits = models.PositiveIntegerField(default=0)
    a_corriger = models.PositiveIntegerField(default=0)
    par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    annule_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    annule_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Import d'articles"
        verbose_name_plural = "Imports d'articles"
        ordering = ['-id']

    def __str__(self):
        return f'{self.fichier} ({self.ecrits})'


class ArticleImporte(TenantModel):
    """Un article écrit par un import, avec son mouvement d'entrée."""

    lot = models.ForeignKey(
        # on_delete: détail de l'import — n'existe pas sans lui
        ImportDemarrage, on_delete=models.CASCADE, related_name='articles')
    produit = models.ForeignKey(
        # on_delete: simple trace — elle ne retient pas l'article et ne compte pas comme un usage
        'stock.Produit', on_delete=models.DO_NOTHING, db_constraint=False, related_name='+')
    mouvement = models.ForeignKey(
        # on_delete: un mouvement ne s'efface pas ; vide si la ligne n'avait pas de quantité
        'stock.MouvementStock', on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    # La version de l'article archivé par l'annulation : tant qu'elle n'a pas bougé, un import le reprend.
    version_archivee = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        verbose_name = 'Article importé'
        verbose_name_plural = 'Articles importés'
        constraints = [models.UniqueConstraint(
            fields=['lot', 'produit'], name='stock_article_importe_uniq')]

    def __str__(self):
        return f'{self.produit_id} (import {self.lot_id})'

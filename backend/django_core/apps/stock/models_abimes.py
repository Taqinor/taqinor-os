"""ASTK291 — articles abîmés à la réception (seul le bon état entre en stock).

Tables à part, rattachées par références en chaîne aux réceptions et aux lignes
de commande d'achat (aucun champ posé sur celles-ci).
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel


class AbimeReception(TenantModel):
    """Quantité arrivée abîmée sur une ligne de réception, jamais en stock."""

    class Suite(models.TextChoices):
        REFUSE = 'refuse', 'Refusé au livreur'
        GARDE = 'garde', 'Gardé à part'

    class Attente(models.TextChoices):
        REMPLACEMENT = 'remplacement', 'Remplacement'
        AVOIR = 'avoir', 'Avoir'
        REMBOURSEMENT = 'remboursement', 'Remboursement'
        A_DECIDER = 'a_decider', 'À décider'

    # Attentes pour lesquelles la quantité n'est plus attendue du fournisseur.
    SANS_NOUVELLE_LIVRAISON = (Attente.AVOIR, Attente.REMBOURSEMENT)

    ligne_reception = models.ForeignKey(
        'achats.LigneReceptionFournisseur',
        on_delete=models.CASCADE,  # on_delete: détail propre à la ligne reçue
        related_name='abimes', verbose_name='Ligne de réception')
    quantite = models.PositiveIntegerField(verbose_name='Quantité abîmée')
    suite = models.CharField(
        max_length=10, choices=Suite.choices, verbose_name='Suite donnée')
    attente = models.CharField(
        max_length=15, choices=Attente.choices,
        verbose_name='Attente envers le fournisseur')
    numeros_serie = models.JSONField(
        default=list, blank=True, verbose_name='Numéros de série')
    note = models.TextField(blank=True, default='', verbose_name='Note')
    regle_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Réclamation close le')
    regle_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        blank=True, related_name='+', verbose_name='Close par')
    note_reglement = models.TextField(
        blank=True, default='', verbose_name='Note de règlement')

    class Meta:
        verbose_name = 'Article abîmé à la réception'
        verbose_name_plural = 'Articles abîmés à la réception'
        ordering = ['id']

    @property
    def ouvert(self):
        return self.regle_le is None


class DetailReception(TenantModel):
    """Compléments d'une réception : numéro du bon de livraison, dernière saisie."""

    reception = models.OneToOneField(
        'achats.ReceptionFournisseur',
        on_delete=models.CASCADE,  # on_delete: complément de la réception
        related_name='detail', verbose_name='Réception')
    numero_bon = models.CharField(
        max_length=80, blank=True, default='',
        verbose_name='Numéro du bon de livraison')
    modifiee_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Modifiée le')
    # « par » : auteur de la dernière saisie ; « autres » : articles arrivés
    # sans être commandés ; « series_en_trop » : par ligne de réception, les
    # numéros de série comptés au-delà du reste dû.
    saisie = models.JSONField(
        default=dict, blank=True, verbose_name='Saisie complémentaire')

    class Meta:
        verbose_name = 'Détail de réception'
        verbose_name_plural = 'Détails de réception'


class ResteAbandonne(TenantModel):
    """Quantité d'une ligne de commande qui n'est plus attendue."""

    ligne_commande = models.ForeignKey(
        'achats.LigneBonCommandeFournisseur',
        on_delete=models.CASCADE,  # on_delete: propre à la ligne commandée
        related_name='restes_abandonnes', verbose_name='Ligne de commande')
    abime = models.OneToOneField(
        AbimeReception, null=True, blank=True,
        on_delete=models.CASCADE,  # on_delete: l'abandon naît de cet abîmé
        related_name='abandon', verbose_name='Article abîmé à l\'origine')
    quantite = models.PositiveIntegerField(
        verbose_name='Quantité plus attendue')
    par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        blank=True, related_name='+', verbose_name='Par')
    le = models.DateTimeField(auto_now_add=True, verbose_name='Le')
    motif = models.CharField(
        max_length=200, blank=True, default='', verbose_name='Motif')

    class Meta:
        verbose_name = 'Reste de commande abandonné'
        verbose_name_plural = 'Restes de commande abandonnés'

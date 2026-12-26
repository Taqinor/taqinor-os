"""ASTK292 — chaque tentative d'envoi d'une commande au fournisseur.

Table à part, rattachée à la commande d'achat par une référence en chaîne :
aucun champ posé sur elle.
"""
from django.conf import settings
from django.db import models
from django.utils import timezone

from core.models import TenantModel


class EnvoiCommande(TenantModel):
    """Un envoi ou une relance : écrit avant de partir, puis conclu."""

    class Genre(models.TextChoices):
        ENVOI = 'envoi', 'Envoi'
        RELANCE = 'relance', 'Relance'

    bon_commande = models.ForeignKey(
        'achats.BonCommandeFournisseur',
        on_delete=models.CASCADE,  # on_delete: histoire propre à la commande
        related_name='envois', verbose_name='Commande')
    genre = models.CharField(max_length=10, choices=Genre.choices, verbose_name='Genre')
    # Vide = la personne n'a pas dit par quel canal.
    canal = models.CharField(max_length=20, blank=True, default='', verbose_name='Canal')
    par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        blank=True, related_name='+', verbose_name='Par')
    tente_le = models.DateTimeField(default=timezone.now, verbose_name='Tenté le')
    # Vide = on ne sait pas si c'est parti.
    reussi = models.BooleanField(null=True, blank=True, verbose_name='Réussi')
    erreur = models.CharField(max_length=200, blank=True, default='', verbose_name='Erreur')
    # La clé de l'envoi et ce qui a été répondu : la même clé ne renvoie rien.
    cle = models.CharField(max_length=255, blank=True, default='', verbose_name='Clé')
    code_reponse = models.PositiveSmallIntegerField(null=True, blank=True)
    reponse = models.JSONField(null=True, blank=True)

    class Meta:
        verbose_name = 'Envoi de commande'
        verbose_name_plural = 'Envois de commande'
        ordering = ['tente_le', 'id']
        constraints = [models.UniqueConstraint(
            fields=['company', 'bon_commande', 'cle'], condition=~models.Q(cle=''),
            name='stock_envoi_commande_cle_uniq')]

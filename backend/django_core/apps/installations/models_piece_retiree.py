"""Pièce jointe d'un chantier retirée de sa fiche (règle « rien n'est supprimé »).

``PieceChantierRetiree`` — la marque du retrait. La pièce (``records.Attachment``)
et son fichier stocké restent en place ; la marque dit que la fiche ne la montre
plus, qui l'a retirée, quand, et à quoi elle était rattachée. C'est la marque qui
part à la corbeille commune (``apps.trash``, 30 jours) ; restaurer pose
``restauree_le`` et la marque reste, comme trace. Règles : ``pieces_retirees.py``.
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel


class PieceChantierRetiree(TenantModel):
    installation = models.ForeignKey(
        'installations.Installation',
        on_delete=models.CASCADE,  # on_delete: retrait d'une pièce de CE chantier — n'existe pas sans lui
        related_name='pieces_retirees')
    attachment = models.ForeignKey(
        'records.Attachment',
        on_delete=models.CASCADE,  # on_delete: marque posée SUR cette pièce — sans objet sans elle
        related_name='+')
    retiree_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    # Ce qui pointait la pièce et que le retrait a détaché, pour le lui rendre :
    # {'etape': id, 'references': {'installations.reserve.photo': [id, …]}}.
    liens = models.JSONField(default=dict, blank=True)
    # Vide = la pièce est retirée ; daté = elle a été rendue au chantier.
    restauree_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = 'Pièce retirée du chantier'
        verbose_name_plural = 'Pièces retirées du chantier'
        ordering = ['-created_at', '-id']
        constraints = [
            # Une seule marque en vigueur par pièce.
            models.UniqueConstraint(
                fields=['attachment'],
                condition=models.Q(restauree_le__isnull=True),
                name='uniq_piece_chantier_retiree'),
        ]

    def __str__(self):
        return f'Pièce {self.attachment_id} retirée du chantier {self.installation_id}'

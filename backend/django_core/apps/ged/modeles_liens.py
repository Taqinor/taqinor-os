"""Ce que la fiche attend et ce qu'un lien a reçu : champs communs des demandes."""
from django.contrib.contenttypes.models import ContentType
from django.db import models


class DemandeSurFiche(models.Model):
    """DT-50 — la fiche qui attend la pièce, son lien de dépôt, ses relances."""
    content_type = models.ForeignKey(
        ContentType,
        on_delete=models.CASCADE,  # on_delete: référence générique — suit son ContentType (retrait du modèle seul)
        null=True, blank=True, related_name='+')
    object_id = models.PositiveIntegerField(null=True, blank=True)
    depot = models.OneToOneField(
        'ged.DepotPublic', on_delete=models.SET_NULL, null=True, blank=True, related_name='demande')
    derniere_relance_le = models.DateTimeField(null=True, blank=True)
    nombre_relances = models.PositiveIntegerField(default=0)

    class Meta:
        abstract = True


class PartageDePlusieurs(models.Model):
    """DT-52 — les autres documents du même lien, après le premier."""
    autres_documents = models.ManyToManyField(
        'ged.Document', blank=True, related_name='partages_a_plusieurs')

    class Meta:
        abstract = True

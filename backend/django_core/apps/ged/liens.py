"""Liens ouverts à une personne sans compte : partages (GED20) et dépôts (XGED7)."""
from datetime import timedelta

from django.utils import timezone

# D-PP-12 (Reda, 01/01/2027) — un lien créé sans rien régler dure 30 jours ; la
# date se voit et se change sur chaque lien.
DUREE_LIEN_JOURS = 30


def fin_de_lien(expires_at=None):
    """Date de fin d'un lien neuf : celle demandée, sinon dans 30 jours."""
    return expires_at or timezone.now() + timedelta(days=DUREE_LIEN_JOURS)

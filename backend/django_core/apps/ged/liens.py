"""Liens ouverts à une personne sans compte : partages (GED20) et dépôts (XGED7)."""
import re
from datetime import timedelta

from django.utils import timezone

#: Séparateurs de chemin, signes de commande et de sens d'écriture.
_HORS_NOM = re.compile(r'[/\\\x00-\x1f\x7f\u200e\u200f\u202a-\u202e\u2066-\u2069]')

# D-PP-12 (Reda, 01/01/2027) — un lien créé sans rien régler dure 30 jours ; la
# date se voit et se change sur chaque lien.
DUREE_LIEN_JOURS = 30


def source_du_partage(pk):
    """DT-51 — ce que le journal d'accès note quand ce lien est ouvert."""
    return f'ged.partage:{pk}'


def fin_de_lien(expires_at=None):
    """Date de fin d'un lien neuf : celle demandée, sinon dans 30 jours."""
    return expires_at or timezone.now() + timedelta(days=DUREE_LIEN_JOURS)


def nom_libre(nom, pris):
    """Le nom d'une entrée de ZIP, numéroté si ``pris`` l'a déjà ; il y entre.
    Un nom ne désigne jamais un dossier de l'ordinateur qui ouvre l'archive, et
    aucun signe invisible n'y cache la vraie extension."""
    nom = _HORS_NOM.sub('-', str(nom)).strip(' .') or 'document'
    libre, i = nom, 1
    while libre in pris:
        racine, _, ext = nom.rpartition('.')
        libre = f'{racine or nom}-{i}.{ext}' if ext else f'{nom}-{i}'
        i += 1
    pris.add(libre)
    return libre

"""Sociétés d'essai : des sociétés réelles en base, jouées avec des leads fictifs.

Rien de ce qu'elles produisent ne doit atteindre un tiers réel (compte publicitaire Meta,
e-mails automatiques). Le réglage ``SOCIETES_ESSAI_SLUGS`` les désigne par leur slug.
"""
from django.conf import settings


def est_societe_essai(company) -> bool:
    """Vrai si ``company`` est une société d'essai (``None`` ou objet sans slug : faux)."""
    return getattr(company, 'slug', None) in settings.SOCIETES_ESSAI_SLUGS


def hors_societes_essai(queryset, champ_slug='company__slug'):
    """``queryset`` sans les lignes des sociétés d'essai (``champ_slug`` : chemin vers le slug)."""
    return queryset.exclude(**{f'{champ_slug}__in': settings.SOCIETES_ESSAI_SLUGS})

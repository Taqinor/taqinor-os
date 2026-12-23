"""Les dates d'enregistrement servies par le détail d'un calepinage.

L'en-tête de l'atelier affiche la plus récente des deux : dernière version et
dernière saisie électrique (ACAL2177, qui ne crée aucune version).
"""
from __future__ import annotations

from .. import selectors as cal_selectors
from ..services.resultat import CLE_SAISIE_LE


def compteur_versions(calepinage):
    """``{total, courante_id, derniere_le}`` — ``null`` quand il n'y a rien.

    Discipline du contrat : un calepinage SANS historique rend ``null``, pas
    ``0``. Publier un zéro ferait lire « aucune version enregistrée » là où
    rien n'a encore été mesuré.
    """
    derniere = cal_selectors.versions(calepinage).first()
    if derniere is None:
        return {'total': None, 'courante_id': None, 'derniere_le': None}
    moment = derniere.created_at
    return {
        'total': cal_selectors.versions(calepinage).count(),
        'courante_id': derniere.pk,
        'derniere_le': moment.isoformat() if moment is not None else None,
    }


def saisie_electrique_le(calepinage):
    """L'instant de la dernière saisie électrique, ou ``None``."""
    resultat = getattr(calepinage, 'resultat', None)
    return resultat.get(CLE_SAISIE_LE) if isinstance(resultat, dict) else None

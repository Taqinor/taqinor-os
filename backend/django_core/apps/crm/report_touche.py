"""L5S-027 (S-22) — reporter la prochaine touche depuis la fiche.

Un seul service pour ce que la fiche fait quand on y saisit une date de
rappel (modification de la fiche, journal d'appel) : déplacer la touche, et
en cas de panne le dire au journal du serveur puis le signaler à l'appelant.
La réponse HTTP reste l'affaire de l'appelant (``ReportToucheEchoue``).
"""
import logging

logger = logging.getLogger(__name__)


class ReportToucheRefuse(Exception):
    """Le report a échoué. L'appelant doit laisser cette erreur SORTIR de sa
    transaction : c'est ce qui annule ce qu'elle avait déjà écrit (ALEA30)."""


def reporter_depuis_la_fiche(lead, user, quand, *, annule='écriture annulée'):
    """Reporte la prochaine touche à faire de ``lead`` sur ``quand``.

    ``quand`` est un datetime ou une date. Rend la touche déplacée, ou
    ``None`` s'il n'y a aucune touche à faire. Toute panne est journalisée
    puis relevée en :class:`ReportToucheRefuse` (cause chaînée). ``annule``
    complète l'avertissement : ce que l'appelant abandonne.

    N'ouvre aucune transaction : l'appelant tient la sienne
    (``transaction.atomic``), autour de ses écritures et de cet appel.
    """
    from .cadence_plan import reporter_prochaine_touche

    try:
        return reporter_prochaine_touche(lead, user, quand)
    except Exception as exc:
        logger.warning(
            'ALEA30: report de touche échoué sur le lead #%s — %s',
            lead.pk, annule, exc_info=True)
        raise ReportToucheRefuse() from exc

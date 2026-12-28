"""Le PV de réception signé garde ses valeurs, avant toute écriture en
passe-outre. Module à part : les écrans (``views/commissioning.py``) et la
garde des photos (``photos_pv.py``) l'appellent, sans que l'une importe
l'autre."""
import logging

from core.conflit_etat import ConflitEtat

logger = logging.getLogger(__name__)


def garder_le_pv_signe(installation, message, cle='verrouillee'):
    """Le PV signé doit GARDER les valeurs signées (la vérité d'un document ne
    se passe jamais outre) : avant toute écriture en passe-outre, il est figé
    dans les documents (``figer_documents_signes``, idempotent — déjà fait à la
    signature, sauf panne du stockage ce jour-là) puis on VÉRIFIE qu'il l'est
    (``pv_signe_est_fige`` : le dépôt avale ses pannes). Pas figé : refus pour
    tous, rien n'est écrit (l'appelant est dans une transaction, la ligne de
    journal part avec elle)."""
    try:
        from apps.documents import builders
        builders.figer_documents_signes(installation)
        fige = builders.pv_signe_est_fige(installation)
    except Exception:  # noqa: BLE001 — stockage indisponible : refus, jamais un PV réécrit (D-ENF22-BLE001)
        logger.warning('passe-outre recette : gel du PV signé impossible (chantier %s)',
                       installation.pk, exc_info=True)
        fige = False
    if not fige:
        raise ConflitEtat({cle: (
            f"{message} Passe-outre impossible pour l'instant : le PV signé n'a "
            "pas pu être figé dans les documents (stockage indisponible). "
            'Réessayez dans un instant.')})

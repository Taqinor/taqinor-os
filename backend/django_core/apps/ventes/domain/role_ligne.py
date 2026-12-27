"""Le rôle d'une ligne de devis pour un lecteur qui raisonne en RÔLES : le rôle rangé, sinon le nom.

À part de ``classe_ligne`` : ce module lit le catalogue (``classer_produit``), que ``apps.ventes.models`` ne doit
jamais atteindre (contrat ``.importlinter`` des cinq modèles métier).
"""
import logging

from core.product_roles import est_prestation

from .catalogue import _is_battery, _is_hybrid_inverter, _is_reseau_inverter, classer_produit
from .classe_ligne import PANNEAU, comme_envoye, role_stocke

logger = logging.getLogger(__name__)


def role_du_texte(texte, ligne=None, *, devis=None, classer=classer_produit):
    """``classer_produit`` sur ``texte``, avec la coupure du lot 90 (C8) : un devis parti avant la règle des
    prestations garde le rôle qu'il lisait. ``classer`` : un classifieur de même signature."""
    role = classer(texte or '')
    if not est_prestation(texte):
        return role
    hier = classer(texte, prestation_exclue=False)
    return hier if hier != role and comme_envoye(ligne, devis) else role


def role_de_ligne(ligne, texte, *, devis=None, classer=classer_produit):
    """Le rôle RANGÉ sur ``ligne``, sinon celui de ``texte`` (:func:`role_du_texte`)."""
    return role_stocke(ligne, devis) or role_du_texte(texte, ligne, devis=devis, classer=classer)


def role_du_libelle(designation, prestation_exclue=True):
    """Le rôle d'un libellé seul : ``classer_produit``, puis les détecteurs de repli pour ce qu'il laisse tomber ;
    un travail sur des panneaux n'est pas la batterie ni l'onduleur que son nom cite. Ne lève jamais."""
    try:
        role = classer_produit(designation, prestation_exclue)
        if role or classer_produit(designation, prestation_exclue=False) == PANNEAU:
            return role
        return next((repli for repli, detecteur in (
            ('onduleur_hybride', _is_hybrid_inverter), ('onduleur_reseau', _is_reseau_inverter),
            ('batterie', _is_battery)) if detecteur(designation)), None)
    except Exception:  # noqa: BLE001 — un libellé exotique n'est pas une panne (D-ENF22-BLE001)
        logger.warning('role_du_libelle : erreur ignorée (mode dégradé)', exc_info=True)
        return None

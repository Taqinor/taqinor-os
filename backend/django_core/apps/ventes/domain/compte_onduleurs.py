"""Le rôle sous lequel une ligne de devis se COMPTE parmi les onduleurs (schéma,
annexe, page du client).

À part de ``classe_ligne`` : ce module-là est atteint par les modèles ventes (via
``utils.options``), et la règle lit ici le catalogue par ``stock.selectors``
(contrat d'import « models découplés », ``lint-imports``).
"""
from __future__ import annotations

import logging

from django.db.models import Model, prefetch_related_objects

from apps.ventes.domain import classe_ligne

# Le journal d'``electrical_service``, d'où vient la lecture des lignes.
logger = logging.getLogger('apps.ventes.electrical_service')


def lignes_du_devis(devis):
    """Les lignes du devis ; ``[]`` quand il n'est pas persisté. Produit et fiche de
    chaque ligne sont lus en lot : le compte des onduleurs les interroge tous."""
    try:
        lignes = list(devis.lignes.all())
    except Exception:      # pragma: no cover - devis non persisté
        logger.warning("electrical_service._lignes_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
        return []
    if all(isinstance(ligne, Model) for ligne in lignes):   # jamais sur une doublure
        prefetch_related_objects(lignes, 'produit__fiche_technique')
    return lignes


def role_au_compte(ligne):
    """Le rôle sous lequel ``ligne`` se COMPTE parmi les onduleurs : « tableau » quand
    son produit est un organe de protection, déclaré ou lu sur sa fiche — la règle du
    moteur (``stock.selectors.role_ci_pour``). Un devis C&I écrit avant a rangé son
    disjoncteur « sortie Onduleur … » en onduleur. Une fiche qui publie une puissance
    AC reste un onduleur, même mal déclarée. Sinon le rôle rangé, et rien ne change
    pour un devis accepté ou signé (``onduleurs_par_fiche_ouvert``)."""
    from apps.stock.selectors import role_ci_pour, specs_for_produit
    from apps.ventes.domain.regles_calcul import onduleurs_par_fiche_ouvert
    from apps.ventes.moteur_ci.composition import ROLES_TABLEAU_CI

    produit = getattr(ligne, 'produit', None)
    if (produit is not None and role_ci_pour(produit)[0] in ROLES_TABLEAU_CI
            and not (specs_for_produit(produit).get('ac_kw') or 0) > 0):
        if onduleurs_par_fiche_ouvert(classe_ligne.devis_connu(ligne) or getattr(ligne, 'devis', None)):
            return 'tableau'
    return getattr(ligne, 'role_devis', None)

"""D-ACAL-169 (rejeu 2) — POURQUOI un pan neuf ne part pas du panneau par défaut de la société.

Le calepinage pose d'office le module de la conception du lead (le devis du lead le chiffre) ; quand ce n'est pas le
panneau qui porte la pastille « Par défaut », la liste des panneaux le dit en une ligne. La raison est CELLE que le
devis automatique donne au même lead (``CompositionLignes.panneau_prefere_refuse`` : la composition, à la phase du
lead, refuse le couple panneau / onduleur), ou le motif du refus du panneau par défaut par la composition. Aucun
chiffre n'est inventé : les puissances sont celles des produits, la raison celle du moteur.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

__all__ = ['motif_depart_hors_panneau_par_defaut', 'RAISON_CONCEPTION']

#: Quand la composition retient le panneau par défaut mais que la conception du lead a été calculée avec un autre.
RAISON_CONCEPTION = 'la conception de ce lead est calculée avec ce module'


def _watt(valeur):
    valeur = float(valeur)
    return str(int(valeur)) if valeur.is_integer() else str(valeur).replace('.', ',')


def _phase_du_lead(company, lead_id):
    from apps.crm.selectors import get_company_lead
    from apps.ventes.domain.taille import phase_et_isolement_du_lead

    lead = get_company_lead(company, lead_id) if lead_id else None
    return phase_et_isolement_du_lead(lead)[0]


def motif_depart_hors_panneau_par_defaut(company, lead_id, watt_depart):
    """La phrase « Module de la conception du lead : N W. Le panneau par défaut (M W) n'est pas retenu : … »,
    ou ``None`` (aucun panneau par défaut désigné, puissance du départ inconnue). Jamais une panne."""
    from apps.ventes.domain.etape_composer import (
        contexte_sonde_neuf, refus_du_panneau_par_defaut, reglages_de_composition)
    from apps.ventes.domain.panneau_defaut import panneau_auto_composition

    if company is None or not watt_depart:
        return None
    tete = 'Module de la conception du lead : %s W. ' % _watt(watt_depart)
    reglages = reglages_de_composition(company)
    auto = panneau_auto_composition(company, reglages=reglages)
    if not auto.designe:
        return tete + auto.motif if auto.motif else None
    try:
        raison = refus_du_panneau_par_defaut(contexte_sonde_neuf(
            panneau=auto, company=company, reglages=reglages, phase=_phase_du_lead(company, lead_id)))
    except Exception:  # noqa: BLE001 — sonde illisible : la phrase sans la raison électrique (D-ENF22-BLE001)
        logger.warning('D-ACAL-169 : raison du panneau par défaut illisible pour %r', company, exc_info=True)
        raison = None
    return tete + "Le panneau par défaut (%s W) n'est pas retenu : %s." % (
        _watt(auto.watt), raison or RAISON_CONCEPTION)

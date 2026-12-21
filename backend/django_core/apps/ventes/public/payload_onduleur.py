"""Clé ``onduleur_ecretage`` de la page client (fondateur 04/12/2026, D1/D3).

Contrat : ``apps/ventes/contract_samples/onduleur_ecretage.json``. LECTURE
seule du bloc rangé par le job (``domain/ecretage_onduleur``) — rien n'est
simulé dans la requête. Bloc absent, ou empreinte périmée d'un BROUILLON ⇒
``None`` (clé absente) ; hors brouillon le bloc figé est servi tel quel
(``bloc_frais``, lot 69). Jamais un prix d'achat, jamais un identifiant produit.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

#: La clé du payload de retour publiée (``quote.roi_s`` / ``roi_a``) par option.
CLE_RETOUR = {'sans': 'roi_s', 'avec': 'roi_a'}


def _retour_surcout(surcout, gain):
    from apps.ventes.quote_engine.pricing import payback_publiable
    if surcout is None or gain is None or surcout <= 0 or gain <= 0:
        return None
    annees = payback_publiable(surcout, gain).get('payback_years')
    return round(float(annees), 1) if annees is not None else None


def option_publique(option, bloc, retour_installation):
    """L'entrée publique d'UNE option, ou ``None`` sans écrêtage lisible."""
    from apps.ventes.domain.ecretage_onduleur import SEUIL_AFFICHAGE_PCT
    au_champ = (bloc or {}).get('au_champ') or {}
    onduleur = (bloc or {}).get('onduleur') or {}
    if au_champ.get('pct') is None:
        return None
    perte_pct = round(float(au_champ['pct']), 2)
    superieur = bloc.get('superieur') or None
    surcout = (superieur or {}).get('surcout_ttc')
    gain = (superieur or {}).get('gain_mad_an')
    retour_surcout = _retour_surcout(surcout, gain)
    return {
        'option': option,
        'afficher': perte_pct >= SEUIL_AFFICHAGE_PCT,
        'perte_pct': perte_pct,
        'perte_kwh_an': au_champ.get('kwh_an'),
        'vendu': {'designation': onduleur.get('designation'), 'kw': onduleur.get('kw'),
                  'quantite': onduleur.get('quantite')},
        'superieur': ({'designation': superieur.get('designation'), 'kw': superieur.get('kw'),
                       'surcout_ttc': surcout} if superieur else None),
        'gain_kwh_an': (superieur or {}).get('kwh_recuperes_an'),
        'gain_mad_an': gain,
        'payback_surcout_annees': retour_surcout,
        'payback_installation_annees': retour_installation,
        'recommande': bool(retour_surcout is not None and retour_installation is not None
                           and retour_surcout < float(retour_installation)),
    }


def onduleur_ecretage_public(devis, data):
    """``{option: entrée}`` ou ``None`` (aucune donnée fraîche). Best-effort :
    ne lève jamais (un bloc additif ne fait pas tomber la page)."""
    from apps.ventes.domain.ecretage_onduleur import bloc_frais
    try:
        bloc = bloc_frais(devis)
        if bloc is None:
            return None
        sortie = {}
        for option, donnees in (bloc.get('options') or {}).items():
            retour = (data or {}).get(CLE_RETOUR.get(option, ''))
            entree = option_publique(option, donnees, retour)
            if entree is not None:
                sortie[option] = entree
        return sortie or None
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('onduleur_ecretage indisponible', exc_info=True)
        return None

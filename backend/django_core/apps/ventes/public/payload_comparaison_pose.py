"""Clé ``comparaison_pose`` de la page client (fondateur 05/12/2026).

Contrat : ``apps/ventes/contract_samples/comparaison_pose.json``. LECTURE seule du bloc rangé
par la commande ``comparer_pose`` (``domain/comparaison_pose``) — rien n'est simulé dans la
requête. Bloc absent ou empreinte périmée ⇒ ``None`` (clé absente).

Les rapports rangés (rendement par inclinaison, TTC d'un panneau) sont mis à l'échelle des
chiffres DU DEVIS de la même page (``prod_kwh_*``, ``eco_*_ann``, ``total_*``, ``roi_*``) :
la ligne retenue affiche EXACTEMENT le haut de page. L'économie d'un autre scénario est
celle du devis plus l'écart de production valorisé au kWh MOYEN de l'étude (dit sur la
page) ; son retour est celui du devis multiplié par (prix / prix du devis) ÷ (économie /
économie du devis).
"""
from __future__ import annotations

import logging

from core.money import quantize_mad

logger = logging.getLogger(__name__)


def _option(data):
    """``(suffixe production/total, suffixe économie/retour)`` de l'option décrite."""
    if data.get('avec_ok') and data.get('recommended') != 'Sans batterie':
        return 'avec', 'a'
    return ('sans', 's') if data.get('sans_ok') else (None, None)


def _ligne(panneaux, inclinaison, rendement, base, chiffres, bloc):
    prod, eco, total, roi, kwc = chiffres
    production = prod * panneaux * rendement / base
    economie = eco + (production - prod) * (eco / prod)
    prix = total + (panneaux - bloc['retenu']['panneaux']) * bloc['ttc_par_panneau']
    return {
        'panneaux': panneaux, 'inclinaison_deg': inclinaison,
        'kwc': float(quantize_mad(kwc * panneaux / bloc['retenu']['panneaux'])),
        'production_kwh_an': int(quantize_mad(production, 0)),
        'economie_an': int(quantize_mad(economie, 0)),
        'prix_ttc': int(quantize_mad(prix, 0)),
        'retour_annees': float(quantize_mad(roi * (prix / total) / (economie / eco), 1)),
        'retenu': panneaux == bloc['retenu']['panneaux'] and inclinaison == bloc['retenu']['inclinaison_deg'],
    }


def comparaison_pose_publique(devis, data):
    """``{lignes, valeur_kwh, retenu_meilleur}`` ou ``None``. Best-effort : ne lève jamais."""
    from apps.ventes.domain.comparaison_pose import bloc_frais
    try:
        bloc = bloc_frais(devis)
        option, court = _option(data or {})
        if bloc is None or option is None:
            return None
        chiffres = tuple(float(data[cle]) for cle in (
            'prod_kwh_%s' % option, 'eco_%s_ann' % court, 'total_%s' % option, 'roi_%s' % court,
            'puissance_kwc'))
        if min(chiffres) <= 0:
            return None
        rendements = {r['inclinaison_deg']: float(r['kwh_kwc_an']) for r in bloc['rendements']}
        retenu = bloc['retenu']
        base = retenu['panneaux'] * rendements[retenu['inclinaison_deg']]
        lignes = [_ligne(n, i, rendements[i], base, chiffres, bloc) for n, i in
                  [(retenu['panneaux'], retenu['inclinaison_deg'])]
                  + [(s['panneaux'], s['inclinaison_deg']) for s in bloc['scenarios']]]
        return {
            'option': option, 'lignes': lignes,
            'valeur_kwh': float(quantize_mad(chiffres[1] / chiffres[0])),
            'retenu_meilleur': all(lignes[0]['retour_annees'] <= autre['retour_annees'] for autre in lignes[1:]),
        }
    except (KeyError, TypeError, ValueError, ZeroDivisionError):
        logger.warning('comparaison_pose illisible (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return None

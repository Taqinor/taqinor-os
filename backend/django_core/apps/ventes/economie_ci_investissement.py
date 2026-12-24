"""ADEV81 / R92-11 — l'investissement d'un devis C&I est-il chiffré ? (module
PUR, sorti d'``economie_ci.py``, qui dépasse 2 000 lignes et ne grossit plus).

Aucun accès base, aucun import de modèle ; ne change aucun statut (règle #4).
"""
from __future__ import annotations

from apps.ventes.economie_ci_options import fini

# ── ADEV81 — investissement incomplet : aucun retour, TRI ni coût du kWh ──
# (D-ACI-8=a). Un investissement nul, sans un seul panneau, dont un article
# DU DEVIS n'a pas de prix, ou dont un poste reste « à chiffrer après visite »
# sans ligne au devis n'est pas l'investissement de l'installation :
# le flux n'est pas construit, l'omission le dit, l'économie reste servie.
MOTIF_INVESTISSEMENT_NON_CHIFFRE = 'investissement non encore chiffré'
#: R92-11 (23/12/2026) — le devis porte un total : jamais « non encore
#: chiffré » à côté de lui, le motif dit ce qui manque AU DEVIS.
MOTIF_INVESTISSEMENT_INCOMPLET = 'investissement incomplet'
MOTIF_INVESTISSEMENT_SANS_PANNEAU = (
    '%s (aucun panneau au devis)' % MOTIF_INVESTISSEMENT_INCOMPLET)
#: AMOT85 (rejeu « humain » 23/10/2026) — quand SEULS des postes « à chiffrer
#: après la visite » (hors total : câbles, structure) manquent, le client lit
#: « à compléter après la visite technique », jamais « sans prix » à côté d'un
#: investissement imprimé.
MOTIF_INVESTISSEMENT_APRES_VISITE = ('investissement à compléter après la visite '
                                     'technique')


def motif_investissement_apres_visite(n_postes):
    """« investissement à compléter après la visite technique (N postes hors
    total) »."""
    n = int(n_postes or 0)
    return '%s (%d poste%s hors total)' % (
        MOTIF_INVESTISSEMENT_APRES_VISITE, n, 's' if n > 1 else '')


def motif_investissement_non_chiffre(n_sans_prix,
                                     debut=MOTIF_INVESTISSEMENT_NON_CHIFFRE):
    """« investissement non encore chiffré (N articles sans prix) », ou
    « investissement incomplet (N articles sans prix) » selon ``debut``."""
    n = int(n_sans_prix or 0)
    if n <= 0:
        return debut
    return '%s (%d article%s sans prix)' % (debut, n, 's' if n > 1 else '')


def _norme(texte):
    return ' '.join(str(texte or '').lower().split())


def _noms_composition(composition, cle):
    sortie = []
    for item in (composition or {}).get(cle) or []:
        nom = item.get('designation') if isinstance(item, dict) else item
        if _norme(nom):
            sortie.append(_norme(nom))
    return sortie


def _positif(v):
    """Un nombre lu, fini et strictement positif."""
    x = None if v is None or isinstance(v, bool) else fini(v)  # CEC14
    return x is not None and x > 0


def _total_nul(investissement):
    """Un investissement est transmis, HT et TTC ≤ 0 (ou illisibles)."""
    return isinstance(investissement, dict) and not any(
        _positif(investissement.get(cle)) for cle in ('ht', 'ttc'))


#: Lot 69 — les postes qu'aucune installation n'évite : à 0 MAD, ils manquent au total (jamais « offerts »).
POSTES_OBLIGATOIRES = ('installation', 'transport')


def _poste_obligatoire(designation):
    from apps.ventes.domain.catalogue import classer_produit
    return classer_produit(designation) in POSTES_OBLIGATOIRES


def _articles_sans_prix_du_devis(lignes, a_renseigner, total_nul):
    """R92-11 — le nombre de lignes DU DEVIS sans prix : comptée (ni option,
    ni quantité nulle), montant nul. Sur un total positif, seulement les
    panneaux, les onduleurs, l'installation, le transport et les articles que
    l'étude dit « prix à renseigner » : une autre prestation offerte à 0 MAD
    ne manque pas au total."""
    return sum(
        1 for li in lignes
        if not li.get('optionnelle') and _total_nul(li)
        and (li.get('quantite') is None or _positif(li.get('quantite')))
        and (total_nul or li.get('panneau') or li.get('onduleur')
             or _norme(li.get('designation')) in a_renseigner
             or _poste_obligatoire(li.get('designation'))))


def investissement_non_chiffre(investissement, lignes, apercu, *,
                               controle_lignes=False, sans_prix_etude=False):
    """Le motif d'omission de l'investissement, ou None s'il est chiffré.

    Toujours : total HT et TTC ≤ 0 (ou illisibles) alors qu'un investissement
    est transmis. ``controle_lignes`` (lecture d'un devis,
    :func:`economie_ci.lignes_pour_economie_ci`) : une ligne du devis sans prix, un poste
    ``a_chiffrer_visite`` de l'étude sans ligne au devis (dit « hors total »
    par le document), ou aucune ligne panneau comptée.

    R92-11 : les ``prix_a_renseigner`` de l'étude sont ceux de SA composition
    théorique (« Installation C&I »…), pas ceux du devis, qui porte ses propres
    lignes sous d'autres noms : ils ne disent rien du total du devis.
    ``sans_prix_etude`` (:func:`economie_ci.reglages_au_niveau_du_devis`) : le devis était
    déjà envoyé, il garde le motif que le client a reçu."""
    if not controle_lignes or sans_prix_etude:
        return _motif_selon_l_etude(investissement, lignes, apercu,
                                    controle_lignes=controle_lignes)
    composition = (apercu or {}).get('composition')
    composition = composition if isinstance(composition, dict) else {}
    lignes = [li for li in (lignes or []) if isinstance(li, dict)]
    au_devis = {_norme(li.get('designation')) for li in lignes
                if not li.get('optionnelle')}
    nul = _total_nul(investissement)
    sans_prix = _articles_sans_prix_du_devis(
        lignes, set(_noms_composition(composition, 'prix_a_renseigner')), nul)
    visite = set(_noms_composition(composition, 'a_chiffrer_visite')) - au_devis
    if sans_prix:
        return motif_investissement_non_chiffre(
            sans_prix, MOTIF_INVESTISSEMENT_NON_CHIFFRE if nul
            else MOTIF_INVESTISSEMENT_INCOMPLET)
    # D-ACI-2 (a) — un poste « à chiffrer après la visite » (structure,
    # câbles…) resté hors total : le retour attend le prix complet.
    if visite:
        return motif_investissement_apres_visite(len(visite))
    if nul:
        return MOTIF_INVESTISSEMENT_NON_CHIFFRE
    if not any(li.get('panneau') and not li.get('optionnelle')
               for li in lignes):
        return MOTIF_INVESTISSEMENT_SANS_PANNEAU
    return None


def _motif_selon_l_etude(investissement, lignes, apercu, *, controle_lignes):
    """La règle d'avant R92-11 : N = articles de la composition de l'étude
    sans prix et absents des lignes du devis. Lue sans contrôle des lignes
    (total nul seulement) et par un devis déjà envoyé."""
    composition = (apercu or {}).get('composition')
    composition = composition if isinstance(composition, dict) else {}
    lignes = [li for li in (lignes or []) if isinstance(li, dict)]
    au_devis = {_norme(li.get('designation')) for li in lignes
                if not li.get('optionnelle')} - {''}
    sans_prix, a_renseigner = [], []
    for cle in ('prix_a_renseigner', 'a_chiffrer_visite'):
        for nom in _noms_composition(composition, cle):
            if nom not in au_devis and nom not in sans_prix:
                sans_prix.append(nom)
                if cle == 'prix_a_renseigner':
                    a_renseigner.append(nom)
    motif = (motif_investissement_apres_visite(len(sans_prix))
             if sans_prix and not a_renseigner
             else motif_investissement_non_chiffre(len(sans_prix)))
    if _total_nul(investissement):
        return motif
    if not controle_lignes:
        return None
    if not any(li.get('panneau') and not li.get('optionnelle')
               for li in lignes):
        return motif
    # D-ACI-2 (a) / D-ACI-6 (a) — « retour non imprimé tant que le total est
    # incomplet » : TOUT article de la composition laissé hors devis (prix à
    # renseigner, ou à chiffrer après la visite — structure, câbles…) rend
    # l'investissement non chiffré, pas seulement un panneau ou un onduleur.
    if sans_prix:
        return motif
    return None

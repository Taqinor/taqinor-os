"""ACAL702 — ``cascade.plages`` : chaque perte face à sa bande PUBLIÉE.

Les bandes viennent de ``data/plages_usuelles.json`` (ACAL701 : une page
publiée relue, son url, sa date). Une étape appliquée qui a une bande est
« dans_la_plage » (min ≤ perte_pct ≤ max) ou « inhabituel » ; une étape
omise, un gain ou une étape sans bande est ABSENTE — jamais « dans la plage »
par défaut. Aucun seuil en code ; la valeur publiée n'est ni bornée ni
corrigée, et rien n'arrête la simulation.
"""
from __future__ import annotations

import functools
import json
import pathlib
import re

from .valeurs import nombre as _nombre

#: Chemin du fichier de bandes publiées (ACAL701) ; ``parents[1]`` = le
#: dossier de l'app calepinage, qui porte ``data/`` — aucune valeur chiffrée.
FICHIER = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'plages_usuelles.json'
MOTIF_AUCUNE_BANDE = 'aucune bande sourcée'

__all__ = ['FICHIER', 'MOTIF_AUCUNE_BANDE', 'charger', 'evaluer']


@functools.lru_cache(maxsize=1)
def charger():
    """Le fichier de bandes, lu une fois ; absent ou illisible ⇒ ``{}``."""
    try:
        return json.loads(FICHIER.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def _pastille(valeur, bande):
    bas, haut = _nombre(bande.get('min')), _nombre(bande.get('max'))
    if valeur is None or bas is None or haut is None:
        return None
    statut = 'dans_la_plage' if bas <= valeur <= haut else 'inhabituel'
    return {'statut': statut, 'min': bas, 'max': haut,
            'unite': bande.get('unite'), 'url': bande.get('url'),
            'date_lecture': bande.get('date_lecture'),
            'citation': bande.get('citation')}  # ACAL1625 — la phrase de la page


def _citee(bande):
    """ACAL1625 — une bande n'est lue que si elle porte son url ET la phrase
    citée de la page : jamais un chiffre sans sa page."""
    return (isinstance(bande, dict) and str(bande.get('url') or '').startswith('https://')
            and bool(str(bande.get('citation') or '').strip()))


def _s_applique(bande, etape):
    """Revue lot 6 (ACAL1625) — la bande ne juge que là où sa source s'applique :
    ``applicable_si = {entree, valeurs}`` exige que ``etape.entree[entree]``
    soit l'une des ``valeurs`` (le LID de PVsyst : la seule ligne « perc ») ;
    sans condition, la bande s'applique ; une condition illisible ne juge pas."""
    condition = bande.get('applicable_si')
    if condition is None:
        return True
    if not isinstance(condition, dict):
        return False
    entree = etape.get('entree') if isinstance(etape.get('entree'), dict) else {}
    return entree.get(condition.get('entree')) in (condition.get('valeurs') or ())


def _site(url):
    """Le nom du site d'une page : l'avant-dernier segment du domaine
    (``help-center.helioscope.com`` → ``helioscope``)."""
    domaine = str(url).split('//', 1)[-1].split('/', 1)[0].split(':', 1)[0].lower().split('.')
    return domaine[-2] if len(domaine) >= 2 else domaine[0]


def _refusee(url, motifs):
    """ACAL1625 — la page n'a PAS été lue : le motif de la ligne dit, dans une
    de ses propositions, que le site la refuse (``refuse``, ``HTTP 403``) ou
    qu'il est injoignable. Une page seulement nommée dans une autre phrase
    (PVsyst « ne publie aucune valeur ») reste une page lue."""
    site = _site(url)
    for motif in motifs:
        for clause in re.split(r'[;.]', str(motif or '').lower()):
            if site in clause and re.search(r'refuse|http 4\d\d|http 5\d\d|injoignable', clause):
                return True
    return False


def _motif_absence(donnees, bandes):
    """ACAL1625 — aucune bande n'est appliquée : le motif dit, source par
    source, ce qui est arrivé à chaque page essayée (``sans_bande[].pages_lues``
    et les bandes citées qui ne servent pas à cette ligne), sans doublon : une
    page lue sans bande applicable, ou une page « non lue (refus du site) » —
    jamais « lue » quand le site l'a refusée."""
    # La trace technique (page refusée, référence) est dans ``recherche`` ; ``motif`` est la phrase servie.
    motifs = [sans.get(cle) for sans in donnees.get('sans_bande') or ()
              for cle in ('recherche', 'motif')]
    pages = []
    for sans in donnees.get('sans_bande') or ():
        pages += [p.get('url') for p in sans.get('pages_lues') or () if isinstance(p, dict)]
    pages += [b.get('url') for b in bandes.values()]
    pages = list(dict.fromkeys(u for u in pages if u))
    if not pages:
        return MOTIF_AUCUNE_BANDE
    non_lues = [u for u in pages if _refusee(u, motifs)]
    lues = [u for u in pages if u not in non_lues]
    parties = []
    if lues:
        parties.append('pages lues, sans bande applicable : ' + ' ; '.join(lues))
    if non_lues:
        parties.append('non lue (refus du site) : ' + ' ; '.join(non_lues))
    return f"{MOTIF_AUCUNE_BANDE} pour cette ligne : " + ' ; '.join(parties)


def evaluer(cascade, donnees=None):
    """``{etapes: {<etape>: pastille}, total, motif_absence, sans_bande}``.

    ACAL2074 — ``sans_bande`` : ``[{etape, motif}]``, lu tel quel du fichier de
    données (jamais recopié ici), pour qu'un écran dise à la ligne d'une étape
    sans bande POURQUOI elle n'en a pas."""
    donnees = charger() if donnees is None else (donnees or {})
    bandes = {bande.get('etape'): bande
              for bande in donnees.get('bandes') or ()
              if _citee(bande)}
    etapes = {}
    for etape in (cascade or {}).get('etapes') or ():
        bande = bandes.get(etape.get('etape'))
        if (bande is None or etape.get('motif_omission') or etape.get('gain')
                or not _s_applique(bande, etape)):
            continue
        pastille = _pastille(_nombre(etape.get('perte_pct')), bande)
        if pastille is not None:
            etapes[etape['etape']] = pastille
    total = donnees.get('total')
    total = (_pastille(_nombre((cascade or {}).get('total_pct')), total)
             if _citee(total) else None)
    return {'etapes': etapes, 'total': total,
            'motif_absence': '' if etapes else _motif_absence(donnees, bandes),
            'sans_bande': [{'etape': sans.get('etape'), 'motif': sans.get('motif')}
                           for sans in donnees.get('sans_bande') or ()
                           if isinstance(sans, dict) and sans.get('etape')
                           and str(sans.get('motif') or '').strip()]}

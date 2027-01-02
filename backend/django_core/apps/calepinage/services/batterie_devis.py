"""ACAL2148 (D-ACAL-311) — LE bilan batterie du calepinage, servi au devis.

Un seul moteur de batterie : la simulation chronologique du calepinage
(``services/batterie.simuler_batterie``, publiée par ``etapes/batterie`` sous
``resultat['batterie']['total']``), la plus réaliste (année météo pas à pas,
rendement réparti charge/décharge, bornes de charge ET de décharge, état
initial vide). Le devis la lit ici, par une seule fonction, au lieu de refaire
son propre jour type.

D-ACAL-324 (23/12/2026) — même porte pour un calepinage SANS batterie : son bilan
heure par heure (:func:`bilan_sans_batterie_servi`).

Lecture PURE : rien n'est écrit, aucun statut touché ; une conception
« rapide » (ACAL1008) ne sert rien au devis.
"""


def _resultat_du_devis(devis_id, company):
    """Le résultat SERVI du calepinage (de sa variante) qui porte ``devis_id``, ou ``None``."""
    if company is None or not devis_id:
        return None
    from ..selectors import (
        _calepinage_lisible_pour_devis, lignes_lues_une_fois, variante_portant_le_devis)
    from ..selectors_devis import conception_rapide

    with lignes_lues_une_fois():
        calepinage = _calepinage_lisible_pour_devis(devis_id, company)
        if calepinage is None or conception_rapide(calepinage):
            return None
        variante = variante_portant_le_devis(calepinage, devis_id)
        return _resultat(calepinage, variante=variante)


def _resultat(calepinage, *, variante=None):
    """``selectors.resultat_servi`` — ou, sous ``devis_retenu.lecture_de_liste`` (commande de
    contrôle, conception du lead), la même publication sans ses lectures croisées
    (``electrique.LECTURES_CROISEES``) : l'état de la simulation automatique peut mettre une
    relance du lead en file. Les énergies, les mois et la péremption sont les mêmes."""
    from ..selectors import resultat_servi
    from .devis_retenu import _EN_LISTE
    from .electrique import TemperaturesInvalides, resultat_calepinage

    if not _EN_LISTE.get():
        return resultat_servi(calepinage, variante=variante)
    try:
        return resultat_calepinage(calepinage, layout=getattr(variante, 'roof_layout', None),
                                   porteur_simulation=variante, publication_croisee=False)
    except TemperaturesInvalides:  # même repli que ``resultat_servi`` : aucun bilan
        return None


def bilan_batterie_servi(devis_id, company):
    """``resultat['batterie']['total']`` du calepinage qui porte ``devis_id``
    (même calepinage lisible que la production posée), augmenté de
    ``perime`` (la simulation servie est-elle périmée ?) et, quand la série
    servie est celle d'après la batterie, de ``autoconsommation`` (``energie``
    et les douze lignes ``par_mois``) ; ``None`` sans
    calepinage, sans simulation de batterie ou sans société."""
    return _bilan_batterie(_resultat_du_devis(devis_id, company))


def _bilan_batterie(resultat):
    """Le bilan de :func:`bilan_batterie_servi`, lu sur le résultat servi ``resultat``."""
    if not isinstance(resultat, dict):
        return None
    total = (resultat.get('batterie') or {}).get('total')
    if not isinstance(total, dict):
        return None
    servi = dict(total, perime=bool(resultat.get('simulation_perimee')))
    # Reprise lot 69 — le BILAN ENTIER, mois par mois (ACAL445) : autoconsommé (direct +
    # restitué), injecté, soutiré, sur la série APRÈS batterie seulement (``apres_batterie``).
    autoconso = resultat.get('autoconsommation') or {}
    energie = autoconso.get('energie') if isinstance(autoconso.get('energie'), dict) else {}
    if energie.get('apres_batterie') and isinstance(autoconso.get('par_mois'), list):
        servi['autoconsommation'] = {'energie': dict(energie),
                                     'par_mois': [dict(ligne) for ligne in autoconso['par_mois']]}
    return servi


def _bilan_sans_batterie(resultat):
    """D-ACAL-324 — ``{perime, energie, par_mois}`` du bilan SANS batterie du résultat servi ; ``None`` sans
    bilan. Ni taux ni définition : ils dépendent de la conception du lead, pas de la simulation.
    L96F-2 (D-ACAL-416) — quand une batterie est simulée, le bilan de la même série sans elle
    (``autoconsommation.sans_batterie``, publié à côté) : la colonne « sans batterie » du devis garde la méthode
    heure par heure. Une simulation rangée avant cette règle ne le porte pas : ``None``, rien n'est inventé."""
    if not isinstance(resultat, dict):
        return None
    autoconso = resultat.get('autoconsommation')
    if not isinstance(autoconso, dict) or autoconso.get('motif_absence'):
        return None
    if isinstance((resultat.get('batterie') or {}).get('total'), dict):
        autoconso = autoconso.get('sans_batterie')
        if not isinstance(autoconso, dict):
            return None
    energie, par_mois = autoconso.get('energie'), autoconso.get('par_mois')
    if not isinstance(energie, dict) or energie.get('apres_batterie') or not isinstance(par_mois, list):
        return None
    return {'perime': bool(resultat.get('simulation_perimee')), 'energie': dict(energie),
            'par_mois': [dict(ligne) for ligne in par_mois]}


def bilan_sans_batterie_servi(devis_id, company):
    """D-ACAL-324 — le bilan heure par heure du calepinage sans batterie qui porte ``devis_id``
    (mêmes accès que :func:`bilan_batterie_servi`), ou ``None``."""
    return _bilan_sans_batterie(_resultat_du_devis(devis_id, company))


def bilan_de_la_pose(calepinage, *, batterie=False):
    """D-ACAL-324, L93F-22 — le même bilan, sans ou avec ``batterie``, pour la conception du lead,
    qui n'a pas encore de devis : le devis et la conception lisent la même simulation.
    Lu sous ``lecture_de_liste`` : la conception rangée est lue telle quelle, sans relance."""
    from ..selectors import lignes_lues_une_fois
    from ..selectors_devis import conception_rapide
    from .devis_retenu import lecture_de_liste

    if calepinage is None or conception_rapide(calepinage):
        return None
    with lecture_de_liste(), lignes_lues_une_fois():
        return (_bilan_batterie if batterie else _bilan_sans_batterie)(_resultat(calepinage))

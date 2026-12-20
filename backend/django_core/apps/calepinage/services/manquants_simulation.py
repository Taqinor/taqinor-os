"""ACAL940 — TOUT ce qui manque à une simulation, collecté SANS lever.

``verifier_simulable`` (``services/simulation.py``) s'arrêtait au premier
manque : trois réglages vides coûtaient trois allers-retours (T1-F1-017). Ce
module rejoue les MÊMES contrôles, dans le MÊME ordre (mode météo, fenêtre
d'années, pan équipé, épingle, transposition de l'année type), et rend une ligne par
manque ``{champ, motif, cible}`` ; ``cible`` mène au champ du réglage société
(``{onglet: 'reglages', champ: 'calx69-<clé>'}``, forme ``cible`` d'ACAL386),
``None`` pour un manque qui n'est pas un réglage. Les motifs sont ceux des
refus existants, mot pour mot : aucun texte recopié.
"""
from __future__ import annotations

from . import chaine_pertes as _cp

__all__ = ['manquants_de_simulation', 'supposer_les_inclinaisons']

#: Le préfixe des clés de réglage société (``parametres.simulation.<clé>``).
_PREFIXE_REGLAGE = 'parametres.simulation.'


#: ACAL1715 — l'année type à transposer : le réglage manquant, en mots (ACAL1649).
_MOTIFS_TRANSPOSITION = {
    _PREFIXE_REGLAGE + 'modele_transposition': (
        "Choisissez le modèle de transposition : l'année type ne donne que "
        "l'ensoleillement horizontal, à reporter sur le plan des panneaux."),
    _PREFIXE_REGLAGE + 'albedo_mensuel': (
        "Saisissez l'albédo du sol, avec sa source : il entre dans le report de "
        "l'année type sur le plan des panneaux."),
}


def _ligne(champ, motif):
    cible = None
    if champ.startswith(_PREFIXE_REGLAGE):
        cible = {'onglet': 'reglages',
                 'champ': 'calx69-' + champ[len(_PREFIXE_REGLAGE):]}
    return {'champ': champ, 'motif': motif, 'cible': cible}


#: Lot 53 — un calepinage SANS lead n'a aucune ville de lead à renseigner : le lieu est l'épingle
#: du site (posée sur la carte, ou par le toit tracé sur la carte).
MOTIF_SANS_POINT_SANS_LEAD = (
    "Position du site manquante : à l'étape Toit, posez l'épingle du site sur la carte (cherchez "
    "l'adresse puis cliquez « Localiser »), ou tracez le toit sur la carte. La météo se demande à "
    'une latitude et une longitude, elles ne se devinent pas.')

MOTIF_MODE_METEO_ABSENT = "Choisissez le mode météo : année type ou plusieurs années."
MOTIF_MODE_METEO_INCONNU = (
    "Le mode météo choisi n'est pas reconnu : choisissez année type ou plusieurs années.")


def motif_mode_meteo_du_refus(refus):
    """Fonction pure (revue ACAL1629) : la phrase de métier d'un refus du champ
    ``mode_meteo``, tirée de la RAISON du refus (mode non choisi, ou non reconnu)."""
    if "n'est pas choisi" in (refus.motif or '').replace('’', "'"):
        return MOTIF_MODE_METEO_ABSENT
    return MOTIF_MODE_METEO_INCONNU


def _motif_meteo(refus, contexte):
    """ACAL1649 — le refus d'un réglage météo en mots de métier, sans clé ni valeur
    d'énumération (``champ`` garde le chemin pour le lien) ; un autre champ : motif tel quel."""
    saisi = _cp._etapes.reglage(contexte, refus.champ.rsplit('.', 1)[-1])
    if refus.champ == _cp.CLE_REGLAGE_MODE_METEO:
        if saisi is None:
            return MOTIF_MODE_METEO_ABSENT
        return MOTIF_MODE_METEO_INCONNU
    if refus.champ == _cp.CLE_REGLAGE_FENETRE_ANNEES:
        if saisi is None:
            return ("Choisissez la fenêtre d'années météo : toute la base disponible, dans la limite de %s ans."
                    % _cp.PLAFOND_FENETRE_ANNEES)
        return "La fenêtre d'années météo est illisible : saisissez deux années, par exemple 2015-2024."
    return refus.motif


def _manques_meteo(contexte):
    """Les lignes météo et le mode décidé (``None`` sans décision)."""
    try:
        return [], _cp.decision_meteo(contexte)['mode']
    except _cp.MeteoIndecise as refus:
        lignes = [_ligne(refus.champ, _motif_meteo(refus, contexte))]
    if lignes[0]['champ'] == _cp.CLE_REGLAGE_MODE_METEO:
        # Mode absent ou inconnu : la fenêtre, exigée par le seul mode qui
        # aboutit sans fichier (« pluriannuel »), est vérifiée aussi.
        try:
            _cp._fenetre_pluriannuelle(contexte)
        except _cp.MeteoIndecise as refus:
            lignes.append(_ligne(refus.champ, _motif_meteo(refus, contexte)))
    return lignes, None


def _cible_sans_module(contexte):
    """ACAL1639 — où agir quand aucun pan n'est équipé : l'étape « Toit » sans
    aucun pan, « Panneaux » quand un pan existe sans module, ``None`` sinon (des
    modules posés mais sans module PV désigné : l'onglet Matériel, côté écran).

    Le chaînage ne garde que les pans POSÉS (``plans_poses`` est vide pour un
    toit tracé sans module) : un toit tracé se lit donc sur le DOCUMENT, avec
    le critère de l'étape Toit du parcours (``layout_decrit_une_geometrie``)."""
    from .layout import layout_decrit_une_geometrie

    pans = (contexte or {}).get('plans_poses') or (contexte or {}).get('plans') or []
    if any(pan.get('modules') for pan in pans):
        return None
    if pans or layout_decrit_une_geometrie((contexte or {}).get('layout')):
        etape = 'panneaux'
    else:
        etape = 'toit'
    return {'etape': etape, 'onglet': '', 'champ': ''}


#: Lot 58 (rejeu 25, D-ACAL-228) — chaque genre de pan, en mots ; ``True`` quand l'ERP SUPPOSE DÉJÀ son
#: inclinaison (``pvgis_profils.angle_suppose_deg``, LA source : toit de la conception et toit plat D-ACAL-168,
#: champ au sol du pompage). Ombrière et façade : aucune supposition existante, l'inclinaison se renseigne.
_GENRES_DE_PAN = {'toit': ('toit', True), 'sol': ('au sol', True), 'ombriere': ('ombrière', False),
                  'facade': ('façade', False)}

MOTIF_INCLINAISON_SUPPOSEE = 'Pan « %s » (%s) : inclinaison non renseignée, %g° supposés.'
MOTIF_INCLINAISON_A_RENSEIGNER = (
    "Pan « %s » (%s) : renseignez l'inclinaison à l'étape Toit — aucune inclinaison n'est supposée pour ce "
    'genre de pan, et sans elle sa météo ne peut pas être demandée.')
MOTIF_ORIENTATION_A_RENSEIGNER = (
    "Pan « %s » (%s) : renseignez l'orientation à l'étape Toit — une orientation ne se suppose pas, et sans "
    'elle la météo du pan ne peut pas être demandée.')


def _genre_du_pan(plan, document):
    """Le genre d'un pan du contexte : celui de sa surface de pose (clé ``production.cles_des_pans``,
    genre normalisé comme ``core.calepinage.pans_poses``), sinon ``'toit'``."""
    from core.calepinage.pans_poses import KINDS_SURFACE

    surfaces = document.get('poseSurfaces') if isinstance(document, dict) else None
    for rang, surface in enumerate(surfaces if isinstance(surfaces, list) else [], start=1):
        if isinstance(surface, dict) and str(surface.get('id') or 'surface-%d' % rang) == plan.get('cle_pan'):
            return surface.get('kind') if surface.get('kind') in KINDS_SURFACE else 'sol'
    return 'toit'


def supposer_les_inclinaisons(plans, document):
    """Lot 58 — ``(plans, phrases)`` : l'inclinaison absente d'un pan posé est SUPPOSÉE par LA fonction de
    la conception (``angle_suppose_deg``) quand son genre en a une, et chaque supposition est DITE, pan nommé
    (canal ``avertissements``). Sans supposition existante, l'angle reste vide : :func:`manquants_de_simulation`
    le refuse en mots, au lieu du refus technique de ``pvgis_serie._angle``."""
    from apps.parametres.pvgis_profils import angle_suppose_deg

    phrases = []
    for plan in plans:
        mots, supposable = _GENRES_DE_PAN[_genre_du_pan(plan, document)]
        if plan.get('modules') and plan.get('inclinaison_deg') is None and supposable:
            plan['inclinaison_deg'] = angle_suppose_deg()
            phrases.append(MOTIF_INCLINAISON_SUPPOSEE % (plan.get('pan'), mots, angle_suppose_deg()))
    return plans, phrases


def _manques_d_angle(contexte, meta):
    """Lot 58 — une ligne par angle encore vide d'un pan équipé (inclinaison sans supposition, orientation
    jamais supposée) : le pan nommé, l'étape Toit en cible, jamais le nom du champ ni « None »."""
    plans = (meta or {}).get('plans_equipes')
    lignes = []
    for plan in plans if isinstance(plans, list) else []:
        mots = _GENRES_DE_PAN[_genre_du_pan(plan, (contexte or {}).get('layout'))][0]
        for cle, champ, motif in (('inclinaison_deg', 'plans.inclinaison', MOTIF_INCLINAISON_A_RENSEIGNER),
                                  ('azimut_pvgis_deg', 'plans.orientation', MOTIF_ORIENTATION_A_RENSEIGNER)):
            if plan.get(cle) is None:
                ligne = _ligne(champ, motif % (plan.get('pan'), mots))
                ligne['cible'] = {'etape': 'toit', 'onglet': '', 'champ': ''}
                lignes.append(ligne)
    return lignes


def manquants_de_simulation(contexte, meta, fichier_depose=False):
    """Les manques d'une simulation, dans l'ordre de ``verifier_simulable`` ;
    liste vide = simulable."""
    from . import simulation as _sim

    lignes, mode = _manques_meteo(contexte)
    if not (meta or {}).get('plans_equipes'):
        ligne = _ligne('plans', _sim.MOTIF_SANS_PAN_EQUIPE)
        ligne['cible'] = _cible_sans_module(contexte)
        lignes.append(ligne)
    lignes.extend(_manques_d_angle(contexte, meta))
    if not fichier_depose:
        site = (contexte or {}).get('site') or {}
        if site.get('lat') is None or site.get('lon') is None:
            lignes.append(_ligne('site.pin', MOTIF_SANS_POINT_SANS_LEAD if (contexte or {}).get('sans_lead')
                                 else _sim.MOTIF_SANS_POINT))
        if mode == 'tmy':
            # ACAL1715 — l'année type se transpose : modèle et albédo saisis.
            from .transposition import refus_de_reglages
            for refus in refus_de_reglages(contexte):
                lignes.append(_ligne(refus.champ, _MOTIFS_TRANSPOSITION.get(refus.champ, str(refus))))
    return lignes

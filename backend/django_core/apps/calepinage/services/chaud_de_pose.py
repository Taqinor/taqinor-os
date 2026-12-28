"""D-ACAL-414 (J1-a, fondateur, 28/12/2026 : « Oui, pose réelle ») — la tension d'une chaîne PAR FORTE CHALEUR est
jugée à la température de la pose RÉELLE de son pan, plus à celle d'un panneau ventilé (formule NOCT, 66 °C environ).

La température vient de la MÊME lecture que la simulation (``etapes/thermique.py``, D-ACAL-84) : la ligne de la
table de la société pour cette pose (sur châssis = pose libre, à plat sur la couverture = dos isolé), à défaut le
coefficient d'échange de la fiche, à défaut sa NOCT. Seules les conditions sont celles du dimensionnement : l'air le
plus chaud de l'année type du site, plein soleil (1 000 W/m²), sans vent.

Ce qui ne bouge PAS : la composition automatique des chaînes et la fenêtre de tension (elles gardent la température
du site), la tension à froid, la simulation (D-ACAL-415 : « garder le calcul prudent »). Une température chaude SAISIE
est celle de l'installateur : elle reste telle quelle. Sans année type, rien n'est dérivé. Un devis SIGNÉ garde tout.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Optional

from .valeurs import nombre as _nombre

#: La provenance d'une température chaude tirée de la pose réelle (affichée telle quelle, comme ses voisines).
SOURCE_TMY_POSE = 'TMY + pose réelle'
#: Les contrôles du noyau qui lisent la tension à chaud d'une chaîne posée.
CODES_A_CHAUD = ('CH_VMP_CHAUD_SOUS_MPPT', 'CH_VMP_CHAUD_SOUS_DEMARRAGE')


@dataclass(frozen=True, kw_only=True)
class ChaleurDeLaPose:
    """Ce que ``electrique.TemperaturesSite`` porte de plus pour juger une chaîne à la pose réelle."""

    ambiante_max_c: Optional[float] = None  #: l'air le plus chaud de l'année type du site
    chauds_par_pan: tuple = ()  #: ``((libellé de pan, °C de cellule), …)`` ; vide : la température du site


def _chaud_du_pan(pan, document, fiche, reglages_simulation, ambiante_c):
    """La température de cellule (°C) du pan posé ``pan`` par forte chaleur, ``None`` sans coefficient lisible."""
    from .electrique import ECLAIREMENT_DIMENSIONNEMENT_W_M2
    from .etapes.thermique import _coefficients_societe, _genre_de_pose, _poses_du_document
    from .simulation import _plans_du_contexte
    from .thermique import _modele_de_la_fiche, temperature_cellule

    contexte = {'layout': document, 'reglages_simulation': reglages_simulation,
                'plans': _plans_du_contexte({'pans': [{'pan': pan.label, 'cle': pan.cle_stable}]}, document)}
    type_pose = _poses_du_document(contexte)[1]
    coefficients = _coefficients_societe(contexte, type_pose, _genre_de_pose(contexte, type_pose))[0]
    modele, parametres = _modele_de_la_fiche({**fiche, **coefficients})
    chaud = temperature_cellule(t_air_c=ambiante_c, irradiance_w_m2=ECLAIREMENT_DIMENSIONNEMENT_W_M2,
                                modele=modele, **parametres)
    return None if chaud is None else round(chaud, 2)


def _chauds_des_pans(conception, document, materiel, reglages_simulation):
    """``{libellé de pan: °C}`` ; des pans câblés ensemble (ACAL650) prennent la pose la plus chaude du groupe."""
    from .simulation import _fiche_du_module_pose

    fiche = dict(_fiche_du_module_pose(materiel, document) or {})
    chauds, cles = {}, {}
    for pan in conception.pans:
        chaud = _chaud_du_pan(pan, document, fiche, reglages_simulation, conception.temperatures.ambiante_max_c)
        if chaud is not None:
            chauds[pan.label], cles[pan.cle_stable] = chaud, pan.label
    for groupe in conception.fusions:
        libelles = [cles[cle] for cle in groupe if cle in cles]
        chauds.update(dict.fromkeys(libelles, max((chauds[x] for x in libelles), default=None)))
    return chauds


def chaud_de_la_chaine(temperatures, pan):
    """La température chaude (°C) d'une chaîne du pan ``pan`` (« A, B » : la plus chaude des deux)."""
    chauds = dict(getattr(temperatures, 'chauds_par_pan', ()) or ())
    if pan in chauds:
        return chauds[pan]
    siens = [chauds[nom] for nom in str(pan or '').split(', ') if nom in chauds]
    return max(siens) if siens else getattr(temperatures, 'chaud_c', None)


def a_chaud(conception):
    """``(tension, temperatures, °C)`` de la chaîne la plus basse par forte chaleur : ce que juge
    ``vmp_hot_over_mppt_min``, avec la provenance de SA température."""
    chaine = min(conception.chaines, key=lambda c: c.vmp_chaud_v)
    temperatures, chaud = conception.temperatures, conception.entree.temp_chaud_c
    if getattr(temperatures, 'chauds_par_pan', ()):
        temperatures, chaud = replace(temperatures, source=SOURCE_TMY_POSE, mention=''), chaud_de_la_chaine(
            temperatures, chaine.pan)
    return chaine.vmp_chaud_v, temperatures, chaud


def fenetre_a_chaud(fenetre, temperatures, chaines):
    """``fenetre`` telle que les contrôles du noyau la CITENT sur ``chaines`` : la température chaude (et sa
    provenance) est celle de la chaîne la plus basse. Aucune borne ne bouge."""
    if not chaines or not getattr(temperatures, 'chauds_par_pan', ()):
        return fenetre
    basse = min(chaines, key=lambda c: c.vmp_chaud_v)
    return replace(fenetre, temp_chaud_c=chaud_de_la_chaine(temperatures, basse.pan))


def juger_a_la_pose(conception, document, materiel, reglages, devis=None):
    """La ``conception`` dont chaque chaîne porte la tension à chaud de SA pose ; ses contrôles à chaud du noyau
    sont rejugés par les mêmes fonctions. Elle-même quand rien n'est à dériver (température saisie, pas d'année
    type, aucune chaîne) ou que la pose rend la température déjà employée ; le calepinage d'un ``devis`` SIGNÉ garde
    le jugement avec lequel il a été signé."""
    from apps.ventes.selectors_conception import garde_ce_qui_est_signe
    from core.electrique.chaines import _verdicts_tension
    from core.electrique.types import STATUTS_ALERTANTS, libelles

    temperatures, resultat = conception.temperatures, conception.resultat
    if _nombre(getattr(temperatures, 'ambiante_max_c', None)) is None or not conception.chaines:
        return conception
    simulation = (reglages or {}).get('simulation')
    chauds = _chauds_des_pans(conception, document, materiel, simulation if isinstance(simulation, dict) else {})
    if all(chaud == temperatures.chaud_c for chaud in chauds.values()) or garde_ce_qui_est_signe(devis):
        return conception
    temperatures = replace(temperatures, chauds_par_pan=tuple(chauds.items()))
    modules = dict(conception.modules_par_pan or ())
    chaines = tuple(replace(chaine, vmp_chaud_v=chaine.nb_modules * modules.get(
        chaine.pan, conception.entree.module).tension_vmp_a(chaud_de_la_chaine(temperatures, chaine.pan)))
        for chaine in resultat.chaines)
    juges = []
    _verdicts_tension(chaines, conception.entree.onduleur, fenetre_a_chaud(resultat.fenetre, temperatures, chaines),
                      [], juges)
    juges = [v for v in juges if v.code in CODES_A_CHAUD]
    anciens = {v.libelle for v in resultat.verdicts if v.code in CODES_A_CHAUD}
    alertes = libelles(juges, STATUTS_ALERTANTS)

    def garder(messages):
        return tuple(m for m in messages if m not in anciens) + tuple(alertes)

    return replace(
        conception, temperatures=temperatures, alertes=garder(conception.alertes), resultat=replace(
            resultat, chaines=chaines, alertes=garder(resultat.alertes),
            verdicts=tuple(v for v in resultat.verdicts if v.code not in CODES_A_CHAUD) + tuple(juges)))


#: La pose d'un pan, en mots (``etapes.thermique._genre_de_pose``).
POSES_DITES = {'integre': 'à plat sur la couverture', 'chassis': 'sur châssis'}


def _pose_dite(document, pan):
    from .etapes.thermique import _genre_de_pose, _poses_du_document
    from .simulation import _plans_du_contexte

    contexte = {'layout': document, 'plans': _plans_du_contexte({'pans': [{'pan': pan}]}, document)}
    type_pose = _poses_du_document(contexte)[1]
    return POSES_DITES.get(_genre_de_pose(contexte, type_pose), type_pose or 'inconnue')


def passage_en_alerte(conception, document):
    """La chaîne la plus basse, avant (température du site) et après (pose réelle), ``None`` quand la règle neuve ne
    fait passer aucun contrôle à chaud de « conforme » à « en alerte ». Lecture pure, pour la liste montrée au
    fondateur avant la mise en production."""
    if not getattr(conception.temperatures, 'chauds_par_pan', ()):
        return None
    onduleur, site = conception.entree.onduleur, conception.temperatures.chaud_c
    modules = dict(conception.modules_par_pan or ())
    avant = min(c.nb_modules * modules.get(c.pan, conception.entree.module).tension_vmp_a(site)
                for c in conception.chaines)
    basse = min(conception.chaines, key=lambda c: c.vmp_chaud_v)
    seuils = [('plage de travail', onduleur.mppt_v_min), ('démarrage', onduleur.tension_demarrage_v)]
    franchis = [nom for nom, seuil in seuils if basse.vmp_chaud_v < seuil <= avant]
    if not franchis:
        return None
    return {
        'pose': _pose_dite(document, basse.pan),
        'panneaux_par_chaine': '+'.join(str(c.nb_modules) for c in conception.chaines),
        'temperature_avant_c': round(site, 1),
        'temperature_apres_c': round(chaud_de_la_chaine(conception.temperatures, basse.pan), 1),
        'tension_avant_v': round(avant, 1), 'tension_apres_v': round(basse.vmp_chaud_v, 1),
        'plancher_onduleur_v': onduleur.mppt_v_min, 'demarrage_v': onduleur.tension_demarrage_v,
        'seuil_franchi': ' et '.join(franchis)}

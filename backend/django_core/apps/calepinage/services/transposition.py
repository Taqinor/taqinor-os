"""ACAL455 — une série HORIZONTALE (GHI, DNI, DHI) transposée vers le PLAN d'un
pan par ``pvlib`` (comme PVsyst, HelioScope, Aurora), modèle et albédo NOMMÉS.

Soleil : ``core.calepinage.soleil.position_solaire`` au MILIEU de l'heure (UTC =
heure + 0,5 h − ``meteo.heure.decalage_minutes``). Puis
``pvlib.irradiance.get_total_irradiance`` (modèle et albédo mensuel SAISIS,
``get_extra_radiation``, ``get_relative_airmass``). Rien n'est supposé (mémo
``docs/decisions/calx198-pvlib.md`` §5) : réglage absent, épingle sans GPS ou
plusieurs décalages ⇒ ``EntreeInvalide`` nommant la clé — jamais l'isotrope ni
l'albédo 0,25 par défaut de pvlib. Import paresseux de pvlib ; fonction pure.
"""
from __future__ import annotations

import copy
import datetime
import math

from core.calepinage.soleil import position_solaire

from . import etapes as _etapes
from .pvgis_serie import BASE_HEURE_UTC, CONVENTION_AZIMUT, EntreeInvalide, _bloc_serie

__all__ = ['MODELES_TRANSPOSITION', 'transposer_annee_type',
           'transposer_serie_horizontale', 'refus_de_reglages']

CHAMP_MODELE = 'parametres.simulation.modele_transposition'
CHAMP_ALBEDO = 'parametres.simulation.albedo_mensuel'
CHAMP_DECALAGE = 'meteo.heure.decalage_minutes'


def _libelle_ecran(cle):
    """Le libellé que l'écran des réglages de simulation donne à ``cle`` (``parametres_cles``, la même
    source que la ``<legend>`` de ``ReglagesSimulation.jsx``) : un refus nomme le réglage par ce libellé,
    jamais par son chemin technique, qui reste le ``champ`` du corps de refus."""
    from .parametres_cles import CLES_SIMULATION

    return next(ligne[1] for ligne in CLES_SIMULATION if ligne[0] == cle)


#: Le jeu de coefficients Perez de ``pvlib`` (son défaut), NOMMÉ au résultat.
JEU_PEREZ = 'allsitescomposite1990'

#: Les modèles admis et la référence publiée avec chacun.
MODELES_TRANSPOSITION = {
    'isotropic': 'Liu et Jordan (1963) — ciel isotrope '
                 '(pvlib.irradiance.isotropic)',
    'haydavies': 'Hay et Davies (1980) — circumsolaire + isotrope '
                 '(pvlib.irradiance.haydavies)',
    'perez': 'Perez et al. (1990) — jeu de coefficients pvlib '
             f'« {JEU_PEREZ} » (pvlib.irradiance.perez)',
}


def _modele(contexte):
    saisie = _etapes.reglage(contexte, 'modele_transposition') or {}
    modele = str(saisie.get('valeur') or '').strip().lower()
    if modele not in MODELES_TRANSPOSITION:
        raise EntreeInvalide(
            "Aucun modèle de transposition n'est choisi : renseignez "
            f"« {_libelle_ecran('modele_transposition')} » (Isotrope, Hay-Davies "
            'ou Perez) avec sa source, dans les réglages de simulation. La série '
            "horizontale déposée ne se transpose pas vers le plan d'un pan "
            "sans un modèle choisi par la société, et aucun n'est choisi à "
            'sa place.', champ=CHAMP_MODELE)
    return modele


def _albedos(contexte):
    """Les douze albédos SAISIS et leur source — ou un refus nommé."""
    from .etapes.bifacial import _albedos_mensuels

    saisie = _etapes.reglage(contexte, 'albedo_mensuel')
    valeurs, _mode, motif = _albedos_mensuels(contexte)
    if not saisie or motif or any(v is None for v, _s in valeurs):
        from .etapes.bifacial import CLE_ALBEDO

        libelle = _libelle_ecran('albedo_mensuel')
        # Le motif de l'étape bifaciale cite encore la clé : on la remplace ici par le libellé de l'écran.
        detail = '' if not saisie else motif.replace(f'simulation.{CLE_ALBEDO}', libelle)
        raise EntreeInvalide(
            "Aucun albédo mensuel n'est saisi avec sa source : renseignez "
            f"« {libelle} » dans les réglages de simulation. "
            "La composante réfléchie par le sol ne se calcule pas sans lui, et "
            "l'albédo 0,25 que pvlib prend par défaut n'est jamais repris. "
            f'{detail}'.strip(), champ=CHAMP_ALBEDO)
    return [float(v) for v, _s in valeurs], saisie.get('source')


def _decalage_minutes(serie):
    heure = ((serie.get('meteo') or {}).get('heure') or {})
    decalages = list(heure.get('decalage_minutes') or [])
    if len(decalages) != 1:
        declares = ' ; '.join(f'{valeur} min' for valeur in decalages) or 'aucun'
        raise EntreeInvalide(
            f"La série météo horizontale déclare {len(decalages)} décalages "
            f"horaires par rapport à l'heure UTC ({declares}) : la position du "
            "soleil se calcule sur UN décalage, et choisir l'heure d'été ou "
            "d'hiver à la place du fichier décalerait le soleil en silence. "
            'Corrigez le décalage horaire du fichier météo.',
            champ=CHAMP_DECALAGE)
    return int(decalages[0])


#: Revue lot 6 (ACAL1715) — l'INSTANT où le soleil est placé pour une heure de
#: série, en minutes après l'horodatage. Un fichier horaire : le milieu de
#: l'heure (convention de l'atelier, DITE). L'année type PVGIS : l'instant que
#: PVGIS publie (``irradiance_time_offset``). Le même instant sert la
#: transposition ET les étapes qui placent le soleil (``etapes.instant_utc``).
INSTANT_MILIEU_DE_L_HEURE = {
    'minutes_apres_l_heure': 30,
    'source': "convention : milieu de l'heure de la série horaire",
    'hypothese': '',
}


def _instant_de_l_annee_type(decalage_h):
    """L'instant publié par PVGIS (arrondi à la minute, valeur exacte
    citée), ou le milieu de l'heure DIT comme une hypothèse."""
    if isinstance(decalage_h, (int, float)) and not isinstance(decalage_h, bool):
        return {'minutes_apres_l_heure': int(round(decalage_h * 60)),
                'source': 'PVGIS, inputs.location.irradiance_time_offset = %g h' % decalage_h,
                'hypothese': ''}
    return dict(INSTANT_MILIEU_DE_L_HEURE, source='', hypothese=(
        "PVGIS ne publie pas l'instant des valeurs de cette année type : le "
        "soleil est placé au milieu de chaque heure, par hypothèse."))


def refus_de_reglages(contexte):
    """ACAL1715 — les refus (``EntreeInvalide``) du modèle et de l'albédo NON
    saisis, dans cet ordre ; liste vide = transposable. Lu AVANT tout appel
    réseau par ``manquants_simulation``."""
    refus = []
    for lecteur in (_modele, _albedos):
        try:
            lecteur(contexte)
        except EntreeInvalide as manque:
            refus.append(manque)
    return refus


def transposer_annee_type(client, plan, contexte, horizon, compteur):
    """ACAL1715 — l'année météo TYPE de PVGIS (``ClientPvgis.tmy`` : global,
    direct normal et diffus HORIZONTAUX, heures UTC) transposée sur ``plan`` par
    :func:`transposer_serie_horizontale`. Un profil d'horizon du document reste
    à l'étape « horizon » (``usehorizon=0``, origine ``aucun``) ; sans lui, le
    modèle de terrain de PVGIS s'applique (``dem_pvgis``) — jamais les deux."""
    lat, lon = plan.get('lat'), plan.get('lon')
    rendu = client.tmy(lat=lat, lon=lon, utiliser_horizon=horizon is None)
    if not rendu.get('depuis_cache'):
        compteur['appels'] += 1
    points = [{'annee': p.get('annee'), 'mois': p['mois'], 'jour': p['jour'],
               'heure': p['heure'], 'ghi_w_m2': p.get('gh_w_m2'),
               'dni_w_m2': p.get('gb_n_w_m2'), 'dhi_w_m2': p.get('gd_h_w_m2'),
               't2m_c': p.get('t2m_c'), 'ws10m': p.get('ws10m')}
              for p in rendu.get('points') or []]
    meteo = {'service': 'tmy', 'base_rayonnement': rendu.get('base'),
             'base_demandee': rendu.get('base_demandee'),
             'base_meteo': rendu.get('base_meteo'), 'mode': 'tmy',
             'fenetre_annees': rendu.get('fenetre_annees'), 'annees': [],
             'point': {'lat': lat, 'lon': lon, 'altitude_m': None},
             'horizon': {'origine': 'aucun' if horizon is not None else 'dem_pvgis',
                         'hauteur_max_deg': None, 'base_horizon': None},
             'url': rendu.get('url'), 'obtenue_le': None,
             'depuis_cache': bool(rendu.get('depuis_cache')),
             'convention_azimut': CONVENTION_AZIMUT,
             'heure': {'base': BASE_HEURE_UTC, 'fuseau_site': None,
                       'decalage_minutes': [0]},
             'instant_soleil': _instant_de_l_annee_type(rendu.get('irradiance_time_offset_h'))}
    sortie = transposer_serie_horizontale(
        {'points': points, 'annees': [], 'meteo': meteo}, plan, contexte)
    return dict(sortie, service='tmy', url=rendu.get('url'),
                depuis_cache=bool(rendu.get('depuis_cache')))


def transposer_serie_horizontale(serie, plan, contexte):
    """La série de ``plan``, transposée depuis la série horizontale ``serie``.

    Returns:
        dict à la forme de ``lire_serie_meteo`` (composantes disponibles), dont
        ``meteo.transposition = {modele, reference, albedo: {valeur, source}}``.

    Raises:
        EntreeInvalide: modèle ou albédo absent, épingle sans GPS, plusieurs
            décalages — le champ fautif est nommé.
    """
    modele = _modele(contexte)
    albedos, source_albedo = _albedos(contexte)
    lat, lon = plan.get('lat'), plan.get('lon')
    if lat is None or lon is None:
        raise EntreeInvalide(
            "Le site n'a pas de point GPS : la position du soleil, donc la "
            "transposition vers le plan, se calcule à une latitude et une "
            "longitude. Posez l'épingle du site.",
            champ='site.pin')
    instant_soleil = (serie.get('meteo') or {}).get('instant_soleil') or INSTANT_MILIEU_DE_L_HEURE
    vers_utc = datetime.timedelta(minutes=instant_soleil['minutes_apres_l_heure'] - _decalage_minutes(serie))
    points = [p for p in (serie.get('points') or []) if isinstance(p, dict)]
    instants, zeniths, azimuts = [], [], []
    for point in points:
        instant = datetime.datetime(point['annee'], point['mois'], point['jour'],
                                    point['heure'], tzinfo=datetime.timezone.utc) + vers_utc
        soleil = position_solaire(
            float(lat), float(lon), annee=instant.year, mois=instant.month,
            jour=instant.day, heure_utc=instant.hour + instant.minute / 60.0)
        instants.append(instant)
        zeniths.append(soleil.zenith_deg)
        # pvlib compte l'azimut en boussole (0 = Nord, 180 = Sud).
        azimuts.append((soleil.azimut_depuis_sud_deg + 180.0) % 360.0)

    decomposition = None
    if serie.get('a_decomposer'):
        # ACAL456 — dni/dhi déduits du global AVANT la transposition, par le
        # modèle SAISI (jamais choisi à la place de la société).
        from . import decomposition as _decomp
        nom = str((_etapes.reglage(contexte, 'modele_decomposition') or {})
                  .get('valeur') or '').strip().lower()
        if nom not in _decomp.MODELES_DECOMPOSITION:
            raise EntreeInvalide(
                "Aucun modèle de décomposition n'est choisi : renseignez "
                f"« {_libelle_ecran('modele_decomposition')} » (Erbs ou DISC) "
                'avec sa source, dans les réglages de simulation. Le fichier ne '
                "porte que le global horizontal, et aucun modèle n'est choisi "
                'à la place de la société.', champ=_decomp.CHAMP_MODELE)
        dni, dhi = _decomp.deduire_direct_diffus(
            [p['ghi_w_m2'] for p in points], zeniths, instants, nom)
        points = [dict(p, dni_w_m2=a, dhi_w_m2=b)
                  for p, a, b in zip(points, dni, dhi)]
        decomposition = {'modele': nom, 'reference': _decomp.MODELES_DECOMPOSITION[nom],
                         'hypothese': _decomp.HYPOTHESE}

    import numpy as np
    import pandas as pd
    from pvlib import atmosphere, irradiance

    zenith = np.array(zeniths, dtype=float)
    rendu = irradiance.get_total_irradiance(
        float(plan.get('inclinaison_deg') or 0.0),
        (float(plan.get('azimut_pvgis_deg') or 0.0) + 180.0) % 360.0,
        zenith, np.array(azimuts, dtype=float),
        np.array([p['dni_w_m2'] for p in points], dtype=float),
        np.array([p['ghi_w_m2'] for p in points], dtype=float),
        np.array([p['dhi_w_m2'] for p in points], dtype=float),
        dni_extra=irradiance.get_extra_radiation(
            pd.DatetimeIndex(instants, tz='UTC')).to_numpy(),
        airmass=atmosphere.get_relative_airmass(zenith),
        albedo=np.array([albedos[p['mois'] - 1] for p in points], dtype=float),
        model=modele, model_perez=JEU_PEREZ)
    colonnes = {'gi_w_m2': 'poa_global', 'gb_i_w_m2': 'poa_direct',
                'gd_i_w_m2': 'poa_sky_diffuse', 'gr_i_w_m2': 'poa_ground_diffuse'}
    valeurs = {nous: np.asarray(rendu[eux], dtype=float)
               for nous, eux in colonnes.items()}
    # ACAL1715 — Perez divise par le diffus horizontal : à une heure sans diffus
    # (lever d'une année type), la part du ciel, qui lui est proportionnelle,
    # vaut EXACTEMENT 0 — le global du plan est alors direct + sol.
    sans_diffus = np.array([p['dhi_w_m2'] for p in points], dtype=float) == 0
    valeurs['gd_i_w_m2'] = np.where(sans_diffus, 0.0, valeurs['gd_i_w_m2'])
    valeurs['gi_w_m2'] = np.where(
        sans_diffus, valeurs['gb_i_w_m2'] + valeurs['gr_i_w_m2'], valeurs['gi_w_m2'])
    sortie = []
    for rang, point in enumerate(points):
        transpose = {cle: point[cle] for cle in ('annee', 'mois', 'jour', 'heure')}
        transpose['h_sun_deg'] = None
        for nous, serie_plan in valeurs.items():
            valeur = float(serie_plan[rang])
            if not math.isfinite(valeur):
                raise EntreeInvalide(
                    f'La transposition ({modele}) ne rend pas de nombre pour '
                    f"« {nous} » à {instants[rang].strftime('%Y-%m-%dT%H:%M:%S')} UTC.",
                    champ='meteo.transposition')
            transpose[nous] = valeur
        transpose['t2m_c'] = point.get('t2m_c')
        transpose['ws10m'] = point.get('ws10m')
        sortie.append(transpose)

    meteo = copy.deepcopy(serie.get('meteo') or {})
    meteo['transposition'] = {
        'modele': modele, 'reference': MODELES_TRANSPOSITION[modele],
        'albedo': {'valeur': albedos, 'source': source_albedo},
        'instant_soleil': dict(instant_soleil)}
    if decomposition:
        meteo['decomposition'] = decomposition
    annees = list(serie.get('annees') or [])
    return {'service': 'fichier', 'plan_des_donnees': 'plan', 'points': sortie,
            'composantes_disponibles': True, 'motif_composantes': None,
            'serie_horaire': _bloc_serie(sortie, annees, None, composantes=True),
            'meteo': meteo, 'annees': annees, 'url': None,
            'depuis_cache': False, 'identite': serie.get('identite')}

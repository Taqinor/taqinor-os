"""ACAL468 — le BALAYAGE d'orientation d'un pan libre (inclinaison × azimut).

Contrat ``contract_samples/calepinage_balayage.json`` (ACAL388). Pour chaque
point de la grille, la simulation COMPLÈTE (chaîne de pertes comprise) est
rejouée sur une COPIE du document où le pan porte l'inclinaison et l'azimut
du point, avec le MÊME ``ClientPvgis`` — donc son cache : un couple distinct
= un appel PVGIS, un rejeu dans le TTL = zéro. RIEN n'est écrit au
calepinage (``enregistrer=False``) ; seul le balayage mené à son terme y est
RANGÉ (``dernier_balayage``, R27-8) pour être relu à la réouverture.

Un pan dont l'orientation est un CHOIX : surface de pose (champ au sol,
ombrière) ou toit plat à châssis. Un pan à pente imposée par le toit
(``roofType`` « pitched »), une façade ou une pose est-ouest est refusé.
Axes pris en charge ici : ``inclinaison_deg`` et ``azimut_deg`` (boussole,
180 = Sud, comme ``pose.pans[].azimut_deg``) et, depuis ACAL477,
``ratio_dc_ac`` : la chaîne est rejouée sur la MÊME météo (mêmes appels,
zéro de plus) avec la puissance AC de l'onduleur remise à l'échelle
(kWc ÷ ratio ; la fiche réelle reste celle de la courbe de rendement et de
la fenêtre MPPT). ``ecretage_pct`` est celui de l'étape « écrêtage ».
"""
from __future__ import annotations

import contextlib
import copy
import functools
import types

from .pvgis_serie import CACHE_MAX

__all__ = ['AXES_PRIS_EN_CHARGE', 'BalayageInvalide', 'MOTIF_BALAYAGE_PERIME', 'balayer', 'dernier_balayage_servi',
           'ranger_balayage', 'suite_du_balayage', 'valider_demande']

AXES_PRIS_EN_CHARGE = ('inclinaison_deg', 'azimut_deg', 'ratio_dc_ac')
_BORNES = {'inclinaison_deg': (0.0, 90.0), 'azimut_deg': (0.0, 360.0)}
MENTION_RATIO = "onduleur de même fiche remis à l'échelle — hypothèse"
_EPSILON = 1e-9
#: Lot 64 — les cases suivantes dont la série PVGIS part pendant le calcul de la case en cours : 3,
#: pour que la case en cours et les suivantes tiennent dans les 4 fils `pvgis_serie.ANTICIPATIONS_SIMULTANEES`.
CASES_ANTICIPEES = 3


class BalayageInvalide(ValueError):
    """Une demande refusée : ``champ`` dit où (jamais un refus générique).

    ``forme`` = la FORME du corps viole le schéma publié (400) ; sinon le
    refus tient au document ou à une contrainte croisée que le schéma ne peut
    pas dire (409, comme ``refuser_caractere_interdit``) — api-fuzz #1512.
    """

    def __init__(self, message, *, champ='', forme=False):
        super().__init__(message)
        self.champ = champ
        self.forme = forme


def _nombre(valeur, champ):
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        raise BalayageInvalide('Un nombre est attendu.', champ=champ,
                               forme=True)
    return float(valeur)


def _forme_de_l_axe(axe, indice):
    """``(nom, min, max, pas)`` ou refus de FORME (400) : ce que le schéma
    publié dit d'un axe (``views/balayage._AXES_RESSERRES``)."""
    base = 'axes[%d]' % indice
    if not isinstance(axe, dict):
        raise BalayageInvalide("Un axe est un objet {nom, min, max, pas}.",
                               champ=base, forme=True)
    nom = axe.get('nom')
    if nom not in AXES_PRIS_EN_CHARGE:
        raise BalayageInvalide(
            'Axe inconnu : %r (attendu : %s).'
            % (nom, ', '.join(AXES_PRIS_EN_CHARGE)), champ=base + '.nom',
            forme=True)
    mini = _nombre(axe.get('min'), base + '.min')
    maxi = _nombre(axe.get('max'), base + '.max')
    pas = _nombre(axe.get('pas'), base + '.pas')
    if pas <= 0:
        raise BalayageInvalide('Le pas doit être strictement positif.',
                               champ=base + '.pas', forme=True)
    return nom, mini, maxi, pas


def _valeurs_de_l_axe(axe, indice):
    base = 'axes[%d]' % indice
    nom, mini, maxi, pas = _forme_de_l_axe(axe, indice)
    if mini > maxi:
        raise BalayageInvalide('min dépasse max.', champ=base + '.min')
    bas, haut = _BORNES.get(nom, (None, None))
    if nom == 'ratio_dc_ac':
        if mini <= 0:
            raise BalayageInvalide('Le ratio DC/AC doit être positif.',
                                   champ=base + '.min')
    elif mini < bas or maxi > haut:
        raise BalayageInvalide('%s doit rester dans [%g ; %g].'
                               % (nom, bas, haut), champ=base + '.min')
    nombre = int((maxi - mini) / pas + _EPSILON) + 1
    if nombre > CACHE_MAX:
        raise BalayageInvalide(
            "Trop de valeurs sur l'axe (%d > %d)." % (nombre, CACHE_MAX),
            champ=base + '.pas')
    return nom, [round(mini + i * pas, 6) for i in range(nombre)]


def _mois_du_critere(corps):
    """ACAL812 — le mois SAISI du critère ``{nom: 'mois', mois}`` (jamais
    deviné), ou ``None`` sans critère ; refus de FORME (400) nommé sinon."""
    critere = corps.get('critere')
    if critere is None:
        return None
    mois = critere.get('mois') if isinstance(critere, dict) else None
    if not isinstance(critere, dict) or critere.get('nom') != 'mois':
        raise BalayageInvalide("Le critère est {nom: 'mois', mois: 1 à 12}.",
                               champ='critere', forme=True)
    if isinstance(mois, bool) or not isinstance(mois, int) or not 1 <= mois <= 12:
        raise BalayageInvalide('Le mois est un entier de 1 à 12.',
                               champ='critere.mois', forme=True)
    return mois


def _energie_du_mois(production, mois):
    """``p50_mois_kwh`` (``production.mensuel[mois-1]``) et
    ``rendement_mois_kwh_kwc`` (÷ ``production.total.kwc``), ``None`` si l'un
    manque — de la MÊME simulation, aucun appel de plus."""
    mensuel = production.get('mensuel') or []
    ligne = mensuel[mois - 1] if len(mensuel) >= mois else None
    p50 = ligne.get('p50_kwh') if isinstance(ligne, dict) else None
    kwc = (production.get('total') or {}).get('kwc')
    valide = (isinstance(p50, (int, float)) and isinstance(kwc, (int, float))
              and kwc > 0)
    return {'p50_mois_kwh': p50,
            'rendement_mois_kwh_kwc': round(p50 / kwc, 3) if valide else None}


def _cible(layout, pan, *, par_cle=False):
    """``(rangée de pans_du_document, objet du document porteur)``."""
    from apps.ventes.services import pans_du_document

    pans = pans_du_document(layout)
    ligne = None
    if isinstance(pan, bool) or pan is None:
        pan = None
    elif (not par_cle and isinstance(pan, str)
          and pan.strip().isdigit()):
        pan = int(pan.strip())
    if isinstance(pan, int):
        if 1 <= pan <= len(pans):
            ligne = pans[pan - 1]
    elif isinstance(pan, str):
        ligne = next((p for p in pans
                      if pan in (p['cle'], p['libelle'])), None)
    if ligne is None:
        raise BalayageInvalide(
            'Pan introuvable dans le document : %r.' % (pan,), champ='pan')
    if ligne['kind'] == 'facade':
        raise BalayageInvalide(
            "Une façade n'a pas d'orientation à balayer.", champ='pan')
    if ligne['kind'] == 'toit':
        zones = (layout.get('zones') or layout.get('areas')
                 or layout.get('pans') or [])
        for index, zone in enumerate(zones):
            if (isinstance(zone, dict) and str(
                    zone.get('id') or 'zone-%d' % (index + 1))
                    == ligne['cle']):
                geo = zone.get('geometry')
                if isinstance(geo, dict) and geo.get('family') == 'eastwest':
                    raise BalayageInvalide(
                        'Un pan est-ouest porte deux faces : son orientation '
                        "n'est pas un choix unique.", champ='pan')
                if str(zone.get('roofType') or '').lower() == 'pitched':
                    raise BalayageInvalide(
                        "La pente de ce pan est imposée par le toit : rien "
                        "à balayer.", champ='pan')
                return ligne, zone
    else:
        for index, surface in enumerate(layout.get('poseSurfaces') or []):
            if (isinstance(surface, dict) and str(
                    surface.get('id') or 'surface-%d' % (index + 1))
                    == ligne['cle']):
                return ligne, surface
    raise BalayageInvalide('Pan introuvable dans le document : %r.' % (pan,),
                           champ='pan')


def pans_optimisables(layout):
    """Lot 42 (R42-12) — ``[{numero, cle, libelle, optimisable, motif}]`` : chaque pan du
    document, dans l'ordre du numéro que « Optimiser » envoie, avec ce que le
    balayage lui répondrait (:func:`_cible`, la MÊME règle). L'écran ne propose
    pas une grille que le serveur refuserait ; ``motif`` est la phrase du refus,
    nul quand le pan est libre. Lecture pure, aucune requête."""
    from apps.ventes.services import pans_du_document

    document = layout if isinstance(layout, dict) else {}
    servis = []
    for numero, pan in enumerate(pans_du_document(document), start=1):
        try:
            _cible(document, numero)
            motif = None
        except BalayageInvalide as refus:
            motif = str(refus)
        servis.append({'numero': numero, 'cle': pan['cle'], 'libelle': pan['libelle'],
                       'optimisable': motif is None, 'motif': motif})
    return servis


def valider_demande(layout, corps):
    """``(cle du pan, [(axe, valeurs)])`` ou ``BalayageInvalide`` nommé."""
    if not isinstance(corps, dict):
        raise BalayageInvalide('Le corps doit être un objet.', champ='',
                               forme=True)
    axes = corps.get('axes')
    if not isinstance(axes, list) or not axes:
        raise BalayageInvalide('Au moins un axe est attendu.', champ='axes',
                               forme=True)
    # La FORME d'abord (400), le document et les contraintes croisées ensuite
    # (409) : un corps mal formé est nommé comme tel, quel que soit le toit.
    for indice, axe in enumerate(axes):
        _forme_de_l_axe(axe, indice)
    _mois_du_critere(corps)
    if not isinstance(layout, dict):
        raise BalayageInvalide("Le calepinage n'a pas de conception.",
                               champ='pan')
    ligne, _objet = _cible(layout, corps.get('pan'))
    vus, balayes, total = set(), [], 1
    for indice, axe in enumerate(axes):
        nom, valeurs = _valeurs_de_l_axe(axe, indice)
        if nom in vus:
            raise BalayageInvalide('Axe répété : %s.' % nom,
                                   champ='axes[%d].nom' % indice)
        vus.add(nom)
        total *= len(valeurs)
        if total > CACHE_MAX:
            raise BalayageInvalide(
                'Trop de points (%d > %d) : le cache évincerait ses propres '
                'réponses.' % (total, CACHE_MAX), champ='axes')
        balayes.append((nom, valeurs))
    return ligne['cle'], balayes


def _points_de_la_grille(axes):
    """Le produit cartésien, une ligne ``{axe: valeur}`` par point."""
    points = [{}]
    for nom, valeurs in axes:
        points = [dict(p, **{nom: v}) for p in points for v in valeurs]
    return points


def _appliquer_point(layout, pan, point):
    """Une COPIE du document où le pan porte l'orientation du point."""
    copie = copy.deepcopy(layout)
    ligne, objet = _cible(copie, pan, par_cle=True)
    incl = point.get('inclinaison_deg')
    azim = point.get('azimut_deg')
    if ligne['kind'] == 'toit':
        geo = objet.get('geometry')
        if incl is not None:
            objet['pitchDeg'] = incl
            if isinstance(geo, dict):
                geo['tiltDeg'] = incl
        if azim is not None:
            objet['facingAzimuthDeg'] = azim
            if isinstance(geo, dict):
                geo['azimuthDeg'] = azim
    else:
        if incl is not None:
            objet['tiltDeg'] = incl
        if azim is not None:
            # ACAL921 (D-ACAL-300) — ``rowAzimuthDeg`` EST la face (180 = sud).
            objet['rowAzimuthDeg'] = azim
    return copie


def _appels_irradiance(client):
    """Les appels RÉELS (hors cache) d'irradiance faits par ce client."""
    return sum(1 for url in client.urls_appelees
               if url and '/seriescalc?' in url)


def _onduleur_au_ratio(calepinage, layout, materiel):
    """``(materiel de base, kWc, nombre)`` ou refus nommé (ACAL477)."""
    from .chaines import evaluer_onduleurs
    from .electrique import conception_du_calepinage

    conception, resolu, _donnees, _doc = conception_du_calepinage(
        calepinage, layout=layout, materiel=materiel)
    evaluation = evaluer_onduleurs(conception)
    if (evaluation is None or not evaluation.nombre
            or not (evaluation.ac_kw_unitaire or 0) > 0):
        raise BalayageInvalide(
            "Faire varier le rapport panneaux / onduleur exige un onduleur "
            "désigné avec sa puissance AC : désignez-le à l'étape Électrique.",
            champ='electrique.onduleurs')
    return resolu, evaluation.puissance_dc_kwc, evaluation.nombre


def _ligne_ratio(ratio, kwc, nombre, cascade):
    """``ecretage_pct`` de l'étape « écrêtage » (jamais recalculé), le
    marquage hors bornes du noyau et la mention d'hypothèse."""
    from core.electrique.onduleurs import ratios

    valeur = ratios(kwc, kwc / ratio)[0]
    etape = next((e for e in (cascade or {}).get('etapes') or ()
                  if e.get('etape') == 'ecretage'), None)
    entree = (etape or {}).get('entree') or {}
    return {'ecretage_pct': entree.get('ecretage_pct'),
            'ratio_hors_bornes': (valeur.valeur is not None
                                  and not valeur.dans_bornes),
            'mention_ratio': MENTION_RATIO}


def simuler_a_blanc(cal, *, variante, client, **extra):
    """La simulation complète d'UN point de balayage, SANS écriture (rien sur le
    calepinage, aucun statut) : ``forcer=True, enregistrer=False``. Sert aussi
    l'écrêtage d'un onduleur imposé (``ecretage_devis``, même nature : la pose
    rejouée avec un autre onduleur, comme l'axe ``ratio_dc_ac``)."""
    from .simulation import simuler_calepinage
    return simuler_calepinage(cal, forcer=True, client=client,
                              enregistrer=False, variante=variante, **extra)


def _lectures_communes(cal, memoire):
    """Lot 54 (ACAL2115, rejeu 23) — ce qu'une case ne change PAS (seuls l'inclinaison et l'azimut
    du pan bougent) : le matériel du catalogue (la même résolution que
    ``electrique.conception_du_calepinage``), les réglages société et la météo déposée. Lus à la
    PREMIÈRE case dans ``memoire`` (locale à UN appel de :func:`balayer`, jamais un cache global),
    puis rendus en COPIE à chaque case : une case ne peut pas altérer la suivante, chiffres inchangés."""
    from . import electrique, simulation

    if not memoire:
        memoire.update(
            materiel=electrique.resoudre_materiel(getattr(cal, 'company', None),
                                                  dict(electrique.entree_stockee(cal)), calepinage=cal),
            reglages=electrique.parametres_societe(cal), meteo=simulation._serie_meteo_deposee(cal))
    meteo = copy.deepcopy(memoire['meteo'])
    return {'materiel': copy.deepcopy(memoire['materiel']), 'reglages': copy.deepcopy(memoire['reglages']),
            'lire_meteo': lambda _cal: meteo}


def _simuler_point(cal, *, variante, client, communs=None, **extra):
    """R42-19 — UN point de balayage : :func:`simuler_a_blanc` SANS les
    comparaisons facultatives (l'autre base, PVcalc, NASA POWER), refaites à
    chaque point alors qu'aucune ne nourrit un chiffre de la grille. Elles
    coûtaient jusqu'à 3 appels réseau par point : la grille par défaut (12
    points) dépassait le temps permis. Les chiffres rendus sont les mêmes.
    Lot 54 — ``communs`` (la mémoire du balayage) : les lectures sans angle,
    faites une fois (:func:`_lectures_communes`) ; ``extra`` l'emporte (matériel au ratio)."""
    partages = _lectures_communes(cal, communs) if communs is not None else {}
    return simuler_a_blanc(cal, variante=variante, client=client,
                           comparer=False, **dict(partages, **extra))


_LIBELLES_AXE = {'inclinaison_deg': 'inclinaison {}°', 'azimut_deg': 'azimut {}°',
                 'ratio_dc_ac': 'rapport DC/AC {}'}
#: ACAL2115 — pourquoi un balayage s'arrête avant la fin (``arret()`` de :func:`balayer`).
ARRET_TEMPS, ARRET_SUIVI = 'temps', 'suivi'


def _libelle_point(point):
    """« inclinaison 35°, azimut 180° » : la case dite en clair (virgule décimale)."""
    return ', '.join(_LIBELLES_AXE.get(nom, nom + ' {}').format(
        ('%g' % valeur).replace('.', ',')) for nom, valeur in point.items())


def _manque(points, faits, raison):
    """ACAL2115 — ``None`` si toutes les cases sont calculées, sinon les cases
    manquantes et LA phrase qui les dit (jamais « interrompu » sans rien)."""
    restes = points[faits:]
    if not restes:
        return None
    cause = ("l'écran ne suivait plus le balayage, il a été arrêté" if raison == ARRET_SUIVI
             else 'le temps permis est atteint')
    # Lot 52 (point 2) — avec moins de deux cases, rien n'est comparé : jamais « optimum ».
    suite = ('L’optimum affiché est celui des cases calculées ; réduisez' if faits > 1
             else 'Il faut au moins deux cases calculées pour les comparer : réduisez')
    motif = ('%d case%s sur %d calculée%s : %s avant %s. %s la grille puis relancez pour les autres.') % (
        faits, 's' if faits > 1 else '', len(points), 's' if faits > 1 else '', cause,
        ' ; '.join(_libelle_point(p) for p in restes), suite)
    return {'cases': restes, 'raison': raison or ARRET_TEMPS, 'motif': motif}


def _ecart_circulaire(nom, a, b):
    ecart = abs(a - b)
    return min(ecart, 360.0 - ecart) if nom == 'azimut_deg' else ecart


def _ordre_depuis_la_pose(axes, ligne):
    """Lot 52 (point 2) — l'ordre de CALCUL des cases : d'abord la case de la pose actuelle (sur
    chaque axe, la valeur de la grille la plus proche de ``ligne[axe]`` du document ; un axe sans
    valeur lue, comme ``ratio_dc_ac``, ne compte pas dans la distance), puis les cases les plus proches
    d'elle (distance en pas de grille), à égalité dans l'ordre de la grille. Ainsi un balayage arrêté
    avant la fin contient TOUJOURS la référence. Rend les indices de :func:`_points_de_la_grille`."""
    rangs = []
    for nom, valeurs in axes:
        actuelle = ligne.get(nom) if nom in _BORNES else None
        if isinstance(actuelle, bool) or not isinstance(actuelle, (int, float)):
            rangs.append([0] * len(valeurs))
            continue
        proche = min(range(len(valeurs)), key=lambda i: _ecart_circulaire(nom, valeurs[i], actuelle))
        rangs.append([i - proche for i in range(len(valeurs))])
    distances = [0]
    for decalages in rangs:  # même produit cartésien que _points_de_la_grille
        distances = [d + k * k for d in distances for k in decalages]
    return sorted(range(len(distances)), key=distances.__getitem__)


def _pose_de_reference(axes, ligne):
    """Lot 54 (ACAL2115, rejeu 23) — la case de la POSE ACTUELLE : sur chaque axe balayé, la valeur
    du document (``pans_du_document`` : ``inclinaison_deg``, ``azimut_deg`` boussole). ``None`` quand
    une valeur manque ou qu'un axe n'est pas une orientation (``ratio_dc_ac`` : rien de posé à lire) :
    aucune valeur n'est devinée, l'ordre seul s'applique alors."""
    point = {}
    for nom, _valeurs in axes:
        actuelle = ligne.get(nom) if nom in _BORNES else None
        if isinstance(actuelle, bool) or not isinstance(actuelle, (int, float)):
            return None
        point[nom] = round(float(actuelle) % 360.0 if nom == 'azimut_deg' else float(actuelle), 6)
    return point


def _points_dans_l_ordre(axes, ligne):
    """Lot 54 — ``(ordre, points, reference)`` : les cases dans l'ordre de CALCUL. La pose actuelle
    passe EN PREMIER ; absente de la grille (25° avec un pas de 20 : 15 / 35), elle y est AJOUTÉE en
    tête (indice ``-1`` de ``ordre``) : l'optimum se compare à ce qui est posé, même arrêté à une case."""
    grille_entiere = _points_de_la_grille(axes)
    ordre = _ordre_depuis_la_pose(axes, ligne)
    points = [grille_entiere[i] for i in ordre]
    reference = _pose_de_reference(axes, ligne)
    if reference is not None and not (points and all(
            _ecart_circulaire(nom, points[0][nom], reference[nom]) < 1e-6 for nom in reference)):
        points, ordre = [reference] + points, [-1] + ordre
    return ordre, points, reference


def balayer(calepinage, corps, *, client=None, simuler=None,
            progression=None, materiel=None, arret=None, interruptions=(), deja=None):
    """Le résultat au contrat : ``{grille, optimum, appels_pvgis, complete,
    socle_manquant, etat}``. Aucune écriture.

    ``simuler(calepinage, variante=…, client=…)`` est injectable (tests) ;
    par défaut :func:`_simuler_point` (R42-19). ``complete`` n'est vrai que si TOUS
    les points sont complets ; ``socle_manquant`` en est l'union (D-ACAL-7).

    ACAL2115 — ``arret()`` est lu AVANT chaque case : une raison (``ARRET_TEMPS``,
    ``ARRET_SUIVI``) arrête la grille, plus aucun calcul ni appel PVGIS ; une
    exception de ``interruptions`` levée PENDANT une case l'arrête aussi (temps).
    Les cases faites sont rendues (``etat: 'partiel'``) et ``manque`` dit le reste.
    Lot 63 — ``deja`` (:func:`suite_du_balayage` d'un tour précédent) : ses cases sont REPRISES
    telles quelles (ni calcul ni appel PVGIS), le calcul reprend à la première case manquante.
    """
    from .pvgis_serie import ClientPvgis

    layout = getattr(calepinage, 'roof_layout', None)
    pan, axes = valider_demande(layout, corps)
    mois = _mois_du_critere(corps)
    client = client if client is not None else ClientPvgis()
    if simuler is None:  # Lot 54 — la mémoire de CE balayage (lectures sans angle, une fois)
        simuler = functools.partial(_simuler_point, communs={})

    deja = deja if isinstance(deja, dict) else {}
    grille, complete, socle = [], deja.get('complete', True) is not False, list(deja.get('socle_manquant') or ())
    cible = _cible(layout, pan, par_cle=True)[0]
    ordre, points, reference = _points_dans_l_ordre(axes, cible)
    avec_ratio = any(nom == 'ratio_dc_ac' for nom, _v in axes)
    if avec_ratio:
        base, kwc, nombre = _onduleur_au_ratio(calepinage, layout, materiel)
    raison, en_cours = None, [0]
    restes = [p for p in points if _ligne_deja_faite(deja.get('grille'), p) is None]
    with _series_des_cases_suivantes(client, cible, lambda: restes[en_cours[0] + 1:en_cours[0] + 1 + CASES_ANTICIPEES]):
        for index, point in enumerate(points):
            reprise = _ligne_deja_faite(deja.get('grille'), point) if len(grille) == index else None
            if reprise is not None:  # Lot 63 — case faite au tour d'avant : reprise telle quelle
                grille.append(reprise)
                continue
            raison = arret() if arret is not None else None
            if raison:
                break
            en_cours[0] = next((i for i, p in enumerate(restes) if p is point), en_cours[0])
            fantome = types.SimpleNamespace(
                roof_layout=_appliquer_point(layout, pan, point),
                resultat=None, pk=None)
            extra = {}
            if avec_ratio:
                ratio = point['ratio_dc_ac']
                extra['materiel'] = dict(base, onduleur=dict(
                    base.get('onduleur') or {}, ac_kw=kwc / ratio / nombre))
            try:
                sortie = simuler(calepinage, variante=fantome, client=client, **extra)
            except tuple(interruptions):
                raison = ARRET_TEMPS
                break
            total = sortie['blocs']['production']['total']
            ligne = dict(point, p50_kwh=total.get('p50_kwh'),
                         rendement_specifique_kwh_kwc=total.get(
                             'specific_yield_kwh_kwc'))
            if mois is not None:
                ligne.update(_energie_du_mois(sortie['blocs']['production'], mois))
            if avec_ratio:
                ligne.update(_ligne_ratio(point['ratio_dc_ac'], kwc, nombre,
                                          sortie['blocs'].get('cascade')))
            grille.append(ligne)
            complete = complete and bool(total.get('complete'))
            for manque in total.get('socle_manquant') or ():
                if manque not in socle:
                    socle.append(manque)
            if progression is not None:
                progression(5 + int(90 * (index + 1) / len(points)))
    if reference is not None and grille:  # Lot 54 — la 1re case calculée EST la pose actuelle
        grille[0]['reference'] = True
    # Lot 52 — rendue dans l'ordre de la grille (la pose actuelle ajoutée en tête), chiffres inchangés.
    grille = [ligne for _i, ligne in sorted(zip(ordre, grille), key=lambda paire: paire[0])]
    classables = [ligne for ligne in grille
                  if isinstance(ligne['rendement_specifique_kwh_kwc'],
                                (int, float))]
    optimum = (max(classables,
                   key=lambda ligne: ligne['rendement_specifique_kwh_kwc'])
               if classables else None)
    resultat = {'grille': grille, 'optimum': optimum,
                'appels_pvgis': _appels_irradiance(client) + int(deja.get('appels_pvgis') or 0),
                'complete': complete, 'socle_manquant': socle,
                'etat': 'partiel' if len(grille) < len(points) else 'done',
                'manque': _manque(points, len(grille), raison)}
    if mois is not None:
        resultat.update(_optimum_du_mois(grille, optimum))
    return resultat


def _plan_au_point(plan, ligne, point):
    """Lot 64 — le plan de la case ``point`` deviné depuis celui d'une case calculée : seul le pan
    balayé (``cle_pan`` = la clé de :func:`_cible`) prend l'inclinaison et l'azimut du point."""
    from .pvgis_serie import azimut_pvgis

    if plan.get('cle_pan') != ligne['cle'] or plan.get('parent') is not None:
        return plan
    plan = dict(plan, inclinaison_deg=point.get('inclinaison_deg', plan.get('inclinaison_deg')))
    if point.get('azimut_deg') is not None:
        plan.update(azimut_deg=point['azimut_deg'], azimut_pvgis_deg=azimut_pvgis(point['azimut_deg']))
    return plan


@contextlib.contextmanager
def _series_des_cases_suivantes(client, ligne, suivantes):
    """Lot 64 (rejeu 29) — pendant le calcul d'une case, les séries PVGIS des
    :data:`CASES_ANTICIPEES` cases suivantes partent déjà (``ClientPvgis.anticiper``, R27-7 : pool
    borné, cadence 30/s du client) : l'attente réseau se recouvre avec le calcul au lieu de s'y
    ajouter. Une demande n'est consommée que par LA demande identique (clé de cache) : chiffres et
    appels inchangés ; une demande pas encore partie quand le balayage s'arrête est annulée."""
    vrai = getattr(client, 'anticiper', None)
    if vrai is None or not hasattr(client, '_anticipees'):
        yield
        return

    def anticiper(plan, plans, decision, document, fichier, comparer):
        vrai(plan, plans, decision, document, fichier, comparer)
        for point in suivantes():
            vrai(_plan_au_point(plan, ligne, point), [_plan_au_point(p, ligne, point) for p in plans],
                 decision, document, fichier, False)

    client.anticiper = anticiper
    try:
        yield
    finally:
        del client.anticiper
        for cle, future in list(client._anticipees.items()):
            if future.cancel():
                client._anticipees.pop(cle, None)


def _ligne_deja_faite(lignes, point):
    """Lot 63 — la ligne publiée de ``point`` au tour d'avant (copie, sans ``reference`` : la
    référence est reposée sur la 1re case), ou ``None``."""
    for ligne in lignes or ():
        if isinstance(ligne, dict) and all(
                isinstance(ligne.get(nom), (int, float)) and _ecart_circulaire(nom, ligne[nom], valeur) < 1e-6
                for nom, valeur in point.items()):
            return {cle: valeur for cle, valeur in ligne.items() if cle != 'reference'}
    return None


def suite_du_balayage(resultat):
    """Lot 63 (ACAL2115) — ce qu'un balayage arrêté au temps permis transmet au tour suivant
    (``deja`` de :func:`balayer`) : ses cases publiées, ``complete``, ``socle_manquant`` et ses
    appels PVGIS. La phrase de ``manque`` dit que le balayage se POURSUIT (rien à relancer)."""
    manque = resultat['manque']
    faits, restes = len(resultat['grille']), len(manque['cases'])
    manque['motif'] = ('%d case%s sur %d calculée%s : le balayage se poursuit pour %s, '
                       'elles s’affichent ici à mesure.') % (
        faits, 's' if faits > 1 else '', faits + restes, 's' if faits > 1 else '',
        'les %d autres' % restes if restes > 1 else 'la dernière')
    return {cle: resultat[cle] for cle in ('grille', 'complete', 'socle_manquant', 'appels_pvgis')}


#: Lot 63 (R27-8) — la phrase d'un dernier balayage relu dont la pose a changé depuis.
MOTIF_BALAYAGE_PERIME = ('Ce balayage date d’avant la dernière modification de la pose : ses chiffres peuvent ne plus '
                         'correspondre au calepinage actuel. Relancez-le pour les mettre à jour.')


def ranger_balayage(calepinage, corps, resultat, empreinte):
    """Lot 63 (R27-8) — range le balayage mené à son terme sur ``calepinage`` (``update()`` : ni
    ``updated_at`` ni version, aucune géométrie touchée) : son critère, ses axes, sa date, le résultat
    publié TEL QUEL et ``empreinte`` (``layout_hash`` de la pose balayée). Le précédent est remplacé."""
    from django.utils import timezone

    from ..models import Calepinage

    corps = corps if isinstance(corps, dict) else {}
    Calepinage.objects.filter(pk=calepinage.pk, company_id=calepinage.company_id).update(dernier_balayage={
        'le': timezone.now().isoformat(), 'pan': corps.get('pan'), 'critere': corps.get('critere'),
        'axes': corps.get('axes'), 'empreinte': empreinte or '', 'resultat': resultat})


def dernier_balayage_servi(calepinage):
    """Lot 63 (R27-8) — le dernier balayage rangé, servi au détail (``calepinage_detail.json``) :
    ``{le, pan, critere, axes, resultat, perime, motif_perime}`` ; ``perime`` vrai quand la pose a
    changé depuis (``layout_hash`` ≠ empreinte rangée). ``None`` = jamais balayé."""
    range_ = getattr(calepinage, 'dernier_balayage', None)
    if not isinstance(range_, dict) or not isinstance(range_.get('resultat'), dict):
        return None
    perime = (range_.get('empreinte') or '') != (getattr(calepinage, 'layout_hash', '') or '')
    servi = {cle: range_.get(cle) for cle in ('le', 'pan', 'critere', 'axes', 'resultat')}
    return dict(servi, perime=perime, motif_perime=MOTIF_BALAYAGE_PERIME if perime else None)


def valider_objectif(calepinage, corps):
    """ACAL835 — ``(cible_pct, charge, production, n0)`` de
    ``{objectif: {critere: 'couverture', cible_pct}}`` : FORME refusée en 400
    (nommée), simulation stockée inutilisable en 409 (``cible_couverture``)."""
    from .. import selectors
    from . import cible_couverture as _cible_couverture

    objectif = corps.get('objectif') if isinstance(corps, dict) else None
    if not isinstance(objectif, dict) or objectif.get('critere') != 'couverture':
        raise BalayageInvalide("L'objectif attendu est un critère « couverture » "
                               'avec sa cible en pourcentage.', champ='objectif.critere', forme=True)
    cible = _nombre(objectif.get('cible_pct'), 'objectif.cible_pct')
    if not 0 < cible <= 100:
        raise BalayageInvalide('La cible est un pourcentage de ]0 ; 100].',
                               champ='objectif.cible_pct', forme=True)
    servi = selectors.resultat_servi(calepinage)
    serie = (getattr(calepinage, 'resultat', None) or {}).get('serie_horaire')
    n0 = selectors.mesures_du_calepinage(calepinage).get('modules')
    charge, production = _cible_couverture.lire_socle(servi, serie, n0)
    return cible, charge, production, n0


def balayer_objectif(calepinage, corps, *, progression=None):
    """ACAL835 — le résultat de l'objectif de couverture (aucune écriture)."""
    from . import cible_couverture as _cible_couverture

    cible, charge, production, n0 = valider_objectif(calepinage, corps)
    trouve = _cible_couverture.plus_petit_nombre_pour_couverture(
        charge, production, n0, cible)
    if progression is not None:
        progression(95)
    return dict(trouve, objectif=corps['objectif'],
                hypothese=_cible_couverture.MENTION_HYPOTHESE,
                complete=True, socle_manquant=[], etat='done')


def _optimum_du_mois(grille, optimum):
    """``optimum_mois`` (rendement du mois maximal) et ``ecart_mois_kwh``
    (énergie du mois à l'optimum du mois moins à l'optimum de l'année)."""
    classables = [ligne for ligne in grille
                  if isinstance(ligne['rendement_mois_kwh_kwc'], (int, float))]
    meilleur = (max(classables,
                    key=lambda ligne: ligne['rendement_mois_kwh_kwc'])
                if classables else None)
    de_l_annee = (optimum or {}).get('p50_mois_kwh')
    ecart = (meilleur['p50_mois_kwh'] - de_l_annee
             if meilleur is not None and isinstance(de_l_annee, (int, float))
             else None)
    return {'optimum_mois': meilleur,
            'ecart_mois_kwh': None if ecart is None else round(ecart, 3)}

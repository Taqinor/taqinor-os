"""Lot 50 (rejeu 18) — les bornes de SAISIE de la pente d'un pan.

Une pente de pan s'écrit par quatre voies : ``POST layout/``, ``POST
layout/section/``, le brouillon d'atelier et l'import. Toutes passent ici. La
borne est celle d'un pan de TOITURE, de 0 à 60° inclus (M2, lot 69 : au-delà,
c'est une erreur d'unité, degrés ou %) ; le moteur, lui, accepte jusqu'à 90°.
En pourcentage de pente, le stocké doit être « positif ou nul ».

Le refus est en clair et nomme le pan et le champ (D-ACAL-228) ; il ne vise
qu'une valeur NOUVELLE (absente ou différente dans le document déjà stocké,
pour la même zone) : un document déjà enregistré n'est jamais rendu
inenregistrable par un autre geste. ``ancien=None`` ⇒ tout est contrôlé
(import).

Lot 50 (suite) — ``POST layout/``, ``layout/section/`` et le brouillon ne
passent PAS par le schéma v2 (seul l'import le fait). Les bornes numériques des
champs SAISIS (retraits, châssis, obstacles, cotes de pente, allée, hauteur de
bâtiment) y sont donc LUES dans ``roof_layout_v2.schema.json`` (``minimum``,
``exclusiveMinimum``…), jamais recopiées : :data:`_CHAMPS_BORNES` ne porte que
l'endroit et les mots de l'écran. Même règle « valeur nouvelle seulement ».
"""
from __future__ import annotations

import copy
import math

from core.calepinage.geo import aire_contour_m2, anneau_local

from .valeurs import nombre

__all__ = ['SURFACE_PAN_MAX_M2', 'enregistrer_layout_borne', 'enregistrer_section_bornee',
           'pente_hors_bornes', 'saisie_hors_bornes']

#: ACAL2167 — au-delà de dix hectares, un tracé de pan n'est plus un toit : c'est la borne de
#: l'écran (``apps/web/src/lib/surfaceToitMax.ts``, ``SURFACE_TOIT_MAX_M2``), gardée ici aussi.
SURFACE_PAN_MAX_M2 = 100_000
#: Cote maximale d'un pan (m) : la borne des longueurs de l'étape Électrique et de l'écran.
COTE_PAN_MAX_M = 1000
#: Pente maximale d'un pan de toiture (°), incluse : au-delà c'est une erreur d'unité (M2, lot 69).
PENTE_TOIT_MAX_DEG = 60.0


def _ecrit(valeur):
    """Un nombre à la française : 200, 89,9, -5."""
    if math.isfinite(valeur) and valeur == int(valeur):
        return str(int(valeur))
    return f'{valeur:.4g}'.replace('.', ',')


def _zones(document):
    zones = document.get('zones') if isinstance(document, dict) else None
    return [z for z in zones if isinstance(z, dict)] if isinstance(zones, list) else []


def _valeurs_de_pente(zone):
    """(chemin relatif, valeur, unité) des champs de pente d'une zone."""
    source = zone.get('pitchSource') if isinstance(zone.get('pitchSource'), dict) else {}
    return (('pitchDeg', zone.get('pitchDeg'), '°'),
            ('pitchSource.degres', source.get('degres'), '°'),
            ('pitchSource.pourcentage', source.get('pourcentage'), '%'))


def _message(zone, valeur, unite):
    pan = zone.get('label') or zone.get('id')
    if unite == '%':
        return (f'La pente du pan « {pan} » en pourcentage ne peut pas être '
                f'négative : {_ecrit(valeur)} % n’est pas possible.')
    return (f'Pente de {_ecrit(valeur)}° sur le pan « {pan} » : vérifiez l’unité, degrés ou %. '
            f'Une toiture va de 0 à {_ecrit(PENTE_TOIT_MAX_DEG)}°.')


def _dans_les_bornes(valeur, unite):
    if unite == '%':
        return math.isfinite(valeur) and valeur >= 0.0
    return 0.0 <= valeur <= PENTE_TOIT_MAX_DEG


def pente_hors_bornes(nouveau, ancien=None, *, refus=None):
    """``(chemin, message)`` de la première pente NOUVELLE hors bornes, sinon ``None``.

    ``refus`` (une classe d'exception ``(message, champ=...)``) : levée au lieu de rendre.
    """
    anciennes = {}
    if ancien is not None:
        for zone in _zones(ancien):
            anciennes[str(zone.get('id'))] = dict(
                (champ, valeur) for champ, valeur, _ in _valeurs_de_pente(zone))
    for index, zone in enumerate(_zones(nouveau)):
        avant = anciennes.get(str(zone.get('id')), {})
        for champ, brute, unite in _valeurs_de_pente(zone):
            valeur = nombre(brute)
            if valeur is None or _dans_les_bornes(valeur, unite):
                continue
            if ancien is not None and avant.get(champ) == brute:
                continue  # déjà stockée telle quelle : pas un geste de cette écriture
            chemin, message = f'zones.{index}.{champ}', _message(zone, valeur, unite)
            if refus is not None:
                raise refus(message, champ=chemin)
            return chemin, message
    return None


def _sommets(zone):
    """Les sommets ``[[lng, lat], …]`` d'un pan (paires ou ``{lat, lng}``) ; illisible ⇒ ``[]``."""
    sommets = zone.get('vertices')
    sortie = []
    for point in sommets if isinstance(sommets, list) else []:
        if isinstance(point, dict):
            point = [point.get('lng'), point.get('lat')]
        if isinstance(point, (list, tuple)) and len(point) >= 2:
            sortie.append([point[0], point[1]])
    return sortie


def _cote_la_plus_longue(sommets):
    """La plus longue arête (m) du contour ``[[lng, lat], …]``, ou ``0`` s'il est illisible."""
    if len(sommets) < 3:
        return 0.0
    points = anneau_local(sommets, sommets[0])
    return max((math.dist(a, b) for a, b in zip(points, points[1:] + points[:1])), default=0.0)


def _pan_trop_grand(nouveau, ancien=None, *, refus=None):
    """ACAL2167 — ``(chemin, message)`` du premier pan au tracé NOUVEAU de plus de 10 hectares
    ou dont un côté dépasse ``COTE_PAN_MAX_M``.

    Un tracé refusé à l'écran n'est jamais rangé : le serveur le refuse aussi, en nommant le pan.
    Même règle que les autres bornes : un tracé déjà stocké tel quel ne bloque pas un autre geste.
    Un contour qui se croise n'est pas mesuré : son propre refus (ACAL76, « se croise »), plus précis, le nomme.
    """
    from .layout import contours_croises

    anciens = {str(z.get('id')): z.get('vertices') for z in _zones(ancien)} if ancien is not None else None
    for index, zone in enumerate(_zones(nouveau)):
        if anciens is not None and anciens.get(str(zone.get('id'))) == zone.get('vertices'):
            continue
        if contours_croises({'zones': [{'vertices': zone.get('vertices')}]}):
            continue
        sommets = _sommets(zone)
        aire = aire_contour_m2(sommets)
        pan = zone.get('label') or zone.get('id')
        chemin = f'zones.{index}.vertices'
        if aire is not None and round(aire) > SURFACE_PAN_MAX_M2:
            message = (f'Le pan « {pan} » n’est pas enregistré : son tracé dépasse '
                       f'{SURFACE_PAN_MAX_M2 // 10_000} hectares, ses points ne sont pas des positions sur la carte. '
                       'Zoomez sur le toit, effacez ce pan et retracez-le.')
        # 0,5 % de jeu : le rayon terrestre du navigateur et du serveur ne sont pas les mêmes.
        elif _cote_la_plus_longue(sommets) > COTE_PAN_MAX_M * 1.005:
            message = (f'Le pan « {pan} » n’est pas enregistré : un de ses côtés dépasse '
                       f'{COTE_PAN_MAX_M} m. Vérifiez ses cotes (des mètres).')
        else:
            continue
        if refus is not None:
            raise refus(message, champ=chemin)
        return chemin, message
    return None


# ── Les bornes du schéma v2 (lot 50, suite) ─────────────────────────────────

#: (définition du schéma, champ, mots de l'écran, unité) — AUCUN chiffre : la
#: borne est lue dans ``$defs.<définition>.properties.<champ>`` du schéma v2.
_CHAMPS_BORNES = {
    'retrait_arete': ('edge', 'retraitM', 'Le retrait de l’arête {n} du pan « {pan} »', ' m'),
    'retrait_rive': ('perimeterSetbacks', None, None, ' m'),
    'rangs': ('zone', 'chassis.rangs', 'Le nombre de rangs du châssis du pan « {pan} »', ''),
    'modules_par_rang': ('zone', 'chassis.modulesParRang',
                         'Le nombre de modules par rang du châssis du pan « {pan} »', ''),
    'jeu_entre_rangs': ('zone', 'chassis.jeuEntreRangsM',
                        'Le jeu entre rangs du châssis du pan « {pan} »', ' m'),
    'hauteur_obstacle': ('obstacle', 'heightM', 'La hauteur de l’obstacle {n} du pan « {pan} »', ' m'),
    'rayon_obstacle': ('obstacle', 'rayonM', 'Le rayon de l’obstacle {n} du pan « {pan} »', ' m'),
    'portee': ('pitchSource', 'porteeM', 'La portée (m) du pan « {pan} »', ' m'),
    'hauteur_faitage': ('pitchSource', 'hauteurFaitageM', 'La hauteur de faîtage (m) du pan « {pan} »', ' m'),
    'allee': ('poseSurface', 'alleeM', 'L’allée entre rangées de la surface « {pan} »', ' m'),
    'hauteur_batiment': ('building', 'hauteurM', 'La hauteur du bâtiment « {pan} »', ' m'),
}
#: Les quatre retraits de rive (``setbacksM``) en mots de l'atelier (PV63 + CAL76).
_RETRAITS_DE_RIVE = (('lateralM', 'Le retrait latéral des rives'),
                     ('extremityM', 'Le retrait d’extrémité des rives'),
                     ('parapetM', 'Le retrait d’acrotère des rives'),
                     ('jointM', 'Le retrait de joint des rives'))
_BORNES_LUES = ('minimum', 'exclusiveMinimum', 'maximum', 'exclusiveMaximum')


def _borne_du_schema(definition, champ):
    """``{minimum: 0, …}`` lu dans le schéma v2 pour ``$defs.<definition>`` et un champ
    (``chassis.rangs`` : la propriété imbriquée). Rien de lu ⇒ ``{}`` (aucune borne inventée)."""
    from .io_layout import _schema

    noeud = (_schema().get('$defs') or {}).get(definition) or {}
    for morceau in champ.split('.'):
        noeud = (noeud.get('properties') or {}).get(morceau) or {}
    return {cle: noeud[cle] for cle in _BORNES_LUES if cle in noeud}


def _permis(borne, unite):
    """Ce qui est permis, en clair : « 0 m ou plus », « plus de 0 m », « au moins 1 »."""
    morceaux = []
    if 'minimum' in borne:
        mini = _ecrit(float(borne['minimum']))
        morceaux.append(f'{mini}{unite} ou plus' if mini == '0' else f'au moins {mini}{unite}')
    if 'exclusiveMinimum' in borne:
        morceaux.append(f'plus de {_ecrit(float(borne["exclusiveMinimum"]))}{unite}')
    if 'maximum' in borne:
        morceaux.append(f'au plus {_ecrit(float(borne["maximum"]))}{unite}')
    if 'exclusiveMaximum' in borne:
        morceaux.append(f'moins de {_ecrit(float(borne["exclusiveMaximum"]))}{unite}')
    return ' et '.join(morceaux)


def _respecte(valeur, borne):
    return (math.isfinite(valeur)
            and valeur >= borne.get('minimum', -math.inf)
            and valeur > borne.get('exclusiveMinimum', -math.inf)
            and valeur <= borne.get('maximum', math.inf)
            and valeur < borne.get('exclusiveMaximum', math.inf))


def _liste(objet, cle):
    valeur = objet.get(cle) if isinstance(objet, dict) else None
    return [(i, v) for i, v in enumerate(valeur) if isinstance(v, dict)] if isinstance(valeur, list) else []


def _sous(objet, cle):
    valeur = objet.get(cle) if isinstance(objet, dict) else None
    return valeur if isinstance(valeur, dict) else {}


def _valeurs_bornees(document):
    """``(clé stable, chemin, valeur, sorte, mots)`` de chaque champ borné du document.

    La clé stable désigne le MÊME champ d'un document à l'autre (pan, obstacle,
    surface et bâtiment par identifiant ; arête par son ``index``) : c'est elle
    qui dit si une valeur est nouvelle."""
    for i, zone in enumerate(_zones(document)):
        pan, ident = zone.get('label') or zone.get('id'), str(zone.get('id'))
        for j, arete in _liste(zone, 'edges'):
            n = arete.get('index') if isinstance(arete.get('index'), int) else j
            yield ((ident, 'arete', n), f'zones.{i}.edges.{j}.retraitM', arete.get('retraitM'),
                   'retrait_arete', {'pan': pan, 'n': n + 1})
        chassis = _sous(zone, 'chassis')
        for sorte, champ in (('rangs', 'rangs'), ('modules_par_rang', 'modulesParRang'),
                             ('jeu_entre_rangs', 'jeuEntreRangsM')):
            yield ((ident, champ), f'zones.{i}.chassis.{champ}', chassis.get(champ), sorte, {'pan': pan})
        for j, obstacle in _liste(zone, 'obstacles'):
            repere = str(obstacle.get('id')) if obstacle.get('id') not in (None, '') else j
            for sorte, champ in (('hauteur_obstacle', 'heightM'), ('rayon_obstacle', 'rayonM')):
                yield ((ident, 'obstacle', repere, champ), f'zones.{i}.obstacles.{j}.{champ}',
                       obstacle.get(champ), sorte, {'pan': pan, 'n': j + 1})
        source = _sous(zone, 'pitchSource')
        for sorte, champ in (('portee', 'porteeM'), ('hauteur_faitage', 'hauteurFaitageM')):
            yield ((ident, champ), f'zones.{i}.pitchSource.{champ}', source.get(champ), sorte, {'pan': pan})
    rives = _sous(document, 'setbacksM')
    for champ, mots in _RETRAITS_DE_RIVE:
        yield (('rives', champ), f'setbacksM.{champ}', rives.get(champ), 'retrait_rive',
               {'mots': mots, 'champ': champ})
    for cle, sorte, champ in (('poseSurfaces', 'allee', 'alleeM'), ('buildings', 'hauteur_batiment', 'hauteurM')):
        for i, objet in _liste(document, cle):
            nom = objet.get('label') or objet.get('id') or str(i + 1)
            yield ((cle, str(objet.get('id', i)), champ), f'{cle}.{i}.{champ}', objet.get(champ), sorte,
                   {'pan': nom})


def _message_borne(sorte, mots, valeur, borne):
    _, _, gabarit, unite = _CHAMPS_BORNES[sorte]
    sujet = mots['mots'] if sorte == 'retrait_rive' else gabarit.format(**mots)
    return (f'{sujet} doit valoir {_permis(borne, unite)} : '
            f'{_ecrit(valeur)}{unite} n’est pas possible.')


def _borne_de(sorte, mots):
    definition, champ, _, _ = _CHAMPS_BORNES[sorte]
    return _borne_du_schema(definition, mots['champ'] if sorte == 'retrait_rive' else champ)


def saisie_hors_bornes(nouveau, ancien=None, *, refus=None):
    """La pente (:func:`pente_hors_bornes`), puis chaque champ borné par le schéma v2 :
    ``(chemin, message)`` de la première valeur NOUVELLE hors bornes, sinon ``None``."""
    trouve = pente_hors_bornes(nouveau, ancien, refus=refus) or _pan_trop_grand(nouveau, ancien, refus=refus)
    if trouve:
        return trouve
    anciennes = ({cle: brute for cle, _, brute, _, _ in _valeurs_bornees(ancien)}
                 if isinstance(ancien, dict) else None)
    for cle, chemin, brute, sorte, mots in _valeurs_bornees(nouveau):
        valeur = nombre(brute)
        if valeur is None or (anciennes is not None and anciennes.get(cle) == brute):
            continue
        borne = _borne_de(sorte, mots)
        if not borne or _respecte(valeur, borne):
            continue
        message = _message_borne(sorte, mots, valeur, borne)
        if refus is not None:
            raise refus(message, champ=chemin)
        return chemin, message
    return None


def _saisie_hors_bornes_section(ancien, cle, zone_id, champs, *, refus=None):
    """Même contrôle pour ``layout/section`` : la section (champs de zone de la liste
    blanche, ou clé racine de la liste blanche) est posée sur une COPIE du document
    stocké, puis comparée à lui. Hors liste blanche : rien ici, ``enregistrer_section``
    dit son propre refus."""
    from .layout import CHAMPS_SECTION_ZONE, CLES_SECTION_RACINE

    if not isinstance(ancien, dict):
        return None
    nouveau = copy.deepcopy(ancien)
    if cle == 'zones' and isinstance(champs, dict):
        admis = {c: v for c, v in champs.items() if c in CHAMPS_SECTION_ZONE}
        for zone in _zones(nouveau):
            if zone_id not in (None, '') and str(zone.get('id')) == str(zone_id):
                zone.update(admis)
    elif cle in CLES_SECTION_RACINE:
        nouveau[cle] = champs
    else:
        return None
    return saisie_hors_bornes(nouveau, ancien, refus=refus)


def enregistrer_layout_borne(calepinage, payload, **options):
    """``POST layout/`` : les bornes de saisie (refus ``LayoutRefuse`` en clair), puis
    ``services.layout.enregistrer_layout`` inchangé. Tient la vue à 0 ligne nette."""
    from .layout import LayoutRefuse, enregistrer_layout

    saisie_hors_bornes(payload, calepinage.roof_layout, refus=LayoutRefuse)
    return enregistrer_layout(calepinage, payload, **options)


def enregistrer_section_bornee(calepinage, cle, valeur, *, zone_id=None, **options):
    """``POST layout/section/`` : :func:`_saisie_hors_bornes_section`, puis
    ``services.layout.enregistrer_section`` inchangé."""
    from .layout import LayoutRefuse, enregistrer_section

    _saisie_hors_bornes_section(calepinage.roof_layout, cle, zone_id, valeur, refus=LayoutRefuse)
    return enregistrer_section(calepinage, cle, valeur, zone_id=zone_id, **options)

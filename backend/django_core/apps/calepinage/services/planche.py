"""CAL171 — la PLANCHE de calepinage cotée, rendue par le SERVEUR.

Le constat
==========
``PlancheAO`` existe, mais son PDF est un fichier **téléversé**
(``apps/ao/services.py`` ``store_attachment(fichier)``) : l'ERP ne RENDAIT
aucune planche. La seule image de calepinage qu'il produisait est l'affiche
client ``Devis.roof_image`` (``apps/ventes/quote_engine/builder.py``) — sans
cotes et sans cartouche. Une équipe de pose n'a donc jamais eu de plan.

Ce que fait ce module, et ce qu'il ne fait pas
===============================================
* il COMPOSE un SVG A3 paysage depuis ``Calepinage.roof_layout`` (contour,
  pans, obstacles, modules posés) — la géométrie STOCKÉE, jamais un tracé
  reconstitué ;
* le PDF est obtenu en encapsulant ce SVG dans un HTML rendu par
  ``core.pdf.render_pdf`` (ARC11) : jamais un ``import weasyprint`` ici, jamais
  une seconde plomberie PDF ;
* **le PNG n'est pas produit ici.** Aucun rasteriseur SVG n'est installé
  (WeasyPrint 62.3 n'a plus de sortie PNG ; ni ``cairosvg`` ni ``svglib`` ne
  sont des dépendances). Le PNG est la conversion NAVIGATEUR du SVG, par
  ``frontend/src/features/ao/studio/svgToPng.js``. Aucun accès réseau n'a lieu
  au rendu : le SVG est autonome, sans police distante ni image externe ;
* il ne RECALCULE rien. Aucune arithmétique métier (compter des modules,
  convertir des kWc) : les longueurs cotées sont MESURÉES sur la géométrie
  projetée, ce qui est le propos même d'une cote, et rien d'autre n'est dérivé.

Le refus plutôt que le blanc
=============================
Un calepinage sans conception ne rend pas une feuille vide : il lève
``PlancheRefusee`` en NOMMANT la donnée manquante (``champ``). Une planche
blanche remise à une équipe est un défaut invisible ; un refus ne l'est pas
(même doctrine qu'``AOF134``).

La projection
=============
``roof_layout`` mélange trois repères — ``outline`` en ``[lat, lng]``,
``zones[].vertices`` en ``[lng, lat]`` (convention GeoJSON du lecteur de
cartes) et ``zones[].geometry.panels`` en mètres ENU autour d'une ``origin``
``[lng, lat]``. Le piège est traité une fois pour toutes par
``core.calepinage.adaptateurs.villa.Projection`` (moteur pur, partagé) :
l'ordre des couples est un ARGUMENT EXPLICITE, jamais deviné — un contour
retourné est plausible à l'œil et faux au mètre près.
"""
from __future__ import annotations

import math
import textwrap
from html import escape

from core.calepinage.pans_poses import (
    POSES, lire_pans, orientation_du_pan, pans_poses,
)

from .libelle_materiel import libelle_onduleur_imprime
from .planche_chaines import affectation_servie, entrees_de_legende, teinte_du_module, teinter_geometrie
from .repere_tables import (
    PHRASE_A_RECALCULER, coins_de_table, est_a_recalculer, retour_carte)
from .valeurs import nombre as _nombre, pente_du_pan

__all__ = [
    'FORMAT_A3_MM', 'MARGE_MM', 'LARGEUR_BANDEAU_MM', 'PAS_D_ECHELLE_M',
    'PlancheRefusee', 'geometrie_de_planche',
    'svg_de_planche', 'html_de_planche', 'rendre_planche_svg',
    'rendre_planche_pdf', 'nom_de_fichier',
    'hash_court', 'texte_d_empreinte',
    'CONTENU_IMPLANTATION', 'CONTENU_TOITURE', 'CONTENU_MASSE',
    'CONTENU_POSE', 'CONTENUS',
    'rendre_plan_pdf', 'PlanDePoseRefuse',
    'rendre_plan_pose_pdf', 'planche_svg_ou_vide', 'MOTIF_SANS_PARCELLE',
    'pied_du_calepinage', 'coins_du_module',
]

#: A3 PAYSAGE, en millimètres — le format des planches remises (même choix que
#: l'ancien rendu matplotlib des planches, parqué par ACAL328).
FORMAT_A3_MM = (420.0, 297.0)

#: Marge de feuille et largeur du bandeau latéral (cartouche + légende CAL172).
MARGE_MM = 12.0
LARGEUR_BANDEAU_MM = 84.0

#: R3-21 — la légende se coupe à la largeur du bandeau : place du texte (mm) =
#: bandeau − 3 de décalage − 6 du carré de style − 3 de marge ; largeur
#: moyenne d'un caractère ≈ 0,6 × le corps (DejaVu Sans) ; pas entre deux
#: lignes d'un même libellé (mm). Mise en page : aucune grandeur du projet.
CORPS_LEGENDE_MM = 3.2
LARGEUR_TEXTE_LEGENDE_MM = LARGEUR_BANDEAU_MM - 3.0 - 6.0 - 3.0
CARACTERES_PAR_LIGNE_LEGENDE = int(
    LARGEUR_TEXTE_LEGENDE_MM / (0.6 * CORPS_LEGENDE_MM))
PAS_LIGNE_LEGENDE_MM = 3.8

#: Épaisseurs de trait (mm) — le contour relevé est le trait fort.
TRAIT_CONTOUR = 0.7
TRAIT_PAN = 0.4
TRAIT_MODULE = 0.15
TRAIT_COTE = 0.25

#: Palette SOBRE, reprise de la planche du moteur (``rendu/couleurs.py``) :
#: noir pour la géométrie relevée, vert pour les modules posés, orange pour ce
#: qui reste à confirmer.
NOIR = '#111111'
VERT_MODULE = '#2e7d32'
VERT_MODULE_FOND = '#c8e6c9'
GRIS_PAN = '#f4f4f4'
ORANGE = '#ef6c00'
GRIS_TEXTE = '#444444'
#: ACAL575 — la teinte d'un module d'un pan EXISTANT (déjà posé).
GRIS_MODULE = '#9e9e9e'
GRIS_MODULE_FOND = '#e0e0e0'


# ── CAL194 — trois plans, une seule géométrie ───────────────────────────────
#
# La planche CAL171 est une vue d'IMPLANTATION. Le pack réglementaire exige en
# plus un PLAN DE TOITURE (la toiture seule, normalisée, sans modules) et un
# PLAN DE MASSE (le bâtiment dans sa parcelle). Les trois sont des VUES de la
# même géométrie projetée : ils ne peuvent donc pas se contredire, et c'est
# tout l'intérêt de ne pas les produire séparément.
CONTENU_IMPLANTATION = 'implantation'
CONTENU_TOITURE = 'toiture'
CONTENU_MASSE = 'masse'
#: CAL211 — la variante POSE : ce que l'équipe terrain emporte.
CONTENU_POSE = 'pose'
CONTENUS = (CONTENU_IMPLANTATION, CONTENU_TOITURE, CONTENU_MASSE,
            CONTENU_POSE)

#: La clé de la PARCELLE SAISIE dans le document de conception (schéma v2,
#: ``roof_layout_v2.schema.json`` : ``parcelle: {vertices: [[lng, lat] >= 3]}``).
#: ACAL232 : UNE seule clé — les alias ``parcel`` et ``parcelleCadastrale``
#: n'avaient aucun écrivain. Absente, le plan de masse est REFUSÉ — jamais
#: dessiné avec une limite devinée.
CLES_PARCELLE = ('parcelle',)

#: Le motif d'un plan de masse sans parcelle — UNE constante, partagée avec
#: l'inventaire des sorties (``views/sorties.py::SANS_PARCELLE``) : il renvoie
#: à l'endroit où la tracer.
MOTIF_SANS_PARCELLE = (
    "Aucune parcelle saisie : tracez la parcelle dans l'atelier 3D (bouton "
    "Parcelle) puis enregistrez la conception. Le plan de masse ne dessine "
    "jamais une limite de parcelle qui n'a pas été fournie.")


class PlancheRefusee(ValueError):
    """Le rendu refuse de sortir, et il dit QUELLE donnée lui manque.

    ``champ`` nomme la saisie fautive pour que l'appelant HTTP la reporte telle
    quelle (règle fondateur « l'erreur pointe le champ », 08/09).
    """

    def __init__(self, message, *, champ=''):
        super().__init__(message)
        self.champ = champ


# ── Lecture TOLÉRANTE du document de conception ─────────────────────────────
#
# Les documents réellement en base sont hétérogènes (le schéma v2 le dit et
# l'assume) : certains ne portent que ``{zones: […]}``, d'autres un
# ``_pans_geometry`` interne. On lit donc ce qu'on reconnaît et on IGNORE le
# reste — mais on ne DEVINE jamais une valeur absente.

def _couple(point, ordre):
    """``point`` -> ``(lat, lng)`` selon l'ORDRE déclaré. Jamais deviné."""
    if not isinstance(point, (list, tuple)) or len(point) < 2:
        return None
    a, b = _nombre(point[0]), _nombre(point[1])
    if a is None or b is None:
        return None
    return (a, b) if ordre == 'latlng' else (b, a)


def _points_geo(brut, ordre):
    """Liste de couples -> ``[(lat, lng)]``, les points illisibles retirés."""
    if not isinstance(brut, (list, tuple)):
        return []
    lus = [_couple(point, ordre) for point in brut]
    return [point for point in lus if point is not None]


def _zones(roof_layout):
    zones = (roof_layout or {}).get('zones')
    return [z for z in zones if isinstance(z, dict)] \
        if isinstance(zones, (list, tuple)) else []


def _projection(roof_layout):
    """Ancre la projection ENU sur le barycentre de la géométrie relevée.

    Priorité au CONTOUR (``outline``, en ``[lat, lng]``), puis aux sommets des
    pans (``[lng, lat]``) : le repère doit être stable d'un rendu à l'autre
    pour deux documents identiques, sinon deux planches du même toit ne se
    superposeraient pas.
    """
    from core.calepinage.adaptateurs.villa import Projection

    points = _points_geo((roof_layout or {}).get('outline'), 'latlng')
    if not points:
        for zone in _zones(roof_layout):
            points.extend(_points_geo(zone.get('vertices'), 'lnglat'))
    if not points:
        return None
    lat0 = sum(p[0] for p in points) / len(points)
    lng0 = sum(p[1] for p in points) / len(points)
    return Projection(lat0_deg=lat0, lng0_deg=lng0)


# ── Les dimensions du module : SOURCÉES, ou absentes ────────────────────────

def _dimensions_du_catalogue(roof_layout, zone):
    """ACAL263 — ``(long_m, court_m)`` du module que désigne le pan
    (``geometry.moduleId`` -> ``modules[]``, ``io_layout.module_du_pan``),
    ou ``None`` : pas de catalogue, pas de renvoi, cotes absentes."""
    from .io_layout import module_du_pan

    entree = module_du_pan(roof_layout, zone)
    if entree is None:
        return None
    longueur = _nombre(entree.get('longueurMm'))
    largeur = _nombre(entree.get('largeurMm'))
    if longueur is None or largeur is None or longueur <= 0 or largeur <= 0:
        return None
    return (longueur / 1000.0, largeur / 1000.0)


def _dimensions_module(roof_layout, zone=None):
    """``(long_m, court_m)`` du module, ou ``None`` si rien ne les SOURCE.

    ACAL263 — avec ``zone``, le module du PAN fait foi : ``modules[]`` résolu
    par ``geometry.moduleId`` (cotes du produit CHOISI). Sans catalogue pour
    ce pan, et pour l'appel global, repli EXPLICITE sur la puissance seule
    (``panelWatt``) comparée aux kits DÉCLARÉS du moteur
    (``core.calepinage.types``) : on ne l'invente pas, on la retrouve quand
    la puissance correspond, et on rend ``None`` sinon. Un module sans
    dimension connue est figuré par son centre (voir ``svg_de_planche``),
    jamais par un rectangle de taille plausible : une emprise fausse au
    demi-mètre se lit comme une emprise vraie.
    """
    from core.calepinage.types import (
        KIT_AO_PAYSAGE, KIT_AO_PORTRAIT, KIT_VILLA_720,
    )

    if zone is not None:
        cotes = _dimensions_du_catalogue(roof_layout, zone)
        if cotes is not None:
            return cotes
    watt = _nombre((roof_layout or {}).get('panelWatt'))
    if watt is None:
        return None
    for kit in (KIT_VILLA_720, KIT_AO_PORTRAIT, KIT_AO_PAYSAGE):
        if abs(float(kit.puissance_module_wc) - watt) < 0.5:
            return (float(kit.module_long_m), float(kit.module_court_m))
    return None


# ── La GÉOMÉTRIE de planche : une projection en lecture seule ───────────────

def _annee(valeur):
    """ACAL575 — l'année de mise en service SAISIE, ou ``None``."""
    if isinstance(valeur, bool) or not isinstance(valeur, int) or valeur < 1:
        return None
    return valeur


def _comptes_du_devis(roof_layout):
    """ACAL1003 — le compte de modules de chaque pan de toit, LU comme le devis.

    Une seule lecture : ``pans_du_document`` (ventes, par ses services, via
    ``modules_pans.pans_de_toit_du_devis`` — planche n'importe pas ventes), dans
    l'ordre des ``zones`` de la planche. Rend ``[]`` (aucune mention) quand
    les deux lectures ne se correspondent pas pan pour pan : la planche ne
    rapproche jamais au hasard un compte d'un autre pan.
    """
    zones = (roof_layout or {}).get('zones')
    if not isinstance(zones, (list, tuple)) or not zones:
        return []
    from .modules_pans import pans_de_toit_du_devis
    toits = pans_de_toit_du_devis(roof_layout)
    return toits if len(toits) == len(_zones(roof_layout)) else []


#: ACAL1003 — la pose rendue par ``pans_poses`` -> la pose déclarée (ACAL601).
_POSE_DECLAREE = {rendue: declaree for declaree, rendue in POSES}


def _pans_du_devis(roof_layout):
    """ACAL1003 — par zone de :func:`_zones`, son pan POSÉ lu par
    ``core.calepinage.pans_poses.pans_poses`` (la lecture du devis : azimut
    ``geometry.azimuthDeg``, sinon ``facingAzimuthDeg``, sinon ``aspect``),
    ou ``None`` pour un pan sans module (il garde la lecture de la planche).
    Lu zone par zone : aucun rapprochement de clé entre deux lectures."""
    return [next(iter(pans_poses({'zones': [zone]})), None)
            for zone in _zones(roof_layout)]


#: R92-14 — les huit points cardinaux, en mots, depuis le nord (sens horaire).
_POINTS_CARDINAUX = ('Nord', 'Nord-Est', 'Est', 'Sud-Est', 'Sud', 'Sud-Ouest',
                     'Ouest', 'Nord-Ouest')


def _versants_est_ouest(roof_layout, zone):
    """R92-14 — les versants d'une pose est-ouest, lus comme le devis.

    ``[{'nom', 'modules', 'kwc'}]``. Le compte et les kWc viennent des faces
    DÉCLARÉES sur les panneaux (``orientation_du_pan``) et du kWc du pan
    (``lire_pans``). Sans face déclarée, ``modules`` et ``kwc`` valent ``None``
    (aucun partage supposé n'est imprimé).
    """
    faces = orientation_du_pan(zone).get('faces') or ()
    if not faces:
        return []
    seul = dict(roof_layout, zones=[zone], poseSurfaces=[])
    lus = lire_pans(seul)
    kwc = lus[0]['kwc'] if lus else None
    versants = []
    for face in faces:
        connu = not face['hypothese']
        versants.append({
            'nom': _POINTS_CARDINAUX[int((face['azimut_deg'] + 22.5) // 45) % 8],
            'modules': face['modules'] if connu else None,
            'kwc': kwc * face['part'] if connu and kwc else None,
        })
    return versants


#: ACAL1003 — la marche à suivre, INTERNE : elle n'est imprimée que sur les
#: pièces de l'atelier (planche A3 servie à l'atelier, DXF, plan de câblage,
#: fixation), jamais sur une pièce remise au client.
CONSIGNE_POSITIONS = "Rouvrir l'atelier et enregistrer."


def _mention_de_positions(libelle, compte, dessines):
    """ACAL1003 (décision du 15/12/2026) — le pan qui COMPTE des modules sans
    leurs positions : ``(mention, consigne)``.

    ``mention`` (pièces remises au client) : le compte vrai et le fait que la
    position des panneaux n'est pas encore enregistrée — aucune instruction
    interne. ``consigne`` (pièces de l'atelier) : le compte, ce qui manque et
    la marche à suivre. ``(None, None)`` quand tout est dessiné (ou que le pan
    ne compte rien) : un pan posé n'imprime rien de plus. Aucune position
    n'est jamais inventée.
    """
    if not compte or dessines >= compte:
        return None, None
    entete = 'Pan « %s » : %d module%s.' % (libelle, compte,
                                            's' if compte > 1 else '')
    if not dessines:
        etat = ("Les positions des panneaux de ce pan ne sont pas "
                "enregistrées : aucun n'est dessiné.")
    else:
        etat = ("Les positions des panneaux de ce pan ne sont pas toutes "
                "enregistrées : %d seulement %s." % (
                    dessines, 'sont dessinés' if dessines > 1
                    else 'est dessiné'))
    if not dessines:
        client = ("La position des panneaux de ce pan n'est pas encore "
                  "enregistrée.")
    else:
        client = ("La position des panneaux de ce pan n'est pas encore "
                  "entièrement enregistrée : %d seulement %s." % (
                      dessines, 'sont dessinés' if dessines > 1
                      else 'est dessiné'))
    return ('%s %s' % (entete, client),
            '%s %s %s' % (entete, etat, CONSIGNE_POSITIONS))


def geometrie_de_planche(roof_layout, *, toit_plat_corrige=True):
    """``roof_layout`` -> géométrie PLANE en mètres, prête à dessiner.

    D-ACAL-149 — ``toit_plat_corrige`` (vrai par défaut) lit 0 pour la pente
    d'un toit plat sans ``geometry.tiltDeg`` ; faux, la valeur du curseur
    (``pitchDeg``), comme avant : seul le devis signé électroniquement avant
    (``ventes.regles_calcul.toit_plat_ouvert``) le demande.

    Rend ``{'contour', 'pans', 'obstacles', 'zones_interdites', 'etendue',
    'module_m', 'parcelle', 'surfaces_de_pose'}``. Lève ``PlancheRefusee``
    si le document ne porte AUCUNE géométrie exploitable — jamais une
    feuille blanche.

    ACAL260 (D-ACAL-5) — les SURFACES DE POSE (``poseSurfaces`` : champ au
    sol, ombrière, façade) sont des pans à part entière : elles sont lues
    dans LEUR repère local en mètres (``contourM`` et ``engine.tables``, le
    repère du moteur — un champ n'est pas géoréférencé) et dessinées sur une
    FEUILLE DÉDIÉE (``surfaces_de_pose``). Un champ au sol SEUL n'est plus
    refusé : seule une conception sans toit NI surface l'est. Sans toit,
    ``etendue`` vaut ``None`` (aucune feuille de toit).
    """
    surfaces = _surfaces_de_pose(roof_layout)
    projection = _projection(roof_layout)
    if projection is None:
        if surfaces:
            return _geometrie_sans_toit(roof_layout, surfaces)
        raise PlancheRefusee(
            "Aucun toit tracé dans la conception : tracez le contour du toit "
            "et ses pans (ou une surface de pose) — les plans se "
            "dessinent depuis le tracé enregistré, jamais reconstitué.",
            champ='roof_layout')

    def local(lat, lng):
        return projection.vers_local(lat, lng)

    contour = [local(lat, lng) for lat, lng
               in _points_geo((roof_layout or {}).get('outline'), 'latlng')]

    module_m = _dimensions_module(roof_layout)
    pans, obstacles = [], []
    # ACAL550 - la cause d'un pan sans module (ACAL555), lue telle quelle.
    motifs = (roof_layout or {}).get('motifsPansVides')
    motifs = motifs if isinstance(motifs, dict) else {}
    # ACAL1003 — le compte du devis, pan par pan (même lecture que le devis).
    comptes = _comptes_du_devis(roof_layout)
    # ACAL1003 — pose et azimut d'un pan POSÉ : ceux du devis (``pans_poses``).
    devis = _pans_du_devis(roof_layout)
    for rang, zone in enumerate(_zones(roof_layout), start=1):
        points = [local(lat, lng)
                  for lat, lng in _points_geo(zone.get('vertices'), 'lnglat')]
        geometrie = zone.get('geometry') \
            if isinstance(zone.get('geometry'), dict) else {}
        # ACAL269 — les numéros STABLES (``panels[].n``) et les étiquettes de
        # rangée que le document porte, par centre : une structure PARALLÈLE
        # (``pan['modules']`` reste une liste de centres, clé de dict dans
        # les rangées, la fixation et le plan de câblage).
        reperes, orients = {}, {}
        modules = _modules_du_pan(geometrie, local, reperes, orients)
        lu = devis[rang - 1]
        pan = {
            'repere': str(zone.get('id') or 'PAN-%d' % rang),
            'libelle': str(zone.get('label') or ''),
            'points': points,
            # Chaque grandeur d'orientation est OMISE quand elle est absente :
            # un pan sans azimut connu n'affiche pas « 0° » (CAL172).
            'azimut_deg': _nombre(lu['azimut_deg'] if lu else (
                geometrie.get('azimuthDeg') if 'azimuthDeg' in geometrie
                else zone.get('facingAzimuthDeg'))),
            # D-ACAL-149 — sans ``tiltDeg``, un toit plat a une pente de 0 (sa
            # ``pitchDeg`` n'est que le curseur mémorisé) ; ``toit_plat_corrige``
            # faux garde la lecture d'avant (devis envoyé avant la coupure).
            'pente_deg': _nombre(geometrie.get('tiltDeg'))
            if 'tiltDeg' in geometrie else (
                pente_du_pan(zone) if toit_plat_corrige
                else _nombre(zone.get('pitchDeg'))),
            'modules': modules,
            'reperes_modules': reperes,
            # ACAL601 — la pose DÉCLARÉE (``None`` si absente ou inconnue :
            # le module reste alors figuré par son centre).
            'orientation_modules': _POSE_DECLAREE.get(lu['pose']) if lu else (
                geometrie.get('panelOrientation')
                if geometrie.get('panelOrientation') in MODES_DE_POSE
                else None),
            'orientations_par_module': orients,
            # ACAL263 — le module de CE pan (catalogue puis repli kit).
            'module_m': _dimensions_module(roof_layout, zone),
            'batiment': str(zone.get('buildingId') or ''),
            # ACAL575 — pan d'une installation déjà posée (additif) ; l'année
            # n'est jamais déduite.
            'existant': zone.get('existant') is True,
            'annee_mise_en_service': _annee(zone.get('anneeMiseEnService')),
        }
        # R92-14 — une pose est-ouest s'écrit par versant, jamais « azimut 90° ».
        versants = _versants_est_ouest(roof_layout, zone)
        if versants:
            pan['versants'] = versants
        # Un pan garni n'imprime rien, même avec un motif périmé au document.
        motif = motifs.get(pan['repere'])
        message = motif.get('message') if isinstance(motif, dict) else None
        pan['motif_vide'] = (str(message).strip() or None) \
            if message and not modules else None
        # ACAL1003 — un pan qui compte N modules sans (toutes) leurs positions
        # porte N et la marche à suivre ; un pan posé ne gagne aucune clé.
        if comptes:
            lu = comptes[rang - 1]
            compte = int(lu.get('modules') or 0)
            mention, consigne = _mention_de_positions(
                str(lu.get('libelle') or pan['libelle'] or pan['repere']),
                compte, len(modules))
            if mention:
                pan['modules_au_devis'] = compte
                pan['mention_positions'] = mention
                pan['consigne_positions'] = consigne
                pan['motif_vide'] = None
        pans.append(pan)
        obstacles.extend(_obstacles_du_pan(zone, local, rang))

    zones_interdites = []
    brutes = (roof_layout or {}).get('exclusionZones')
    for rang, zone in enumerate(brutes if isinstance(brutes, (list, tuple))
                                else [], start=1):
        if not isinstance(zone, dict):
            continue
        points = [local(lat, lng)
                  for lat, lng in _points_geo(zone.get('vertices'), 'lnglat')]
        if len(points) < 3:
            continue
        zones_interdites.append({
            'repere': str(zone.get('id') or 'ZONE-%d' % rang),
            'libelle': str(zone.get('label') or ''),
            'nature': str(zone.get('nature') or ''),
            # ACAL290 - la source SAISIE de la zone, citee sur la planche ;
            # vide quand elle n'est pas saisie (jamais inventee).
            'source': _source_de_zone(zone),
            'points': points,
        })

    geometrie = {
        'contour': contour,
        'pans': pans,
        'obstacles': obstacles,
        'zones_interdites': zones_interdites,
        'module_m': module_m,
        # CAL194 — la parcelle SAISIE, ou une liste vide. Jamais un contour
        # déduit du bâtiment : une limite de parcelle est une affirmation
        # juridique, pas une estimation.
        'parcelle': _parcelle_du_layout(roof_layout, local),
        'surfaces_de_pose': surfaces,
    }
    geometrie['etendue'] = _etendue(geometrie)
    # ACAL603 — l'emprise du TOIT seul (contour + pans) pour les cotes
    # générales ; ``None`` sans contour ni pan (repli sur ``etendue``).
    geometrie['etendue_toit'] = _etendue_du_toit(geometrie)
    if geometrie['etendue'] is None and not surfaces:
        raise PlancheRefusee(
            "La conception enregistrée ne porte aucun point exploitable : ni "
            "contour, ni pan, ni module posé. La planche ne se rend pas à "
            "partir d'une géométrie vide.",
            champ='roof_layout')
    return geometrie


# ── ACAL260 — les SURFACES DE POSE, sur leur feuille dédiée ────────────────

#: La mention gravée d'une feuille de surface : le repère est celui du
#: moteur, en mètres, et le champ n'est pas géoréférencé (aucun nord).
MENTION_REPERE_LOCAL = ("Repère local du moteur (m) — surface non "
                        "géoréférencée, aucun nord dessiné.")

#: Les libellés des genres de surface (``poseSurfaces[].kind``).
LIBELLE_GENRE_SURFACE = {'sol': 'champ au sol', 'ombriere': 'ombrière',
                         'facade': 'façade'}


def _points_metres(brut):
    """``[[x, y], …]`` en mètres -> ``[(x, y)]``, les points illisibles retirés."""
    if not isinstance(brut, (list, tuple)):
        return []
    points = []
    for point in brut:
        if not isinstance(point, (list, tuple)) or len(point) < 2:
            continue
        x, y = _nombre(point[0]), _nombre(point[1])
        if x is not None and y is not None:
            points.append((x, y))
    return points


def _surfaces_de_pose(roof_layout):
    """Les surfaces de pose DESSINABLES : ``[{cle, kind, libelle, contour,
    tables, coins_tables, modules, etendue}]`` — contour et tables dans le
    repère LOCAL (mètres) ; ``coins_tables`` = les tables ramenées dans le
    repère du contour (lot 25, :mod:`.repere_tables`), ``modules`` =
    ``engine.modules`` RECOPIÉ (jamais recompté), ``None`` quand le moteur ne l'a pas publié. Une surface sans
    contour ni table n'a rien à dessiner : elle n'est pas rendue."""
    brutes = (roof_layout or {}).get('poseSurfaces')
    surfaces = []
    for rang, surface in enumerate(
            brutes if isinstance(brutes, (list, tuple)) else [], start=1):
        if not isinstance(surface, dict):
            continue
        moteur = surface.get('engine')
        moteur = moteur if isinstance(moteur, dict) else {}
        contour = _points_metres(surface.get('contourM'))
        tables = []
        for table in moteur.get('tables') or ():
            if not isinstance(table, dict):
                continue
            coins = [_nombre(table.get(cle))
                     for cle in ('x0', 'y0', 'x1', 'y1')]
            if None in coins:
                continue
            x0, y0, x1, y1 = coins
            tables.append((min(x0, x1), min(y0, y1),
                           max(x0, x1), max(y0, y1)))
        if len(contour) < 3 and not tables:
            continue
        # Lot 25 (D-ACAL-264) — tables posées dans le repère des RANGÉES
        # (marqueur ``engine.repereTables``) : chaque coin revient dans le
        # repère du contour. ``None`` = identité, le calcul d'avant.
        vers_carte = retour_carte(surface)
        coins_tables = [coins_de_table(t, vers_carte) for t in tables]
        if vers_carte is None:
            xs = [p[0] for p in contour] + [t[0] for t in tables] \
                + [t[2] for t in tables]
            ys = [p[1] for p in contour] + [t[1] for t in tables] \
                + [t[3] for t in tables]
        else:
            points = contour + [c for coins in coins_tables for c in coins]
            xs, ys = [p[0] for p in points], [p[1] for p in points]
        modules = _nombre(moteur.get('modules'))
        kind = surface.get('kind')
        appuis = surface.get('appuis') if isinstance(surface.get('appuis'), dict) else {}
        surfaces.append({
            # ACAL580 — (entraxe, section) SAISIS des appuis, ``None`` sinon.
            'appuis': tuple(v if v is not None and v > 0 else None
                            for v in (_nombre(appuis.get('pasM')), _nombre(appuis.get('sectionM')))),
            'cle': str(surface.get('id') or 'surface-%d' % rang),
            'kind': kind if kind in LIBELLE_GENRE_SURFACE else 'sol',
            'libelle': str(surface.get('label') or surface.get('id')
                           or 'Surface %d' % rang),
            'contour': contour if len(contour) >= 3 else [],
            # ``tables`` : les rectangles du MOTEUR, inchangés (les comptes) ;
            # ``coins_tables`` : leurs quatre coins dans le repère du contour
            # (ce que les dessins tracent).
            'tables': tables,
            'coins_tables': coins_tables,
            # Ancien champ tracé dont les tables précèdent le lot 25 : le plan
            # le DIT (une ligne), sans rien changer au dessin.
            'a_recalculer': est_a_recalculer(surface),
            'modules': int(modules) if modules is not None else None,
            'etendue': (min(xs), min(ys), max(xs), max(ys)),
        })
    return surfaces


def _geometrie_sans_toit(roof_layout, surfaces):
    """La géométrie d'un site SANS toit dessiné : aucune feuille de toit,
    seulement les feuilles des surfaces de pose."""
    return {
        'contour': [], 'pans': [], 'obstacles': [], 'zones_interdites': [],
        'module_m': _dimensions_module(roof_layout), 'parcelle': [],
        'surfaces_de_pose': surfaces, 'etendue': None,
    }


def _parcelle_du_layout(roof_layout, local):
    """La parcelle SAISIE, projetée en mètres — ``[]`` si elle n'existe pas.

    La parcelle n'est jamais obligatoire ni déduite : sans parcelle saisie,
    le plan de masse est refusé (CAL194), il n'est pas dessiné avec une
    limite plausible.
    """
    for cle in CLES_PARCELLE:
        brut = (roof_layout or {}).get(cle)
        if isinstance(brut, dict):
            brut = brut.get('vertices')
        points = _points_geo(brut, 'lnglat')
        if len(points) >= 3:
            return [local(lat, lng) for lat, lng in points]
    return []


def _etendue_avec_parcelle(geometrie, etendue):
    """L'étendue élargie à la parcelle — un plan de masse la montre ENTIÈRE."""
    parcelle = geometrie.get('parcelle') or ()
    if not parcelle:
        return etendue
    xs = [p[0] for p in parcelle] + [etendue[0], etendue[2]]
    ys = [p[1] for p in parcelle] + [etendue[1], etendue[3]]
    return (min(xs), min(ys), max(xs), max(ys))


def _repere_du_panneau(panneau):
    """``(n, rangée)`` que le panneau DÉCLARE — chacun ``None`` s'il est
    absent ou illisible (jamais un numéro ni une rangée inventés)."""
    numero = panneau.get('n')
    if isinstance(numero, bool) or not isinstance(numero, int) or numero < 1:
        numero = None
    rangee = panneau.get('rangee')
    rangee = (str(rangee).strip() or None) if isinstance(rangee, str) \
        else None
    return numero, rangee


def _modules_du_pan(geometrie, local, reperes=None, orients=None):
    """Centres des modules POSÉS, en mètres dans le repère de la planche.

    ``panels`` porte des centres ENU relatifs à ``origin`` (``[lng, lat]``) :
    on replace donc l'origine dans le repère commun avant d'y ajouter les
    décalages. Ce sont les cellules RÉELLEMENT OCCUPÉES (PV27) — jamais les
    ``count`` premières d'un pavage, qui effaceraient une édition manuelle.
    ``orients`` (ACAL601), quand il est donné, reçoit ``{centre: orient}``
    pour les modules qui DÉCLARENT ``portrait`` ou ``landscape``.
    """
    panneaux = geometrie.get('panels')
    if not isinstance(panneaux, (list, tuple)):
        return []
    origine = _couple(geometrie.get('origin'), 'lnglat')
    if origine is None:
        return []
    est0, nord0 = local(origine[0], origine[1])
    centres = []
    for panneau in panneaux:
        if not isinstance(panneau, dict):
            continue
        cx, cy = _nombre(panneau.get('cx')), _nombre(panneau.get('cy'))
        if cx is None or cy is None:
            continue
        centre = (est0 + cx, nord0 + cy)
        centres.append(centre)
        if orients is not None and panneau.get('orient') in ORIENTATIONS:
            orients[centre] = panneau['orient']
        if reperes is not None:
            numero, rangee = _repere_du_panneau(panneau)
            if numero is not None or rangee is not None:
                reperes[centre] = (numero, rangee)
    return centres


def _obstacles_du_pan(zone, local, rang_pan):
    """Obstacles relevés DANS un pan -> rectangles centrés, en mètres."""
    brut = zone.get('obstacles')
    obstacles = []
    for rang, obstacle in enumerate(
            brut if isinstance(brut, (list, tuple)) else [], start=1):
        if not isinstance(obstacle, dict):
            continue
        lat = _nombre(obstacle.get('centerLat'))
        lng = _nombre(obstacle.get('centerLng'))
        # ``lengthM`` est l'étendue NORD-SUD, ``widthM`` l'étendue EST-OUEST
        # (schéma v2) : les confondre pivote l'obstacle de 90°.
        nord_sud = _nombre(obstacle.get('lengthM'))
        est_ouest = _nombre(obstacle.get('widthM'))
        if None in (lat, lng, nord_sud, est_ouest):
            continue
        est, nord = local(lat, lng)
        obstacles.append({
            'repere': str(obstacle.get('id') or 'OBS-%d-%d' % (rang_pan, rang)),
            'type': str(obstacle.get('type') or ''),
            'x': est - est_ouest / 2.0,
            'y': nord - nord_sud / 2.0,
            'largeur': est_ouest,
            'hauteur': nord_sud,
            'hauteur_m': _nombre(obstacle.get('heightM')),
            'provenance': str(obstacle.get('provenance') or ''),
        })
    return obstacles


def _etendue_du_toit(geometrie):
    """``(xmin, ymin, xmax, ymax)`` du contour et des pans seuls, ou ``None``."""
    points = list(geometrie['contour'])
    for pan in geometrie['pans']:
        points.extend(pan['points'])
    if not points:
        return None
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


def _etendue(geometrie):
    """``(xmin, ymin, xmax, ymax)`` de tout ce qui sera dessiné, ou ``None``."""
    xs, ys = [], []

    def ajouter(points):
        for x, y in points:
            xs.append(x)
            ys.append(y)

    ajouter(geometrie['contour'])
    for pan in geometrie['pans']:
        ajouter(pan['points'])
        ajouter(pan['modules'])
    for zone in geometrie['zones_interdites']:
        ajouter(zone['points'])
    for obstacle in geometrie['obstacles']:
        ajouter([(obstacle['x'], obstacle['y']),
                 (obstacle['x'] + obstacle['largeur'],
                  obstacle['y'] + obstacle['hauteur'])])
    if not xs or not ys:
        return None
    return (min(xs), min(ys), max(xs), max(ys))


# ── Mise en page SVG ────────────────────────────────────────────────────────

def _cadre_de_dessin():
    """``(x, y, largeur, hauteur)`` en mm de la zone de dessin (hors bandeau)."""
    largeur = FORMAT_A3_MM[0] - 2 * MARGE_MM - LARGEUR_BANDEAU_MM
    hauteur = FORMAT_A3_MM[1] - 2 * MARGE_MM
    return (MARGE_MM, MARGE_MM, largeur, hauteur)


#: T4-V1-006 — la zone du TRACÉ dans le cadre de dessin : à gauche la place de
#: la cote verticale (tracée 6 mm à gauche du toit, libellé à 7,2), en bas celle
#: de la cote horizontale (6 mm sous le toit), de la mention et de la barre
#: d'échelle : la mention ne chevauche plus ni le toit ni son trait de cote.
RESERVE_COTE_GAUCHE_MM = 10.0
RESERVE_ECHELLE_BAS_MM = 22.0


#: ACAL1718 — l'écart des cotes d'ensemble quand la surface a des poteaux : disque 1 + décalage 1,5 + repère
#: « P13 » (≈ 5,8 mm) + 1 mm, moins les 6 mm où la cote est déjà tracée.
ECART_COTES_AVEC_POTEAUX_MM = 5.0


def _cadre_du_trace(ecart=0.0):
    """``(x, y, largeur, hauteur)`` en mm où le toit est tracé (cotes et
    échelle autour, dans :func:`_cadre_de_dessin`) ; ``ecart`` : place prise en plus par des cotes éloignées."""
    x, y, largeur, hauteur = _cadre_de_dessin()
    return (x + RESERVE_COTE_GAUCHE_MM + ecart, y, largeur - RESERVE_COTE_GAUCHE_MM - ecart,
            hauteur - RESERVE_ECHELLE_BAS_MM - ecart)


def _echelle_de_dessin(etendue, cadre=None):
    """Millimètres de feuille par mètre de terrain — la plus grande qui tienne.

    L'échelle n'est jamais ANNONCÉE en fraction (« 1/200 ») : un dossier
    imprimé n'est pas garanti à l'échelle (photocopie, réduction A3->A4), une
    mention chiffrée y devient fausse au premier tirage. C'est une BARRE
    d'échelle métrique qui est dessinée (CAL172).
    """
    x0, y0, x1, y1 = etendue
    cadre = cadre or _cadre_du_trace()  # T4-V1-006
    largeur_m = max(x1 - x0, 0.001)
    hauteur_m = max(y1 - y0, 0.001)
    return min(cadre[2] / largeur_m, cadre[3] / hauteur_m)


def _transformation(etendue, cadre=None):
    """``(x_m, y_m) -> (x_mm, y_mm)`` — le Y du SVG descend, celui du terrain monte."""
    cadre = cadre or _cadre_du_trace()  # T4-V1-006
    echelle = _echelle_de_dessin(etendue, cadre)
    x0, y0, x1, y1 = etendue
    largeur_mm = (x1 - x0) * echelle
    hauteur_mm = (y1 - y0) * echelle
    # Le dessin est CENTRÉ dans son cadre ; le Y du SVG descend quand celui du
    # terrain monte, donc ``y0`` (le sud) se pose EN BAS.
    ox = cadre[0] + (cadre[2] - largeur_mm) / 2.0
    oy = cadre[1] + (cadre[3] - hauteur_mm) / 2.0

    def vers_feuille(point):
        x, y = point
        return (ox + (x - x0) * echelle,
                oy + hauteur_mm - (y - y0) * echelle)

    return vers_feuille, echelle


def _n(valeur):
    """Un nombre SVG court et stable (jamais de notation scientifique)."""
    return ('%.3f' % float(valeur)).rstrip('0').rstrip('.') or '0'


def _polygone(points, vers_feuille, *, contour, remplissage='none',
              trait=TRAIT_PAN, tirets=''):
    if len(points) < 2:
        return ''
    chaine = ' '.join('%s,%s' % tuple(_n(c) for c in vers_feuille(p))
                      for p in points)
    style = ('fill="%s" stroke="%s" stroke-width="%s"'
             % (remplissage, contour, _n(trait)))
    if tirets:
        style += ' stroke-dasharray="%s"' % tirets
    return '<polygon points="%s" %s />' % (chaine, style)


def texte_de_longueur(metres):
    """« 12,34 m » — la cote, écrite à la française, JAMAIS arrondie à l'entier."""
    return ('%.2f' % float(metres)).replace('.', ',') + ' m'


def _cote_horizontale(x0, x1, y, vers_feuille, *, couleur=NOIR, ecart=0.0):
    """Une cote MESURÉE sur la géométrie projetée (m), tracée sous l'objet."""
    a, b = vers_feuille((x0, y)), vers_feuille((x1, y))
    a, b = (a[0], a[1] + ecart), (b[0], b[1] + ecart)  # ACAL1718 — cote éloignée de la bande des repères
    milieu = ((a[0] + b[0]) / 2.0, a[1] + 4.0)
    return (
        '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" />'
        '<text x="%s" y="%s" font-size="3.2" text-anchor="middle" fill="%s">'
        '%s</text>'
    ) % (_n(a[0]), _n(a[1] + 6.0), _n(b[0]), _n(b[1] + 6.0), couleur,
         _n(TRAIT_COTE), _n(milieu[0]), _n(a[1] + 5.2), couleur,
         escape(texte_de_longueur(abs(x1 - x0))))


#: ACAL1935 — le texte d'une cote verticale (corps 3,2, tourné) occupe [x − 3,2 ; x] : il reste à 1 mm au
#: moins du bord gauche de la feuille ; sinon la cote entière se décale vers la droite (jamais coupée).
_X_MIN_TEXTE_COTE_VERTICALE = 3.2 + 1.0


def _cote_verticale(y0, y1, x, vers_feuille, *, couleur=NOIR, ecart=0.0):
    a, b = vers_feuille((x, y0)), vers_feuille((x, y1))
    a, b = (a[0] - ecart, a[1]), (b[0] - ecart, b[1])  # ACAL1718
    milieu_y = (a[1] + b[1]) / 2.0
    decalage = max(0.0, _X_MIN_TEXTE_COTE_VERTICALE - (a[0] - 7.2))
    return (
        '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" />'
        '<text x="%s" y="%s" font-size="3.2" text-anchor="middle" fill="%s" '
        'transform="rotate(-90 %s %s)">%s</text>'
    ) % (_n(a[0] - 6.0 + decalage), _n(a[1]), _n(b[0] - 6.0 + decalage), _n(b[1]), couleur,
         _n(TRAIT_COTE), _n(a[0] - 7.2 + decalage), _n(milieu_y), couleur,
         _n(a[0] - 7.2 + decalage), _n(milieu_y), escape(texte_de_longueur(abs(y1 - y0))))


#: Les poses que le document enregistre (``geometry.panelOrientation`` et
#: ``panels[].orient``) — ACAL601.
ORIENTATIONS = ('portrait', 'landscape')
MODES_DE_POSE = ORIENTATIONS + ('mixed',)


def coins_du_module(pan, centre):
    """ACAL601 — les 4 coins ``(x, y)`` en mètres du module de centre
    ``centre``, ou ``None`` : l'emprise n'est jamais devinée.

    Le long de la rangée : le petit côté en portrait, le grand en paysage ;
    dans la pente : l'autre côté × cos(pente). Les axes sont ceux de
    ``rangees._axes`` : f = (sin az, cos az) (vers l'aval), u = (-cos az,
    sin az) (le long de la rangée). Sans cotes de module, azimut, pente ou
    pose lisible (``mixed`` lit la pose du module), rien n'est rendu."""
    cotes = pan.get('module_m')
    azimut, pente = pan.get('azimut_deg'), pan.get('pente_deg')
    pose = pan.get('orientation_modules')
    if pose == 'mixed':
        pose = (pan.get('orientations_par_module') or {}).get(centre)
    if cotes is None or azimut is None or pente is None \
            or pose not in ORIENTATIONS:
        return None
    grand, petit = max(cotes), min(cotes)
    rangee, autre = (petit, grand) if pose == 'portrait' else (grand, petit)
    demi_r = rangee / 2.0
    demi_p = autre * math.cos(math.radians(pente)) / 2.0
    angle = math.radians(azimut)
    u = (-math.cos(angle), math.sin(angle))
    f = (math.sin(angle), math.cos(angle))
    return tuple((centre[0] + sr * demi_r * u[0] + sp * demi_p * f[0],
                  centre[1] + sr * demi_r * u[1] + sp * demi_p * f[1])
                 for sr, sp in ((-1, -1), (1, -1), (1, 1), (-1, 1)))


def _dessin_des_modules(pan, vers_feuille, module_m=None):
    """Les modules POSÉS : rectangle quand l'emprise est SOURCÉE, sinon croix.

    ACAL263 — l'emprise est celle du PAN (``pan['module_m']``) ; le paramètre
    n'est qu'un repli pour un pan sans cote propre. ACAL601 — le rectangle
    est celui de :func:`coins_du_module` (pose et azimut du pan)."""
    if 'module_m' not in pan:
        pan = dict(pan, module_m=module_m)
    morceaux = []
    for rang, centre in enumerate(pan['modules']):
        coins = coins_du_module(pan, centre)
        if coins is None:
            # Emprise inconnue -> le module est figuré par son CENTRE. On ne
            # dessine pas un rectangle de taille plausible : il se lirait comme
            # une emprise mesurée.
            x, y = vers_feuille(centre)
            morceaux.append(
                '<circle cx="%s" cy="%s" r="0.7" fill="%s" />'
                % (_n(x), _n(y), GRIS_MODULE if pan.get('existant') is True else VERT_MODULE))
        else:
            # ACAL1726 — un pan teinté par chaîne (plan de pose avec câblage) ; sinon le dessin d'avant.
            morceaux.append(_polygone(
                coins, vers_feuille, trait=TRAIT_MODULE, **teinte_du_module(
                    pan, rang, (GRIS_MODULE, GRIS_MODULE_FOND, '1 0.6'), (VERT_MODULE, VERT_MODULE_FOND, ''))))
    return morceaux


# ── CAL172 — légende, nord, échelle, orientation ────────────────────────────
#
# Le viewer client porte une légende (``apps/web`` — « Légende de la vue 3D »),
# mais AUCUNE sortie imprimable n'avait ni nord ni échelle, et le cartouche AO
# est une DONNÉE (``donnees_cartouche``) que personne ne dessinait. Un plan sans
# nord ni échelle n'est pas exploitable sur un chantier.
#
# Trois règles tiennent tout ce bloc :
#   1. la légende ne liste QUE ce qui est réellement présent sur la planche —
#      une entrée « zones interdites » sur un plan qui n'en porte aucune apprend
#      au lecteur une chose fausse ;
#   2. l'échelle est GRAPHIQUE (barre métrique), jamais une fraction « 1/200 » :
#      un tirage A3->A4 la rendrait fausse dès la première photocopie ;
#   3. une grandeur absente est OMISE, jamais remplacée par « 0° » — un pan sans
#      azimut connu n'est pas un pan plein nord.

#: Longueurs de barre d'échelle admises (m) — des nombres ronds, lisibles à la
#: règle. On choisit la plus grande qui tienne dans la largeur allouée.
PAS_D_ECHELLE_M = (1.0, 2.0, 5.0, 10.0, 20.0, 50.0, 100.0, 200.0, 500.0)

#: Largeur allouée à la barre d'échelle, en mm de feuille.
LARGEUR_BARRE_MM = 45.0


def _longueur_de_barre(echelle, largeur_mm=LARGEUR_BARRE_MM):
    """``(longueur_m, longueur_mm)`` de la barre d'échelle — un nombre ROND.

    ``echelle`` est en mm de feuille par mètre de terrain. On ne rend jamais
    une barre plus large que l'espace alloué : une barre débordante se lirait
    tronquée, donc fausse.
    """
    for metres in reversed(PAS_D_ECHELLE_M):
        if metres * echelle <= largeur_mm:
            return (metres, metres * echelle)
    plus_petit = PAS_D_ECHELLE_M[0]
    return (plus_petit, plus_petit * echelle)


def _echelle_nommee(echelle):
    """``1/52`` — le DÉNOMINATEUR de l'échelle du tracé, l'entier le plus proche.

    L'échelle nommée est CALCULÉE du tracé (millimètres de feuille par mètre de
    terrain), jamais choisie ni ramenée à un rang normalisé (ACAL602 : le rang
    supérieur imprimait « 1/100 » pour un tracé à 1/52) : ``1 m`` de terrain
    occupe ``echelle`` mm, donc le rapport vaut ``1000 / echelle``. Elle ne
    remplace pas la barre graphique — elle la complète, et sa condition de
    validité est écrite à côté (``mention_d_echelle``), parce qu'un tirage
    réduit la rend fausse.
    """
    if not echelle or echelle <= 0:
        return None
    return int(round(1000.0 / float(echelle)))


def _mention_d_echelle(echelle):
    """« Échelle du tracé 1/200 — valable sur un tirage A3 non réduit. »"""
    denominateur = _echelle_nommee(echelle)
    if denominateur is None:
        return ''
    return ('Échelle du tracé 1/%d — valable sur un tirage A3 non réduit ; '
            'se reporter à la barre d\'échelle.' % denominateur)


#: La planche imprimée DANS le devis client (page A4) : la fraction et « tirage
#: A3 » y seraient fausses, seule la barre reste juste à toute taille.
MENTION_ECHELLE_REDUITE = "Se reporter à la barre d'échelle."


def _mention_d_echelle_svg(cadre, echelle, piece_client=False):
    """R3-21 — la mention d'échelle, AU-DESSUS de la barre : sous elle, les
    graduations de la barre (à 5 mm, corps 3) étaient chevauchées par cette
    mention posée à 2 mm d'écart."""
    return ('<text x="%s" y="%s" font-size="3" fill="%s">%s</text>'
            % (_n(cadre[0] + 2.0), _n(cadre[1] + cadre[3] - 8.0 - 2.5),
               GRIS_TEXTE, escape(MENTION_ECHELLE_REDUITE if piece_client
                                  else _mention_d_echelle(echelle))))


#: ACAL601 — la légende d'un module dont l'orientation n'est pas enregistrée.
LIBELLE_MODULE_SANS_POSE = (
    'Module posé — orientation non enregistrée (figuré par son centre) ; '
    'ouvrir et enregistrer le calepinage')


#: ACAL575 — la légende d'un module d'un pan existant.
LIBELLE_MODULE_EXISTANT = 'Module existant (déjà posé)'


def _modules_au_centre(pans):
    """Vrai si un module aux cotes connues est figuré par son centre faute
    de pose, d'azimut ou de pente enregistrés."""
    return any(pan.get('module_m') is not None
               and coins_du_module(pan, centre) is None
               for pan in pans
               for centre in pan['modules'])


#: Les contenus de planche qui DESSINENT les modules (``_corps_feuille_toit``) :
#: l'implantation et le plan de pose. Le plan de toiture et le plan de masse
#: n'en dessinent aucun.
CONTENUS_AVEC_MODULES = (CONTENU_IMPLANTATION, CONTENU_POSE)


def _entrees_de_legende(geometrie, contenu=CONTENU_IMPLANTATION):
    """Les entrées de légende des éléments RÉELLEMENT dessinés, et d'eux seuls.

    ``contenu`` compte autant que la géométrie : un plan de toiture ne DESSINE
    pas les modules, donc il ne les met pas en légende ; l'implantation et le
    plan de pose les dessinent, donc ils les nomment tous les deux. Une entrée pour un
    élément absent du tracé apprend au lecteur une chose fausse — c'est la
    règle de CAL172, et c'est CAL194 qui l'a mise en défaut la première fois.
    """
    if contenu == CONTENU_MASSE:
        entrees = []
        if geometrie.get('parcelle'):
            entrees.append((ORANGE, 'none', 'Limite de parcelle (saisie)'))
        if geometrie.get('contour'):
            entrees.append((NOIR, GRIS_PAN, 'Emprise du bâtiment'))
        return tuple(entrees)

    entrees = []
    if geometrie.get('contour'):
        entrees.append((NOIR, 'none', 'Contour relevé'))
    if geometrie.get('pans'):
        entrees.append((NOIR, GRIS_PAN, 'Pan de toiture'))
    # R58 obs. 2 — l'entrée verte suit le dessin (``_dessin_des_modules``) : elle
    # n'existe que si un module NEUF (vert) est dessiné ; un pan existant seul est
    # dessiné en gris, et c'est l'entrée « existant » qui le nomme.
    neufs = [pan for pan in geometrie.get('pans') or ()
             if pan['modules'] and pan.get('existant') is not True]
    if contenu in CONTENUS_AVEC_MODULES and neufs:  # ACAL1726 — « Chaîne N » quand le plan est teinté
        entrees.extend(entrees_de_legende(geometrie, (VERT_MODULE, VERT_MODULE_FOND), _modules_au_centre(neufs),
                                          LIBELLE_MODULE_SANS_POSE))
    if contenu in CONTENUS_AVEC_MODULES:
        # ACAL575 — l'entrée « existant », seulement avec un pan existant.
        existants = [pan for pan in geometrie.get('pans') or ()
                     if pan.get('existant') is True and pan['modules']]
        if existants:
            annees = sorted({p['annee_mise_en_service'] for p in existants
                             if p.get('annee_mise_en_service')})
            entrees.append((GRIS_MODULE, GRIS_MODULE_FOND,
                            LIBELLE_MODULE_EXISTANT + (
                                ' — mis en service en '
                                + ', '.join(str(a) for a in annees)
                                if annees else ''), '1 0.6'))
    obstacles = geometrie.get('obstacles') or ()
    if obstacles:
        entrees.append((NOIR, '#ffffff', 'Obstacle relevé'))
    if any(o['provenance'] not in ('RELEVE', 'MESURE', '') for o in obstacles):
        entrees.append((ORANGE, '#ffffff', 'Obstacle à confirmer'))
    if geometrie.get('zones_interdites'):
        entrees.append((ORANGE, 'none', 'Zone interdite ou réservée'))
        vues = []
        for zone in geometrie['zones_interdites']:
            source = zone.get('source')
            if source and source not in vues:
                vues.append(source)
                entrees.append((ORANGE, 'none',
                                'Zone interdite ou réservée — %s' % source))
    return tuple(entrees)


def _source_de_zone(zone):
    """La source citee d'une zone, ``''`` si absente ou illisible."""
    from .zones_reglementaires import source_de_zone

    try:
        return source_de_zone(zone)
    except ValueError:
        return ''


def _degres(valeur):
    """« 180° » / « 15,5° » — jamais un entier forcé sur une mesure décimale."""
    nombre = float(valeur)
    if abs(nombre - round(nombre)) < 0.05:
        return '%d°' % int(round(nombre))
    return ('%.1f' % nombre).replace('.', ',') + '°'


def _texte_d_orientation(pan):
    """« Pan Sud — azimut 180° · inclinaison 15° », les absences OMISES.

    Un pan dont l'azimut n'est pas connu n'affiche PAS « 0° » : il n'affiche
    pas d'azimut. Le zéro d'une mesure absente est un mensonge lisible.
    """
    mentions = [_texte_d_un_versant(v) for v in pan.get('versants') or ()]
    if not mentions and pan.get('azimut_deg') is not None:
        mentions.append('azimut %s' % _degres(pan['azimut_deg']))
    if pan.get('pente_deg') is not None:
        mentions.append('inclinaison %s' % _degres(pan['pente_deg']))
    if not mentions:
        return ''
    nom = pan.get('libelle') or pan.get('repere') or ''
    return '%s — %s' % (nom, ' · '.join(mentions)) if nom \
        else ' · '.join(mentions)


def _texte_d_un_versant(versant):
    """« versant Est : 8 panneaux, 4,4 kWc » — les absences OMISES."""
    chiffres = []
    if versant.get('modules'):
        chiffres.append('%d panneau%s' % (versant['modules'],
                                          'x' if versant['modules'] > 1 else ''))
    if versant.get('kwc'):
        chiffres.append('%s kWc' % ('%.2f' % versant['kwc'])
                        .rstrip('0').rstrip('.').replace('.', ','))
    if not chiffres:
        return 'versant %s' % versant['nom']
    return 'versant %s : %s' % (versant['nom'], ', '.join(chiffres))


def _lignes_d_orientation(geometrie):
    """Une ligne par pan DOCUMENTÉ ; un pan sans mesure n'en produit aucune."""
    lignes = []
    for pan in geometrie.get('pans') or ():
        texte = _texte_d_orientation(pan)
        if texte:
            lignes.append(texte)
    return tuple(lignes)


def _fleche_nord_svg(x, y):
    """La flèche du nord — le +Y du repère ENU de projection, pas un décor.

    La planche est dessinée dans le repère ENU local : l'est croît vers la
    droite et le NORD vers le haut. La flèche DÉCOULE donc de la projection
    (``Projection.vers_local``), elle n'est pas posée par habitude ; si un jour
    la planche était tournée, ce serait ici — et nulle part ailleurs — que
    l'angle se calculerait.
    """
    return (
        '<g>'
        '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" />'
        '<polygon points="%s,%s %s,%s %s,%s" fill="%s" />'
        '<text x="%s" y="%s" font-size="4" font-weight="bold" '
        'text-anchor="middle" fill="%s">N</text>'
        '</g>'
    ) % (_n(x), _n(y + 12.0), _n(x), _n(y + 3.0), NOIR, _n(TRAIT_COTE * 2),
         _n(x), _n(y), _n(x - 2.0), _n(y + 4.5), _n(x + 2.0), _n(y + 4.5),
         NOIR, _n(x), _n(y + 17.0), NOIR)


def _barre_echelle_svg(x, y, echelle):
    """La barre d'échelle MÉTRIQUE — jamais une fraction « 1/200 »."""
    metres, longueur_mm = _longueur_de_barre(echelle)
    moitie = longueur_mm / 2.0
    return (
        '<g>'
        '<rect x="%s" y="%s" width="%s" height="1.6" fill="%s" />'
        '<rect x="%s" y="%s" width="%s" height="1.6" fill="#ffffff" '
        'stroke="%s" stroke-width="0.15" />'
        '<text x="%s" y="%s" font-size="3" fill="%s">0</text>'
        '<text x="%s" y="%s" font-size="3" text-anchor="end" fill="%s">%s'
        '</text>'
        '</g>'
    ) % (_n(x), _n(y), _n(moitie), NOIR,
         _n(x + moitie), _n(y), _n(moitie), NOIR,
         _n(x), _n(y + 5.0), GRIS_TEXTE,
         _n(x + longueur_mm), _n(y + 5.0), GRIS_TEXTE,
         escape(texte_de_longueur(metres)))


def _legende_svg(x, y, entrees):
    """La légende, en bandeau : un carré de style + son libellé."""
    morceaux = ['<text x="%s" y="%s" font-size="3.6" font-weight="bold" '
                'fill="%s">LÉGENDE</text>' % (_n(x), _n(y), NOIR)]
    courant = y + 5.0
    for contour, remplissage, libelle, *tirets in entrees:
        lignes = textwrap.wrap(
            libelle, CARACTERES_PAR_LIGNE_LEGENDE,
            break_long_words=False) or [libelle]
        morceaux.append(
            '<rect x="%s" y="%s" width="4" height="3" fill="%s" stroke="%s" '
            'stroke-width="0.2"%s />'
            % (_n(x), _n(courant - 2.4), remplissage, contour,
               ' stroke-dasharray="%s"' % tirets[0] if tirets else ''))
        for rang, ligne in enumerate(lignes):
            morceaux.append(
                '<text x="%s" y="%s" font-size="%s" fill="%s">%s</text>'
                % (_n(x + 6.0), _n(courant + rang * PAS_LIGNE_LEGENDE_MM),
                   CORPS_LEGENDE_MM, NOIR, escape(ligne)))
        courant += 4.6 + (len(lignes) - 1) * PAS_LIGNE_LEGENDE_MM
    return morceaux, courant


# ── CAL173 — l'empreinte, sur la planche elle-même ──────────────────────────
#
# ``PlancheAO`` incrémente son indice SUR CHANGEMENT D'EMPREINTE et la fabrique
# AO reporte un SHA-256 de contexte sur chaque pièce ; le calepinage ventes a
# bien un ``layout_hash``, mais il ne l'imprimait NULLE PART. Une planche sans
# provenance n'est pas rejouable : devant deux tirages du même toit, personne ne
# peut dire lequel correspond à la conception d'aujourd'hui.
#
# La mention est un PIED DE PLANCHE. Chaque terme est OMIS quand sa donnée
# manque (une version de moteur inventée serait pire que pas de version) ; la
# date, elle, est toujours là — c'est le minimum d'un document remis.

#: Longueur du hash COURT imprimé. 12 caractères hexadécimaux : assez pour
#: distinguer deux conceptions d'un même dossier, assez court pour être recopié
#: à la main au téléphone depuis un chantier.
TAILLE_HASH_COURT = 12


def hash_court(empreinte):
    """Les ``TAILLE_HASH_COURT`` premiers caractères d'une empreinte, ou ``''``."""
    texte = (empreinte or '').strip()
    return texte[:TAILLE_HASH_COURT] if texte else ''


def texte_d_empreinte(layout_hash, version_moteur, moment):
    """« calepinage <hash court> · moteur <version> · <date> » — termes ABSENTS omis.

    ``moment`` est fourni par l'appelant (jamais lu d'une horloge cachée) :
    c'est ce qui rend deux rendus de la même conception reproductibles au
    caractère près, donc comparables.
    """
    termes = []
    court = hash_court(layout_hash)
    if court:
        termes.append('calepinage %s' % court)
    version = (version_moteur or '').strip()
    if version:
        termes.append('moteur %s' % version)
    if moment is not None:
        termes.append(moment.strftime('%d/%m/%Y'))
    return ' · '.join(termes)


def _date_du_pied(moment=None):
    """R92-10 — la date d'émission, seule ligne technique d'un plan remis.

    L'empreinte de la conception et la version du moteur sont INTERNES (base,
    écrans d'administration) : aucun plan remis ne les imprime.
    """
    if moment is None:
        from django.utils import timezone

        moment = timezone.localtime(timezone.now())
    return moment.strftime('%d/%m/%Y')


def pied_du_calepinage(calepinage, *, moment=None):
    """ACAL235 - le pied de planche : la date, puis les mentions d'ETAT.

    L'etat de la conception (verrouillee, archivee) est LU par
    ``gabarit_document.etat_de_conception`` - jamais recopie, jamais un second
    texte de mention : une planche, un plan de pose, de toiture, de masse ou de
    cablage remis ne se font plus passer pour la conception courante. Une
    conception courante n'imprime aucune mention. Une ligne par mention.

    Un calepinage sans societe (faux d'essai pur) est courant : l'etat se lit
    en base des que ``pk`` est pose.
    """
    lignes = [_date_du_pied(moment)]
    if getattr(calepinage, 'company_id', None):
        from .documents.gabarit_document import (
            etat_de_conception, mentions_d_etat,
        )

        lignes += mentions_d_etat(etat_de_conception(calepinage))
    return '\n'.join(lignes)


def _pied_svg(texte):
    """Le pied de planche, en bas de feuille, sous la zone de dessin.

    La PREMIERE ligne (la date) est la plus basse ; chaque ligne suivante
    (mentions d'etat, ACAL235) s'empile au-dessus.
    """
    if not texte:
        return ''
    lignes = str(texte).split('\n')
    return ''.join(
        '<text x="%s" y="%s" font-size="3" fill="%s">%s</text>'
        % (_n(MARGE_MM), _n(FORMAT_A3_MM[1] - 3.5 - 3.6 * rang), GRIS_TEXTE,
           escape(ligne))
        for rang, ligne in enumerate(lignes))


def svg_de_planche(geometrie, *, titre='', sous_titre='', bandeau=(), pied='',
                   contenu=CONTENU_IMPLANTATION, interne=False,
                   piece_client=False):
    """Compose le SVG A3 paysage de la planche. Ne recalcule aucune grandeur.

    ``bandeau`` est une suite de lignes de texte DÉJÀ composées par l'appelant
    (CAL172/CAL173 : légende, nord, échelle, empreinte). Ce module ne rédige
    aucune affirmation — il met en page.

    ``contenu`` (CAL194) choisit CE QUI EST DESSINÉ, jamais ce qui est calculé :
    ``implantation`` (tout), ``toiture`` (la toiture seule, sans modules),
    ``masse`` (la parcelle SAISIE et l'emprise du bâtiment). Les trois plans
    partagent la même géométrie projetée — ils ne peuvent donc pas diverger.
    """
    if contenu not in CONTENUS:
        raise PlancheRefusee(
            "Contenu de planche inconnu : %r — contenus connus : %s."
            % (contenu, ', '.join(CONTENUS)), champ='contenu')
    # ACAL260 — une feuille par surface de pose, APRÈS celle du toit. Le
    # plan de MASSE (parcelle + emprise du bâtiment) n'en dessine aucune.
    surfaces = () if contenu == CONTENU_MASSE \
        else tuple(geometrie.get('surfaces_de_pose') or ())
    feuilles = []
    if geometrie.get('etendue') or not surfaces:
        feuilles.append(_corps_feuille_toit(
            geometrie, titre=titre, sous_titre=sous_titre, bandeau=bandeau,
            pied=pied, contenu=contenu, interne=interne,
            piece_client=piece_client))
    for surface in surfaces:
        feuilles.append(_corps_feuille_surface(
            surface, titre=titre, pied=pied, contenu=contenu, interne=interne,
            piece_client=piece_client))
    if len(feuilles) == 1:
        return _svg_a3(feuilles[0])
    return _svg_empile(feuilles)


#: ACAL260 — les marqueurs d'une feuille dans un SVG EMPILÉ (plusieurs
#: feuilles A3) : ``html_de_planche`` les sépare en pages PDF distinctes.
DEBUT_FEUILLE = '<!--feuille-->'
FIN_FEUILLE = '<!--/feuille-->'


def _svg_a3(corps):
    """UNE feuille A3 : le document SVG d'aujourd'hui, à l'octet près."""
    largeur, hauteur = FORMAT_A3_MM
    morceaux = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
        'width="%smm" height="%smm" viewBox="0 0 %s %s">'
        % (_n(largeur), _n(hauteur), _n(largeur), _n(hauteur)),
    ] + list(corps) + ['</svg>']
    return '\n'.join(m for m in morceaux if m)


def _svg_empile(feuilles):
    """Plusieurs feuilles A3 EMPILÉES dans UN document SVG valide (le
    téléchargement ``planche.svg`` reste un seul fichier) ; chaque feuille
    est bornée par :data:`DEBUT_FEUILLE` / :data:`FIN_FEUILLE`."""
    largeur, hauteur = FORMAT_A3_MM
    total = hauteur * len(feuilles)
    morceaux = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
        'width="%smm" height="%smm" viewBox="0 0 %s %s" data-feuilles="%d">'
        % (_n(largeur), _n(total), _n(largeur), _n(total), len(feuilles)),
    ]
    for rang, corps in enumerate(feuilles):
        morceaux.append(DEBUT_FEUILLE)
        morceaux.append('<svg x="0" y="%s" width="%s" height="%s" '
                        'viewBox="0 0 %s %s">'
                        % (_n(hauteur * rang), _n(largeur), _n(hauteur),
                           _n(largeur), _n(hauteur)))
        morceaux.extend(m for m in corps if m)
        morceaux.append('</svg>')
        morceaux.append(FIN_FEUILLE)
    morceaux.append('</svg>')
    return '\n'.join(m for m in morceaux if m)


def _corps_feuille_surface(surface, *, titre='', pied='',
                           contenu=CONTENU_IMPLANTATION, interne=False,
                           piece_client=False):
    """ACAL260 — la feuille DÉDIÉE d'une surface de pose : son contour, ses
    tables posées par le moteur (sauf plan de toiture), cotée, à l'échelle,
    dans le repère local du moteur — jamais projetée sur le toit."""
    etendue = surface['etendue']
    poteaux, ligne_poteaux = _poteaux_de_surface(surface)
    # ACAL1718 — avec des poteaux, les cotes d'ensemble s'écartent au-delà de la bande des repères (et le tracé
    # réserve cette place) : un repère « Pn » ne s'écrit plus sur une cote ni sous un trait de cote.
    ecart = ECART_COTES_AVEC_POTEAUX_MM if poteaux else 0.0
    vers_feuille, echelle = _transformation(etendue, _cadre_du_trace(ecart))
    largeur, hauteur = FORMAT_A3_MM
    genre = LIBELLE_GENRE_SURFACE.get(surface['kind'], surface['kind'])
    morceaux = [
        '<title>%s</title>' % escape('%s — %s' % (
            titre or 'Planche de calepinage', surface['libelle'])),
        '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff" />'
        % (_n(largeur), _n(hauteur)),
        _polygone(surface['contour'], vers_feuille, contour=NOIR,
                  remplissage=GRIS_PAN, trait=TRAIT_CONTOUR),
    ]
    if contenu in (CONTENU_IMPLANTATION, CONTENU_POSE):
        for coins in surface['coins_tables']:
            morceaux.append(_polygone(
                coins, vers_feuille,
                contour=VERT_MODULE, remplissage=VERT_MODULE_FOND,
                trait=TRAIT_MODULE))
    if contenu in (CONTENU_IMPLANTATION, CONTENU_POSE):
        morceaux.extend(_reperes_de_poteaux(poteaux, surface['contour'], vers_feuille))
    x0, y0, x1, y1 = etendue
    morceaux.append(_cote_horizontale(x0, x1, y0, vers_feuille, ecart=ecart))
    morceaux.append(_cote_verticale(y0, y1, x0, vers_feuille, ecart=ecart))
    cadre = _cadre_de_dessin()
    morceaux.append(_barre_echelle_svg(cadre[0] + 2.0,
                                       cadre[1] + cadre[3] - 8.0, echelle))
    morceaux.append(_mention_d_echelle_svg(cadre, echelle, piece_client))
    modules = surface['modules']
    lignes = [
        'Surface de pose : %s (%s)' % (surface['libelle'], genre),
        'Modules posés (moteur) : %s' % (
            modules if modules is not None else 'non publié'),
        'Tables posées : %d' % len(surface['tables']),
    ] + ([ligne_poteaux] if ligne_poteaux else []) + [MENTION_REPERE_LOCAL]
    if interne and surface.get('a_recalculer'):  # consigne de l'atelier, jamais sur le PDF client
        # APRÈS les lignes d'avant : aucune ne change de place.
        lignes.append(PHRASE_A_RECALCULER)
    morceaux.extend(_bandeau_svg(titre, TITRE_FEUILLE_SURFACE, lignes, {},
                                 contenu))
    morceaux.append(_pied_svg(pied))
    return morceaux


#: ACAL1718 — repère de poteau : corps 3,2 mm (≈ 9 pt), disque de 1 mm de rayon, texte décalé de
#: 1,5 mm du disque, vers l'EXTÉRIEUR du contour pour que son trait ne traverse jamais le texte.
CORPS_REPERE_POTEAU_MM = 3.2
RAYON_SYMBOLE_POTEAU_MM = 1.0
DECALAGE_REPERE_POTEAU_MM = 1.5


def _reperes_de_poteaux(poteaux, contour, vers_feuille):
    """ACAL580/ACAL1718 — un disque par poteau et son repère ``Pn`` à côté, hors du trait."""
    if not poteaux:
        return []
    centre = [vers_feuille(point) for point in (contour or poteaux)]
    cx = sum(p[0] for p in centre) / len(centre)
    cy = sum(p[1] for p in centre) / len(centre)
    sortie = []
    for numero, position in enumerate(poteaux, start=1):
        fx, fy = vers_feuille(position)
        dx, dy = fx - cx, fy - cy
        norme = math.hypot(dx, dy) or 1.0
        ux, uy = dx / norme, dy / norme
        ecart = RAYON_SYMBOLE_POTEAU_MM + DECALAGE_REPERE_POTEAU_MM
        # Le texte part du disque vers l'extérieur ; ancré à son bord proche.
        tx = fx + ux * ecart
        ty = fy + uy * ecart + CORPS_REPERE_POTEAU_MM * (0.35 + 0.35 * uy)
        ancre = 'start' if ux >= 0 else 'end'
        sortie.append('<circle cx="%s" cy="%s" r="%s" fill="%s" stroke="%s" stroke-width="0.2" />'
                      % (_n(fx), _n(fy), _n(RAYON_SYMBOLE_POTEAU_MM), GRIS_TEXTE, NOIR))
        sortie.append('<text x="%s" y="%s" font-size="%s" fill="%s" text-anchor="%s">P%d</text>'
                      % (_n(tx), _n(ty), _n(CORPS_REPERE_POTEAU_MM), NOIR, ancre, numero))
    return sortie


def _poteaux_de_surface(surface):
    """ACAL580 — ``(positions, ligne)`` des poteaux d'une OMBRIÈRE : la marche
    du contour d'ACAL578 (``fixation._positions_appuis``), entraxe ET section
    saisis ; sinon aucun repère et « non décrits ». ``([], '')`` hors ombrière."""
    if surface['kind'] != 'ombriere':
        return [], ''
    from .fixation import _positions_appuis

    pas, section = surface.get('appuis') or (None, None)
    if pas is None or section is None:
        manque = 'entraxe des appuis non renseigné' if pas is None else 'section des appuis non renseignée'
        return [], 'Poteaux : non décrits (%s)' % manque
    positions = _positions_appuis(surface['contour'], pas) if surface['contour'] else []
    return positions, 'Poteaux : %d (entraxe saisi %s m, section %s m)' % (
        len(positions), ('%g' % pas).replace('.', ','), ('%.2f' % section).replace('.', ','))


def _ligne_des_pieds(roof_layout):
    """ACAL580 — « Pieds de châssis : n (portée saisie 2,4 m — source) », n lu
    par la nomenclature (``fixation._grandeurs_du_document``, UNE source) ;
    ``()`` sans portée saisie (plan d'aujourd'hui)."""
    from .fixation import _grandeurs_du_document

    pieds = _grandeurs_du_document(roof_layout)['valeurs'].get('pieds')
    if pieds is None:
        return ()
    portees = dict.fromkeys(
        'portée saisie %s m — %s' % (('%g' % _nombre(p['valeurM'])).replace('.', ','), p['source'])
        for p in (zone.get('porteeEntrePieds') for zone in _zones(roof_layout))
        if isinstance(p, dict) and _nombre(p.get('valeurM')) and str(p.get('source') or '').strip())
    return ('Pieds de châssis : %d (%s)' % (pieds, ' ; '.join(portees)),)


#: Le sous-titre d'une feuille de surface de pose.
TITRE_FEUILLE_SURFACE = 'Surface de pose (feuille dédiée)'


def _corps_feuille_toit(geometrie, *, titre='', sous_titre='', bandeau=(),
                        pied='', contenu=CONTENU_IMPLANTATION, interne=False,
                        piece_client=False):
    """La feuille du TOIT — le dessin d'avant ACAL260, inchangé."""
    etendue = geometrie.get('etendue')
    if not etendue:
        raise PlancheRefusee(
            "Géométrie de planche vide : rien à dessiner.", champ='roof_layout')
    if contenu == CONTENU_MASSE:
        etendue = _etendue_avec_parcelle(geometrie, etendue)
    vers_feuille, echelle = _transformation(etendue)
    largeur, hauteur = FORMAT_A3_MM
    morceaux = [
        '<title>%s</title>' % escape(titre or 'Planche de calepinage'),
        '<rect x="0" y="0" width="%s" height="%s" fill="#ffffff" />'
        % (_n(largeur), _n(hauteur)),
    ]

    if contenu == CONTENU_MASSE:
        # La parcelle n'est dessinée QUE si elle a été SAISIE : une limite de
        # parcelle inventée est une affirmation juridique fausse.
        morceaux.append(_polygone(geometrie.get('parcelle') or (),
                                  vers_feuille, contour=ORANGE,
                                  trait=TRAIT_CONTOUR, tirets='2 1'))
        morceaux.append(_polygone(geometrie['contour'], vers_feuille,
                                  contour=NOIR, remplissage=GRIS_PAN,
                                  trait=TRAIT_CONTOUR))
    else:
        for zone in geometrie['zones_interdites']:
            morceaux.append(_polygone(zone['points'], vers_feuille,
                                      contour=ORANGE, remplissage='none',
                                      tirets='1.5 1'))
        for pan in geometrie['pans']:
            morceaux.append(_polygone(pan['points'], vers_feuille,
                                      contour=NOIR, remplissage=GRIS_PAN))
        morceaux.append(_polygone(geometrie['contour'], vers_feuille,
                                  contour=NOIR, trait=TRAIT_CONTOUR))
        if contenu in CONTENUS_AVEC_MODULES:
            for pan in geometrie['pans']:
                morceaux.extend(_dessin_des_modules(
                    pan, vers_feuille, geometrie.get('module_m')))
        if contenu == CONTENU_POSE:
            # CAL211 — les repères de RANGÉE et le SENS DE POSE, déduits des
            # centres relevés : l'équipe doit pouvoir se repérer sur le toit.
            for pan in geometrie['pans']:
                morceaux.extend(_reperes_de_pose(pan, vers_feuille))
                morceaux.extend(_motif_de_pan_vide(pan, vers_feuille))
        for obstacle in geometrie['obstacles']:
            coins = ((obstacle['x'], obstacle['y']),
                     (obstacle['x'] + obstacle['largeur'], obstacle['y']),
                     (obstacle['x'] + obstacle['largeur'],
                      obstacle['y'] + obstacle['hauteur']),
                     (obstacle['x'], obstacle['y'] + obstacle['hauteur']))
            # Un obstacle dont la provenance N'EST PAS un relevé est tireté :
            # il ne se présente pas avec l'aplomb d'un obstacle mesuré.
            releve = obstacle['provenance'] in ('RELEVE', 'MESURE', '')
            morceaux.append(_polygone(
                coins, vers_feuille, contour=NOIR if releve else ORANGE,
                remplissage='#ffffff', tirets='' if releve else '1.2 0.8'))

    # Les cotes d'ENCOMBREMENT, mesurées sur la géométrie projetée. ACAL603 —
    # elles mesurent le TOIT seul (contour et pans), jamais la boîte qui
    # inclut obstacles et modules ; le plan de masse garde l'étendue avec
    # parcelle. Les lignes de cote restent au bas / à gauche du dessin entier.
    x0, y0, x1, y1 = etendue
    tx0, ty0, tx1, ty1 = (
        (None if contenu == CONTENU_MASSE else geometrie.get('etendue_toit'))
        or etendue)
    morceaux.append(_cote_horizontale(tx0, tx1, y0, vers_feuille))
    morceaux.append(_cote_verticale(ty0, ty1, x0, vers_feuille))

    # CAL172 — le nord (haut de la zone de dessin) et l'échelle métrique (bas).
    cadre = _cadre_de_dessin()
    morceaux.append(_fleche_nord_svg(cadre[0] + cadre[2] - 6.0,
                                     cadre[1] + 2.0))
    morceaux.append(_barre_echelle_svg(cadre[0] + 2.0,
                                       cadre[1] + cadre[3] - 8.0, echelle))
    # CAL194 — l'échelle NOMMÉE, avec sa condition de validité. Elle ne
    # remplace jamais la barre : elle la complète.
    morceaux.append(_mention_d_echelle_svg(cadre, echelle, piece_client))

    morceaux.extend(_bandeau_svg(titre, sous_titre, bandeau, geometrie,
                                 contenu, interne))
    morceaux.append(_pied_svg(pied))
    return morceaux


def _bandeau_svg(titre, sous_titre, lignes, geometrie,
                 contenu=CONTENU_IMPLANTATION, interne=False):
    """Le bandeau latéral : titre, sous-titre, légende, orientations, lignes.

    ``lignes`` est ce que l'appelant apporte (CAL173 : empreinte et version du
    moteur). Le bandeau ne RÉDIGE rien d'autre : légende et orientations sont
    ENGENDRÉES depuis la géométrie, jamais retapées.
    """
    x = FORMAT_A3_MM[0] - MARGE_MM - LARGEUR_BANDEAU_MM + 3.0
    morceaux = [
        '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" stroke-width="%s" />'
        % (_n(x - 3.0), _n(MARGE_MM), _n(x - 3.0),
           _n(FORMAT_A3_MM[1] - MARGE_MM), GRIS_TEXTE, _n(TRAIT_COTE)),
    ]
    y = MARGE_MM + 6.0
    # ACAL1717 — le titre (corps 5, gras) et le sous-titre se replient aux mots
    # dans la largeur du bandeau, comme les lignes plus bas : « Villa Essaou »
    # coupé par le bord de la feuille. Aucun mot n'est changé.
    if titre:
        for morceau in textwrap.wrap(
                titre, CARACTERES_PAR_LIGNE_TITRE_BANDEAU,
                break_long_words=False) or [titre]:
            morceaux.append(
                '<text x="%s" y="%s" font-size="5" font-weight="bold" '
                'fill="%s">%s</text>' % (_n(x), _n(y), NOIR, escape(morceau)))
            y += 5.5
    if sous_titre:
        for morceau in _lignes_du_bandeau(sous_titre):
            morceaux.append('<text x="%s" y="%s" font-size="3.4" fill="%s">%s'
                            '</text>' % (_n(x), _n(y), GRIS_TEXTE,
                                         escape(morceau)))
            y += 4.2
        y += 1.8

    entrees = _entrees_de_legende(geometrie, contenu)
    if entrees:
        blocs, y = _legende_svg(x, y, entrees)
        morceaux.extend(blocs)
        y += 3.0

    # Un plan de MASSE ne dessine pas les pans : leur orientation n'y a rien
    # à dire.
    orientations = () if contenu == CONTENU_MASSE \
        else _lignes_d_orientation(geometrie)
    if orientations:
        morceaux.append('<text x="%s" y="%s" font-size="3.6" '
                        'font-weight="bold" fill="%s">ORIENTATION DES PANS'
                        '</text>' % (_n(x), _n(y), NOIR))
        y += 5.0
        for ligne in orientations:
            morceaux.append('<text x="%s" y="%s" font-size="3.2" fill="%s">%s'
                            '</text>' % (_n(x), _n(y), NOIR, escape(ligne)))
            y += 4.4
        y += 3.0

    # ACAL1003 — sur les feuilles qui DESSINENT les modules, le pan compté sans
    # positions dit son compte (rien pour un pan posé) ; la marche à suivre
    # n'est imprimée que sur la pièce INTERNE de l'atelier (``interne``).
    if contenu in CONTENUS_AVEC_MODULES:
        for pan in geometrie.get('pans') or ():
            mention = pan.get('consigne_positions' if interne
                              else 'mention_positions')
            if not mention:
                continue
            for morceau in _lignes_du_bandeau(mention):
                morceaux.append(
                    '<text x="%s" y="%s" font-size="3.4" fill="%s">%s</text>'
                    % (_n(x), _n(y), ORANGE, escape(morceau)))
                y += 4.2
            y += 1.8

    # T4-V1-006 — chaque ligne se coupe à la largeur du bandeau (même règle que
    # la légende, R3-21) : « Onduleur … Monophas », « Chaîne 1 : … météo type
    # d » étaient coupés par le bord de la feuille. Aucun mot n'est changé.
    for ligne in lignes:
        for rang, morceau in enumerate(_lignes_du_bandeau(str(ligne))):
            morceaux.append(
                '<text x="%s" y="%s" font-size="3.4" fill="%s">%s</text>'
                % (_n(x + (2.0 if rang else 0.0)), _n(y), NOIR,
                   escape(morceau)))
            y += 4.2
        y += 0.4
    return morceaux


#: T4-V1-006 — place du texte dans le bandeau (mm) : bandeau − 3 de décalage −
#: 3 de marge − 2 de retrait des suites ; corps 3,4 ; largeur moyenne d'un
#: caractère ≈ 0,6 × le corps (DejaVu Sans), comme la légende.
CARACTERES_PAR_LIGNE_BANDEAU = int(
    (LARGEUR_BANDEAU_MM - 3.0 - 3.0 - 2.0) / (0.6 * 3.4))


#: ACAL1717 — idem pour le titre : corps 5 en gras, ≈ 0,68 × le corps par
#: caractère (DejaVu Sans Bold).
CARACTERES_PAR_LIGNE_TITRE_BANDEAU = int(
    (LARGEUR_BANDEAU_MM - 3.0 - 3.0 - 2.0) / (0.68 * 5.0))


def _lignes_du_bandeau(texte):
    """Le texte coupé aux mots pour tenir dans le bandeau (jamais tronqué)."""
    return textwrap.wrap(texte, CARACTERES_PAR_LIGNE_BANDEAU,
                         break_long_words=False) or [texte]


# ── Les sorties : SVG, puis PDF par la plomberie PARTAGÉE ───────────────────

def html_de_planche(svg, style_en_plus='', pages_en_plus=''):
    """Encapsule le SVG dans un HTML A3 paysage — le chemin éprouvé du dépôt.

    Aucune police distante, aucune image externe : le document est autonome,
    donc le rendu ne fait AUCUN accès réseau.

    ACAL260 — un SVG EMPILÉ (toit + surfaces de pose) est découpé en UNE
    page A3 par feuille ; un SVG d'une seule feuille rend le HTML d'avant.
    """
    style = ''
    if DEBUT_FEUILLE in svg:
        svg = _pages_de_feuilles(svg)
        style = ('.feuille{page-break-after:always;}'
                 '.feuille:last-child{page-break-after:auto;}')
    return (
        '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
        '<title>Planche de calepinage</title><style>'
        '@page{size:A3 landscape;margin:0;}'
        'html,body{margin:0;padding:0;background:#fff;}'
        'svg{display:block;width:100%;height:auto;}'
        + style + style_en_plus + '</style></head><body>' + svg
        + pages_en_plus + '</body></html>'
    )


def _pages_de_feuilles(svg):
    """Chaque feuille d'un SVG empilé devient un ``<svg>`` A3 autonome, dans
    sa propre ``div.feuille`` (une page)."""
    import re

    largeur, hauteur = FORMAT_A3_MM
    ouverture = ('<svg xmlns="http://www.w3.org/2000/svg" version="1.1" '
                 'width="%smm" height="%smm" viewBox="0 0 %s %s">'
                 % (_n(largeur), _n(hauteur), _n(largeur), _n(hauteur)))
    motif = re.compile(re.escape(DEBUT_FEUILLE) + r'\n<svg [^>]*>\n(.*?)\n'
                       r'</svg>\n' + re.escape(FIN_FEUILLE), re.DOTALL)
    return ''.join('<div class="feuille">%s\n%s\n</svg></div>'
                   % (ouverture, corps) for corps in motif.findall(svg))


def _assainir(texte):
    """Lettres et chiffres gardés (arabe et accents compris), le reste en ``-``."""
    texte = (texte or '').strip().lower()
    assaini = ''.join(c if c.isalnum() else '-' for c in texte).strip('-')
    while '--' in assaini:
        assaini = assaini.replace('--', '-')
    return assaini


def nom_de_fichier(calepinage, extension, *, quoi=None):
    """``calepinage-<pk>-<titre assaini>.<ext>`` — jamais un nom d'utilisateur brut.

    ACAL234 — UN constructeur de nom pour tout le module : ``quoi`` (les
    exports CSV, ``horaire``/``mensuel``…) remplace le titre —
    ``calepinage-<pk>-<quoi>.<ext>``, le nom d'avant. Le nom peut porter de
    l'arabe ou des accents : l'en-tête qui le transporte est
    ``views/sorties.py::en_tete_de_telechargement`` (RFC 6266).
    """
    assaini = _assainir(quoi if quoi is not None
                        else getattr(calepinage, 'titre', ''))
    base = 'calepinage-%s' % (getattr(calepinage, 'pk', '') or 'sans-numero')
    return '%s%s.%s' % (base, '-' + assaini[:60] if assaini else '', extension)


def rendre_planche_svg(calepinage, *, moment=None, roof_layout=None,
                       **options):
    """SVG de la planche d'un ``Calepinage``. Lève ``PlancheRefusee`` si besoin.

    CAL173 — le pied de planche porte TOUJOURS l'empreinte du layout et la
    version du moteur telles qu'elles sont STOCKÉES : deux rendus de la même
    conception portent la même, une conception modifiée en change.

    ACAL92 — ``document=`` rend un AUTRE document que la conception courante
    (l'instantané figé d'un devis remplacé,
    ``selectors.conception_figee_du_devis``) ; l'appelant fournit alors son
    ``pied``. ``piece_client=True`` — la planche imprimée dans le devis remis
    au client (page A4) : ni empreinte ni version du moteur au pied, ni source
    interne d'une zone (« note de calcul société »), ni échelle d'un tirage
    A3. ACAL248 — ``roof_layout`` : même rôle (l'instantané accepté que
    le chantier a reçu, pour l'as-built) ; ``document`` l'emporte si les deux
    sont donnés.
    """
    from .. import selectors_devis as _sd

    if _sd.conception_rapide(calepinage):  # ACAL1008 — rien d'un dessin rapide ne sort
        raise PlancheRefusee(_sd.MOTIF_CONCEPTION_RAPIDE, champ='etat_conception')
    document = options.pop('document', None)
    if document is None:
        document = roof_layout
    geometrie = geometrie_de_planche(
        document if document is not None
        else getattr(calepinage, 'roof_layout', None),
        # D-ACAL-149 — faux pour un devis envoyé avant la coupure seulement.
        toit_plat_corrige=options.pop('toit_plat_corrige', True))
    piece_client = options.pop('piece_client', False)
    if piece_client:
        geometrie = {**geometrie, 'zones_interdites': [
            {**zone, 'source': ''}
            for zone in geometrie.get('zones_interdites') or ()]}
    return svg_de_planche(
        geometrie,
        titre=options.pop('titre', None) or str(calepinage),
        sous_titre=options.pop('sous_titre', ''),
        bandeau=options.pop('bandeau', ()),
        pied='' if piece_client else (
            options.pop('pied', None)
            or pied_du_calepinage(calepinage, moment=moment)),
        # ACAL1003 — vrai SEULEMENT pour l'atelier (views/sorties.py).
        interne=options.pop('interne', False),
        piece_client=piece_client)


def planche_svg_ou_vide(calepinage, *, roof_layout=None):
    """ACAL215 — le SVG de la planche « en regard », ``''`` sans conception.

    UN survivant pour les deux documents qui l'embarquent (présentation
    compacte, as-built) : ``PlancheRefusee`` est avalée, jamais une planche
    fabriquée ; le document reste imprimable sans elle. ``roof_layout``
    (ACAL248) : la conception à dessiner, si ce n'est pas le document courant.
    """
    try:
        return rendre_planche_svg(calepinage, roof_layout=roof_layout)
    except PlancheRefusee:
        return ''


# ── CAL211 — le PLAN DE POSE de l'équipe terrain ────────────────────────────
#
# L'app terrain a ses PDF (bons d'assemblage, de livraison) mais aucun plan
# d'implantation : l'équipe travaille aujourd'hui SANS la planche. Parité :
# l'info-pack installateur est une pièce DISTINCTE de la proposition client.
#
# Ce que la variante ajoute : les repères de RANGÉE, le SENS DE POSE et la
# LISTE DES CHAÎNES (modules par chaîne, MPPT, onduleur). Ce qu'elle
# n'inventera jamais : la POSITION des onduleurs. Le document de conception ne
# la porte pas, et le résultat du moteur non plus — un onduleur dessiné à un
# emplacement plausible enverrait une équipe percer le mauvais mur. Les
# onduleurs sont donc LISTÉS (référence, nombre, entrées MPPT), pas placés, et
# le bandeau le dit.
#
# AUCUN MONTANT : c'est une pièce de chantier. Le rendu est VÉRIFIÉ avant
# d'être rendu (``verifier_absence_d_argent``), pas seulement écrit avec soin.

class PlanDePoseRefuse(PlancheRefusee):
    """Le plan de pose refuse de sortir — il porterait un montant."""


def _verifier_absence_d_argent(document):
    """Refuse un texte de plan de pose qui porte un mot d'argent.

    La règle est ARMÉE et pas seulement respectée : un montant glissé dans un
    libellé de produit passerait autrement sans bruit jusqu'au chantier — et
    ``Produit.prix_achat`` ne doit paraître dans AUCUN sortie.

    ACAL231 — la garde est CELLE de ``services/garde_montants.py`` (une
    liste, frontières de mot) et ne reçoit que des textes du catalogue ou du
    moteur : ``rendre_plan_pose_svg`` lui passe le bandeau (désignations
    d'onduleur, chaînes), jamais le titre du calepinage ni un libellé de pan
    saisis.
    """
    from .garde_montants import mots_d_argent

    trouves = mots_d_argent(document)
    if trouves:
        # ACAL1711 — le refus NOMME le texte trouvé et la ligne du bandeau qui le porte.
        ligne = next((lu for lu in str(document).splitlines() if mots_d_argent(lu)), '')
        raise PlanDePoseRefuse(
            "Plan de pose refusé : une pièce de chantier ne porte aucun "
            "montant. Trouvé : %s (ligne « %s »)." % (', '.join(trouves), ligne.strip()),
            champ='pose')
    return document


def _motif_de_pan_vide(pan, vers_feuille):
    """ACAL550 - la cause d'un pan sans module, au barycentre du pan."""
    points = pan.get('points') or ()
    if not pan.get('motif_vide') or not points:
        return []
    x, y = vers_feuille((sum(p[0] for p in points) / len(points),
                         sum(p[1] for p in points) / len(points)))
    return ['<text x="%s" y="%s" font-size="3" text-anchor="middle" '
            'fill="%s">%s</text>'
            % (_n(x), _n(y), GRIS_TEXTE, escape(pan['motif_vide']))]


def _reperes_de_pose(pan, vers_feuille):
    """Repère de rangée (« R1 ») et flèche de SENS DE POSE, par rangée.

    La RANGÉE a UNE seule définition, ORIENTÉE par l'azimut du pan
    (``services/rangees.py``, ACAL230) : on l'appelle, on ne la réécrit pas.
    Le SENS est celui dans lequel les modules d'une rangée se suivent : il
    est MESURÉ sur les centres, jamais choisi. Une rangée d'un seul module
    ne porte aucune flèche — il n'y a pas de sens à déduire.
    """
    from .rangees import centres_par_rangee

    if not pan['modules']:
        return []

    morceaux = []
    reperes = pan.get('reperes_modules') or {}
    for numero, centres in centres_par_rangee(pan['modules'],
                                              pan.get('azimut_deg')):
        depart = vers_feuille(centres[0])
        # ACAL269 — l'étiquette de rangée que le DOCUMENT porte (la même sur
        # tous les modules de la rangée), sinon le numéro calculé.
        etiquettes = {(reperes.get(centre) or (None, None))[1]
                      for centre in centres}
        etiquette = (etiquettes.pop() if len(etiquettes) == 1
                     and None not in etiquettes else 'R%d' % numero)
        morceaux.append(
            '<text x="%s" y="%s" font-size="3" font-weight="bold" '
            'text-anchor="end" fill="%s">%s</text>'
            % (_n(depart[0] - 1.5), _n(depart[1] + 1.0), VERT_MODULE,
               escape(etiquette)))
        if len(centres) < 2:
            continue
        arrivee = vers_feuille(centres[-1])
        morceaux.append(
            '<line x1="%s" y1="%s" x2="%s" y2="%s" stroke="%s" '
            'stroke-width="%s" stroke-dasharray="1 0.8" />'
            % (_n(depart[0]), _n(depart[1]), _n(arrivee[0]), _n(arrivee[1]),
               VERT_MODULE, _n(TRAIT_COTE)))
    return morceaux


#: Dite sur le plan de pose quand l'électrique n'est pas chaîné : un bandeau
#: muet se lirait « aucune chaîne à poser ».
MENTION_NON_CHAINE = 'Électrique non chaîné — chaînes non calculées.'


def _lignes_de_chaines(resultat):
    """La LISTE DES CHAÎNES pour le bandeau — recopiée du moteur.

    Rien n'est recomposé : le chaînage et l'affectation sont ceux que le
    moteur publie. Les onduleurs sont LISTÉS, jamais positionnés.
    """
    electrique = ((resultat or {}).get('electrique') or {}) \
        if isinstance(resultat, dict) else {}
    chainage = electrique.get('chainage') or {}
    lignes = []
    if chainage.get('chaines') is not None:
        lignes.append('Chaînes : %s' % chainage['chaines'])
    if chainage.get('modules_par_chaine') is not None:
        lignes.append('Modules par chaîne : %s'
                      % chainage['modules_par_chaine'])
    if chainage.get('reste'):
        lignes.append('Modules hors chaîne : %s' % chainage['reste'])
    for onduleur in electrique.get('onduleurs') or []:
        if not isinstance(onduleur, dict):
            continue
        mentions = [libelle_onduleur_imprime(onduleur.get('reference'))]  # rejeu L11 C9
        if onduleur.get('nombre') is not None:
            mentions.append('×%s' % onduleur['nombre'])
        if onduleur.get('n_mppt') is not None:
            mentions.append('%s MPPT' % onduleur['n_mppt'])
        lignes.append(' '.join(mentions))
    if lignes:
        lignes.append('Emplacement des onduleurs non relevé — à définir sur '
                      'site.')
    return tuple(lignes)


#: Le titre de chaque plan. Le rendu NOMME la vue ; il n'en rédige pas la
#: portée (« conforme », « définitif » engageraient le soumissionnaire).
TITRE_DE_CONTENU = {
    CONTENU_IMPLANTATION: "Plan d'implantation",
    CONTENU_TOITURE: 'Plan de toiture',
    CONTENU_MASSE: 'Plan de masse',
    CONTENU_POSE: 'Plan de pose',
}


#: ACAL889 — la source de la température citée, telle que le serveur la sert
#: (``tensions_chaines`` : ``saisie`` | ``tmy``).
_SOURCE_TEMPERATURE = {'saisie': 'saisie', 'tmy': 'météo type du site'}


def _lignes_de_tensions(calepinage):
    """ACAL889 — « Chaîne 1 : 343 V à vide maxi à froid (−5 °C, saisie) » par
    chaîne, puis la consigne DC de la SOCIÉTÉ mot pour mot (vide : rien).

    Les tensions sont celles SERVIES (``tensions_chaines.chaines_servies``,
    la même lecture que le plan de câblage) : rien n'est recalculé ici.
    """
    from .documents.plan_cablage import _consigne_dc_de_societe
    from .tensions_chaines import chaines_servies

    lignes = []
    for numero, servie in sorted(chaines_servies(calepinage).items()):
        voc, froid = servie.get('voc_froid_v'), servie.get(
            'temperature_froide_c')
        if voc is None or froid is None:
            lignes.append('Chaîne %s : tension non calculée : fiche '
                          'incomplète' % servie.get('chaine_affichee', numero))
            continue
        source = _SOURCE_TEMPERATURE.get(servie.get('temperature_source'))
        lignes.append('Chaîne %s : %s V à vide maxi à froid (%s °C%s)' % (
            servie.get('chaine_affichee', numero), ('%g' % voc).replace('.', ','),
            ('%g' % froid).replace('-', '−').replace('.', ','),
            ', %s' % source if source else ''))
    consigne = _consigne_dc_de_societe(calepinage)
    return tuple(lignes) + ((consigne,) if consigne else ())


def _rendre_plan_pose_svg(calepinage, *, moment=None, **options):
    """CAL211 — le plan de POSE, VÉRIFIÉ sans montant, portant l'empreinte."""
    from .. import selectors

    bandeau = tuple(options.pop('bandeau', ()))
    # ACAL216 — les chaînes sont celles du résultat SERVI (lecteur tolérant :
    # jamais la colonne brute, qui ne porte pas le bloc électrique).
    chaines = _lignes_de_chaines(resultat := selectors.resultat_servi(calepinage))
    bandeau += chaines or (MENTION_NON_CHAINE,)
    if chaines:
        bandeau += _lignes_de_tensions(calepinage)
    bandeau += _ligne_des_pieds(getattr(calepinage, 'roof_layout', None))  # ACAL580
    # ACAL231 - la garde ne porte que sur les textes du catalogue / du moteur
    # (le bandeau), jamais sur le titre ou les libellés de pan SAISIS.
    _verifier_absence_d_argent('\n'.join(bandeau))
    return _rendre_plan_svg(calepinage, contenu=CONTENU_POSE, moment=moment, bandeau=bandeau,
                            affectation=affectation_servie(resultat), **options)


def rendre_plan_pose_pdf(calepinage, *, company=None, **options):
    """Octets PDF du plan de pose, par ``core.pdf.render_pdf`` (ARC11)."""
    from core.pdf import render_pdf

    from .planche_pan import feuilles_de_pans

    svg = _rendre_plan_pose_svg(calepinage, **options)
    # ACAL590 — une feuille A4 par pan, APRÈS les feuilles A3 d'avant.
    style, pages = feuilles_de_pans(calepinage, moment=options.get('moment'))
    return render_pdf(html=html_de_planche(svg, style, pages),
                      company=company or getattr(calepinage, 'company', None))


def _rendre_plan_svg(calepinage, *, contenu=CONTENU_IMPLANTATION, moment=None,
                     **options):
    """CAL194 — le SVG d'un des trois plans, depuis la MÊME géométrie.

    Le plan de masse est REFUSÉ quand aucune parcelle n'a été saisie, en
    nommant la saisie manquante : il ne se dessine JAMAIS avec une limite de
    parcelle devinée.
    """
    geometrie = teinter_geometrie(calepinage, contenu, options.get('affectation'))  # ACAL1726
    if contenu == CONTENU_MASSE and not geometrie.get('parcelle'):
        raise PlancheRefusee(MOTIF_SANS_PARCELLE, champ='parcelle')
    titre = options.pop('titre', None) or '%s — %s' % (
        TITRE_DE_CONTENU.get(contenu, 'Plan'), calepinage)
    return svg_de_planche(
        geometrie, titre=titre,
        sous_titre=options.pop('sous_titre', ''),
        bandeau=options.pop('bandeau', ()),
        pied=options.pop('pied', None)
        or pied_du_calepinage(calepinage, moment=moment),
        contenu=contenu, interne=options.pop('interne', False))


def rendre_plan_pdf(calepinage, *, contenu=CONTENU_IMPLANTATION, company=None,
                    **options):
    """Octets PDF d'un des trois plans, par ``core.pdf.render_pdf`` (ARC11)."""
    from core.pdf import render_pdf

    svg = _rendre_plan_svg(calepinage, contenu=contenu, **options)
    return render_pdf(html=html_de_planche(svg),
                      company=company or getattr(calepinage, 'company', None))


def rendre_planche_pdf(calepinage, *, company=None, **options):
    """Octets PDF de la planche, via ``core.pdf.render_pdf`` (ARC11).

    JAMAIS un import direct de WeasyPrint : ``check_platform.py`` refuserait le
    fichier, et la plomberie PDF n'a pas à être re-codée par pièce. L'import
    est FONCTION-LOCAL — la bibliothèque est lourde et absente de certains
    postes de développement.
    """
    from core.pdf import render_pdf

    svg = rendre_planche_svg(calepinage, **options)
    return render_pdf(html=html_de_planche(svg),
                      company=company or getattr(calepinage, 'company', None))

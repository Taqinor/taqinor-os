"""CAL124 — les chaînes du calepinage, groupées PAN PAR PAN.

LE DÉFAUT CORRIGÉ
-----------------
``apps/ventes/solar_design.py::string_design`` répartit N panneaux sur les
entrées MPPT sans savoir D'OÙ ils viennent. Sur une toiture à plusieurs pans,
cela autorise une chaîne qui mélange deux orientations — une faute que PVsyst
interdit par construction (une orientation par sous-champ) : deux azimuts
n'atteignent pas leur point de puissance maximale au même instant, et la perte
est PERMANENTE et invisible au bordereau.

LA RÈGLE, ÉCRITE NOIR SUR BLANC
--------------------------------
* **deux azimuts ne partagent JAMAIS une CHAÎNE** — c'est une règle de
  physique, elle ne se négocie pas ;
* **deux groupes PEUVENT partager une entrée MPPT** quand la fiche onduleur
  l'autorise (polystring : plusieurs chaînes par entrée, ce que les hybrides
  résidentiels font couramment — clé ``chaines_max_par_mppt`` de la fiche,
  CAL115). Sans autorisation publiée sur la fiche, le partage est signalé
  comme un DÉPASSEMENT et le message NOMME l'onduleur et le pan en trop.

Le verdict dit toujours laquelle des deux s'applique.

AUCUN SECOND ALGORITHME DE DIMENSIONNEMENT
-------------------------------------------
Le découpage lui-même (fenêtre de tension à froid/à chaud, longueur de chaîne,
allocation des entrées MPPT, verdicts de courant) est celui du noyau pur
``core.electrique.chaines.concevoir_chaines`` — déjà un port À L'IDENTIQUE de
``string_design``, mais qui, lui, raisonne PAR PAN (``GroupePan``). Ce service
ne recalcule rien : il TRADUIT le document de conception et les fiches
techniques en ``EntreeElectrique``, puis publie le résultat. Écrire ici une
seconde règle de longueur de chaîne ferait deux vérités pour une même toiture
(c'est exactement ce que CAL170 réconcilie).

ZÉRO CHIFFRE INVENTÉ : une fiche technique muette ne produit pas un verdict
par défaut — elle produit un SILENCE nommé (``manquantes``), et l'appelant
affiche ce qui manque au lieu d'un faux vert.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field, replace
from typing import Optional, Tuple

from core.electrique.chaines import CRITERE_CHAINES_INEGALES, concevoir_chaines
from core.electrique.schema import PALETTE_CHAINES
from core.electrique.schema_electrique import couleur_de_chaine
from core.electrique.types import (
    COEFFICIENTS_TEMPERATURE, EntreeElectrique, GroupePan, SpecModule,
    SpecOnduleur, fr, fr_v, onduleur_et_entree,
)
from .bornes_affectation import controle_numeros, refus_numeros  # Lot 50 — l'UNIQUE borne des numéros
from .libelle_materiel import libelle_marque_nom
from .numeros_chaines import numeros_affichage, numeroter
from .production import cle_de_module, pan_en_clair, panneau_en_clair
from .valeurs import nombre as _nombre

__all__ = [
    'PanPose', 'ModulePan', 'Conception', 'REGLE_UNE_ORIENTATION_PAR_CHAINE',
    'specs_module', 'specs_onduleur', 'entree_electrique', 'concevoir_par_pan',
    'affectation', 'empreinte_entree', 'bloc_electrique', 'bloc_pose',
    # CAL234 — affectation IMPOSÉE (manuelle) et son verdict.
    'SOURCE_AUTO', 'SOURCE_MANUELLE', 'AffectationInvalide',
    'normaliser_affectation_imposee', 'verdict_affectation',
    # CALX53 — coefficients de température non sourcés, NOMMÉS jusqu'au verdict.
    'LIBELLES_COEFFICIENTS',
]

#: La règle de physique, citée telle quelle dans les verdicts publiés.
REGLE_UNE_ORIENTATION_PAR_CHAINE = (
    "une chaîne ne porte qu'une seule orientation : deux azimuts en série "
    "suivraient le plus faible des deux toute la journée (règle PVsyst d'une "
    "orientation par sous-champ)")

#: Les clés de fiche MODULE sans lesquelles aucune fenêtre de tension n'est
#: calculable. Libellés FRANÇAIS : ce sont eux que l'écran affiche.
CHAMPS_MODULE = (
    ('vmp_v', 'tension au point de puissance maximale (Vmp)'),
    ('voc_v', 'tension à vide (Voc)'),
    ('isc_a', 'courant de court-circuit (Isc)'),
    ('imp_a', 'courant au point de puissance maximale (Imp)'),
    ('pmax_wc', 'puissance crête (Pmax)'),
)

#: CALX53 — le LIBELLÉ français de chaque coefficient de température, pour
#: que l'avertissement dise de quoi il parle en plus de nommer la clé de
#: fiche que l'utilisateur doit renseigner.
LIBELLES_COEFFICIENTS = {
    'temp_coeff_voc_pct_c': 'coefficient de la tension à vide (β Voc)',
    'temp_coeff_pmax_pct_c': 'coefficient de la puissance crête (γ Pmax)',
}

#: Idem côté ONDULEUR (CAL115 — bloc ``onduleur`` de ``specs_for_produit``).
CHAMPS_ONDULEUR = (
    ('n_mppt', "nombre d'entrées MPPT"),
    ('mppt_v_min', 'bas de plage MPPT'),
    ('mppt_v_max', 'haut de plage MPPT'),
    ('v_max_abs', 'tension DC maximale absolue'),
    ('i_max_mppt_a', "courant d'entrée admissible par MPPT"),
    ('ac_kw', 'puissance AC'),
)


@dataclass(frozen=True)
class PanPose:
    """Un pan du document de conception, avec les modules RÉELLEMENT posés.

    ``source_orientation`` dit d'où viennent l'azimut et l'inclinaison
    (``'geometrie'`` = plan de pose calculé, ``'saisie'`` = champs du pan,
    ``None`` = inconnue). Un pan sans orientation connue n'est JAMAIS fusionné
    avec un autre : à défaut de savoir qu'ils sont orientés pareil, on les
    traite comme différents (le coût est une chaîne de plus, jamais une perte
    permanente).
    """

    label: str
    modules: int
    azimut_deg: Optional[float] = None
    inclinaison_deg: Optional[float] = None
    source_orientation: Optional[str] = None
    #: ACAL264 — le MODULE posé sur CE pan (``geometry.moduleId`` →
    #: ``modules[]``, ou le ``moduleWc`` d'une surface de pose) ; ``None`` =
    #: pan sans module désigné, qui prend le module par défaut
    #: (``module_produit``). Ajouté EN FIN : aucune construction positionnelle
    #: existante ne bouge.
    module: Optional['ModulePan'] = None
    #: ACAL139 — pan posé en EST-OUEST (``geometry.family == 'eastwest'``),
    #: et la face de chaque module dans l'ordre du document ('E' / 'W' ;
    #: vide quand le document ne les déclare pas — répartition supposée).
    #: Ajoutés EN FIN : aucune construction positionnelle ne bouge.
    est_ouest: bool = False
    faces: Tuple[str, ...] = ()
    #: ACAL139 — l'orientation des TABLES d'une pose est-ouest
    #: (``geometry.azimuthDeg`` / ``tiltDeg``) : celle de la face E.
    azimut_tables_deg: Optional[float] = None
    inclinaison_tables_deg: Optional[float] = None
    #: ACAL265 — la clé STABLE du pan (``production.cle_de_pan`` : ``zone.id``,
    #: ``PAN-<rang>`` sans id) et les numéros STABLES de ses modules
    #: (``panels[].n``, vide pour un document jamais numéroté). Le libellé
    #: (``label``) n'est plus qu'un affichage. Ajoutés EN FIN.
    cle: Optional[str] = None
    numeros: Tuple[int, ...] = ()
    #: ACAL642 — les centres ``(cx, cy)`` des modules (mètres, repère du pan),
    #: dans l'ordre du document (vide quand le document ne les porte pas),
    #: et le motif d'affectation SAISI pour ce pan (``None`` = ``rangee``).
    centres: Tuple[Tuple[float, float], ...] = ()
    motif_affectation: Optional[str] = None

    @property
    def cle_stable(self):
        """La clé stable, le libellé seulement pour un pan construit à la
        main sans clé (tests, appelants internes)."""
        return self.cle or self.label

    def cle_module(self, rang):
        """``'<clé du pan>#<n>'`` du ``rang``-ième module (1…N)."""
        return cle_de_module(self.cle_stable, rang, self.numeros)


@dataclass(frozen=True)
class ModulePan:
    """ACAL264 — le module d'un pan : son renvoi au document et sa puissance.

    ``pmax_wc`` est la puissance crête LUE sur la fiche du stock quand le
    produit est résolu (``concevoir_par_pan(fiches_modules=…)``), à défaut
    celle que le document recopie (``modules[].pmaxWc`` / ``moduleWc``).
    """

    module_id: Optional[str] = None
    produit_id: object = None
    pmax_wc: Optional[float] = None
    designation: str = ''


#: ACAL162 — le motif publié quand le champ est 100 % micro-onduleurs : il
#: n'y a AUCUN onduleur de chaîne, donc aucun verdict de chaîne à prononcer.
MOTIF_MICRO_SEUL = "aucun onduleur de chaîne : régime micro-onduleurs"


@dataclass(frozen=True)
class Conception:
    """Le chaînage d'un calepinage — ou le SILENCE nommé qui en tient lieu."""

    pans: Tuple[PanPose, ...] = ()
    resultat: object = None
    bloquants: Tuple[str, ...] = ()
    alertes: Tuple[str, ...] = ()
    #: Libellés français des données de fiche qui manquent (CAL128 : fiche
    #: incomplète ⇒ aucun verdict, jamais un faux vert).
    manquantes: Tuple[str, ...] = ()
    #: Le verdict de partage d'entrée MPPT : quelle règle s'applique ici.
    regle_mppt: str = ''
    partage_mppt: bool = False
    #: CALX53 — les coefficients de température qui ont pris le DÉFAUT du
    #: noyau (noms de champ de la fiche). Vides quand la fiche les publie.
    coefficients_non_sources: Tuple[str, ...] = ()
    temperatures: object = None
    entree: object = None
    #: ACAL162 — vrai quand le champ est câblé en micro-onduleurs SEULS
    #: (aucun onduleur de chaîne désigné) : ``resultat`` vaut ``None`` (rien
    #: n'est chaîné) mais ``entree`` existe (module, pans, phases) pour les
    #: branches AC — l'UNIQUE indicateur de ce régime.
    micro_seul: bool = False
    _drapeaux: Tuple[str, ...] = field(default=(), repr=False)
    #: ACAL650 — les clés stables des pans FUSIONNÉS en un groupe électrique
    #: (un tuple par groupe de 2 pans ou plus) ; vide = aucun regroupement.
    fusions: Tuple[Tuple[str, ...], ...] = ()
    #: ACAL633 — le nombre d'onduleurs ACCEPTÉ dans l'entrée (``None`` = non
    #: saisi : le plafond de dossier fait foi, comme avant).
    nombre_onduleurs: Optional[int] = None
    #: La fenêtre de tension (``core.electrique.chaines.FenetreChaine``) de
    #: chaque pan d'un champ à PLUSIEURS modèles de module, ``((pan,
    #: fenêtre), …)`` ; vide = un seul modèle, ``resultat.fenetre`` vaut pour
    #: tous les pans. Lue par ``verdict_affectation`` ; hors de toute empreinte.
    fenetres_par_pan: Tuple[Tuple[str, object], ...] = ()
    #: ACAL885 — la fiche (``SpecModule``) de CHAQUE pan de ce même champ ;
    #: vide = ``entree.module`` vaut pour tous. Lue par l'export « Vérification ».
    modules_par_pan: Tuple[Tuple[str, object], ...] = ()

    @property
    def fiche_incomplete(self):
        """Vrai quand une fiche muette empêche tout verdict (CAL128)."""
        return bool(self.manquantes)

    @property
    def chaines(self):
        return getattr(self.resultat, 'chaines', ()) or ()

    @property
    def repartitions(self):
        return getattr(self.resultat, 'repartitions', ()) or ()


# ─────────────────────────────────────────────────────── lecture du document
def _entier(valeur):
    nombre = _nombre(valeur)
    if nombre is None or nombre < 0:
        return None
    return int(nombre)


#: ACAL61 — la provenance de l'orientation d'un pan de toit, lue sur
#: ``ventes.orientation_du_pan`` (``pose`` = géométrie des modules posés,
#: ``toit`` = champs saisis du pan) et republiée sous le vocabulaire
#: historique de ``PanPose.source_orientation``.
SOURCES_ORIENTATION = {'pose': 'geometrie', 'toit': 'saisie'}


def _source_orientation(pan, zones_par_cle):
    """``'geometrie'`` | ``'saisie'`` | ``None`` — d'où vient l'orientation."""
    if pan.get('azimut_deg') is None and pan.get('inclinaison_deg') is None:
        return None
    if pan.get('kind') != 'toit':
        # Une surface de pose (champ au sol, ombrière) porte l'inclinaison et
        # l'azimut de ses rangées : c'est une géométrie de pose.
        return 'geometrie'
    from apps.ventes.services import orientation_du_pan

    zone = zones_par_cle.get(pan.get('cle'))
    if zone is None:
        return None
    return SOURCES_ORIENTATION.get(
        orientation_du_pan(zone).get('source_orientation'))


def _pans_poses(layout):
    """Les pans du document qui portent au moins un module POSÉ.

    ACAL61 — adaptateur MINCE de ``apps.ventes.services.pans_du_document``
    (LA primitive, D-ACAL-5) : pans de toit ET surfaces de pose (champ au
    sol, ombrière — un pan à part entière, ``engine.modules``), même
    préséance de compte (``geometry.panels`` > ``geometry.count`` >
    ``result.count`` ; ``neededPanels`` n'est JAMAIS un compte posé : un pan
    non pavé vaut 0 et n'est pas chaîné), même orientation
    (``orientation_du_pan``, azimut de face d'une surface = ``rowAzimuthDeg``
    tel que saisi, 180 = sud — ACAL921).

    Un pan par entrée du document : deux pans ne sont JAMAIS fusionnés,
    même orientés pareil — le chaînage respecte le découpage dessiné.
    """
    from apps.ventes.services import pans_du_document

    from .production import cles_des_modules, cles_des_pans

    if not isinstance(layout, dict):
        return ()
    zones = (layout.get('zones') or layout.get('areas')
             or layout.get('pans') or [])
    zones_par_cle = {}
    for index, zone in enumerate(zones if isinstance(zones, list) else []):
        if isinstance(zone, dict):
            zones_par_cle[str(zone.get('id') or 'zone-%d' % (index + 1))] = (
                zone)
    numeros_par_pan = cles_des_modules(layout)
    pans = []
    # ACAL265 — la clé STABLE de chaque pan, alignée sur la primitive.
    for pan, cle in zip(pans_du_document(layout), cles_des_pans(layout)):
        modules = int(pan.get('modules') or 0)
        if modules <= 0:
            continue
        est_ouest, faces, tables = _faces_du_pan(pan, zones_par_cle, modules)
        numeros = numeros_par_pan.get(cle, ())
        pans.append(PanPose(
            label=str(pan.get('libelle')), modules=modules,
            azimut_deg=_nombre(pan.get('azimut_deg')),
            inclinaison_deg=_nombre(pan.get('inclinaison_deg')),
            source_orientation=_source_orientation(pan, zones_par_cle),
            module=_module_du_pan(pan), est_ouest=est_ouest, faces=faces,
            azimut_tables_deg=tables[0], inclinaison_tables_deg=tables[1],
            cle=cle,
            numeros=numeros if len(numeros) == modules else (),
            centres=_centres_du_pan(zones_par_cle.get(pan.get('cle')),
                                    modules)))
    return tuple(pans)


def _centres_du_pan(zone, modules):
    """ACAL642 — ``((cx, cy), …)`` de ``geometry.panels``, ou ``()``.

    Rendu seulement quand CHAQUE module posé porte ses deux centres : un
    centre manquant ferait ordonner une partie des modules au hasard.
    """
    geometrie = (zone or {}).get('geometry')
    panneaux = (geometrie or {}).get('panels') if isinstance(
        geometrie, dict) else None
    if not isinstance(panneaux, list) or len(panneaux) != modules:
        return ()
    centres = []
    for panneau in panneaux:
        cx = _nombre((panneau or {}).get('cx')) if isinstance(
            panneau, dict) else None
        cy = _nombre((panneau or {}).get('cy')) if isinstance(
            panneau, dict) else None
        if cx is None or cy is None:
            return ()
        centres.append((cx, cy))
    return tuple(centres)


def _faces_du_pan(pan, zones_par_cle, modules):
    """ACAL139 — ``(est_ouest, faces, (azimut, inclinaison) des tables)``
    d'un pan de toit du document.

    ``faces`` n'est rempli que si CHAQUE module posé déclare sa face (sinon
    vide : la répartition ½ / ½ de ``jambes_du_pan`` s'applique, annoncée).
    """
    from .pvgis_serie import FAMILLE_EST_OUEST

    if pan.get('kind') != 'toit':
        return False, (), (None, None)
    zone = zones_par_cle.get(pan.get('cle')) or {}
    geometrie = zone.get('geometry')
    geometrie = geometrie if isinstance(geometrie, dict) else {}
    if geometrie.get('family') != FAMILLE_EST_OUEST:
        return False, (), (None, None)
    tables = (_nombre(geometrie.get('azimuthDeg')),
              _nombre(geometrie.get('tiltDeg')))
    panneaux = geometrie.get('panels')
    faces = tuple((p or {}).get('face') if isinstance(p, dict) else None
                  for p in (panneaux if isinstance(panneaux, list) else ()))
    if len(faces) != modules or any(f not in ('E', 'W') for f in faces):
        return True, (), tables
    return True, faces, tables


def _jambes_electriques(pan):
    """ACAL139 — ``[(face, nb_modules, azimut_deg, inclinaison_deg)]``
    d'un pan posé.

    Un pan est-ouest forme DEUX groupes électriques (face E, face O : deux
    orientations n'atteignent pas leur MPP au même instant) ; les parts
    viennent de ``pvgis_serie.jambes_du_pan`` — LA lecture des faces, la même
    que la simulation. Tout autre pan : un groupe.
    """
    from .pvgis_serie import FAMILLE_EST_OUEST, jambes_du_pan

    if not pan.est_ouest:
        return [(None, pan.modules, pan.azimut_deg, pan.inclinaison_deg)]
    jambes = jambes_du_pan({
        'azimut_deg': pan.azimut_deg, 'inclinaison_deg': pan.inclinaison_deg,
        'modules': pan.modules,
        'geometry': {'family': FAMILLE_EST_OUEST,
                     'azimuthDeg': pan.azimut_tables_deg,
                     'tiltDeg': pan.inclinaison_tables_deg,
                     'panels': [{'face': face} for face in pan.faces]}})
    return [(jambe['face'], jambe['modules'], jambe['azimut_face_deg'],
             jambe['inclinaison_deg']) for jambe in jambes]


def _groupes_du_pan(pan):
    """Les ``GroupePan`` du noyau pour UN pan (deux pour un est-ouest).

    Les deux jambes gardent le LIBELLÉ du pan : chaque chaîne reste
    rattachée à son pan (affectation, polystring, cheminement, rapport) ;
    seul le noyau voit deux groupes d'orientation, donc deux blocs MPPT.
    """
    return tuple(
        GroupePan(label=pan.label, nb_modules=nombre,
                  azimut_deg=azimut if azimut is not None else 0.0,
                  inclinaison_deg=inclinaison
                  if inclinaison is not None else 0.0)
        for _face, nombre, azimut, inclinaison in _jambes_electriques(pan)
        if nombre > 0)


def _module_du_pan(pan):
    """ACAL264 — le ``ModulePan`` d'une entrée de ``pans_du_document``."""
    module_id = pan.get('module_id')
    produit_id = pan.get('produit_id')
    pmax = _nombre(pan.get('module_wc'))
    if module_id is None and produit_id is None and pmax is None:
        return None
    return ModulePan(module_id=module_id, produit_id=produit_id,
                     pmax_wc=pmax)


def _meme_orientation(a, b, tolerance_deg):
    """ACAL650 — deux pans d'orientation CONNUE et égale à la tolérance
    saisie près (azimut circulaire, inclinaison) ; est-ouest exclu."""
    valeurs = (a.azimut_deg, b.azimut_deg, a.inclinaison_deg,
               b.inclinaison_deg)
    if tolerance_deg is None or a.est_ouest or b.est_ouest \
            or a.module != b.module \
            or not (a.source_orientation and b.source_orientation) \
            or any(v is None for v in valeurs):
        return False
    ecart_azimut = abs((a.azimut_deg - b.azimut_deg + 180.0) % 360.0 - 180.0)
    return (ecart_azimut <= tolerance_deg + 1e-9
            and abs(a.inclinaison_deg - b.inclinaison_deg)
            <= tolerance_deg + 1e-9)


def tolerance_orientation_societe(parametres):
    """ACAL650 — la tolérance SAISIE avec sa source (réglage société
    ``tolerance_orientation_pans_deg``), ou ``None`` : jamais supposée."""
    from .parametres_cles import SECTION_ELECTRIQUE_SOCIETE

    saisie = ((parametres or {}).get(SECTION_ELECTRIQUE_SOCIETE) or {}).get(
        'tolerance_orientation_pans_deg')
    if not isinstance(saisie, dict) or not saisie.get('source'):
        return None
    valeur = _nombre(saisie.get('valeur'))
    return valeur if valeur is not None and valeur >= 0 else None


def _fusions_de_pans(pans, tolerance_deg=None):
    """ACAL650 — les pans regroupés par orientation, dans l'ordre du document
    (sans tolérance saisie : un groupe par pan, comportement d'aujourd'hui)."""
    groupes = []
    for pan in pans:
        tete = next((g for g in groupes
                     if _meme_orientation(g[0], pan, tolerance_deg)), None)
        if tete is None:
            groupes.append([pan])
        else:
            tete.append(pan)
    return groupes


def _groupes_electriques(layout, tolerance_deg=None):
    """Les ``GroupePan`` du noyau — UN groupe par pan ; DEUX pour un pan
    est-ouest, un par face (ACAL139) ; ACAL650 : des pans de même orientation
    à la tolérance SAISIE près forment un groupe, libellé du PREMIER pan."""
    groupes = []
    for fusion in _fusions_de_pans(_pans_poses(layout), tolerance_deg):
        tete = fusion[0]
        if len(fusion) == 1:
            groupes.extend(_groupes_du_pan(tete))
            continue
        groupes.append(GroupePan(
            label=tete.label, nb_modules=sum(p.modules for p in fusion),
            azimut_deg=tete.azimut_deg, inclinaison_deg=tete.inclinaison_deg))
    return tuple(groupes)


# ──────────────────────────────────────────────────────── fiches techniques
def _manquantes(specs, champs):
    specs = specs if isinstance(specs, dict) else {}
    return tuple(libelle for cle, libelle in champs
                 if _nombre(specs.get(cle)) is None)


def specs_module(specs, designation=''):
    """``(SpecModule | None, manquantes)`` depuis un bloc ``module`` du stock.

    Les blocs viennent de ``apps.stock.selectors.specs_for_produit`` (lecture
    cross-app par SÉLECTEUR — jamais un import des modèles de stock). Les
    coefficients de température gardent les défauts documentés du noyau quand
    la fiche ne les publie pas : ce sont des valeurs du NOYAU, pas un troisième
    jeu de constantes inventé ici.

    CALX53 — et l'ORIGINE de chacun voyage avec la fiche
    (``SpecModule.coefficients_sources``) : un coefficient tombé sur le défaut
    n'est SOURCÉ par rien, et il sera NOMMÉ jusque dans le verdict au lieu de
    passer pour une donnée constructeur. Ils ne deviennent pas obligatoires
    pour autant : les rendre bloquants ferait disparaître tout verdict de
    chaînage sur une fiche par ailleurs complète.
    """
    manquantes = _manquantes(specs, CHAMPS_MODULE)
    if manquantes:
        return (None, manquantes)
    specs = dict(specs)
    optionnels = {}
    sources = []
    for cle in COEFFICIENTS_TEMPERATURE:
        valeur = _nombre(specs.get(cle))
        if valeur is not None:
            optionnels[cle] = valeur
            sources.append(cle)
    return (SpecModule(
        vmp_v=float(specs['vmp_v']), voc_v=float(specs['voc_v']),
        isc_a=float(specs['isc_a']), imp_a=float(specs['imp_a']),
        pmax_wc=float(specs['pmax_wc']), designation=designation or '',
        coefficients_sources=tuple(sources), **optionnels), ())


def _specs_onduleur(specs, designation='', famille=()):
    """``(SpecOnduleur | None, manquantes)`` depuis un bloc ``onduleur``.

    CALX213 (crochet posé par la phase 2 du lot 4) — ``s_max_kva`` et
    ``dc_max_kwc`` sont publiés par ``apps.stock.selectors.specs_for_produit``
    (champs de fiche CALX60) et recopiés ICI : sans cette recopie, les deux
    bornes n'atteignaient JAMAIS ``SpecOnduleur``, donc ni le verdict
    d'onduleur (``core/electrique/onduleurs.py``) ni la puissance apparente du
    raccordement (``services/raccordement.py``) ne pouvaient les lire. Elles
    restent OPTIONNELLES : une fiche muette ne déclenche aucun contrôle.

    D-HYB-1 (fondateur 24/11/2026) — ``famille`` = ``(role, famille_par_nom)`` du
    produit (``ratio_devis.famille_de_l_onduleur``) et le port batterie publié disent
    si l'appareil est hybride AVANT son nom (``onduleur_est_hybride``).
    """
    manquantes = _manquantes(specs, CHAMPS_ONDULEUR)
    if manquantes:
        return (None, manquantes)
    specs = dict(specs)
    optionnels = {}
    for cle in ('rendement_euro_pct', 'v_demarrage_v', 'isc_max_mppt_a',
                's_max_kva', 'dc_max_kwc', 'bat_max_charge_kw', 'bat_max_decharge_kw'):
        valeur = _nombre(specs.get(cle))
        if valeur is not None:
            optionnels[cle] = valeur
    # ACAL661 — le drapeau de la fiche (ACAL659), seulement s'il est publié.
    if isinstance(specs.get('mppt_independants'), bool):
        optionnels['mppt_independants'] = specs['mppt_independants']
    phases = _entier(specs.get('phases'))
    return (SpecOnduleur(
        n_mppt=int(specs['n_mppt']), mppt_v_min=float(specs['mppt_v_min']),
        mppt_v_max=float(specs['mppt_v_max']),
        v_max_abs=float(specs['v_max_abs']),
        i_max_mppt_a=float(specs['i_max_mppt_a']),
        ac_kw=float(specs['ac_kw']), phases=phases or 1,
        designation=designation or '', role=str((tuple(famille) + ('', ''))[0] or ''),
        famille_par_nom=str((tuple(famille) + ('', ''))[1] or ''), **optionnels), ())


def specs_onduleur(specs, designation='', famille=()):
    """ADEV87 — ``(SpecOnduleur | None, manquantes)`` depuis un bloc
    ``onduleur`` de ``apps.stock.selectors.specs_for_produit`` : l'enveloppe
    PUBLIQUE de :func:`_specs_onduleur` (même règle, aucune copie) pour les
    lecteurs hors calepinage (moteur C&I de ``apps.ventes``)."""
    return _specs_onduleur(specs, designation, famille)


def _chaines_max_par_mppt(specs):
    """Le nombre de chaînes admis par entrée MPPT, ou ``None`` si non publié.

    CAL115 — la fiche onduleur publie ``chaines_max_par_mppt`` (et, à défaut,
    ``entrees_par_mppt``). Absent = NON PUBLIÉ : on ne suppose pas qu'une
    entrée accepte deux chaînes, et on ne suppose pas non plus qu'elle n'en
    accepte qu'une — on le DIT (cf. ``concevoir_par_pan``).
    """
    specs = specs if isinstance(specs, dict) else {}
    for cle in ('chaines_max_par_mppt', 'entrees_par_mppt'):
        valeur = _entier(specs.get(cle))
        if valeur:
            return valeur
    return None


# ───────────────────────────────────────────────────────── la batterie
def batterie_du_calepinage(calepinage, donnees, materiel=None, company=None, ligne=None):
    """ACAL166/ACAL168 — LA résolution de la batterie d'un calepinage.

    UNE fonction pour deux lecteurs : la simulation (``simulation._declaration_
    batterie``) et le dessin du schéma (``entree_electrique``) lisent la MÊME
    déclaration (``batterie_du_dossier.batterie_resolue`` décide et passe ``ligne``, celle du devis).

    La déclaration est celle de l'ENTRÉE électrique enregistrée
    (``donnees['batterie']``). Le PRODUIT et les PACKS prennent, à défaut de
    saisie, ``ligne``, celle du devis lié (``{produit, quantite}``) ;
    leur provenance voyage (``explicite`` | ``devis`` | ``defaut``). Les
    grandeurs viennent de la FICHE du produit : rien n'est supposé.

    Returns:
        ``None`` quand aucun produit batterie n'est résolu (ni saisi, ni sur le
        devis) ; sinon ``{produit, produit_onduleur, packs, provenance, saisie,
        specs, designation, declaree}`` — ``declaree`` : vrai quand l'entrée
        porte une déclaration de batterie (et pas seulement une ligne de devis).
    """
    from .batterie import specs_batterie
    from .produits_de_page import get_produit_scoped

    company = company or getattr(calepinage, 'company', None)
    if company is None:
        return None
    saisie = (donnees or {}).get('batterie') if isinstance(
        donnees, dict) else None
    saisie = dict(saisie) if isinstance(saisie, dict) else {}

    produit_devis = None
    packs_devis = None
    if isinstance(ligne, dict) and ligne.get('produit'):
        produit_devis = ligne['produit']
        quantite = _nombre(ligne.get('quantite'))
        if quantite is not None and quantite >= 1:
            packs_devis = int(round(quantite))
    identifiant = saisie.get('produit')
    if identifiant in (None, ''):
        identifiant = produit_devis
    if identifiant in (None, ''):
        return None
    produit = get_produit_scoped(company, identifiant)
    if produit is None:
        return None
    produit_onduleur = None
    onduleur_id = ((materiel or {}).get('produits') or {}).get('onduleur')
    if onduleur_id not in (None, ''):
        produit_onduleur = get_produit_scoped(company, onduleur_id)

    provenance = {
        'produit': ('explicite' if saisie.get('produit') not in (None, '')
                    else 'devis'),
        'packs': ('explicite' if saisie.get('packs') not in (None, '')
                  else ('devis' if packs_devis else 'defaut')),
    }
    packs = int(_nombre(saisie.get('packs')) or packs_devis or 1) or 1
    return {
        'produit': produit, 'produit_onduleur': produit_onduleur,
        'packs': packs, 'provenance': provenance, 'saisie': saisie,
        'specs': specs_batterie(produit, produit_onduleur=produit_onduleur,
                                nb_packs=packs),
        'designation': libelle_marque_nom(produit),
        'declaree': bool(saisie),
    }


# ─────────────────────────────────────────────────────────── la conception
def entree_electrique(layout, module, onduleur, temperatures, *,
                      dc_m=0.0, ac_m=0.0, phases=None, longueur_forcee=None,
                      zone_keraunique=False, inclure_prise_terre=False,
                      plafond_kwc_par_onduleur=None, regime=None,
                      batterie=False, batterie_designation='',
                      batterie_kwh=None, batterie_v_nominal=None, batterie_unites=0, batterie_lignes=(),
                      tolerance_orientation_deg=None, tensions_organes_dc=()):
    """L'``EntreeElectrique`` du noyau, construite depuis le CALEPINAGE.

    Les températures viennent de CAL123 (``services.electrique``) : elles sont
    passées EXPLICITEMENT au noyau, jamais laissées au défaut — c'est tout
    l'objet de CAL123.

    CALX214 — leur PROVENANCE fait le voyage avec elles (``source`` et
    ``mention`` du ``TemperaturesSite``) : sans elle, le noyau pouvait écrire
    « à −5 °C » dans une phrase sans que rien ne dise d'où venait ce −5.
    """
    return EntreeElectrique(
        module=module, onduleur=onduleur,
        groupes=_groupes_electriques(layout, tolerance_orientation_deg),
        dc_m=float(dc_m or 0.0), ac_m=float(ac_m or 0.0),
        phases=int(phases or getattr(onduleur, 'phases', 1) or 1),
        temp_froid_c=temperatures.froid_c, temp_chaud_c=temperatures.chaud_c,
        temp_source=getattr(temperatures, 'source', None),
        temp_mention=getattr(temperatures, 'mention', '') or '',
        longueur_chaine_forcee=longueur_forcee,
        zone_keraunique=bool(zone_keraunique),
        inclure_prise_terre=bool(inclure_prise_terre),
        plafond_kwc_par_onduleur=plafond_kwc_par_onduleur,
        # ACAL152 — le régime SAISI, ou ``None`` (« non précisé ») : jamais
        # le « TT » par défaut du noyau.
        regime=regime or None,
        # ACAL168 — le parc de stockage DÉCLARÉ : le schéma dessine le bloc
        # « Batterie » et nomme son matériel. Seul le booléen pilote les règles.
        batterie=bool(batterie),
        batterie_designation=str(batterie_designation or ''),
        batterie_kwh=float(batterie_kwh or 0.0),
        batterie_v_nominal=float(batterie_v_nominal or 0.0), batterie_unites=int(batterie_unites or 0),
        batterie_lignes=tuple(batterie_lignes),
        # Le calepinage câble des chaînes INÉGALES d'une entrée MPPT à l'autre
        # quand la partition égale ne tient pas (Isc d'entrée dépassé,
        # modules hors chaîne) ; une conception valide reste celle d'avant.
        chaines_inegales_entre_entrees=True,
        tensions_organes_dc=tuple(tensions_organes_dc or ()),
    )


def _verdict_mppt(pans, onduleur, specs_onduleur_brut):
    """``(regle, partage, messages)`` — QUI a le droit de partager une entrée.

    Trois cas, et le verdict les nomme :

    * autant (ou moins) de pans que d'entrées MPPT → aucun partage, rien à
      arbitrer ;
    * plus de pans que d'entrées ET la fiche publie le polystring → le partage
      est AUTORISÉ, on le dit en citant la fiche ;
    * plus de pans que d'entrées SANS autorisation publiée → DÉPASSEMENT : le
      message nomme l'onduleur et le(s) pan(s) en trop.
    """
    n_mppt = max(1, int(getattr(onduleur, 'n_mppt', 1) or 1))
    nom = getattr(onduleur, 'designation', '') or "l'onduleur retenu"
    if getattr(onduleur, 'mppt_independants', None) is False and n_mppt > 1:
        # ACAL661 — une seule entrée LOGIQUE : la fiche le dit, on le nomme.
        return ("les %d entrées de %s ne sont pas indépendantes selon sa "
                "fiche : une seule orientation par suiveur (%d pan(s) sur une "
                "entrée logique)" % (n_mppt, nom, len(pans)), False, ())
    if len(pans) <= n_mppt:
        return ("un pan par entrée MPPT (%d pan(s) pour %d entrée(s)) ; %s"
                % (len(pans), n_mppt, REGLE_UNE_ORIENTATION_PAR_CHAINE),
                False, ())
    en_trop = tuple(pan.label for pan in pans[n_mppt:])
    maxi = _chaines_max_par_mppt(specs_onduleur_brut)
    if maxi and maxi > 1:
        return (
            "partage d'entrée MPPT autorisé par la fiche de %s (%d chaîne(s) "
            "par entrée) : %d pan(s) pour %d entrée(s) — %s"
            % (nom, maxi, len(pans), n_mppt,
               REGLE_UNE_ORIENTATION_PAR_CHAINE),
            True, ())
    return (
        "partage d'entrée MPPT non autorisé : la fiche de %s ne publie aucune "
        "capacité polystring (%s) — %s"
        % (nom,
           'nombre de chaînes par entrée non publié' if maxi is None
           else 'une seule chaîne par entrée',
           REGLE_UNE_ORIENTATION_PAR_CHAINE),
        False,
        ("%s n'a que %d entrée(s) MPPT pour %d pan(s) : le(s) pan(s) « %s » "
         "n'a/ont pas d'entrée dédiée — prévoir un onduleur à plus d'entrées, "
         "des optimiseurs, ou une fiche publiant la capacité polystring"
         % (nom, n_mppt, len(pans), ', '.join(en_trop)),))


def _avertissement_coefficients_non_sources(module):
    """CALX53 — le message qui NOMME les coefficients tombés sur le défaut.

    ``''`` quand la fiche publie les deux. Rien n'est remplacé ni omis : les
    bornes de tension de chaîne restent calculées avec le défaut documenté du
    noyau — mais elles sont MARQUÉES, parce qu'un défaut qui se tait finit par
    passer pour une donnée constructeur. C'était le seul endroit du module où
    un littéral se glissait dans un calcul sans que personne ne le sache.
    """
    non_sources = tuple(getattr(module, 'coefficients_non_sources', ()) or ())
    if not non_sources:
        return ''
    nom_module = getattr(module, 'designation', '') or 'ce module'
    details = ', '.join(
        '« %s » — %s : %s %%/°C'
        % (nom, LIBELLES_COEFFICIENTS.get(nom, nom),
           fr(getattr(module, nom, 0.0), 3))
        for nom in non_sources)
    return (
        "Coefficients de température non sourcés sur la fiche de %s (%s). Ces "
        "valeurs sont les défauts du noyau, pas des données constructeur : "
        "les bornes de tension de chaîne restent calculées, mais elles sont "
        "marquées tant que la fiche produit ne publie pas ces coefficients."
        % (nom_module, details))


def _pans_avec_leur_fiche(pans, fiches_modules, module_specs,
                          module_designation):
    """ACAL264 — ``(pans, fiches_par_pan)`` : chaque pan porte SON module.

    ``fiches_modules`` = ``{produit_id: {'specs', 'designation'}}``, résolu
    par l'appelant via le sélecteur du stock (borné société). La puissance
    crête de la FICHE prime sur la copie du document. ``fiches_par_pan`` ne
    retient que les pans dont la fiche DIFFÈRE du module par défaut : vide,
    la conception est celle d'un champ mono-module (chemin inchangé).
    """
    fiches_modules = fiches_modules or {}
    rendus, fiches_par_pan = [], {}
    for pan in pans:
        produit = getattr(pan.module, 'produit_id', None)
        fiche = (fiches_modules.get(produit) or fiches_modules.get(
            str(produit))) if produit is not None else None
        if not isinstance(fiche, dict):
            rendus.append(pan)
            continue
        specs = fiche.get('specs') or {}
        designation = str(fiche.get('designation') or '')
        pmax = _nombre(specs.get('pmax_wc'))
        rendus.append(replace(pan, module=replace(
            pan.module, pmax_wc=pmax if pmax is not None
            else pan.module.pmax_wc, designation=designation)))
        if dict(specs) != dict(module_specs or {}):
            fiches_par_pan[pan.label] = (specs, designation
                                         or module_designation)
    return tuple(rendus), fiches_par_pan


def _parts_mppt(n_mppt, nombre_groupes):
    """Les entrées MPPT de chaque modèle de module — jamais une partagée.

    Deux modèles de module ne partagent JAMAIS une entrée MPPT (leurs
    tensions diffèrent). ``n_mppt`` est réparti au plus juste ; s'il y a plus
    de modèles que d'entrées, chacun en reçoit une et le DÉPASSEMENT est
    rendu (le message est publié par l'appelant).
    """
    n_mppt = max(1, int(n_mppt or 1))
    if nombre_groupes <= n_mppt:
        base, reste = divmod(n_mppt, nombre_groupes)
        return [base + (1 if rang < reste else 0)
                for rang in range(nombre_groupes)], False
    return [1] * nombre_groupes, True


def _concevoir_par_module(pans, fiches_par_pan, module, onduleur,
                          temperatures, options):
    """ACAL264 — un champ à PLUSIEURS modèles de module : un dimensionnement
    par modèle, chacun avec SA fiche et SES entrées MPPT, puis une seule
    numérotation des chaînes (CH1…, ordre du document).

    Rend ``(resultat, manquantes, alertes)``. Aucune chaîne ne mélange deux
    modules : une chaîne ne quitte jamais son pan, et un pan ne porte qu'un
    module ; deux modèles ne partagent jamais une entrée MPPT.
    """
    from core.electrique.chaines import ResultatChaines

    import json

    # Un groupe par FICHE distincte (``None`` = le module par défaut), dans
    # l'ordre de première apparition dans le document.
    groupes, ordre = {}, []
    for pan in pans:
        fiche = fiches_par_pan.get(pan.label)
        cle_modele = (None if fiche is None else json.dumps(
            fiche[0], sort_keys=True, default=str))
        if cle_modele not in groupes:
            groupes[cle_modele] = []
            ordre.append((cle_modele, fiche))
        groupes[cle_modele].append(pan)

    manquantes, specs_modeles = [], []
    for cle_modele, fiche in ordre:
        if fiche is None:
            specs_modeles.append(module)
            continue
        spec, manque = specs_module(fiche[0], fiche[1])
        manquantes.extend('module « %s » : %s' % (fiche[1] or '?', m)
                          for m in manque)
        specs_modeles.append(spec)
    if manquantes:
        return None, tuple(manquantes), (), ((), ())

    parts, depasse = _parts_mppt(onduleur.n_mppt, len(ordre))
    chaines, repartitions, bloquants, alertes, verdicts = [], [], [], [], []
    fenetres, modules = {}, {}  # fenêtre et fiche de CHAQUE pan : SON module
    premier, decalage = None, 0
    for (cle_modele, _fiche), spec, part in zip(ordre, specs_modeles, parts):
        sous_pans = groupes[cle_modele]
        entree = EntreeElectrique(
            module=spec, onduleur=replace(onduleur, n_mppt=part),
            groupes=tuple(groupe for pan in sous_pans
                          for groupe in _groupes_du_pan(pan)),
            temp_froid_c=temperatures.froid_c,
            temp_chaud_c=temperatures.chaud_c,
            temp_source=getattr(temperatures, 'source', None),
            temp_mention=getattr(temperatures, 'mention', '') or '',
            longueur_chaine_forcee=options.get('longueur_forcee'),
            dc_m=float(options.get('dc_m') or 0.0), zone_keraunique=bool(options.get('zone_keraunique')),
            tensions_organes_dc=tuple(options.get('tensions_organes_dc') or ()),
            chaines_inegales_entre_entrees=True)
        resultat = concevoir_chaines(entree)
        for repartition in resultat.repartitions:
            fenetres.setdefault(repartition.pan, resultat.fenetre)
            modules.setdefault(repartition.pan, spec)
        if premier is None:
            premier = resultat
        for chaine in resultat.chaines:
            chaines.append(replace(chaine, repere='CH%d' % (len(chaines) + 1),
                                   mppt=chaine.mppt + decalage))
        decalage += part
        repartitions.extend(resultat.repartitions)
        bloquants.extend(m for m in resultat.bloquants if m not in bloquants)
        alertes.extend(m for m in resultat.alertes if m not in alertes)
        verdicts.extend(resultat.verdicts)
    nom = getattr(onduleur, 'designation', '') or "l'onduleur retenu"
    messages = [
        "champ à %d modèles de module : chaque modèle est chaîné avec sa "
        "fiche sur ses propres entrées MPPT (%s) — aucune chaîne ne mélange "
        "deux modules" % (len(ordre), ', '.join(
            '%d entrée(s)' % part for part in parts))]
    if depasse:
        messages.append(
            "%s n'a que %d entrée(s) MPPT pour %d modèles de module : deux "
            "modèles ne partagent jamais une entrée — prévoir un onduleur à "
            "plus d'entrées ou un seul modèle de module"
            % (nom, max(1, int(onduleur.n_mppt or 1)), len(ordre)))
    resultat = ResultatChaines(
        chaines=tuple(chaines), fenetre=premier.fenetre,
        repartitions=tuple(repartitions), bloquants=tuple(bloquants),
        alertes=tuple(alertes), longueur_forcee=premier.longueur_forcee,
        longueur_forcee_acceptee=premier.longueur_forcee_acceptee,
        verdicts=tuple(verdicts))
    return resultat, (), tuple(messages), (tuple(fenetres.items()),
                                           tuple(modules.items()))


def modules_par_pan(layout, defaut, fiches, manquants):
    """ACAL359 — le module RÉELLEMENT posé sur chaque pan, et sa fiche.

    ``defaut`` = ``{'produit_id', 'designation', 'pmax_wc', 'fiche_complete'}``
    du module par défaut (``None`` : aucun désigné) ; ``fiches`` = ceux de
    ``_fiches_modules_du_document`` ; ``manquants(specs)`` = les champs de
    fiche module manquants. Un pan sans fiche résolue est dit tel (module
    saisi ou produit introuvable) — même règle qu'``_alertes_pans_sans_fiche``.
    """
    defaut = defaut or {}
    libelles = {str(m.get('id')): m.get('libelle') or m.get('designation')
                for m in (layout or {}).get('modules') or []
                if isinstance(m, dict)}
    lignes = []
    for pan in _pans_poses(layout):
        module = pan.module
        pid = module.produit_id if module else None
        fiche = (fiches or {}).get(pid)
        saisi = (pid in (None, '') and module is not None
                 and module.pmax_wc is not None
                 and defaut.get('pmax_wc') is not None
                 and module.pmax_wc != defaut['pmax_wc'])
        if saisi or not (pid in (None, '') or isinstance(fiche, dict)
                         or str(pid) == str(defaut.get('produit_id'))):
            produit, nom, resolue, complete = pid or None, (libelles.get(
                str(module.module_id)) or ''), False, False
        elif isinstance(fiche, dict):
            produit, nom, resolue = pid, fiche.get('designation') or '', True
            complete = not manquants(fiche.get('specs') or {})
        else:
            # Aucun module par défaut désigné : le pan garde son libellé du document.
            produit, nom = defaut.get('produit_id'), (
                defaut.get('designation') or libelles.get(
                    str(getattr(module, 'module_id', None))) or '')
            resolue = produit is not None
            complete = bool(defaut.get('fiche_complete')) and resolue
        lignes.append({
            'pan': pan.label,
            'module_id': module.module_id if module else None,
            'designation': nom, 'produit_id': produit,
            'fiche_resolue': resolue, 'fiche_complete': complete})
    return lignes


def _alertes_pans_sans_fiche(pans, layout, module_specs, module_designation,
                             produits_sans_fiche):
    """ACAL358 — un pan dont le module n'a PAS de fiche résolue est nommé.

    Deux cas : un ``produitId`` que l'appelant n'a pas pu résoudre
    (``produits_sans_fiche`` : introuvable ou d'une autre société), ou un
    module saisi à la main (sans ``produitId``) de puissance différente du
    défaut. Le pan est chaîné avec la fiche par défaut : on le dit.
    """
    libelles = {str(m.get('id')): m.get('libelle') or m.get('designation')
                for m in (layout or {}).get('modules') or []
                if isinstance(m, dict)}
    defaut = _nombre((module_specs or {}).get('pmax_wc'))
    sans = {str(p) for p in produits_sans_fiche or ()}
    alertes = []
    for pan in pans:
        module = pan.module
        if module is None:
            continue
        saisi = (module.produit_id in (None, '') and module.pmax_wc is not None
                 and defaut is not None and module.pmax_wc != defaut)
        if not (saisi or str(module.produit_id) in sans):
            continue
        alertes.append(
            "Pan « %s » : module « %s » sans fiche produit — chaîné avec la "
            "fiche « %s » ; tensions et courants de ce pan non garantis"
            % (pan.label, libelles.get(str(module.module_id)) or '?',
               module_designation or 'non désignée'))
    return tuple(alertes)


def _ecarts_de_module(pans, fiches_par_pan, module_designation):
    """ACAL264 — l'écart désignation devis ↔ document, PUBLIÉ par pan."""
    return tuple(
        "Pan « %s » : module posé « %s », différent du module par défaut "
        "« %s » — le pan est chaîné et chiffré avec son module"
        % (pan.label, fiches_par_pan[pan.label][1] or '?',
           module_designation or 'non désigné')
        for pan in pans if pan.label in fiches_par_pan)


def concevoir_par_pan(layout, *, module_specs, onduleur_specs, temperatures,
                      module_designation='', onduleur_designation='', onduleur_famille=(),
                      optimiseur_specs=None, fiches_modules=None,
                      produits_sans_fiche=(), **options):
    """CAL124 — le chaînage COMPLET d'un document de conception.

    Args:
        layout: le document ``roof_layout`` (schéma v2).
        module_specs / onduleur_specs: les blocs de fiche technique rendus par
            ``apps.stock.selectors.specs_for_produit`` (dicts PLATS).
        temperatures: le ``TemperaturesSite`` de CAL123 — sa source voyage
            avec le résultat.
        options: passées à ``entree_electrique`` (longueurs, phases, plafond…).

    Returns:
        Une ``Conception``. Fiche incomplète ⇒ ``manquantes`` renseigné,
        ``resultat`` à ``None`` et AUCUN verdict (jamais un faux vert).

    ACAL264 — ``fiches_modules`` (``{produit_id: {'specs', 'designation'}}``,
    résolu via le sélecteur du stock) donne à CHAQUE pan son module ;
    ``module_specs`` n'est plus que le défaut d'un pan sans module. Un champ
    à plusieurs modèles est dimensionné modèle par modèle
    (``_concevoir_par_module``) ; mono-module, le chemin est inchangé.
    """
    nombre_onduleurs = options.pop('nombre_onduleurs', None)  # ACAL633
    motifs = options.pop('motifs_affectation', None) or {}  # ACAL642
    pans, fiches_par_pan = _pans_avec_leur_fiche(
        _pans_poses(layout), fiches_modules, module_specs, module_designation)
    if motifs:
        pans = tuple(replace(pan, motif_affectation=motifs.get(
            pan.cle_stable)) for pan in pans)
    module, manque_module = specs_module(module_specs, module_designation)
    onduleur, manque_onduleur = _specs_onduleur(onduleur_specs,
                                                onduleur_designation, onduleur_famille)
    if nombre_onduleurs and onduleur is not None:
        # ACAL633 — N onduleurs acceptés : N × les entrées MPPT du modèle.
        onduleur = replace(
            onduleur, n_mppt=int(onduleur.n_mppt) * int(nombre_onduleurs), mppt_par_onduleur=int(onduleur.n_mppt))
    # ACAL162 — AUCUN onduleur de chaîne désigné (fiche vide, pas une fiche
    # incomplète) mais un MICRO-onduleur en emplacement optimiseur : le champ
    # est câblé en branches AC. Aucun onduleur fictif n'est construit.
    from .micro_onduleurs import est_micro_onduleur

    if (not manque_module and not onduleur_specs
            and est_micro_onduleur(optimiseur_specs)):
        if not pans:
            return Conception(
                pans=(), temperatures=temperatures,
                alertes=("aucun module posé : il n'y a rien à chaîner",))
        return Conception(
            pans=pans, resultat=None, micro_seul=True,
            entree=entree_electrique(layout, module, None, temperatures,
                                     **options),
            alertes=(MOTIF_MICRO_SEUL,), temperatures=temperatures,
            coefficients_non_sources=tuple(module.coefficients_non_sources))
    if not onduleur_specs and not onduleur_designation:  # aucun onduleur : le dire, pas 6 champs
        manque_onduleur = ["aucun onduleur désigné — désignez-le dans l'onglet Matériel électrique"]
    manquantes = tuple(['module : %s' % m for m in manque_module]
                       + ['onduleur : %s' % m for m in manque_onduleur])
    if manquantes:
        return Conception(pans=pans, manquantes=manquantes,
                          temperatures=temperatures)
    if not pans:
        return Conception(
            pans=(), temperatures=temperatures,
            alertes=("aucun module posé : il n'y a rien à chaîner",))

    entree = entree_electrique(layout, module, onduleur, temperatures,
                               **options)
    ecarts, (fenetres, modules) = (), ((), ())
    if fiches_par_pan:
        resultat, manquantes, par_module, (fenetres, modules) = _concevoir_par_module(
            pans, fiches_par_pan, module, onduleur, temperatures, options)
        if manquantes:
            return Conception(pans=pans, manquantes=manquantes,
                              temperatures=temperatures)
        ecarts = par_module + _ecarts_de_module(pans, fiches_par_pan,
                                                module_designation)
    else:
        resultat = concevoir_chaines(entree)
    regle, partage, messages = _verdict_mppt(pans, onduleur, onduleur_specs)
    messages = tuple(messages) + ecarts + _alertes_pans_sans_fiche(
        pans, layout, module_specs, module_designation, produits_sans_fiche)
    # CALX53 — l'origine des coefficients de température voyage AVEC le
    # verdict : une alerte de plus, jamais un bloquant (la conception tient,
    # c'est sa SOURCE qui manque).
    coeffs = _avertissement_coefficients_non_sources(module)
    return Conception(
        pans=pans, resultat=resultat, entree=entree,
        bloquants=tuple(resultat.bloquants),
        alertes=(tuple(resultat.alertes) + messages
                 + ((coeffs,) if coeffs else ())),
        regle_mppt=regle, partage_mppt=partage, temperatures=temperatures,
        coefficients_non_sources=tuple(module.coefficients_non_sources),
        fusions=tuple(tuple(p.cle_stable for p in f) for f in _fusions_de_pans(
            pans, options.get('tolerance_orientation_deg')) if len(f) > 1),
        nombre_onduleurs=int(nombre_onduleurs) if nombre_onduleurs else None,
        fenetres_par_pan=fenetres, modules_par_pan=modules)


# ═══════════════════════════════════════════════════════════════════════════
# CAL125 — L'AFFECTATION NOMINATIVE : module → chaîne → MPPT → onduleur
# ═══════════════════════════════════════════════════════════════════════════
#
# Le layout décrit des panneaux POSÉS sans aucune identité électrique, et le
# noyau calepinage dit lui-même que « le stringing détaillé reste HORS moteur »
# (``core/calepinage/electrique.py``) : rien ne relie un panneau dessiné à sa
# chaîne. Sans cette table, l'écran qui teinte les modules par chaîne (CAL126)
# recalculerait SA partition — donc une AUTRE partition que celle qui a été
# dimensionnée.
#
# La forme est celle du contrat committé
# ``contract_samples/calepinage_resultat.json`` (CAL244, parti SEUL sur
# ``main`` avant cette tâche — PACT10) : ``{module, pan, chaine, onduleur,
# mppt}``, et un module NON affecté garde ses quatre clés à ``null`` (il est
# gris à l'écran et compté dans la légende, il ne DISPARAÎT pas).
#
# REPRODUCTIBILITÉ : à entrée identique, affectation identique. L'ordre est
# celui des pans du document puis celui des chaînes du noyau — aucun ensemble
# non ordonné, aucun identifiant d'objet, aucune horloge.

#: ACAL285 — la teinte des chaînes et des entrées MPPT : SOURCE UNIQUE, qui vit
#: dans le noyau depuis SCHEL-B1 (``core/electrique/schema.py``) et est
#: ré-exportée ici (``documents/plan_cablage.py`` l'importe de ce module).
#: Servie ligne par ligne dans ``electrique.affectation[]`` : l'écran, la 3D,
#: le plan de câblage et le schéma électrique colorent avec CES valeurs
#: (importée en tête de module).
#: Le gris d'un module NON affecté — jamais ``null``, jamais une teinte de
#: chaîne voisine.
COULEUR_NON_AFFECTE = 'rgb(140, 143, 148)'


def _colorer(lignes):
    """ACAL285 — ``couleur_chaine`` et ``couleur_mppt`` sur chaque ligne.

    S3 : la couleur d'une CHAÎNE est liée à son NUMÉRO (``couleur_de_chaine``),
    jamais à l'ordre des modules : un recâblage manuel ne la change pas. Les
    entrées MPPT gardent l'ordre de PREMIÈRE APPARITION. Appliqué APRÈS
    l'affectation manuelle. Déterministe : aucun ensemble non ordonné.
    """
    par_chaine, par_mppt = {}, {}
    for ligne in lignes:
        chaine = ligne.get('chaine')
        if chaine is None:
            ligne['couleur_chaine'] = COULEUR_NON_AFFECTE
        else:
            if chaine not in par_chaine:
                par_chaine[chaine] = couleur_de_chaine(chaine)
            ligne['couleur_chaine'] = par_chaine[chaine]
        if chaine is None or ligne.get('mppt') is None:
            ligne['couleur_mppt'] = COULEUR_NON_AFFECTE
        else:
            cle = (ligne.get('onduleur'), ligne.get('mppt'))
            if cle not in par_mppt:
                par_mppt[cle] = PALETTE_CHAINES[
                    len(par_mppt) % len(PALETTE_CHAINES)]
            ligne['couleur_mppt'] = par_mppt[cle]
    return lignes


def affectation(conception, *, imposee=None):
    """La table module → chaîne → MPPT → onduleur, dans l'ordre du document.

    CAL234 — ``imposee`` est une affectation MANUELLE (déjà normalisée par
    ``normaliser_affectation_imposee``) : elle ÉCRASE l'automatique, ligne par
    ligne, et chaque ligne touchée porte ``source = « affectation manuelle »``
    (les autres restent ``« automatique »``). Un module imposé qui n'existe
    pas dans le document est IGNORÉ ici — c'est ``verdict_affectation`` qui le
    REFUSE en le nommant, et une table ne refuse pas, elle décrit.

    Un module au-delà des chaînes de son pan (la « réserve d'appoint » du
    noyau) est publié avec ``chaine``/``mppt``/``onduleur`` à ``null`` : il est
    posé, il n'est simplement câblé à rien.

    ``onduleur`` vaut ``1`` quand un seul onduleur est retenu. Dès qu'il y en a
    plusieurs, le noyau ne dit PAS lequel reçoit quelle chaîne (il dimensionne
    un MODÈLE d'onduleur, pas des exemplaires) : la clé vaut alors ``null``
    plutôt qu'un numéro inventé, et ``bloc_electrique`` publie l'avertissement
    correspondant.
    """
    chaines_par_pan = {}
    for chaine in conception.chaines:
        chaines_par_pan.setdefault(chaine.pan, []).append(chaine)

    evaluation = evaluer_onduleurs(conception)
    nombre = evaluation.nombre if evaluation is not None else 0
    numero_onduleur = 1 if nombre == 1 else None
    # ACAL633 — N onduleurs ACCEPTÉS : la chaîne sur l'entrée globale j va à
    # l'onduleur ⌈j ÷ entrées par onduleur⌉, sur son entrée locale.
    accepte = getattr(conception, 'nombre_onduleurs', None)
    par_onduleur = (max(1, conception.entree.onduleur.n_mppt // accepte)
                    if accepte and conception.entree is not None else None)

    repartitions_par_pan = {}
    for repartition in getattr(conception, 'repartitions', ()) or ():
        repartitions_par_pan.setdefault(repartition.pan, []).append(
            repartition)

    # ACAL650 — un groupe FUSIONNÉ : les chaînes du premier pan parcourent
    # les modules de tous ses pans, chacun publié avec SON pan d'origine.
    suite = {cle: [p for p in conception.pans if p.cle_stable in fusion]
             for fusion in getattr(conception, 'fusions', ()) for cle in fusion}
    par_pan = {}
    for pan in conception.pans:
        groupe = suite.get(pan.cle_stable, [pan])
        if groupe[0] is not pan:
            continue
        for rangs, chaines in _rangs_par_groupe(
                pan, chaines_par_pan.get(pan.label, ()),
                repartitions_par_pan.get(pan.label, ())):
            if len(groupe) > 1:
                rangs = [(p, r) for p in groupe for r in range(1, p.modules + 1)]
            libres = iter(rangs)
            for chaine in chaines:
                for _ in range(chaine.nb_modules):
                    rang_module = next(libres, None)
                    if rang_module is None:
                        break
                    sien, rang_module = (rang_module if len(groupe) > 1
                                         else (pan, rang_module))
                    par_pan.setdefault(sien.cle_stable, {})[rang_module] = {
                        'module': sien.cle_module(rang_module),
                        'pan': sien.label,
                        'chaine': _numero_chaine(chaine),
                        'onduleur': (numero_onduleur if not par_onduleur else
                                     onduleur_et_entree(chaine.mppt, par_onduleur)[0]),
                        'mppt': (chaine.mppt if not par_onduleur else
                                 onduleur_et_entree(chaine.mppt, par_onduleur)[1]),
                        'source': SOURCE_AUTO,
                    }
    lignes = []
    for pan in conception.pans:
        par_rang = par_pan.get(pan.cle_stable, {})
        for rang_module in range(1, pan.modules + 1):
            lignes.append(par_rang.get(rang_module) or {
                'module': pan.cle_module(rang_module),
                'pan': pan.label,
                'chaine': None, 'onduleur': None, 'mppt': None,
                'source': SOURCE_AUTO,
            })
    imposee, _reancrees = _reancrer_par_position(conception, imposee)
    return tuple(numeroter(_colorer(_appliquer_imposee(lignes, imposee))))


#: ACAL642 — les deux motifs d'affectation d'un pan : ``rangee`` (l'ordre du
#: document, défaut) et ``u`` (aller-retour : rangées prises du haut vers le
#: bas, la suivante parcourue en sens inverse). Le serpentin donne la même
#: suite que le U pour des rangées appariées : deux motifs seulement. Distincts
#: des motifs de CÂBLE (``cables.MOTIFS_PARCOURS``) : ne pas les fusionner.
MOTIFS_AFFECTATION = ('rangee', 'u')

#: ACAL642 — deux centres dont l'ordonnée diffère de moins que ceci sont de la
#: même rangée : convention de calcul (tolérance de bruit flottant, 1 mm),
#: jamais un seuil électrique ni une règle de pose.
_TOLERANCE_RANGEE_M = 1e-3


def _ordre_du_motif(rangs, centres, motif):
    """ACAL642 — ``rangs`` réordonnés selon ``motif``.

    ``rangee``, absent, centres absents ou inexploitables ⇒ ``rangs`` tel
    quel (l'ordre d'aujourd'hui, octet pour octet). ``u`` : rangées
    regroupées par ordonnée de centre croissante, chaque rangée dans l'ordre
    du document, une rangée sur deux parcourue en sens inverse.
    """
    if motif != 'u' or not centres or any(
            not 0 < rang <= len(centres) for rang in rangs):
        return rangs
    rangees = []
    for rang in sorted(rangs, key=lambda r: (centres[r - 1][1], r)):
        ordonnee = centres[rang - 1][1]
        if (rangees and abs(ordonnee - rangees[-1][0])
                <= _TOLERANCE_RANGEE_M):
            rangees[-1][1].append(rang)
        else:
            rangees.append((ordonnee, [rang]))
    ordre = []
    for index, (_ordonnee, membres) in enumerate(rangees):
        ordre.extend(sorted(membres)[::-1] if index % 2 else sorted(membres))
    return ordre


def _rangs_par_groupe(pan, chaines, repartitions):
    """ACAL642 — ``_rangs_par_groupe_brut`` avec le motif d'affectation du pan."""
    motif = getattr(pan, 'motif_affectation', None)
    return [(_ordre_du_motif(rangs, getattr(pan, 'centres', ()), motif),
             chaines_du_groupe)
            for rangs, chaines_du_groupe in _rangs_par_groupe_brut(
                pan, chaines, repartitions)]


def _rangs_par_groupe_brut(pan, chaines, repartitions):
    """ACAL139 — ``[(rangs des modules du groupe, chaînes du groupe)]``.

    Un pan simple : un groupe, ses rangs 1…N dans l'ordre du document (le
    comportement historique). Un pan est-ouest : les chaînes de la face E
    (le premier ``RepartitionPan`` du pan, ``nb_chaines`` chaînes) prennent
    les rangs des modules posés face E, celles de la face O les autres —
    jamais un module de l'ouest câblé dans une chaîne de l'est.
    """
    chaines = list(chaines)
    jambes = _jambes_electriques(pan)
    if len(jambes) < 2 or len(repartitions) < 2:
        return [(list(range(1, pan.modules + 1)), chaines)]
    if pan.faces:
        rangs = {face: [rang + 1 for rang, sienne in enumerate(pan.faces)
                        if sienne == face] for face in ('E', 'W')}
    else:
        # Faces non déclarées : la répartition supposée de jambes_du_pan,
        # les premiers rangs à l'est.
        nombre_est = jambes[0][1]
        rangs = {'E': list(range(1, nombre_est + 1)),
                 'W': list(range(nombre_est + 1, pan.modules + 1))}
    groupes, debut, restantes = [], 0, list(repartitions)
    for face, modules, *_reste in jambes:
        # Une jambe = UNE répartition, ou plusieurs quand ses chaînes sont
        # inégales d'une entrée à l'autre (une par longueur) : on prend
        # celles qui couvrent ses modules.
        fin, couverts, prises = debut, 0, 0
        while restantes and (not prises or couverts < modules):
            repartition = restantes.pop(0)
            prises += 1
            fin += int(getattr(repartition, 'nb_chaines', 0) or 0)
            couverts += int(getattr(repartition, 'nb_modules', modules) or 0) \
                + int(getattr(repartition, 'reste', 0) or 0)
        groupes.append((rangs.get(face, []), chaines[debut:fin]))
        debut = fin
    return groupes


def _appliquer_imposee(lignes, imposee):
    """CAL234 — l'affectation manuelle ÉCRASE l'automatique, et se voit."""
    par_module = {ligne['module']: ligne for ligne in (imposee or ()) if not ligne.get(_ORPHELINE)}
    if not par_module:
        return lignes
    for ligne in lignes:
        impose = par_module.get(ligne['module'])
        if impose is None:
            continue
        ligne['chaine'] = impose['chaine']
        ligne['mppt'] = impose['mppt']
        ligne['onduleur'] = impose['onduleur']
        if 'optimiseur' in impose:  # ACAL733
            ligne['optimiseur'] = impose['optimiseur']
        ligne['source'] = SOURCE_MANUELLE
    return lignes


def _numero_chaine(chaine):
    """« CH7 » → 7. Le repère du noyau reste la source, jamais un compteur."""
    repere = getattr(chaine, 'repere', '') or ''
    chiffres = ''.join(c for c in repere if c.isdigit())
    return int(chiffres) if chiffres else None


def evaluer_onduleurs(conception, *, reglages=None):
    """L'``EvaluationOnduleurs`` du noyau pour cette conception, ou ``None``.

    CALX213 — ``reglages`` est la section ``electrique_societe`` des réglages
    société (``services/parametres_cles.py``), ``{clé: {valeur, source}}``.
    Elle porte les TROIS paliers du ratio DC/AC, dont le seuil BAS qui n'a
    aucune constante de repli. Absente, les bornes du noyau s'appliquent à
    l'identique : le comportement d'aujourd'hui est strictement conservé.
    """
    from core.electrique.onduleurs import dimensionner_onduleurs

    entree = conception.entree
    if entree is None or conception.resultat is None:
        return None
    puissance_dc = (conception.resultat.puissance_kwc
                    if conception.chaines else entree.puissance_kwc)
    accepte = getattr(conception, 'nombre_onduleurs', None)
    if not accepte:
        return dimensionner_onduleurs(entree, puissance_dc, reglages)
    # ACAL633 — le nombre ACCEPTÉ remplace celui du plafond de dossier : le
    # noyau ne sait compter que par plafond, on lui donne la puissance par
    # onduleur qui rend EXACTEMENT ce nombre, puis on rétablit le vrai plafond.
    if not puissance_dc or puissance_dc <= 0:
        return dimensionner_onduleurs(entree, puissance_dc, reglages)
    evaluation = dimensionner_onduleurs(
        replace(entree, plafond_kwc_par_onduleur=puissance_dc / accepte),
        puissance_dc, reglages)
    plafond = entree.plafond_kwc_par_onduleur
    bloquants = tuple(evaluation.bloquants)
    if plafond and puissance_dc / accepte > float(plafond) + 1e-9:
        bloquants += ("%s kWc par onduleur au-dessus du plafond de %s kWc — "
                      "déport de modules nécessaire"
                      % (fr(puissance_dc / accepte, 1), fr(plafond, 0)),)
    return replace(evaluation, plafond_kwc_par_onduleur=plafond,
                   bloquants=bloquants)


#: Lot 22 (reprise du ratio) — pourquoi le ratio DC/AC n'existe pas quand le câblage effectif ne
#: raccorde aucun panneau : dit en clair à la place du nombre, jamais un ratio de repli ni « 0 ».
MOTIF_RATIO_SANS_RACCORDEMENT = 'non calculé : aucun panneau raccordé à cet onduleur'


def aucun_panneau_raccorde(conception, cablee):
    """Vrai quand une affectation manuelle en vigueur ne raccorde AUCUN panneau (``cablee`` =
    ``tensions_chaines.conception_cablee`` sans chaîne). Sans affectation manuelle
    (``cablee`` absente ou ``conception`` elle-même) : faux, le cas ordinaire."""
    return (cablee is not None and cablee is not conception
            and getattr(cablee, 'resultat', None) is not None and not cablee.chaines)


def evaluer_onduleurs_raccordes(conception, cablee=None, *, reglages=None):
    """Lot 22 (reprise du ratio) — LA source unique du ratio DC/AC de chaque onduleur : l'évaluation
    du noyau sur les panneaux RACCORDÉS (le câblage effectif ``cablee``), avec le NOMBRE d'onduleurs
    posés (un panneau décâblé n'enlève aucun onduleur de l'installation).

    Le verdict ``ratio_dc_ac``, ``electrique.onduleurs[]``, le bloc ``ratio_dc_ac``, les traces de
    dérogation, la feuille « Vérification » et les configurations d'onduleur lisent TOUS cette
    fonction : un seul nombre pour le même onduleur.

    * sans affectation manuelle (``cablee`` absente ou ``conception`` elle-même) : l'évaluation de
      ``conception``, STRICTEMENT celle d'avant (cas ordinaire) ;
    * aucun panneau raccordé : puissance DC 0, ratio ``None`` (le motif est
      :data:`MOTIF_RATIO_SANS_RACCORDEMENT`), le nombre et l'AC des onduleurs posés gardés.
    """
    from core.electrique.onduleurs import dimensionner_onduleurs

    posee = evaluer_onduleurs(conception, reglages=reglages)
    if cablee is None or cablee is conception or posee is None or not posee.nombre:
        return posee
    if aucun_panneau_raccorde(conception, cablee):
        vide = dimensionner_onduleurs(replace(conception.entree, plafond_kwc_par_onduleur=None), 0.0,
                                      reglages)
        return replace(vide, nombre=posee.nombre, plafond_kwc_par_onduleur=posee.plafond_kwc_par_onduleur)
    evaluation = evaluer_onduleurs(cablee, reglages=reglages)
    if evaluation is not None and evaluation.nombre != posee.nombre:
        # Les onduleurs posés restent posés : le ratio se lit sur LEUR puissance AC.
        evaluation = evaluer_onduleurs(replace(cablee, nombre_onduleurs=posee.nombre), reglages=reglages)
    return evaluation


def empreinte_entree(layout, *, module_specs, onduleur_specs, temperatures,
                     options=None):
    """SHA-256 de TOUT ce qui décide de l'affectation — rien d'autre.

    Deux calculs de la même toiture avec les mêmes fiches et les mêmes
    températures portent la MÊME empreinte, donc la même affectation : c'est
    ce qui rend le résultat rejouable (et ce que le test de reproductibilité
    vérifie). L'empreinte ne contient ni horodatage, ni identifiant d'objet,
    ni prix.
    """
    import hashlib
    import json

    charge = {
        'pans': [[p.label, p.modules, p.azimut_deg, p.inclinaison_deg]
                 for p in _pans_poses(layout)],
        'module': {cle: _nombre((module_specs or {}).get(cle))
                   for cle, _ in CHAMPS_MODULE},
        'onduleur': {cle: _nombre((onduleur_specs or {}).get(cle))
                     for cle, _ in CHAMPS_ONDULEUR},
        'temperatures': [getattr(temperatures, 'froid_c', None),
                         getattr(temperatures, 'chaud_c', None),
                         getattr(temperatures, 'source', None)],
        'options': {cle: valeur for cle, valeur
                    in sorted((options or {}).items())
                    if isinstance(valeur, (int, float, str, bool,
                                           type(None)))},
    }
    brut = json.dumps(charge, sort_keys=True, ensure_ascii=False,
                      separators=(',', ':'))
    return hashlib.sha256(brut.encode('utf-8')).hexdigest()


def bloc_pose(conception):
    """Le bloc ``pose`` du contrat : la pose est un FAIT, toujours chiffrée.

    Même sans simulation électrique, les modules et les kWc sont connus — ils
    restent donc des nombres, jamais ``null`` (discipline du null, CAL244).

    ACAL264 — le kWc est celui du module de CHAQUE pan (fiche du stock, à
    défaut ``modules[].pmaxWc`` du document) ; le module de l'entrée
    (``module_produit``) n'est que le défaut d'un pan sans module. Deux pans
    de 10 modules à 550 et 400 Wc font 9,5 kWc, jamais 11.
    ``puissance_module_wc`` vaut la puissance commune, ou ``None`` quand les
    pans portent des modules différents (aucun nombre unique n'est vrai).
    """
    module = getattr(conception.entree, 'module', None)
    defaut = module.pmax_wc if module is not None else None
    pans, puissances = [], []
    for pan in conception.pans:
        puissance = (getattr(pan.module, 'pmax_wc', None) or defaut)
        puissances.append(puissance)
        pans.append({
            'pan': pan.label,
            'modules': pan.modules,
            'kwc': (round(pan.modules * puissance / 1000.0, 3)
                    if puissance else None),
            'azimut_deg': pan.azimut_deg,
            'inclinaison_deg': pan.inclinaison_deg,
            # ACAL265 — la clé STABLE du pan (``zone.id``), à part du libellé.
            'cle': pan.cle_stable,
            'module_id': getattr(pan.module, 'module_id', None),
        })
    total = sum(pan.modules for pan in conception.pans)
    if not conception.pans:
        commune = defaut
    elif len(set(puissances)) == 1:
        commune = puissances[0]
    else:
        commune = None
    if commune:
        kwc = round(total * commune / 1000.0, 3)
    elif not conception.pans:
        kwc = None
    elif all(puissances):
        kwc = round(sum(ligne['kwc'] for ligne in pans), 3)
    else:
        kwc = None
    return {
        'total_modules': total,
        'kwc': kwc,
        'puissance_module_wc': commune,
        'pans': pans,
    }


def longueurs_retenues(repartitions):
    """``(par_pan, longueurs)`` lus par ``electrique._longueur_chaine_retenue``.

    Comme avant : la longueur de la DERNIÈRE répartition de chaque pan, et
    l'ensemble de ces longueurs. Un pan à chaînes INÉGALES d'une entrée MPPT à
    l'autre publie sa plus longue et compte TOUTES ses longueurs — aucun
    nombre unique n'est alors vrai pour lui.
    """
    par_pan, inegales = {}, set()
    for repartition in repartitions:
        longueur = repartition.longueur_chaine
        if getattr(repartition, 'critere_longueur', '') == \
                CRITERE_CHAINES_INEGALES:
            inegales.add(longueur)
            longueur = max(longueur, par_pan.get(repartition.pan, 0))
        par_pan[repartition.pan] = longueur
    return par_pan, set(par_pan.values()) | inegales


def _chainage(conception):
    """Le bloc ``chainage`` — ``null`` tant que rien n'a été chaîné."""
    if conception.resultat is None or not conception.chaines:
        return None
    longueurs = {r.longueur_chaine for r in conception.repartitions}
    puissances = ({s.pmax_wc for _p, s in getattr(conception, 'modules_par_pan', ())}
                  or {conception.entree.module.pmax_wc})  # ACAL885 : modules mixtes
    return {
        'modules': sum(pan.modules for pan in conception.pans),
        # Longueurs différentes d'un pan à l'autre : aucun nombre unique
        # n'est vrai, donc ``null`` (le détail par pan vit dans les
        # répartitions du noyau).
        'modules_par_chaine': (longueurs.pop() if len(longueurs) == 1
                               else None),
        'chaines': conception.resultat.nb_chaines,
        'reste': conception.resultat.reste_total,
        'puissance_module_wc': puissances.pop() if len(puissances) == 1 else None,
    }


def bloc_electrique(conception, *, verdicts=(), imposee=None, cablee=None):
    """Le bloc ``electrique`` du contrat CAL244, affectation comprise.

    Rend ``(bloc, avertissements)``. Les quatre clés du bloc sont TOUJOURS
    présentes : ``chainage`` vaut ``null`` et les trois listes sont vides
    quand rien n'a été chaîné — ce qui se distingue sans ambiguïté d'une liste
    de zéros.

    Lot 22 (reprise du ratio) — ``cablee`` : la conception sur le câblage EFFECTIF
    (``tensions_chaines.conception_cablee``). La puissance DC et le ratio DC/AC de
    ``onduleurs[]`` sont ceux des panneaux RACCORDÉS (:func:`evaluer_onduleurs_raccordes`,
    la source du verdict ``ratio_dc_ac``) ; aucun panneau raccordé : ``null`` (le
    verdict dit pourquoi), jamais le total posé ni 0.
    """
    evaluation = evaluer_onduleurs_raccordes(conception, cablee)
    onduleurs = []
    avertissements = []
    if evaluation is not None and evaluation.nombre:
        onduleur = conception.entree.onduleur
        ratio = evaluation.ratio_dc_ac
        onduleurs.append({
            'reference': onduleur.designation or '',
            'taille_kw': evaluation.ac_kw_unitaire,
            'nombre': evaluation.nombre,
            'puissance_dc_kwc': (round(evaluation.puissance_dc_kwc, 3)
                                 if evaluation.puissance_dc_kwc else None),
            'ratio_dc_ac': (round(ratio.valeur, 3)
                            if ratio is not None and ratio.valeur is not None
                            else None),
            'n_mppt': onduleur.n_mppt,
            'conforme': not evaluation.bloquants,
            'motif': (evaluation.bloquants[0] if evaluation.bloquants else ''),
        })
        if evaluation.nombre > 1:
            avertissements.append(
                "%d onduleurs retenus : l'affectation nomme la chaîne et "
                "l'entrée MPPT, jamais l'exemplaire d'onduleur (le noyau "
                "dimensionne un modèle) — l'onduleur n'est pas précisé par ligne"
                % evaluation.nombre)
    # CALX53 — le même avertissement remonte dans le résultat publié
    # (``resultat['avertissements']``) : l'atelier le lit à côté des bornes
    # de chaîne, sans avoir à relancer une évaluation pour l'apprendre.
    coeffs = _avertissement_coefficients_non_sources(
        getattr(conception.entree, 'module', None))
    if coeffs:
        avertissements.append(coeffs)
    # ACAL649 — les lignes ré-ancrées par leur centre sont NOMMÉES.
    imposee, reancrees = _reancrer_par_position(conception, imposee)
    if reancrees:
        avertissements.append(
            "%d module(s) ont changé de chaîne, voir Affectation : %s" % (len(reancrees), ', '.join(
                dict.fromkeys(pan_en_clair(neuve, conception.pans) for _ancienne, neuve in reancrees))))
    table = list(affectation(conception, imposee=imposee))
    # ACAL1912 — les panneaux posés mais raccordés à rien sont DITS (le P50
    # ne les compte pas) ; tous non raccordés (micro-onduleurs…) : aucun dit.
    non_raccordes = sum(1 for ligne in table if ligne['chaine'] is None)
    if 0 < non_raccordes < len(table):
        from .agregation_electrique import phrase_non_raccordes

        avertissements.append(phrase_non_raccordes(non_raccordes))
    obsoletes = _affectation_obsolete(conception, imposee, table=table)
    for ligne in obsoletes:
        avertissements.append(
            "Affectation manuelle obsolète : %s — %s. Elle est gardée (jamais effacée en silence) : "
            "retirez-la dans l'onglet Affectation."
            % (panneau_en_clair(ligne['module'], conception.pans), ligne['motif']))
    return ({
        'chainage': _chainage(conception),
        'onduleurs': onduleurs,
        'affectation': table,
        'verdicts': list(verdicts),
        # ACAL265 — les lignes manuelles dont le module n'existe plus.
        'affectation_obsolete': obsoletes,
        # Lot 50 (rejeu 18) — numéros d'onduleur / d'entrée MPPT hors du matériel : « à revoir », en clair.
        'controle_affectation': controle_numeros(conception, imposee),
    }, tuple(avertissements))


#: ACAL265 — les motifs d'une affectation manuelle devenue orpheline.
MOTIF_MODULE_INTROUVABLE = 'module introuvable'
MOTIF_PAN_INCONNU = 'pan inconnu'
#: Revue lot 8 (suite ACAL1720) — marque de CALCUL (jamais stockée) : centre mémorisé sans module.
_ORPHELINE = '_orpheline'


def _demi_pas(centres):
    """La moitié de la plus courte distance entre deux modules, ou ``None``."""
    ecarts = [math.hypot(a[0] - b[0], a[1] - b[1])
              for i, a in enumerate(centres) for b in centres[i + 1:]]
    ecarts = [ecart for ecart in ecarts if ecart > 0]
    return min(ecarts) / 2 if ecarts else None


def _reancrer_par_position(conception, imposee):
    """ACAL649 — ``(imposee, [(ancienne clé, nouvelle clé)])``.

    Une ligne manuelle qui porte le centre mémorisé de son module est
    rattachée au module du pan posé à moins d'un demi-pas de ce centre :
    retirer le module 3 d'un pan non numéroté ne décale plus l'affectation
    des suivants. Sans centre (ligne d'avant la tâche), sans centres au
    document : la ligne reste telle quelle. Revue lot 8 (suite ACAL1720) — un
    centre mémorisé sans AUCUN module à moins d'un demi-pas : la ligne est
    ORPHELINE (``_ORPHELINE``) — jamais appliquée au module qui porte
    aujourd'hui son numéro, publiée « module introuvable ». Calcul de
    lecture : l'affectation enregistrée n'est pas réécrite.
    """
    pans = {pan.cle_stable: pan for pan in conception.pans if pan.centres}
    sortie, reancrees = [], []
    for ligne in tuple(imposee or ()):
        pan = pans.get(ligne['module'].rsplit('#', 1)[0])
        demi = _demi_pas(pan.centres) if pan and 'cx' in ligne else None
        if demi is None:
            sortie.append(ligne)
            continue
        ecart, rang = min(
            (math.hypot(cx - ligne['cx'], cy - ligne['cy']), rang)
            for rang, (cx, cy) in enumerate(pan.centres, start=1))
        module = pan.cle_module(rang)
        if ecart > demi or module == ligne['module']:
            sortie.append(dict(ligne, **{_ORPHELINE: True}) if ecart > demi else ligne)
            continue
        reancrees.append((ligne['module'], module))
        sortie.append(dict(ligne, module=module))
    return tuple(sortie), reancrees


def memoriser_centres(reglages, layout, entree_stockee=None):
    """ACAL649 — ``reglages`` dont les lignes d'``affectation_manuelle`` portent
    ``cx`` et ``cy`` : le centre déjà mémorisé pour ce module, sinon celui du
    module dans le document. Jamais envoyé par l'écran ; une ligne sans module
    retrouvé reste telle quelle (la validation parle)."""
    lignes = reglages.get('affectation_manuelle')
    if not isinstance(lignes, (list, tuple)):
        return reglages
    anciens = {a.get('module'): a for a in (
        (entree_stockee or {}).get('affectation_manuelle') or ())
        if isinstance(a, dict) and 'cx' in a}
    pans = {pan.cle_stable: pan for pan in _pans_poses(layout) if pan.centres}
    sortie = []
    for ligne in lignes:
        module = ligne.get('module') if isinstance(ligne, dict) else None
        if not isinstance(module, str) or 'cx' in ligne:
            sortie.append(ligne)
            continue
        pan = pans.get(module.rsplit('#', 1)[0])
        rang = next((r for r in range(1, (pan.modules if pan else 0) + 1)
                     if pan.cle_module(r) == module), None)
        centre = ((anciens[module]['cx'], anciens[module]['cy'])
                  if module in anciens else
                  pan.centres[rang - 1] if rang else None)
        sortie.append(ligne if centre is None
                      else dict(ligne, cx=centre[0], cy=centre[1]))
    return dict(reglages, affectation_manuelle=sortie)


def _affectation_obsolete(conception, imposee, *, table=None):
    """ACAL265 — ``[{module, libelle, motif}]`` : les lignes MANUELLES dont le
    module n'est plus posé (pan réduit : ``module introuvable`` ; pan
    supprimé : ``pan inconnu``). Publiées, jamais effacées en silence. Lot 50 :
    ``libelle`` nomme le panneau en clair pour l'écran (jamais la clé)."""
    imposee = tuple(imposee or ())
    if not imposee:
        return []
    connus = {ligne['module'] for ligne in (
        table if table is not None else affectation(conception))}
    pans = {pan.cle_stable for pan in conception.pans}
    obsoletes = []
    for ligne in imposee:
        module = ligne['module']
        if module in connus and not ligne.get(_ORPHELINE):
            continue
        pan = module.rsplit('#', 1)[0] if '#' in module else module
        obsoletes.append({
            'module': module,
            'libelle': panneau_en_clair(module, conception.pans),
            'motif': (MOTIF_MODULE_INTROUVABLE if pan in pans
                      else MOTIF_PAN_INCONNU),
        })
    return obsoletes


# ── CAL234 (moitié backend) — L'AFFECTATION IMPOSÉE, ET SON VERDICT ────────
#
# CAL124 affecte AUTOMATIQUEMENT et CAL126 dessine le résultat, mais rien ne
# permettait à un installateur de CORRIGER l'affectation — or choisir une
# suite de modules pour en faire une chaîne est le geste de base des outils
# comparés. Cette moitié-ci pose les deux briques SERVEUR dont l'atelier a
# besoin :
#
# * ``affectation(conception, imposee=…)`` accepte une affectation IMPOSÉE
#   module par module : elle ÉCRASE l'automatique et chaque ligne touchée est
#   MARQUÉE ``source = « affectation manuelle »`` dans la table CAL125 (les
#   autres restent ``« automatique »``) ;
# * ``verdict_affectation`` REFUSE une proposition invalide EN NOMMANT la
#   contrainte, le pan et la chaîne — jamais un « non enregistré » générique.
#
# Le verdict se rend SANS RIEN PERSISTER : l'atelier envoie sa proposition à
# ``POST calepinages/<pk>/evaluer-electrique/`` (garde en LECTURE, rien n'est
# écrit) dans ``entree_electrique.affectation_manuelle`` ; le jour où
# l'utilisateur valide, le MÊME champ part sur ``entree-electrique`` et là,
# il est enregistré. Une seule forme de donnée pour les deux chemins.

#: Les deux origines possibles d'une ligne de la table d'affectation.
SOURCE_AUTO = 'automatique'
SOURCE_MANUELLE = 'affectation manuelle'

#: Les clés admises dans une ligne d'affectation imposée.
CLES_IMPOSEE = ('module', 'chaine', 'mppt', 'onduleur', 'optimiseur', 'cx', 'cy')


class AffectationInvalide(ValueError):
    """Proposition d'affectation refusée — message français, champ nommé."""

    def __init__(self, message, *, champ='affectation_manuelle'):
        super().__init__(message)
        self.champ = champ


def normaliser_affectation_imposee(brut):
    """``[{module, chaine, mppt, onduleur}]`` VALIDÉ, ou ``()``.

    Refuse EN FRANÇAIS, en nommant le champ : une ligne qui n'est pas un
    objet, un module vide, une clé inconnue, un numéro de chaîne qui n'est pas
    un entier positif, ou deux lignes pour le même module (deux chaînes pour
    un seul panneau, c'est un court-circuit sur le papier).
    """
    if brut is None:
        return ()
    if not isinstance(brut, (list, tuple)):
        raise AffectationInvalide(
            "L'affectation manuelle se donne en liste de lignes "
            f"(reçu : {type(brut).__name__}).")
    lignes, vus = [], set()
    for rang, ligne in enumerate(brut, start=1):
        if not isinstance(ligne, dict):
            raise AffectationInvalide(
                f"La ligne n°{rang} de l'affectation manuelle doit être un "
                f"objet (reçu : {type(ligne).__name__}).")
        inconnues = sorted(set(ligne) - set(CLES_IMPOSEE))
        if inconnues:
            raise AffectationInvalide(
                f"Clé inconnue dans l'affectation manuelle : "
                f"« {', '.join(inconnues)} ». Clés admises : "
                f"{', '.join(CLES_IMPOSEE)}.")
        module = str(ligne.get('module') or '').strip()
        if not module:
            raise AffectationInvalide(
                f"La ligne n°{rang} de l'affectation manuelle ne nomme aucun "
                "module.")
        if module in vus:
            raise AffectationInvalide(
                f"Le module « {module} » est affecté deux fois : un panneau "
                "n'appartient qu'à une seule chaîne.")
        vus.add(module)
        propre = {
            'module': module,
            'chaine': _numero_impose(ligne.get('chaine'), module, 'chaîne'),
            'mppt': _numero_impose(ligne.get('mppt'), module, 'entrée MPPT'),
            'onduleur': _numero_impose(ligne.get('onduleur'), module,
                                       'onduleur'),
        }
        # ACAL733 — drapeau « optimiseur » PAR MODULE : jamais écrit à None,
        # absent ⇒ hérité du produit déclaré pour le document.
        if ligne.get('optimiseur') is not None:
            if not isinstance(ligne['optimiseur'], bool):
                raise AffectationInvalide(
                    f"Le champ « optimiseur » du module « {module} » doit "
                    "être vrai ou faux (reçu : "
                    f"{type(ligne['optimiseur']).__name__}).",
                    champ='optimiseur')
            propre['optimiseur'] = ligne['optimiseur']
        # ACAL649 — le centre du module à l'enregistrement (rempli par le
        # SERVEUR : ``memoriser_centres``) ; les deux, ou aucun.
        centre = [_centre_impose(ligne.get(cle), module, cle)
                  for cle in ('cx', 'cy')]
        if None in centre and centre != [None, None]:
            raise AffectationInvalide(
                f"Le centre du module « {module} » demande cx et cy.",
                champ='cx')
        if centre[0] is not None:
            propre['cx'], propre['cy'] = centre
        lignes.append(propre)
    return tuple(lignes)


def _centre_impose(valeur, module, cle):
    """Un nombre fini (mètres), ou ``None`` ; refus nommant le module."""
    if valeur is None:
        return None
    if (isinstance(valeur, bool) or not isinstance(valeur, (int, float))
            or not math.isfinite(valeur)):
        raise AffectationInvalide(
            f"Le champ « {cle} » du module « {module} » doit être un "
            f"nombre (reçu : {valeur!r}).", champ=cle)
    return float(valeur)


def _numero_impose(valeur, module, quoi):
    """Un entier strictement positif, ou ``None`` (module DÉCÂBLÉ à la main)."""
    if valeur is None:
        return None
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
        raise AffectationInvalide(
            f"Le numéro de {quoi} du module « {module} » doit être un entier "
            f"(reçu : {type(valeur).__name__}).")
    entier = int(valeur)
    if entier != valeur or entier <= 0:
        raise AffectationInvalide(
            f"Le numéro de {quoi} du module « {module} » doit être un entier "
            f"strictement positif (reçu : {valeur}).")
    return entier


def verdict_affectation(conception, imposee, *, specs_onduleur=None,
                        obsoletes_bloquantes=True, lignes_du_fichier=None):
    """Les REFUS d'une affectation proposée, chacun NOMMANT sa contrainte.

    ACAL1542 — ``lignes_du_fichier`` (``{module: n° de ligne}``, import CSV) :
    un module absent du document nomme SA ligne et renvoie au fichier.

    Ne persiste RIEN et ne modifie RIEN : c'est un verdict. Les contrôles
    portent sur ce que le SERVEUR peut vérifier sans supposer quoi que ce
    soit :

    * un module inconnu du document (personne ne câble un panneau qui n'est
      pas posé) ;
    * une chaîne qui saute d'un pan à l'autre (le document dessine deux
      surfaces, une chaîne ne les traverse pas) ;
    * une chaîne plus longue ou plus courte que la règle de chaîne retenue
      par le dimensionnement (V_max à froid / MPPT) ;
    * plus de chaînes sur une entrée MPPT que la fiche onduleur n'en publie.

    Une donnée NON PUBLIÉE (règle de chaîne inconnue, ``chaines_max_par_mppt``
    absent) ne produit AUCUN refus : le silence, jamais un faux rouge.
    """
    imposee = tuple(imposee or ())
    if not imposee:
        return ()

    refus, pan_par_module = [], {ligne['module']: ligne['pan'] for ligne in affectation(conception)}

    modules_par_chaine, pans_par_chaine, chaines_par_mppt = {}, {}, {}
    # Revue lot 8 (suite ACAL1720) — ligne ORPHELINE (centre sans module) : obsolète, même si son numéro est porté.
    orphelines = [ligne.get(_ORPHELINE, False) for ligne in _reancrer_par_position(conception, imposee)[0]]
    for ligne, orpheline in zip(imposee, orphelines):
        module = ligne['module']
        pan = None if orpheline else pan_par_module.get(module)
        if pan is None:
            # ACAL265 — une ligne ORPHELINE (pan renommé n'en crée plus ; pan
            # réduit ou supprimé) est publiée « obsolète » et bloque la
            # publication tant qu'elle n'est pas retirée par un geste nommé.
            # ACAL266 — à la SAISIE (évaluation à chaud), elle ne bloque pas
            # l'enregistrement d'une autre chaîne : elle est gardée et
            # signalée, la publication reste refusée tant qu'elle existe.
            if not obsoletes_bloquantes:
                continue
            ligne_csv = (lignes_du_fichier or {}).get(module)
            if ligne_csv is not None:
                refus.append("Ligne %d : module « %s » absent du document — "
                             "corrigez le fichier." % (ligne_csv, module))
                continue
            refus.append(
                "Module inconnu du document : %s n'est pas posé sur cette conception — affectation "
                "obsolète, retirez-la dans l'onglet Affectation." % panneau_en_clair(module, conception.pans))
            continue
        numero = ligne['chaine']
        if numero is None:
            continue
        modules_par_chaine[numero] = modules_par_chaine.get(numero, 0) + 1
        pans_par_chaine.setdefault(numero, set()).add(pan)
        if ligne['mppt'] is not None:
            chaines_par_mppt.setdefault(
                (ligne['onduleur'], ligne['mppt']), set()).add(numero)

    # ACAL650 — deux pans d'un même groupe FUSIONNÉ ne font qu'une surface.
    groupe_de = {p.label: i for i, fusion in enumerate(
        getattr(conception, 'fusions', ())) for p in conception.pans
        if p.cle_stable in fusion}
    rangs = numeros_affichage(affectation(conception, imposee=imposee))
    for numero, pans in sorted(pans_par_chaine.items()):
        if len({groupe_de.get(p, p) for p in pans}) > 1:
            refus.append(
                "Chaîne %d : elle traverse les pans %s — une chaîne reste sur "
                "un seul pan." % (rangs.get(numero, numero), ', '.join(sorted(pans))))

    for numero, nombre in sorted(modules_par_chaine.items()):
        pans = sorted(pans_par_chaine.get(numero, ()))
        if motif := _hors_fenetre(conception, pans, nombre):
            refus.append("Chaîne %d (pan %s) : %d modules, %s."
                         % (rangs.get(numero, numero), ', '.join(pans), nombre, motif))

    refus.extend([*_refus_paralleles_inegales(conception, imposee),
                  *(phrase for _champ, phrase in refus_numeros(conception, imposee))])  # Lot 50 (rejeu 18)
    maximum = _chaines_max_par_mppt(specs_onduleur)
    if maximum:
        for (onduleur, mppt), chaines in sorted(
                chaines_par_mppt.items(),
                key=lambda couple: (couple[0][0] or 0, couple[0][1] or 0)):
            if len(chaines) > maximum:
                refus.append(
                    "Entrée MPPT %s : %d chaînes affectées, maximum %d publié "
                    "par la fiche onduleur."
                    % (_libelle_mppt(onduleur, mppt), len(chaines), maximum))
    return tuple(refus)


def _refus_paralleles_inegales(conception, imposee):
    """Des chaînes en PARALLÈLE sur une même entrée MPPT ont la même longueur.

    Lu sur le câblage EFFECTIF : deux chaînes de longueurs différentes sur une
    entrée tirent deux tensions différentes sur un seul suiveur (Voc à vide
    inégaux, courant de retour). Deux entrées DIFFÉRENTES peuvent différer
    (12 + 12 | 11 automatique). Seules les entrées qui portent une chaîne SAISIE
    à la main sont jugées : l'automatique dit lui-même ce qu'il pose.
    """
    table = affectation(conception, imposee=imposee)
    # Un seul onduleur (toutes les lignes à 1 ou vides) : vide et 1 = le même.
    seul = all(ligne['onduleur'] in (None, 1) for ligne in table)
    longueurs, par_entree, manuelles = {}, {}, set()
    for ligne in table:
        if ligne['chaine'] is None:
            continue
        longueurs[ligne['chaine']] = longueurs.get(ligne['chaine'], 0) + 1
        if ligne['source'] == SOURCE_MANUELLE:
            manuelles.add(ligne['chaine'])
        if ligne['mppt'] is not None:
            onduleur = None if seul else ligne['onduleur']
            par_entree.setdefault((onduleur, ligne['mppt']),
                                  set()).add(ligne['chaine'])
    refus = []
    for (onduleur, mppt), numeros in sorted(
            par_entree.items(), key=lambda c: (c[0][0] or 0, c[0][1] or 0)):
        tailles = sorted({longueurs[n] for n in numeros}, reverse=True)
        if len(tailles) > 1 and numeros & manuelles:
            refus.append(
                "Entrée MPPT %s : chaînes %s en parallèle de %s modules — des "
                "chaînes en parallèle sur une même entrée doivent avoir la "
                "même longueur (des entrées différentes peuvent différer)."
                % (_libelle_mppt(onduleur, mppt),
                   ', '.join(str(numeros_affichage(table)[n]) for n in sorted(numeros)),
                   ' et '.join(str(t) for t in tailles)))
    return refus


def _libelle_mppt(onduleur, mppt):
    return ('%d (onduleur %d)' % (mppt, onduleur) if onduleur
            else str(mppt))


def _hors_fenetre(conception, pans, nombre):
    """Le motif VRAI d'une chaîne de ``nombre`` modules hors fenêtre, ou ``''``.

    La fenêtre est celle que le noyau calcule sur les fiches aux températures
    du site (``core.electrique.chaines.fenetre_admissible`` : Voc à froid sous
    la tension maximale, Vmp à froid sous le haut de plage MPPT, Vmp à chaud
    au-dessus du bas de plage et du démarrage) — et non plus les longueurs que
    le dimensionnement automatique a retenues (une chaîne de 12 était refusée
    « maximum 7 » parce qu'il avait posé des 7, sous 615 V / 800 V). Le motif nomme la borne calculée et
    la tension dont elle sort ; fenêtre inconnue ou borne non vérifiable :
    aucun refus (le silence, jamais un faux rouge).
    """
    fenetres = dict(getattr(conception, 'fenetres_par_pan', ()) or ())
    fenetre = next((fenetres[pan] for pan in pans if pan in fenetres),
                   getattr(conception.resultat, 'fenetre', None))
    onduleur = getattr(getattr(conception, 'entree', None), 'onduleur', None)
    if fenetre is None or onduleur is None:
        return ''
    froid, chaud = fr(fenetre.temp_froid_c, 0), fr(fenetre.temp_chaud_c, 0)
    causes = []
    if nombre > fenetre.longueur_max and not fenetre.plafond_non_verifiable:
        borne = 'maximum %d' % fenetre.longueur_max
        if fenetre.max_par_voc is not None and nombre > fenetre.max_par_voc:
            causes.append(
                "la tension à froid de la chaîne (Voc %s à %s °C) dépasse la "
                "tension maximale %s de l'onduleur (%d modules au plus)"
                % (fr_v(fenetre.voc_froid_unitaire_v * nombre), froid,
                   fr_v(onduleur.v_max_abs), fenetre.max_par_voc))
        if fenetre.max_par_mppt is not None and nombre > fenetre.max_par_mppt:
            causes.append(
                "sa tension de fonctionnement à froid (Vmp %s à %s °C) dépasse "
                "le haut de plage MPPT %s (%d modules au plus)"
                % (fr_v(fenetre.vmp_froid_unitaire_v * nombre), froid,
                   fr_v(onduleur.mppt_v_max), fenetre.max_par_mppt))
        if fenetre.max_par_organe is not None and nombre > fenetre.max_par_organe:
            causes.append(
                "la tension à froid de la chaîne (Voc %s à %s °C) dépasse les %s "
                "du matériel DC disponible (%d modules au plus)"
                % (fr_v(fenetre.voc_froid_unitaire_v * nombre), froid,
                   fr_v(fenetre.limite_organes_v), fenetre.max_par_organe))
    elif nombre < fenetre.longueur_min:
        borne = 'minimum %d' % fenetre.longueur_min
        vmp = fr_v(fenetre.vmp_chaud_unitaire_v * nombre)
        for minimum, quoi, tension in (
                (fenetre.min_par_mppt, 'le bas de plage MPPT',
                 onduleur.mppt_v_min),
                (fenetre.min_par_demarrage, "la tension de démarrage de "
                 "l'onduleur", onduleur.tension_demarrage_v)):
            if minimum and nombre < minimum:
                causes.append(
                    "sa tension à chaud (Vmp %s à %s °C) passe sous %s %s "
                    "(%d modules au moins)"
                    % (vmp, chaud, quoi, fr_v(tension), minimum))
    return '%s — %s' % (borne, ' ; '.join(causes)) if causes else ''

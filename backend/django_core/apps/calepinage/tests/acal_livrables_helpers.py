"""ACAL214 — un calepinage SIMULÉ par les VRAIS écrivains, sans base.

Les livrables (note de calcul, présentation, plan de pose, classeur…) lisent
le résultat SERVI ; un essai qui leur donnerait ``calepinage_resultat.json``
collé dans ``Calepinage.resultat`` prouverait la lecture d'un dictionnaire
que RIEN n'écrit (l'incident ACAL, C-ACAL-124). Ce module fabrique donc le
pivot par les écrivains de production : ``enregistrer_entree`` (entrée
électrique) puis ``simuler_calepinage`` (météo REJOUÉE en entrée, jamais le
lecteur patché). Aucun ORM : ``pk`` reste ``None``, donc rien n'est écrit en
base ni annoncé sur le bus.

Le matériel (fiches module/onduleur) est le seam documenté des tests
(``materiel=``) ; l'appelant l'injecte aussi côté lecture avec
``patch_materiel()``.
"""
import copy
import html
import re
import unittest
from unittest import mock

from apps.calepinage.services.electrique import enregistrer_entree
from apps.calepinage.services.electrique import (
    parametres_societe as _PARAMETRES_REELS,
)
from apps.calepinage.services.simulation import simuler_calepinage

from ._m0_en_attente import pvgis_injoignable, sans_pvgis  # noqa: F401 — réexportés aux essais
from .test_cal171_planche import LAYOUT as _LAYOUT_PLANCHE
from .test_calx5_simulation import (
    LAYOUT as LAYOUT_SIMULABLE, MATERIEL, REGLAGES, _ClientRejoue,
)

#: La conception dessinable des essais de planche (contour, sommets, modules
#: posés) ET simulable : le même document, avec l'épingle que la météo exige.
LAYOUT_PLANCHE_SIMULABLE = dict(copy.deepcopy(_LAYOUT_PLANCHE),
                                pin={'lat': 33.5731, 'lng': -7.5898})

__all__ = ['LAYOUT_SIMULABLE', 'LAYOUT_PLANCHE_SIMULABLE', 'MATERIEL',
           'PivotSansBase', 'exiger_bibliotheques_pdf',
           'calepinage_simule_reel', 'modifier_la_conception',
           'patch_materiel', 'patch_servi_frais', 'texte_des_lignes_svg',
           'get_apres_preparation']


def get_apres_preparation(api, url, *args, **kwargs):
    """ACAL2174 — le GET tel que l'écran le mène : si la préparation part
    (202), la tâche s'exécute sur place (aucun travailleur en test) puis la
    même route est redemandée. Rend la réponse de l'issue."""
    with mock.patch('celery.app.task.Task.delay', autospec=True,
                    side_effect=lambda tache, **kw: tache.apply(kwargs=kw)):
        reponse = api.get(url, *args, **kwargs)
        if reponse.status_code == 202:
            reponse = api.get(url, *args, **kwargs)
    return reponse


class PivotSansBase:
    """Le strict minimum d'un ``Calepinage`` que les écrivains lisent."""

    pk = None
    chaines_a_la_pose = True  # D-ACAL-421 : né sous la règle, comme tout calepinage créé aujourd'hui
    devis_id = None
    company = None
    titre = 'Calepinage d essai'
    roof_image = ''
    layout_hash = ''
    version_moteur = ''

    def __init__(self, layout, resultat=None):
        self.roof_layout = layout
        self.resultat = resultat
        self.pertes = []

    def save(self, update_fields=None):  # pragma: no cover - pk None
        raise AssertionError('un livrable ne doit RIEN enregistrer')


class _Patches:
    """Plusieurs ``mock.patch`` posés et retirés ENSEMBLE (``with`` ou
    ``start``/``stop``), comme un seul. Comme un ``mock.patch`` seul, ils
    rendent le mock du PREMIER (le matériel)."""

    def __init__(self, *patches):
        self._patches = patches

    def start(self):
        return [patch.start() for patch in self._patches][0]

    def stop(self):
        for patch in reversed(self._patches):
            patch.stop()

    def __enter__(self):
        return self.start()

    def __exit__(self, *exc):
        self.stop()
        return False


def _reglages_du_cas(calepinage):
    """ACAL48 — les réglages RÉELS de la société, plus la section
    ``simulation`` du cas (mode météo saisi). La simulation ET la lecture
    passent par elle : les réglages entrent dans l'empreinte de simulation
    (D-ACAL-21), un calcul fait sous d'autres réglages que la lecture serait
    — à juste titre — périmé."""
    reglages = dict(_PARAMETRES_REELS(calepinage) or {})
    reglages['simulation'] = copy.deepcopy(REGLAGES['simulation'])
    return reglages


def patch_materiel():
    """Injecte les fiches matériel du cas (le stock n'a pas de base ici) et
    la section ``simulation`` des réglages (ACAL48 : la même au calcul et à
    la lecture)."""
    return _Patches(
        mock.patch('apps.calepinage.services.electrique.resoudre_materiel',
                   return_value=MATERIEL),
        mock.patch('apps.calepinage.services.electrique.parametres_societe',
                   side_effect=_reglages_du_cas))


def _servi_frais(calepinage):
    """Le servi d'un résultat STOCKÉ tenu pour frais (essais de formes)."""
    stocke = getattr(calepinage, 'resultat', None)
    stocke = stocke if isinstance(stocke, dict) else {}
    return {'simulation_perimee': False, 'motif': '',
            'production': stocke.get('production'),
            'pertes': stocke.get('pertes') or []}


def patch_servi_frais():
    """ACAL217 — les essais de FORME de l'export CSV (refus nommés, colonnes,
    en-tête) n'ont pas de base : le verdict de fraîcheur est tenu pour frais
    et le servi relu du stocké. La fraîcheur elle-même est prouvée en HTTP sur
    la chaîne réelle (``test_acal_export_csv_fraicheur``)."""
    return mock.patch('apps.calepinage.selectors.resultat_servi',
                      side_effect=_servi_frais)


def calepinage_simule_reel(layout=None):
    """Un calepinage conçu, désigné, puis SIMULÉ — par les vrais écrivains.

    ``Calepinage.resultat`` porte alors ``entree_electrique``, ``simulation``,
    ``production``, ``pertes``… et NI ``pose`` NI ``electrique`` : ces deux
    blocs n'existent que dans le résultat SERVI.
    """
    pivot = PivotSansBase(copy.deepcopy(layout or LAYOUT_SIMULABLE))
    # ACAL298 — l'entrée valide les produits désignés DANS la société par
    # ``apps.stock.selectors.get_produit_scoped`` ; ce pivot n'a pas de base :
    # le catalogue de la société est simulé (les ids 1 et 2 y existent).
    catalogue = mock.patch('apps.stock.selectors.get_produit_scoped',
                           side_effect=lambda company, pk: object())
    with patch_materiel(), catalogue, pvgis_injoignable():
        enregistrer_entree(pivot, {'module_produit': 1, 'onduleur_produit': 2})
        # ACAL48 — les réglages sont ceux que la LECTURE verra
        # (``patch_materiel`` : réels + section simulation du cas).
        simuler_calepinage(pivot, client=_ClientRejoue(), materiel=MATERIEL,
                           enregistrer=True)
    return pivot


def modifier_la_conception(pivot):
    """Ajoute un module au premier pan SANS relancer la simulation."""
    pivot.roof_layout = copy.deepcopy(pivot.roof_layout)
    pivot.roof_layout['zones'][0]['geometry']['count'] += 1
    return pivot


def exiger_bibliotheques_pdf():
    """ACAL163/227 — saute l'essai quand WeasyPrint ou PyMuPDF manquent."""
    import importlib

    try:
        for bibliotheque in ('fitz', 'weasyprint'):
            importlib.import_module(bibliotheque)
    except Exception:  # bibliothèques natives absentes
        raise unittest.SkipTest('WeasyPrint ou PyMuPDF indisponible')


def texte_des_lignes_svg(svg):
    """T4-V1-006 — le texte LU d'une planche : le contenu de chaque ``<text>``,
    joint par un espace (une ligne du bandeau coupée à sa largeur se relit
    entière), entités décodées."""
    return ' '.join(html.unescape(t) for t in re.findall(r'<text[^>]*>([^<]*)</text>', svg))


def texte_de_svg(svg):
    """Le texte lu d'une feuille : balises retirees, lignes recollees."""
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', svg)).split())


def modules_dessines(svg):
    """Les polygones de MODULE (trait fin 0,15) d'une feuille de pan."""
    return re.findall(r'<polygon [^>]*stroke-width="0.15"[^>]*>', svg)


def fleches(svg):
    """Les polylignes des fleches de chaine d'une feuille, dans l'ordre."""
    return re.findall(r'<g class="fleche-chaine"[^>]*><polyline points="'
                      r'([^"]+)"', svg)


def pan_de_10_sur_6(pose='portrait'):
    """ACAL591 - un pan rectangulaire de 10 x 6 m (repere local, metres),
    plein sud, a plat, module 1,7 x 1,1 m dont la pose est ``pose``."""
    return {'repere': 'z1', 'libelle': 'Pan Sud',
            'points': [(0.0, 0.0), (10.0, 0.0), (10.0, 6.0), (0.0, 6.0)],
            'module_m': (1.7, 1.1), 'azimut_deg': 180.0, 'pente_deg': 0.0,
            'orientation_modules': pose, 'orientations_par_module': {},
            'modules': []}


def modules_aux_marges(pan, centres):
    from apps.calepinage.services.planche import coins_du_module

    pan['modules'] = list(centres)
    return [{'centre': c, 'coins': coins_du_module(pan, c)}
            for c in centres]


#: Marges voulues N 0,50 / S 0,60 / E 0,40 / O 0,30 pour un module PORTRAIT
#: (1,1 le long de la rangee, 1,7 dans la pente) : 4 modules aux quatre coins.
CENTRES_AUX_MARGES = [(0.85, 1.45), (9.05, 1.45), (0.85, 4.65), (9.05, 4.65)]


def boites_de_textes(svg):
    """ACAL1935 — la boîte (x0, y0, x1, y1, texte) de chaque ``<text>`` du SVG : largeur ≈ 0,6 × le corps
    par caractère (DejaVu Sans, comme les autres gardes de ce module), hauteur = le corps ; un texte
    tourné de −90° (cote verticale) échange les deux dimensions."""
    boites = []
    for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', svg):
        attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        corps = float(attrs.get('font-size', 3.2))
        x, y = float(attrs['x']), float(attrs['y'])
        texte = html.unescape(m.group(2))
        largeur, hauteur = 0.6 * corps * len(texte), corps
        ancre = attrs.get('text-anchor', 'start')
        debut = {'start': 0.0, 'middle': -largeur / 2.0, 'end': -largeur}[ancre]
        if 'rotate(-90' in attrs.get('transform', ''):
            boites.append((x - hauteur, y - debut - largeur, x, y - debut, texte))
        else:
            boites.append((x + debut, y - hauteur, x + debut + largeur, y, texte))
    return boites


def le_trait_croise_la_boite(a, b, boite, marge):
    """Vrai si le segment ``a``-``b``, epaissi de ``marge``, entre dans ``boite`` (x0, y0, x1, y1)."""
    for i in range(401):
        x, y = a[0] + (b[0] - a[0]) * i / 400.0, a[1] + (b[1] - a[1]) * i / 400.0
        if boite[0] - marge < x < boite[2] + marge and boite[1] - marge < y < boite[3] + marge:
            return True
    return False

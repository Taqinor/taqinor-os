"""CAL224 — borne de durée SERVEUR pour planche/note/DXF, sur un layout de
RÉFÉRENCE.

POURQUOI CETTE BORNE, ET PAS UNE AUTRE
---------------------------------------
Le chunk `roof-tool` a déjà son garde de nommage (frontend,
`build-tools/roof_tool_chunk_naming.test.mjs`) et le module a désormais son
budget de bundle (`features/calepinage/budget.test.mjs`) — mais rien ne
bornait le temps de COMPOSITION serveur des trois sorties que l'atelier
télécharge (planche SVG, note de calcul PDF, export DXF, `views/sorties.py`
CAL174/CAL175/CAL176). Une régression de complexité (une boucle O(n²) glissée
dans `geometrie_de_planche`, par exemple) ne casserait aucun test fonctionnel
existant — ceux-ci vérifient la FORME du résultat, jamais sa durée.

CE QUI EST MESURÉ, ET COMMENT (LA BORNE N'EST PAS DEVINÉE)
------------------------------------------------------------
Chaque essai chronomètre la fonction de COMPOSITION pure (jamais le rendu
WeasyPrint lui-même — ARC11, `core.pdf.render_pdf` a ses propres essais et
son temps dépend d'une bibliothèque système absente de certains postes ; le
chronométrer ici ferait un test flaky qui mesure autre chose que CE module).
Mesuré en LOCAL le 20/09/2026 sur ``LAYOUT`` (moyenne de 20 exécutions,
``time.perf_counter``) :

    * ``svg_de_planche``      : ~33 ms
    * ``octets_dxf``          : ~175 ms
    * ``html_de_note_calcul`` : ~2 ms

Les bornes ci-dessous laissent une marge large (≥ 3×) pour l'écart machine/CI
— un dépassement signale donc une VRAIE régression de complexité, pas un
poste plus lent. Reléver la borne exige de re-mesurer et de documenter la
nouvelle valeur (même discipline que ``frontend/scripts/check_bundle_budget.mjs``),
jamais un chiffre élargi « pour respirer ».

ACON51 (C-ACON-063) — la MÊME composition bornée aussi à 2 000 modules (4 pans
× 500, plafond admis le 23/10) : mesure du 08/11/2026 (sonde
``docs/audits/sondes/ACON/C-ACON-063.py``, deux runs, pile locale) —
géométrie + SVG ≈ 10 ms, ``octets_dxf`` 320-380 ms ; bornes = 3 × la mesure
(3 × 10 ms ; 3 × 380 ms). Le layout de 2 modules garde ses bornes.

24/12/2026 — la planche à 2 000 modules se juge sur le MEILLEUR de 20 appels et
non plus sur la moyenne de 5 (borne inchangée) : la CI lance les tests en
parallèle, et un appel interrompu par un voisin gonfle la moyenne (36,4 puis
32,8 ms en CI). Une régression de complexité ralentit TOUS les appels, donc
aussi le meilleur. Le même jour, la composition a été allégée (noms des pans,
modules sans emprise), sortie identique à l'octet.

Run :
    python manage.py test apps.calepinage.tests.test_cal224_perf -v2
"""
import hashlib
import math
import copy
import json
import pathlib
import random
import time

from django.test import SimpleTestCase

from apps.calepinage.services.export_dxf import octets_dxf
from apps.calepinage.services.note_calcul import (
    _construire_note_calcul,
    _html_de_note_calcul,
)
from apps.calepinage.services.planche import (
    CONTENU_IMPLANTATION,
    CONTENU_MASSE,
    CONTENU_POSE,
    CONTENU_TOITURE,
    geometrie_de_planche,
    svg_de_planche,
)

from .test_cal171_planche import LAYOUT

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
RESULTAT_ECHANTILLON = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_resultat.json')
    .read_text(encoding='utf-8'))['exemple']

SITE = {'ville': 'Bouskoura', 'adresse': 'Zone industrielle',
        'source': 'roof_point', 'pin': None, 'outline': None}

#: Bornes en secondes — MESURÉES (voir en-tête), avec une marge ≥ 3×.
BORNE_PLANCHE_S = 0.30
BORNE_DXF_S = 1.00
BORNE_NOTE_S = 0.15
#: ACON51 — bornes « 2 000 modules » (mesure 08/11/2026, voir en-tête).
BORNE_PLANCHE_2000_S = 0.03
BORNE_DXF_2000_S = 1.14

#: Nombre de répétitions pour amortir le bruit d'une seule mesure (la première
#: exécution paye l'import/JIT-like warmup de certains modules).
REPETITIONS = 5
#: Répétitions de la mesure au meilleur temps (borne serrée, voir en-tête).
REPETITIONS_MEILLEUR = 20


def _layout_synthetique(pans, par_pan):
    """ACON51 — ``pans`` pans de ``par_pan`` cellules réelles (grille 25 colonnes,
    pas 1,15 × 2,30 m), côte à côte, géoréférencés autour de Bouskoura."""
    m_lat, m_lng = 111320.0, 111320.0 * math.cos(math.radians(33.5))

    def deg(x, y):
        return [-7.6 + x / m_lng, 33.5 + y / m_lat]
    zones, x0 = [], 0.0
    largeur, hauteur = 25 * 1.15 + 2.0, math.ceil(par_pan / 25) * 2.30 + 2.0
    for p in range(pans):
        zones.append({'id': f'z{p + 1}', 'label': f'Pan {p + 1}', 'vertices': [
            deg(x0, 0), deg(x0 + largeur, 0), deg(x0 + largeur, hauteur), deg(x0, hauteur)],
            'geometry': {'azimuthDeg': 180.0, 'tiltDeg': 10.0, 'count': par_pan, 'origin': deg(x0, 0),
                         'panels': [{'cx': 1.575 + (i % 25) * 1.15, 'cy': 2.15 + (i // 25) * 2.30}
                                    for i in range(par_pan)]}})
        x0 += largeur + 5.0
    contour = [deg(0, 0), deg(x0, 0), deg(x0, hauteur), deg(0, hauteur)]  # [lng, lat]
    return {'version': 2, 'panelWatt': 550, 'zones': zones, 'outline': [[lat, lng] for lng, lat in contour]}


LAYOUT_2000 = _layout_synthetique(4, 500)


def _resultat():
    return copy.deepcopy(RESULTAT_ECHANTILLON)


def _chronometre(fonction, repetitions=REPETITIONS):
    """Le temps MOYEN d'un appel, après un tour de chauffe ignoré."""
    fonction()  # chauffe — hors mesure, comme tout micro-banc honnête.
    debut = time.perf_counter()
    for _ in range(repetitions):
        fonction()
    return (time.perf_counter() - debut) / repetitions


def _meilleur_temps(fonction, repetitions=REPETITIONS_MEILLEUR):
    """Le temps du MEILLEUR appel, après un tour de chauffe ignoré : ce que
    coûte le code, sans les interruptions de la machine."""
    fonction()  # chauffe — hors mesure.
    durees = []
    for _ in range(repetitions):
        debut = time.perf_counter()
        fonction()
        durees.append(time.perf_counter() - debut)
    return min(durees)


class PerfPlancheTest(SimpleTestCase):
    """La composition SVG de la planche — jamais le rendu WeasyPrint."""

    def test_svg_de_planche_reste_sous_la_borne_mesuree(self):
        geometrie = geometrie_de_planche(LAYOUT)
        moyenne = _chronometre(
            lambda: svg_de_planche(geometrie, titre='Référence CAL224',
                                   pied='Calepinage CAL224'))
        self.assertLess(
            moyenne, BORNE_PLANCHE_S,
            f'svg_de_planche : {moyenne * 1000:.1f} ms (moyenne sur '
            f'{REPETITIONS}) > borne {BORNE_PLANCHE_S * 1000:.0f} ms '
            '(mesure de référence 2026-09-20 : ~33 ms).')

    def test_geometrie_de_planche_seule_reste_sous_la_borne(self):
        """La PROJECTION (repère local, ENU) est le poste le plus sensible à
        une régression O(n²) sur un layout à plusieurs pans/obstacles."""
        moyenne = _chronometre(lambda: geometrie_de_planche(LAYOUT))
        self.assertLess(moyenne, BORNE_PLANCHE_S)

    def test_composition_a_2000_modules_reste_sous_la_borne(self):
        """ACON51 — géométrie + SVG d'un 4 × 500 (une boucle O(n²) échoue ici, pas à 2)."""
        meilleur = _meilleur_temps(lambda: svg_de_planche(
            geometrie_de_planche(LAYOUT_2000), titre='ACON51', pied='ACON51'))
        self.assertLess(meilleur, BORNE_PLANCHE_2000_S,
                        f'planche 2 000 modules : {meilleur * 1000:.1f} ms (mesure 08/11/2026 : ~10 ms).')


class PerfDxfTest(SimpleTestCase):
    def test_octets_dxf_reste_sous_la_borne_mesuree(self):
        geometrie = geometrie_de_planche(LAYOUT)
        moyenne = _chronometre(lambda: octets_dxf(geometrie))
        self.assertLess(
            moyenne, BORNE_DXF_S,
            f'octets_dxf : {moyenne * 1000:.1f} ms (moyenne sur '
            f'{REPETITIONS}) > borne {BORNE_DXF_S * 1000:.0f} ms '
            '(mesure de référence 2026-09-20 : ~175 ms).')

    def test_octets_dxf_a_2000_modules_reste_sous_la_borne(self):
        geometrie = geometrie_de_planche(LAYOUT_2000)
        moyenne = _chronometre(lambda: octets_dxf(geometrie))
        self.assertLess(moyenne, BORNE_DXF_2000_S,
                        f'DXF 2 000 modules : {moyenne * 1000:.1f} ms (mesure 08/11/2026 : 320-380 ms).')


class PerfNoteCalculTest(SimpleTestCase):
    """La composition HTML — jamais le rendu PDF (``core.pdf.render_pdf``,
    ARC11, ses propres essais couvrent sa durée)."""

    def test_note_calcul_reste_sous_la_borne_mesuree(self):
        def composer():
            note = _construire_note_calcul(_resultat(), site=SITE)
            return _html_de_note_calcul(note)

        moyenne = _chronometre(composer)
        self.assertLess(
            moyenne, BORNE_NOTE_S,
            f'note de calcul : {moyenne * 1000:.1f} ms (moyenne sur '
            f'{REPETITIONS}) > borne {BORNE_NOTE_S * 1000:.0f} ms '
            '(mesure de référence 2026-09-20 : ~2 ms).')


# ─── Lot 69 — parité à l'octet de la planche (32 dossiers, 96 feuilles) ───
# Parité à l'octet de la planche : 32 dossiers synthétiques, 96 feuilles.
#
# Les empreintes SHA-256 ci-dessous ont été relevées AVANT les optimisations de
# vitesse du lot 69 (24/12/2026) : une optimisation ne change aucun octet. Elles
# ne se refigent que si le DESSIN change volontairement (et ``VERSION_RENDU``
# monte alors avec lui).
#
# Les dossiers sont engendrés sans hasard de machine (``random.Random`` à
# graine fixe) : données de démonstration seulement, aucune base.
#
# Run :
#     python manage.py test apps.calepinage.tests.test_cal224_perf.PlancheAuMemeOctetTest

M_LAT = 111320.0
M_LNG = 111320.0 * math.cos(math.radians(33.5))

#: Modules par pan de chaque dossier (un nombre par pan).
TAILLES = (
    (1,), (2,), (7,), (12,), (40,), (3, 4), (10, 10), (25, 1), (60, 30),
    (8, 8, 8), (20, 0, 5), (100,), (50, 50, 50, 50), (500, 500, 500, 500),
    (1200,), (2000,), (5, 6), (14, 3, 9, 2), (33, 33), (200, 100), (0, 9),
    (16,), (24, 24, 24, 24, 24), (4, 4), (90,), (11, 13, 17), (300, 300),
    (6, 6, 6, 6, 6, 6), (75, 2), (1, 1, 1), (400,), (18, 22),
)


def _deg(x, y):
    return [-7.6 + x / M_LNG, 33.5 + y / M_LAT]


def _latlng(x, y):
    lng, lat = _deg(x, y)
    return [lat, lng]


def _rect(x0, y0, x1, y1):
    return [_deg(x0, y0), _deg(x1, y0), _deg(x1, y1), _deg(x0, y1)]


def _dossier(rang):
    """Le ``roof_layout`` de rang ``rang`` (déterministe)."""
    alea = random.Random(1000 + rang)
    zones, x0, hauteur_max = [], 0.0, 0.0
    for p, compte in enumerate(TAILLES[rang]):
        colonnes = 25 if compte > 100 else max(1, min(compte, alea.randint(3, 9)))
        lignes = max(1, math.ceil(compte / colonnes))
        pas_x = alea.choice((1.15, 1.2, 2.3))
        pas_y = alea.choice((2.3, 1.25, 1.05))
        largeur, hauteur = colonnes * pas_x + 3.0, lignes * pas_y + 3.0
        pose = alea.choice(('portrait', 'landscape', 'mixed', None, 'portrait'))
        panneaux = []
        for i in range(compte):
            panneau = {'cx': round(1.6 + (i % colonnes) * pas_x, 4),
                       'cy': round(1.8 + (i // colonnes) * pas_y, 4)}
            if pose == 'mixed':
                panneau['orient'] = alea.choice(('portrait', 'landscape'))
            if rang % 3 == 0:
                panneau['n'] = i + 1
                panneau['rangee'] = 'R%d' % (i // colonnes + 1)
            panneaux.append(panneau)
        geometry = {'count': compte, 'origin': _deg(x0, 0), 'panels': panneaux}
        if rang % 7 != 3 or p:
            geometry['azimuthDeg'] = alea.choice((180.0, 90.0, 270.0, 137.5, 0.0))
        if rang % 5 != 2:
            geometry['tiltDeg'] = alea.choice((0.0, 10.0, 15.0, 31.5))
        if pose:
            geometry['panelOrientation'] = pose
        zone = {'id': 'z%d' % (p + 1), 'vertices': _rect(x0, 0, x0 + largeur, hauteur),
                'geometry': geometry}
        if rang % 4 != 1 or p % 2:
            zone['label'] = alea.choice(('Pan %d', 'Toit Sud-%d', 'Aile <%d> & annexe')) % (p + 1)
        if p and rang % 9 == 4:
            zone['existant'] = True
        obstacles = []
        for k in range(alea.choice((0, 0, 1, 2, 3)) if rang % 6 else 2):
            est = x0 + alea.uniform(-0.5, largeur + 0.5)
            nord = alea.uniform(0.0, hauteur)
            lng, lat = _deg(est, nord)
            obstacle = {'id': 'obs-%d-%d' % (p + 1, k), 'centerLng': lng, 'centerLat': lat,
                        'lengthM': round(alea.uniform(0.3, 1.8), 2),
                        'widthM': round(alea.uniform(0.3, 1.8), 2),
                        'type': alea.choice(('cheminee', 'velux', 'acrotere', '')),
                        'provenance': alea.choice(('RELEVE', 'MESURE', 'ESTIME', ''))}
            if k == 1:
                obstacle.update(forme='cercle', rayonM=0.6)
            if k == 2:
                obstacle['heightM'] = 1.1
            obstacles.append(obstacle)
        if obstacles:
            zone['obstacles'] = obstacles
        zones.append(zone)
        x0 += largeur + alea.choice((0.5, 4.0, 9.0))
        hauteur_max = max(hauteur_max, hauteur)
    layout = {
        'version': 2, 'panelWatt': alea.choice((550, 720)), 'zones': zones,
        'outline': [_latlng(-1.0, -1.0), _latlng(x0, -1.0),
                    _latlng(x0, hauteur_max + 1.0), _latlng(-1.0, hauteur_max + 1.0)],
    }
    if rang % 8 == 5:
        layout['exclusionZones'] = [{
            'id': 'ex1', 'label': 'Zone technique', 'nature': 'INTERDITE',
            'vertices': _rect(0.5, 0.5, 2.5, 2.0)}]
    if rang % 10 == 7:
        layout['parcelle'] = [_latlng(-5.0, -5.0), _latlng(x0 + 5.0, -5.0),
                              _latlng(x0 + 5.0, hauteur_max + 5.0)]
    if rang % 11 == 6:
        layout['poseSurfaces'] = [{
            'id': 'champ', 'kind': 'sol', 'label': 'Champ au sol',
            'contourM': [[0, 0], [20, 0], [20, 12], [0, 12]],
            'engine': {'modules': 24, 'tables': [{'x0': 1, 'y0': 1, 'x1': 9, 'y1': 3},
                                                 {'x0': 1, 'y0': 6, 'x1': 9, 'y1': 8}]}}]
    return layout


def _teinter(geometrie):
    """Des chaînes de 10 modules, la dernière sans chaîne (plan de pose câblé)."""
    pans, rang = [], 0
    for pan in geometrie['pans']:
        teintes = []
        for _ in pan['modules']:
            chaine = rang // 10
            teintes.append((None, None) if chaine % 5 == 4 else
                           (chaine, 'rgb(36, %d, 214)' % (40 + chaine % 6 * 30)))
            rang += 1
        pans.append(dict(pan, chaines_modules=teintes))
    return dict(geometrie, pans=pans, legende_chaines={
        'chaines': [(1, 'rgb(36, 40, 214)', min(10, rang))], 'non_raccordes': 0})


def _feuilles(rang):
    """Les trois feuilles ``(nom, svg)`` du dossier de rang ``rang``."""
    geometrie = geometrie_de_planche(_dossier(rang))
    options = {'titre': 'Dossier <%d> & démonstration' % rang,
               'sous_titre': 'Données de démonstration',
               'bandeau': ('Ligne du bandeau : onduleur de démonstration',),
               'pied': 'Émis le 24/12/2026', 'interne': rang % 2 == 0,
               'piece_client': rang % 13 == 2}
    troisieme = CONTENU_TOITURE if rang % 2 else CONTENU_MASSE
    pose = _teinter(geometrie) if rang % 3 == 1 else geometrie
    return (
        (CONTENU_IMPLANTATION, svg_de_planche(
            geometrie, contenu=CONTENU_IMPLANTATION, **options)),
        (CONTENU_POSE, svg_de_planche(pose, contenu=CONTENU_POSE, **options)),
        (troisieme, svg_de_planche(geometrie, contenu=troisieme, **options)),
    )


def empreintes():
    """``[(rang, sha_implantation, sha_pose, sha_troisieme)]`` du code courant."""
    return [(rang,) + tuple(hashlib.sha256(svg.encode('utf-8')).hexdigest()[:20]
                            for _, svg in _feuilles(rang))
            for rang in range(len(TAILLES))]


class PlancheAuMemeOctetTest(SimpleTestCase):
    def test_les_96_feuilles_sont_identiques_a_l_octet(self):
        self.assertEqual(len(TAILLES), len(EMPREINTES))
        for rang, *attendues in EMPREINTES:
            with self.subTest(dossier=rang):
                obtenues = [hashlib.sha256(svg.encode('utf-8')).hexdigest()[:20]
                            for _, svg in _feuilles(rang)]
                self.assertEqual(obtenues, attendues)


EMPREINTES = (
    (0, '500b65f23a05daa6cdda', 'c330a8dab68351dcc6fe', 'd4664e91a51794e327a1'),
    (1, '6adf0f524ccc22632d4f', '668822c16edb592ae2a8', '4ada00dc5dd6e64c0424'),
    (2, '6c6d38c41980578adc33', 'ad8d0fd56abc9056dbc4', '787c398de47c4f2d9377'),
    (3, 'e2e7b91b0910c53cdc9f', 'ad1adaf8688ab1ac56a5', '291964c23b8bb407acb3'),
    (4, '1aa0b6c2a5747f3da45c', '582bcce6da4fe2979156', 'ade88fb7f1d46d475938'),
    (5, '513fc84ca5299b7fe6f3', '43ffc6ae033b34fb6c55', '5894e6e2778f306d0968'),
    (6, '0dbc93693cfb4a29ce49', '73eefefdc6623ccdbd06', '486961737bd4f460bc00'),
    (7, '1e7f1b8913e2a04d4dd9', '2d7b2c2b08f38da32aa0', '6e6eebba7b14cc341f77'),
    (8, 'abe8648e2c78606dfe24', 'c4792c50546ebb9460cc', 'f6f88a187862c1e218e8'),
    (9, 'e49aadfe42a2806a86b7', 'b66240856b50130df858', '256add25d39e97e36732'),
    (10, 'c03195069c98f47e26fe', '3060f06aa224489339b7', '9f2afa87db83f65f0f89'),
    (11, '4cd5901911aa9083c076', '98663b71aa178bf1e733', '40f7a8ed0149fac71dd4'),
    (12, 'd287bd47e190b8bc049c', 'bdef1ca09f6ec6e36c4b', '8a07278f8915f2cc1b25'),
    (13, 'b0df59ff8c6f80c18201', 'dd294824ccf1a82187cd', 'a2463d526ae91f9eef8f'),
    (14, '08f14197f05c07d7a197', '895eb394c6d391677833', '71e29cca7c5afb46ec96'),
    (15, '90138202b893cb32980f', 'fea679becf801e6e327c', 'b7eb184c252526c524f1'),
    (16, '4fb2b73c865de02daa5a', '356536bd39813ca361ef', '0bcaac08b0cf409b37ff'),
    (17, '4db8660b0abe7af377ea', '9dc3f603869a7da48548', '867c15830e2326efa1cb'),
    (18, 'f9b186b5449d348b4ab2', '28021feb8ecb2b4fd946', '1e0075caec5d58980e36'),
    (19, '6c9b27c6e475624e34b5', 'fe860ecca0c391ae1304', '04b964ea046c7c87583d'),
    (20, 'bd912ca9057ab4b34f61', '692550e582f19f89976c', '1ea8d5c463a54f4f236a'),
    (21, '493bf26f7dc6f2fb72ea', 'ace77a100915849661ab', '824e5d6d8f52bb3eca06'),
    (22, '4f3775d148a52b36181b', '148c7e9890acf5a47fcc', '702c83cd2a2daee5aeda'),
    (23, 'be4a2f18470fd8a58c3c', '3c96ac3a4eb2267f13e8', '5d65a8701b5c25197c62'),
    (24, 'f93089c3a24661fba530', 'd2f33b7c3779707cee00', 'b543746532e4a70e258d'),
    (25, 'e44e15a21d4f5b2ade96', '67f256fd69c1dcaf334a', '148d17fc1816670f14f1'),
    (26, '1ded7ab91b824f1dae24', '201081becd1f2748fade', 'dc8c6a7eba42a1ace9cb'),
    (27, '27867e15106d98e9dd86', 'b4fa6e65e30ad91274a8', '0abef190649a37623036'),
    (28, 'd9c48f0fc90fc089db00', 'a6841843680cba1c49c7', '28b82e096930bba9afe2'),
    (29, '6980b294965e9d21b213', 'a15a6b6f0dcddefc9881', '86535e7098b1444a1ce6'),
    (30, '3f18b206acbf6690dbe3', '189faefecba233d7ed4d', 'e219ded3b8a4507d57bf'),
    (31, 'b81e5502c1f59bc41e61', '303642d44ead79463e93', '5a5d17fd67249aef15a4'),
)

"""ACAL61 — le compte des surfaces de pose, partout le même.

Constat : ``chaines.pans_poses`` et ``production._pans_du_layout`` relisaient
chacun ``zones[]`` à leur façon — un champ au sol (``poseSurfaces``) y valait
0 module (la chaîne électrique, la bloc de pose et les livrables l'ignoraient)
et le compte d'un pan non pavé pouvait diverger d'un lecteur à l'autre.

Ils sont désormais deux adaptateurs MINCES de
``apps.ventes.services.pans_du_document`` (LA primitive, D-ACAL-5) : un champ
au sol de 340 modules vaut 340 partout, un pan non pavé vaut 0 partout.

Run :
    python manage.py test apps.calepinage.tests.test_acal_compte_surfaces_pose_partout -v2
"""
from __future__ import annotations

import copy
import io
from types import SimpleNamespace
from unittest import mock

from django.core.management import CommandError, call_command
from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext

from apps.calepinage.services.chaines import _pans_poses
from apps.calepinage.services.production import _pans_du_layout
from apps.ventes.services import pans_du_document

SOL_340 = {
    'version': 2,
    'zones': [],
    'poseSurfaces': [{
        'id': 'champ-1', 'kind': 'sol', 'label': 'Champ sud',
        'moduleWc': 550, 'tiltDeg': 20, 'rowAzimuthDeg': 90,
        'engine': {'modules': 340},
    }],
}

PAN_NON_PAVE = {
    'version': 2,
    'zones': [{'id': 'z1', 'label': 'Pan sud', 'neededPanels': 12,
               'pitchDeg': 30, 'facingAzimuthDeg': 180}],
}


class CompteSurfacesPosePartoutTest(SimpleTestCase):

    def test_sol_seul_340_partout(self):
        # Témoin du niveau 14 (la lecture « rangée + 90 ») : joué EXPLICITEMENT
        # à 14 ; la face lue telle quelle au niveau 15 est tenue par
        # ``ConventionFaceTest``.
        with _au_niveau_14():
            self._sol_seul_340_partout()

    def _sol_seul_340_partout(self):
        primitive = pans_du_document(SOL_340)
        self.assertEqual([p['modules'] for p in primitive], [340])

        chaines = _pans_poses(SOL_340)
        self.assertEqual(len(chaines), 1)
        self.assertEqual(chaines[0].modules, 340)
        self.assertEqual(chaines[0].label, 'Champ sud')
        # Azimut de FACE = rangée + 90 (défaut gravé du contrat).
        self.assertEqual(chaines[0].azimut_deg, 180.0)
        self.assertEqual(chaines[0].inclinaison_deg, 20.0)
        self.assertEqual(chaines[0].source_orientation, 'geometrie')

        production = _pans_du_layout(SOL_340)
        self.assertEqual(sum(p['modules'] for p in production), 340)
        self.assertEqual(production[0]['kwc'], 187.0)
        self.assertEqual(production[0]['azimut_deg'], 180.0)

        # Le même compte que la primitive, à l'unité près, des deux côtés.
        self.assertEqual(sum(p.modules for p in chaines),
                         sum(p['modules'] for p in primitive))

    def test_pan_non_pave_zero_partout(self):
        primitive = pans_du_document(PAN_NON_PAVE)
        self.assertEqual([p['modules'] for p in primitive], [0])

        # neededPanels n'est JAMAIS un compte posé : rien à chaîner.
        self.assertEqual(_pans_poses(PAN_NON_PAVE), ())

        production = _pans_du_layout(PAN_NON_PAVE)
        self.assertEqual([p['modules'] for p in production], [0])
        self.assertIsNone(production[0]['kwc'])

    def test_orientation_saisie_du_toit(self):
        layout = {'version': 2, 'zones': [{
            'id': 'z1', 'label': 'Pan est', 'pitchDeg': 15,
            'facingAzimuthDeg': 90, 'geometry': {'count': 8}}]}

        pan, = _pans_poses(layout)

        self.assertEqual(pan.modules, 8)
        self.assertEqual(pan.azimut_deg, 90.0)
        self.assertEqual(pan.source_orientation, 'saisie')


class UneSurfaceNEstComptee1FoisTest(SimpleTestCase):
    """ACAL984 (5) — zone + champ au sol : 42 + 176 = 218, chacune UNE fois,
    pour la primitive, la chaîne et la production."""

    LAYOUT = {
        'version': 2, 'panelWatt': 720,
        'zones': [{'id': 'z1', 'label': 'Zone 1', 'pitchDeg': 20,
                   'facingAzimuthDeg': 180,
                   'geometry': {'azimuthDeg': 180.0, 'tiltDeg': 20.0,
                                'panels': [{'cx': float(i), 'cy': 1.0}
                                           for i in range(42)]}}],
        'poseSurfaces': [{
            'id': 'champ-1', 'kind': 'sol', 'label': 'Champ au sol 1',
            'moduleWc': 550, 'tiltDeg': 20, 'rowAzimuthDeg': 90,
            'engine': {'modules': 176}}],
    }

    def test_218_egal_42_plus_176_chaque_surface_une_fois(self):
        pans = pans_du_document(self.LAYOUT)
        self.assertEqual([(p['cle'], p['modules']) for p in pans],
                         [('z1', 42), ('champ-1', 176)])
        self.assertEqual(sum(p['modules'] for p in pans), 218)

        chaines = _pans_poses(self.LAYOUT)
        self.assertEqual(sorted(p.modules for p in chaines), [42, 176])
        self.assertEqual(sum(p.modules for p in chaines), 218)
        production = _pans_du_layout(self.LAYOUT)
        self.assertEqual(sum(p['modules'] for p in production), 218,
                         'production : une surface comptée 0 ou 2 fois')

    def test_acal984_le_devis_chiffre_218_modules(self):
        """ACAL984 (5) — le total de modules CHIFFRÉS par le devis (lire_layout) = 218 = 42 + 176."""
        from apps.ventes.domain.geometrie import lire_layout
        lecture = lire_layout(self.LAYOUT)
        self.assertEqual(lecture.compte, 218)
        self.assertEqual(sorted(p['modules'] for p in lecture.pans), [42, 176])


def _surface(kind, azimut, ident='s1'):
    return {'version': 2, 'zones': [], 'poseSurfaces': [
        {'id': ident, 'kind': kind, 'rowAzimuthDeg': azimut}]}


class EcartsAzimutSurfacesTest(SimpleTestCase):
    """ACAL1194 — la liste montrée à Reda avant ACAL921, sans base."""

    def _ecarts(self, layout):
        from apps.calepinage.management.commands.acal_dryrun_azimut_surfaces \
            import ecarts_azimut_surfaces
        return ecarts_azimut_surfaces(layout)

    def test_sol_180_lu_270_aujourd_hui_180_apres(self):
        ligne, = self._ecarts(_surface('sol', 180))
        self.assertEqual((ligne['saisi'], ligne['face_aujourdhui'],
                          ligne['face_apres']), (180.0, 270.0, 180.0))
        self.assertEqual((ligne['surface'], ligne['genre']), ('s1', 'sol'))
        # La règle recopiée est bien celle du lecteur d'aujourd'hui.
        layout = _surface('sol', 180)
        layout['poseSurfaces'][0].update(moduleWc=550, engine={'modules': 2})
        # « aujourd'hui » = le lecteur d'avant la bascule, donc le niveau 14.
        with _au_niveau_14():
            pan, = pans_du_document(layout)
        self.assertEqual(pan['azimut_deg'], ligne['face_aujourdhui'])

    def test_facade_90_lue_180_aujourd_hui_90_apres(self):
        ligne, = self._ecarts(_surface('facade', 90))
        self.assertEqual((ligne['face_aujourdhui'], ligne['face_apres']),
                         (180.0, 90.0))

    def test_surface_sans_azimut_numerique_rien(self):
        for valeur in (None, '180', True):
            self.assertEqual(self._ecarts(_surface('sol', valeur)), [])
        self.assertEqual(self._ecarts(PAN_NON_PAVE), [])
        self.assertEqual(self._ecarts(None), [])

    def test_sans_dry_run_refuse_avant_toute_lecture(self):
        with self.assertRaises(CommandError) as refus:
            call_command('acal_dryrun_azimut_surfaces', stdout=io.StringIO())
        self.assertIn('ajoutez --dry-run', str(refus.exception))


def _au_niveau_15():
    """ACAL921 — le niveau de règles 15 (``REGLES_POSE_REELLE_2111``) rendu
    COURANT, comme la bascule ACAL1001 le fera."""
    return mock.patch('apps.ventes.domain.regles_calcul.REGLES_COURANTES', 15)


def _au_niveau_14():
    """Le niveau 14 (``REGLES_SENSIBILITES_1911``) rendu courant : les
    témoins de la lecture d'avant ACAL921 le jouent EXPLICITEMENT."""
    return mock.patch('apps.ventes.domain.regles_calcul.REGLES_COURANTES', 14)


def _surface_posee(kind, azimut):
    layout = _surface(kind, azimut)
    layout['poseSurfaces'][0].update(moduleWc=550, tiltDeg=20,
                                     engine={'modules': 10})
    return layout


class ConventionFaceTest(SimpleTestCase):
    """ACAL921 — ``rowAzimuthDeg`` est l'azimut de FACE (180 = sud), lu sans
    + 90 dès que le niveau 15 est courant ; au niveau 14, lecture d'avant."""

    def test_sol_180_face_180_dans_pans_production_chaines(self):
        layout = _surface_posee('sol', 180)
        with _au_niveau_15():
            pan, = pans_du_document(layout)
            production, = _pans_du_layout(layout)
            chaine, = _pans_poses(layout)
        self.assertEqual((pan['azimut_deg'], production['azimut_deg'],
                          chaine.azimut_deg), (180.0, 180.0, 180.0))

    def test_facade_et_ombriere_gardent_leur_valeur(self):
        with _au_niveau_15():
            for kind, valeur in (('facade', 90), ('ombriere', 180),
                                 ('sol', 0)):
                pan, = pans_du_document(_surface_posee(kind, valeur))
                self.assertEqual(pan['azimut_deg'], float(valeur), kind)

    def test_niveau_14_lecture_d_avant_inchangee(self):
        with _au_niveau_14():
            pan, = pans_du_document(_surface_posee('sol', 180))
        self.assertEqual(pan['azimut_deg'], 270.0)

    def test_balayage_ecrit_la_face(self):
        from apps.calepinage.services.balayage import _appliquer_point

        layout = _surface_posee('sol', 90)
        for porte, ecrit in ((_au_niveau_15, 180.0),
                             (_au_niveau_14, 90.0)):
            with porte():
                copie = _appliquer_point(layout, 's1', {'azimut_deg': 180.0})
                pan, = pans_du_document(copie)
            self.assertEqual(copie['poseSurfaces'][0]['rowAzimuthDeg'], ecrit)
            self.assertEqual(pan['azimut_deg'], 180.0)

    def test_simulation_rangee_avant_servie_perimee(self):
        from .test_acal_empreinte_simulation import _servi, _simuler

        # Un champ au sol rangé au niveau 14, servi au niveau 15 : périmé.
        with _au_niveau_14():
            pivot = _pivot_avec_surface()
            _simuler(pivot)
            self.assertFalse(_servi(pivot)['simulation_perimee'])
        with _au_niveau_15():
            self.assertTrue(_servi(pivot)['simulation_perimee'])

    def test_toit_seul_range_avant_reste_servi(self):
        """Sans surface de pose, les deux lectures simulent la même chose : la
        bascule ne périme pas la simulation d'un toit seul (sa perte
        d'ombrage reste servie au devis)."""
        from .test_acal_empreinte_simulation import _pivot_simule, _servi

        with _au_niveau_14():
            pivot = _pivot_simule()
        with _au_niveau_15():
            self.assertFalse(_servi(pivot)['simulation_perimee'])


def _pivot_avec_surface(regles_du_devis=None):
    """Un pivot (aucun ORM) : le toit de ``LAYOUT`` + un champ au sol saisi
    à 90, lié à un devis de niveau ``regles_du_devis`` (``None`` : sans devis)."""
    from .test_calx5_simulation import LAYOUT, _Calepinage

    layout = copy.deepcopy(LAYOUT)
    layout['poseSurfaces'] = _surface_posee('sol', 90)['poseSurfaces']
    pivot = _Calepinage(layout=layout)
    if regles_du_devis is not None:
        pivot.devis_id = 7
        pivot.devis = SimpleNamespace(regles_calcul=regles_du_devis)
    return pivot


class FaceSuitLeNiveauDuDevisTest(SimpleTestCase):
    """Point C (ACAL921, bascule du niveau 15) — dans la simulation du
    calepinage, la lecture de ``rowAzimuthDeg`` suit le niveau du DEVIS
    porté ; le niveau courant seulement sans devis. Un devis de niveau 14
    re-simulé après la bascule lit exactement comme avant."""

    def _par_pan(self, pivot):
        return [(p.get('pan'), p.get('azimut_deg'), p.get('p50_kwh'))
                for p in pivot.resultat['production']['par_pan']]

    def _devis_lie(self, regles):
        """Le devis lié, relu par la porte ``ventes.selectors`` (aucun ORM)."""
        return mock.patch('apps.ventes.selectors.get_devis_by_pk',
                          return_value=SimpleNamespace(regles_calcul=regles,
                                                       company_id=None))

    def test_devis_14_resimule_apres_bascule_lit_comme_avant(self):
        from .test_acal_empreinte_simulation import _simuler

        with self._devis_lie(14):
            avant = _pivot_avec_surface(14)
            _simuler(avant)  # niveau 14 courant : la lecture d'avant (+ 90)
            apres = _pivot_avec_surface(14)
            with _au_niveau_15():
                # Déjà simulé avant la bascule : l'empreinte ne bouge pas.
                self.assertTrue(_simuler(avant)['deja_calcule'])
                _simuler(apres)
        with _au_niveau_15():
            sans_devis = _pivot_avec_surface()
            _simuler(sans_devis)
        self.assertEqual(self._par_pan(apres), self._par_pan(avant))
        self.assertEqual(self._par_pan(avant)[1][1], 180.0)  # 90 + 90 : la lecture d'avant
        self.assertEqual(apres.resultat['simulation']['hash_entree'],
                         avant.resultat['simulation']['hash_entree'])
        # Sans devis, le niveau courant (15) : la face saisie (90).
        self.assertEqual(self._par_pan(sans_devis)[1][1], 90.0)

    def test_devis_15_lit_la_face_saisie_meme_niveau_courant_14(self):
        from .test_acal_empreinte_simulation import _simuler

        devis_15 = _pivot_avec_surface(15)
        with self._devis_lie(15):
            _simuler(devis_15)
        with _au_niveau_15():
            reference = _pivot_avec_surface()
            _simuler(reference)
        self.assertEqual(self._par_pan(devis_15), self._par_pan(reference))

    def test_toit_seul_ne_lit_pas_le_devis_porte(self):
        """CALX390 (budgets de requêtes) — la face du devis porté n'est lue que par une
        surface de pose : un toit seul simulé ne relit pas son devis (aucune
        requête de plus qu'avant la bascule) ; une surface la lit, et lit la face du devis."""
        from apps.calepinage.services import layout as module_layout

        from .test_acal_empreinte_simulation import _simuler
        from .test_calx5_simulation import LAYOUT, _Calepinage

        toit = _Calepinage(layout=copy.deepcopy(LAYOUT))
        toit.devis_id = 7
        avec_surface = _pivot_avec_surface(14)
        with self._devis_lie(14), mock.patch.object(module_layout, 'face_saisie_du_calepinage',
                                                    wraps=module_layout.face_saisie_du_calepinage) as lue:
            _simuler(toit)
            self.assertEqual(lue.call_count, 0)  # mutant « face lue d'avance » : rouge
            with _au_niveau_15():
                _simuler(avec_surface)
            self.assertGreater(lue.call_count, 0)
        self.assertEqual(self._par_pan(avec_surface)[1][1], 180.0)  # devis 14 : 90 + 90

    def test_balayage_ecrit_au_niveau_du_devis(self):
        from apps.calepinage.services.balayage import _appliquer_point

        layout = _surface_posee('sol', 90)
        with _au_niveau_15():
            copie = _appliquer_point(layout, 's1', {'azimut_deg': 180.0},
                                     face_saisie=False)
            pan, = pans_du_document(copie, face_saisie=False)
        self.assertEqual(copie['poseSurfaces'][0]['rowAzimuthDeg'], 90.0)
        self.assertEqual(pan['azimut_deg'], 180.0)


class CommandeAzimutSurfacesTest(TestCase):
    """ACAL1194 — la commande refuse sans --dry-run et n'écrit jamais."""

    def setUp(self):
        from authentication.models import Company

        from apps.calepinage.models import Calepinage
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        self.company = Company.objects.create(nom='Azimut Co',
                                              slug='azimut-co-1194')
        client = Client.objects.create(company=self.company, nom='Client')
        self.devis = Devis.objects.create(company=self.company, client=client,
                                          reference='DEV-202611-1194')
        self.oriente = Calepinage.objects.create(
            company=self.company, client=client, devis=self.devis,
            titre='Champ', roof_layout=_surface('sol', 180, 'champ-1'))
        Calepinage.objects.create(company=self.company, client=client,
                                  titre='Toit', roof_layout=PAN_NON_PAVE)

    def test_dry_run_liste_sans_ecrire(self):
        sortie = io.StringIO()
        with CaptureQueriesContext(connection) as requetes:
            call_command('acal_dryrun_azimut_surfaces', '--dry-run',
                         '--company', 'azimut-co-1194', stdout=sortie)
        ecritures = [r['sql'] for r in requetes.captured_queries
                     if r['sql'].lstrip().upper().startswith(
                         ('INSERT', 'UPDATE', 'DELETE'))]
        self.assertEqual(ecritures, [])
        lignes = sortie.getvalue().splitlines()
        self.assertEqual(lignes[0],
                         'DRY-RUN ACAL1194 (lecture seule) — aucune écriture')
        self.assertIn('%s | champ-1 (sol) | 180 | 270 | 180 | %s (%s)' % (
            self.oriente.pk, self.devis.pk, self.devis.statut), lignes)
        self.assertIn('1 surface(s) sur 1 calepinage(s) concernés.', lignes)
        self.assertIn('Devis liés par statut : %s 1.' % self.devis.statut,
                      lignes)

    def _fixture(self, n):
        from apps.calepinage.models import Calepinage
        client = self.oriente.client
        for i in range(n):
            Calepinage.objects.create(
                company=self.company, client=client, titre='Champ %d' % i,
                roof_layout=_surface('sol', 90, 'champ-%d' % i))

    def _lancer(self):
        sortie = io.StringIO()
        with CaptureQueriesContext(connection) as requetes:
            call_command('acal_dryrun_azimut_surfaces', '--dry-run',
                         '--company', 'azimut-co-1194', stdout=sortie)
        return sortie.getvalue().splitlines(), requetes

    def test_lecture_par_lots_courts_sans_curseur_tenu(self):
        """Aucun ``iterator()`` (curseur serveur tenu pendant le calcul) :
        les ids puis des tranches, chacune lue en entier avant le calcul."""
        from django.db.models import QuerySet
        from apps.calepinage.management.commands import (
            acal_dryrun_azimut_surfaces as commande)
        self._fixture(4)  # 5 calepinages orientés + 1 toit
        with mock.patch.object(QuerySet, 'iterator',
                               side_effect=AssertionError('curseur tenu')):
            with mock.patch.object(commande, 'TAILLE_LOT', 2):
                lignes, requetes = self._lancer()
        lectures = [r['sql'] for r in requetes.captured_queries
                    if 'calepinage_calepinage' in r['sql']
                    and r['sql'].lstrip().upper().startswith('SELECT')]
        # 1 requête d'ids + ceil(6 / 2) tranches
        self.assertEqual(len(lectures), 1 + 3)
        self.assertIn('5 surface(s) sur 5 calepinage(s) concernés.', lignes)

    def test_un_calepinage_qui_leve_est_ecarte_et_la_suite_continue(self):
        from apps.calepinage.management.commands import (
            acal_dryrun_azimut_surfaces as commande)
        self._fixture(2)
        vrai = commande.ecarts_azimut_surfaces

        def faux(layout):
            if (layout.get('poseSurfaces') or [{}])[0].get('id') == 'champ-0':
                raise ValueError('mise en page illisible')
            return vrai(layout)

        with mock.patch.object(commande, 'ecarts_azimut_surfaces', faux):
            lignes, _ = self._lancer()
        ecarte = [ligne for ligne in lignes if ligne.startswith('écarté')]
        self.assertEqual(len(ecarte), 1)
        self.assertIn('calepinage ', ecarte[0])
        self.assertIn('mise en page illisible', ecarte[0])
        self.assertIn('2 surface(s) sur 2 calepinage(s) concernés.', lignes)
        self.assertIn('1 calepinage(s) écarté(s).', lignes)

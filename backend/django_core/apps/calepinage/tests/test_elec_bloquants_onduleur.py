"""CAL128 — les contraintes onduleur BLOQUANTES remontent jusqu'au plan.

Trois cas, et la frontière entre les deux premiers est la leçon de l'incident
DEV-202608-0016 :

* **bloquant** — l'Isc cumulé d'une entrée dépasse le courant de
  court-circuit PUBLIÉ par la fiche : le montage sort de ce que le
  constructeur garantit, le dossier ne se publie pas ;
* **alerte** — l'Imp cumulé dépasse le courant d'entrée admissible : ça
  s'installe, ça écrête, ça produit moins. Ce n'est pas un blocage ;
* **fiche muette** — aucun verdict. Ni faux vert, ni faux rouge : le silence,
  avec la liste de ce qui manque.

Run :
    python manage.py test apps.calepinage.tests.test_elec_bloquants_onduleur -v2
"""
from decimal import Decimal as D

from django.test import SimpleTestCase, TestCase

from apps.calepinage.services.electrique import (
    PublicationBloquee, evaluation_electrique, garde_publication,
)

MODULE = {
    'vmp_v': 41.5, 'voc_v': 49.6, 'isc_a': 18.4, 'imp_a': 17.1,
    'pmax_wc': 710.0, 'temp_coeff_voc_pct_c': -0.27,
    'temp_coeff_pmax_pct_c': -0.35,
}
ONDULEUR = {
    'n_mppt': 1, 'mppt_v_min': 150.0, 'mppt_v_max': 800.0,
    'v_max_abs': 1000.0, 'i_max_mppt_a': 26.0, 'ac_kw': 20.0, 'phases': 3,
}


class _Calepinage:
    """Le strict minimum lu par le service — aucun ORM, aucune base."""

    pk = 7
    statut = 'brouillon'

    def __init__(self, modules):
        self.roof_layout = {'version': 2, 'zones': [
            {'label': 'PAN-A', 'geometry': {
                'count': modules, 'azimuthDeg': 180.0, 'tiltDeg': 15.0}}]}
        self.resultat = {'entree_electrique': {
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0}}
        self.company = None


def _materiel(**onduleur):
    return {
        'module': MODULE, 'onduleur': dict(ONDULEUR, **onduleur),
        'optimiseur': None,
        'designations': {'module': 'Module d essai',
                         'onduleur': 'Onduleur d essai', 'optimiseur': ''},
        'absents': (),
    }


class VerdictBloquantTest(SimpleTestCase):
    """Isc publié dépassé : bloquant, et le message NOMME tout."""

    def test_isc_cumule_au_dessus_du_publie_bloque(self):
        # 24 modules sur UNE entrée MPPT → 2 chaînes en parallèle,
        # Isc cumulé 36,8 A face aux 26 A publiés par la fiche.
        evaluation = evaluation_electrique(
            _Calepinage(24), materiel=_materiel(isc_max_mppt_a=26.0))

        self.assertEqual(evaluation['verdict'], 'bloquant')
        self.assertFalse(evaluation['publiable'])
        message = evaluation['bloquants'][0]
        self.assertIn('Isc', message)
        self.assertIn('MPPT 1', message)
        self.assertIn('PAN-A', message)
        self.assertIn('CH1, CH2', message)
        self.assertIn('Onduleur d essai', message)

    def test_la_publication_est_refusee_et_le_refus_porte_les_bloquants(self):
        calepinage = _Calepinage(24)

        with self.assertRaises(PublicationBloquee) as capture:
            garde_publication_materiel(calepinage,
                                       _materiel(isc_max_mppt_a=26.0))

        self.assertTrue(capture.exception.bloquants)
        self.assertIn('Isc', capture.exception.bloquants[0])
        # Le statut n'est PAS touché : la garde refuse, elle ne rétrograde pas.
        self.assertEqual(calepinage.statut, 'brouillon')


def garde_publication_materiel(calepinage, materiel):
    """``garde_publication`` avec matériel injecté (aucune base de données).

    La garde de production lit le matériel par le sélecteur du stock ; ici on
    lui donne les mêmes blocs de fiche, pour tester la RÈGLE sans base.
    """
    evaluation = evaluation_electrique(calepinage, materiel=materiel)
    if evaluation['publiable']:
        return evaluation
    raise PublicationBloquee(
        'Publication refusée', bloquants=(evaluation['bloquants']
                                          or evaluation['manquantes']))


class VerdictAlerteTest(SimpleTestCase):
    """Imp dépassé : ça écrête, ça ne bloque pas."""

    def test_imp_cumule_alerte_mais_ne_bloque_pas(self):
        evaluation = evaluation_electrique(
            _Calepinage(24),
            materiel=_materiel(i_max_mppt_a=20.0, isc_max_mppt_a=45.0))

        self.assertEqual(evaluation['verdict'], 'alerte')
        self.assertTrue(evaluation['publiable'])
        self.assertEqual(evaluation['bloquants'], [])
        self.assertIn('écrêtage permanent', '\n'.join(evaluation['alertes']))

    def test_champ_conforme(self):
        evaluation = evaluation_electrique(
            _Calepinage(12), materiel=_materiel(isc_max_mppt_a=45.0))

        self.assertEqual(evaluation['verdict'], 'conforme')
        self.assertTrue(evaluation['publiable'])
        self.assertEqual(evaluation['alertes'], [])


class FicheMuetteTest(SimpleTestCase):
    """Fiche incomplète ⇒ SILENCE, jamais un faux vert."""

    def test_onduleur_sans_tension_maximale_ne_rend_aucun_verdict(self):
        materiel = _materiel()
        materiel['onduleur'] = {cle: valeur
                                for cle, valeur in materiel['onduleur'].items()
                                if cle != 'v_max_abs'}

        evaluation = evaluation_electrique(_Calepinage(24),
                                           materiel=materiel)

        self.assertEqual(evaluation['verdict'], 'indetermine')
        self.assertFalse(evaluation['publiable'])
        self.assertEqual(evaluation['bloquants'], [])
        self.assertEqual(evaluation['alertes'], [])
        self.assertIn('onduleur : tension DC maximale absolue',
                      evaluation['manquantes'])

    def test_materiel_non_designe_ne_rend_aucun_verdict(self):
        vide = {'module': {}, 'onduleur': {}, 'optimiseur': None,
                'designations': {'module': '', 'onduleur': '',
                                 'optimiseur': ''},
                'absents': ('module PV non désigné',
                            'onduleur non désigné')}

        evaluation = evaluation_electrique(_Calepinage(24), materiel=vide)

        self.assertEqual(evaluation['verdict'], 'indetermine')
        self.assertIn('module PV non désigné', evaluation['manquantes'])

    def test_une_publication_indeterminee_passe_en_le_disant(self):
        # Aucun matériel injecté : la garde de PRODUCTION résout le matériel
        # elle-même et ne trouve aucune désignation. ACAL170 (D-ACAL-9) :
        # l'indéterminé ne bloque pas, il NOMME ce qui manque.
        garde = garde_publication(_Calepinage(24))

        self.assertEqual(garde['verdict'], 'indetermine')
        # ACAL56 — l'absence NOMME le geste : « module PV non désigné —
        # désignez-le dans l'onglet Matériel électrique ».
        self.assertIn(
            "module PV non désigné — désignez-le dans l'onglet Matériel "
            "électrique", garde['manquantes'])


class EvaluationAChaudTest(SimpleTestCase):
    """L'évaluation à chaud lit le dessin EN COURS et n'écrit rien."""

    def test_le_layout_du_corps_remplace_celui_enregistre(self):
        calepinage = _Calepinage(12)
        chaud = {'version': 2, 'zones': [
            {'label': 'PAN-A', 'geometry': {'count': 24, 'azimuthDeg': 180.0,
                                            'tiltDeg': 15.0}}]}

        evaluation = evaluation_electrique(
            calepinage, layout=chaud,
            materiel=_materiel(isc_max_mppt_a=26.0))

        self.assertEqual(evaluation['verdict'], 'bloquant')
        # Le document enregistré n'a pas bougé : c'est une évaluation.
        self.assertEqual(
            calepinage.roof_layout['zones'][0]['geometry']['count'], 12)


class ControleChaineSansDessinTest(SimpleTestCase):
    """ACAL627 — 22 × 49,5 V à −5 °C sur 1 000 V : rouge, borne nommée."""

    MODULE_22 = dict(MODULE, voc_v=49.5)

    def _controle(self, nombre, tmin=-5.0, onduleur=None):
        from apps.calepinage.services.controle_chaine import (
            _controler_chaine)
        return _controler_chaine(self.MODULE_22, onduleur or ONDULEUR,
                                 nombre, tmin, 70.0)

    def _voc(self, reponse):
        return next(c for c in reponse['controles']
                    if c['code'] == 'voc_froid')

    def test_22_modules_rouges_sur_1000_v(self):
        reponse = self._controle(22)
        voc = self._voc(reponse)
        # 22 × 49,5 × (1 + 0,0027 × 30) = 1 177,2 V.
        self.assertAlmostEqual(voc['valeur'], 1177.2, places=1)
        self.assertIs(voc['conforme'], False)
        self.assertTrue(voc['bloquant'])
        self.assertEqual(voc['borne'],
                         "tension maximale absolue de l'onduleur (1 000 V)")
        self.assertEqual(reponse['verdict'], 'bloquant')

    def test_la_temperature_saisie_fait_le_calcul(self):
        # Mutant « 25 °C au lieu de la saisie » : 22 × 49,5 = 1 089 V.
        self.assertGreater(self._voc(self._controle(22))['valeur'],
                           self._voc(self._controle(22, tmin=25.0))['valeur'])
        self.assertAlmostEqual(
            self._voc(self._controle(22, tmin=25.0))['valeur'], 1089.0, 1)

    def test_chaine_courte_conforme_et_fenetre(self):
        reponse = self._controle(16)
        self.assertIs(self._voc(reponse)['conforme'], True)
        # min(⌊1000 / 53,51⌋, ⌊800 / (41,5 × 1,105)⌋) = min(18, 17).
        self.assertEqual(reponse['longueur_max'], 17)
        self.assertEqual(reponse['manquantes'], [])

    def test_froid_seul_verdict_avec_repli_chaud(self):
        # ACAL1545 — N + le froid suffisent ; le chaud manquant vaut le repli
        # du noyau (70 °C), ANNONCÉ (mutant : chaude obligatoire ⇒ refus).
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services.controle_chaine import controle_chaine

        fiches = {1: self.MODULE_22, 2: ONDULEUR}
        with mock.patch('apps.stock.selectors.get_produit_scoped',
                        side_effect=lambda _c, pk: SimpleNamespace(pk=pk)):
            with mock.patch('apps.stock.selectors.specs_for_produit',
                            side_effect=lambda p: fiches[p.pk]):
                reponse = controle_chaine(None, {
                    'module_produit': 1, 'onduleur_produit': 2,
                    'nombre_modules': 22, 'temperature_min_c': -5.0})
        self.assertEqual(reponse['verdict'], 'bloquant')
        self.assertAlmostEqual(self._voc(reponse)['valeur'], 1177.2, places=1)
        chauds = [c for c in reponse['controles']
                  if c['code'] in ('mppt_bas', 'demarrage')]
        self.assertTrue(chauds)
        for controle in chauds:
            self.assertIn('température chaude : 70 °C par défaut (valeur de '
                          'repli du noyau)', controle['source'])
        self.assertEqual(self._voc(reponse)['source'],
                         'fiches module et onduleur')

    def _controle_materiel(self, nombre, organes=()):
        """Le contrôle complet sur un onduleur 1100 V, ``organes`` au catalogue."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.calepinage.services.controle_chaine import controle_chaine

        fiches = {1: self.MODULE_22, 2: dict(ONDULEUR, v_max_abs=1100.0,
                                             mppt_v_max=1000.0)}
        with mock.patch('apps.stock.selectors.get_produit_scoped',
                        side_effect=lambda _c, pk: SimpleNamespace(pk=pk)), \
                mock.patch('apps.stock.selectors.specs_for_produit',
                           side_effect=lambda p: fiches[p.pk]), \
                mock.patch('apps.stock.selectors_organes_dc.tensions_organes_dc',
                           return_value=organes):
            return controle_chaine(SimpleNamespace(pk=1), {
                'module_produit': 1, 'onduleur_produit': 2,
                'nombre_modules': nombre, 'temperature_min_c': -5.0})

    def test_onduleur_1100_v_le_materiel_dc_borne_la_chaine(self):
        # 20 × 53,51 = 1 070,2 V : sous les 1 100 V de l'onduleur, au-dessus
        # des 1 000 V du matériel DC courant ⇒ le même refus que le dessin.
        reponse = self._controle_materiel(20)
        organes = next(c for c in reponse['controles']
                       if c['code'] == 'organes_dc')
        self.assertIs(self._voc(reponse)['conforme'], True)
        self.assertIs(organes['conforme'], False)
        self.assertTrue(organes['bloquant'])
        self.assertAlmostEqual(organes['valeur'], 1070.2, places=1)
        self.assertIn('1 000 V', organes['borne'])
        self.assertEqual(reponse['verdict'], 'bloquant')
        # ⌊1000 / 53,51⌋ = 18, et non ⌊1100 / 53,51⌋ = 20.
        self.assertEqual(reponse['longueur_max'], 18)

    def test_materiel_dc_1500_v_au_catalogue_ne_borne_plus(self):
        reponse = self._controle_materiel(
            20, (('sectionneur', 1500.0), ('parafoudre', 1500.0)))
        self.assertEqual(reponse['verdict'], 'conforme')
        self.assertEqual(reponse['longueur_max'], 20)
        self.assertNotIn('organes_dc',
                         [c['code'] for c in reponse['controles']])

    def test_conception_c_i_et_controle_de_chaine_lisent_la_meme_borne(self):
        """La conception C&I du devis (``moteur_ci``) et ce contrôle rendent la MÊME longueur maximale, matériel DC
        courant ou 1500 V au catalogue. Test-du-test : la conception C&I sans la borne rend 20 là où il rend 18."""
        from apps.calepinage.services.chaines import specs_module, specs_onduleur
        from apps.calepinage.services.controle_chaine import _controler_chaine
        from apps.ventes.moteur_ci.chaines_ci import longueur_max_appareil

        onduleur = dict(ONDULEUR, v_max_abs=1100.0, mppt_v_max=1000.0)
        module, spec = specs_module(self.MODULE_22)[0], specs_onduleur(onduleur)[0]
        for organes, attendue in (((), 18), ((('sectionneur', 1500.0), ('parafoudre', 1500.0)), 20)):
            controle = _controler_chaine(self.MODULE_22, onduleur, 18, -5.0, 70.0, tensions_organes_dc=organes)
            self.assertEqual(controle['longueur_max'], attendue)
            self.assertEqual(longueur_max_appareil(module, spec, -5.0, organes), attendue)

    def test_fiche_incomplete_indeterminee(self):
        onduleur = {cle: v for cle, v in ONDULEUR.items()
                    if cle != 'v_max_abs'}
        reponse = self._controle(22, onduleur=onduleur)
        self.assertEqual(reponse['verdict'], 'indetermine')
        self.assertEqual(reponse['controles'], [])
        self.assertTrue(any('tension DC maximale absolue' in m
                            for m in reponse['manquantes']))


class ControleChaineApiFroidSeulTest(TestCase):
    """ACAL1545 — la ROUTE, sans mock : fiches du catalogue (``seed_catalogue``
    PAN-CS-710 et OND-R-HUA-10T), 22 modules, −5 °C, AUCUNE température chaude.
    22 × 48,3 × (1 + 0,0025 × 30) = 1 142,295 ⇒ 1 142,3 V sur 1 100 V."""

    def test_froid_seul_200_bloquant_et_repli_70_annonce(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from apps.stock.models import FicheTechnique, Produit
        from authentication.models import Company

        societe = Company.objects.create(nom='ACAL1545', slug='acal1545')
        role = Role.objects.create(company=societe, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='acal1545', password='x', company=societe, role=role))
        fiches = {
            'module_produit': {
                'type_fiche': 'module', 'pmax_wc': D('710'),
                'voc_v': D('48.30'), 'isc_a': D('18.59'), 'vmp_v': D('40.40'),
                'imp_a': D('17.59'), 'temp_coeff_voc_pct_c': D('-0.250'),
                'temp_coeff_pmax_pct_c': D('-0.290')},
            'onduleur_produit': {
                'type_fiche': 'onduleur', 'ond_n_mppt': 2,
                'ond_mppt_v_min': D('140'), 'ond_mppt_v_max': D('980'),
                'ond_v_max_abs': D('1100'), 'ond_i_max_mppt_a': D('13.5'),
                'ond_ac_kw': D('10'), 'ond_phases': 3},
        }
        corps = {'nombre_modules': 22, 'temperature_min_c': -5.0}
        for champ, fiche in fiches.items():
            produit = Produit.objects.create(
                company=societe, nom=champ, sku='ACAL1545-%s' % champ,
                prix_achat=D('1'), prix_vente=D('2'), quantite_stock=1)
            FicheTechnique.objects.create(company=societe, produit=produit,
                                          **fiche)
            corps[champ] = produit.pk
        r = api.post('/api/django/calepinage/calepinages/controle-chaine/',
                     corps, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['verdict'], 'bloquant')
        voc = next(c for c in r.data['controles'] if c['code'] == 'voc_froid')
        self.assertEqual((voc['valeur'], voc['conforme'], voc['borne']), (
            1142.3, False, "tension maximale absolue de l'onduleur (1 100 V)"))
        for code in ('mppt_bas', 'demarrage'):
            source = next(c['source'] for c in r.data['controles']
                          if c['code'] == code)
            self.assertEqual(source, 'fiches module et onduleur ; température '
                             'chaude : 70 °C par défaut (valeur de repli du '
                             'noyau)')


class ControleChaineSaisiesRefuseesTest(SimpleTestCase):
    """R3-15 — le contrôle rapide REFUSE (sans base) ce que le calcul complet
    refuse : températures inversées ou hors plage, intitulés français."""

    def _refus(self, **corps):
        from apps.calepinage.services.controle_chaine import (
            ControleInvalide, controle_chaine)

        base = {'module_produit': 1, 'onduleur_produit': 2,
                'nombre_modules': 16, 'temperature_min_c': -5.0,
                'temperature_max_c': 70.0}
        base.update(corps)
        with self.assertRaises(ControleInvalide) as ctx:
            controle_chaine(None, base)
        return ctx.exception

    def test_froid_au_dessus_du_chaud_est_refuse_et_nomme(self):
        refus = self._refus(temperature_min_c=60.0, temperature_max_c=10.0)
        self.assertEqual(refus.champ, 'temperature_min_c')
        self.assertIn('inversés', str(refus))
        self.assertTrue(refus.etat)  # règle de paire : 409 à l'API (ENF11)

    def test_refus_de_champ_seul_reste_un_400(self):
        self.assertFalse(self._refus(temperature_min_c=-80.0).etat)

    def test_temperatures_hors_plage_refusees(self):
        refus = self._refus(temperature_min_c=-80.0)
        self.assertEqual(refus.champ, 'temperature_min_c')
        self.assertIn('Température la plus froide (°C)', str(refus))
        refus = self._refus(temperature_max_c=150.0)
        self.assertEqual(refus.champ, 'temperature_max_c')

    def test_phrases_sans_cle_technique(self):
        import re

        for corps in ({'nombre_modules': 0}, {'temperature_min_c': None},
                      {'module_produit': 'x'}):
            refus = self._refus(**corps)
            self.assertIsNone(re.search(r'[a-z]+_[a-z_]+', str(refus)),
                              str(refus))


class TensionsParChaineTest(SimpleTestCase):
    """ACAL618 — ``chaines[]`` : N × la tension d'UN module, chaîne par chaîne.

    Oracle indépendant, recalculé ici : Voc(T) = Voc_stc × (1 + coeff/100 ×
    (T − 25)) pour un module, multiplié par le nombre de modules.
    """

    @staticmethod
    def _voc_froid_module():
        return 49.6 * (1 + (-0.27 / 100) * (-5.0 - 25.0))

    def test_chaque_chaine_automatique_porte_n_fois_un_module(self):
        evaluation = evaluation_electrique(
            _Calepinage(24), materiel=_materiel(isc_max_mppt_a=45.0))

        lignes = evaluation['chaines']
        self.assertEqual([ligne['chaine'] for ligne in lignes], [1, 2])
        for ligne in lignes:
            self.assertEqual(ligne['nombre_modules'], 12)
            self.assertEqual(ligne['source'], 'automatique')
            self.assertAlmostEqual(
                ligne['voc_froid_v'], round(12 * self._voc_froid_module(), 1),
                places=6)
            self.assertEqual(ligne['voc_froid_limite_v'], 1000.0)
            self.assertTrue(ligne['voc_froid_conforme'])
            self.assertEqual(ligne['temperature_froide_c'], -5.0)
            self.assertEqual(ligne['temperature_chaude_c'], 70.0)
            self.assertEqual(ligne['demarrage_v'], 150.0)
            self.assertEqual(ligne['demarrage_source'], 'bas_de_plage_mppt')
            self.assertEqual(ligne['isc_a'], 18.4)
            self.assertEqual(ligne['indetermine'], [])

    def test_une_chaine_imposee_est_comptee_avec_ses_modules(self):
        base = evaluation_electrique(
            _Calepinage(24), materiel=_materiel(isc_max_mppt_a=45.0))
        from apps.calepinage.services.chaines import affectation
        from apps.calepinage.services.electrique import (
            conception_du_calepinage)
        conception = conception_du_calepinage(
            _Calepinage(24), materiel=_materiel(isc_max_mppt_a=45.0))[0]
        modules = [ligne['module'] for ligne in affectation(conception)][:8]
        imposee = [{'module': module, 'chaine': 9, 'mppt': 1, 'onduleur': 1}
                   for module in modules]

        evaluation = evaluation_electrique(
            _Calepinage(24), entree={'affectation_manuelle': imposee},
            materiel=_materiel(isc_max_mppt_a=45.0))

        par_chaine = {ligne['chaine']: ligne for ligne in evaluation['chaines']}
        self.assertEqual(par_chaine[9]['nombre_modules'], 8)
        self.assertEqual(par_chaine[9]['source'], 'affectation manuelle')
        self.assertAlmostEqual(
            par_chaine[9]['voc_froid_v'],
            round(8 * self._voc_froid_module(), 1), places=6)
        self.assertEqual(len(base['chaines']), 2)

    def test_le_demarrage_de_la_fiche_est_cite_comme_tel(self):
        evaluation = evaluation_electrique(
            _Calepinage(12), materiel=_materiel(isc_max_mppt_a=45.0,
                                                v_demarrage_v=180.0))

        ligne = evaluation['chaines'][0]
        self.assertEqual(ligne['demarrage_v'], 180.0)
        self.assertEqual(ligne['demarrage_source'], 'fiche')

    def test_fiche_muette_rend_une_liste_vide(self):
        materiel = _materiel()
        del materiel['onduleur']['v_max_abs']

        evaluation = evaluation_electrique(_Calepinage(24), materiel=materiel)

        self.assertEqual(evaluation['chaines'], [])


class BoucleDeChaineTest(SimpleTestCase):
    """ACAL677 — ``boucles_dc[]`` par ``evaluation_electrique``."""

    @staticmethod
    def _calepinage(collecte=None):
        calepinage = _Calepinage(4)
        zone = calepinage.roof_layout['zones'][0]
        zone['id'] = 'z1'
        zone['geometry']['panels'] = [
            {'cx': float(n), 'cy': 0.0, 'n': n + 1} for n in range(4)]
        if collecte is not None:
            calepinage.resultat['entree_electrique']['cheminement'] = {
                'pans': {'z1': {'point_collecte': collecte}}}
        return calepinage

    def test_quatre_modules_alignes_publient_4_5_m2(self):
        evaluation = evaluation_electrique(
            self._calepinage({'cx': 1.5, 'cy': 3.0}),
            materiel=_materiel(isc_max_mppt_a=45.0))

        boucles = evaluation['boucles_dc']
        self.assertEqual(len(boucles), 1)
        self.assertEqual(boucles[0]['chaine'], 1)
        self.assertEqual(boucles[0]['nombre_modules'], 4)
        self.assertEqual(boucles[0]['surface_m2'], 4.5)
        self.assertIn('estimation géométrique', boucles[0]['base'])

    def test_sans_point_de_collecte_la_surface_est_null_et_nommee(self):
        evaluation = evaluation_electrique(
            self._calepinage(), materiel=_materiel(isc_max_mppt_a=45.0))

        self.assertIsNone(evaluation['boucles_dc'][0]['surface_m2'])
        self.assertTrue(evaluation['boucles_dc'][0]['indetermine'])

    def test_fiche_muette_rend_une_liste_vide(self):
        materiel = _materiel()
        del materiel['onduleur']['v_max_abs']

        evaluation = evaluation_electrique(self._calepinage(),
                                           materiel=materiel)

        self.assertEqual(evaluation['boucles_dc'], [])


class LimiteDeBoucleTest(SimpleTestCase):
    """ACAL678 — la limite de surface de boucle est un RÉGLAGE société."""

    def _evaluer(self, reglage):
        from unittest import mock

        calepinage = BoucleDeChaineTest._calepinage({'cx': 1.5, 'cy': 3.0})
        with mock.patch(
                'apps.calepinage.services.electrique.'
                '_reglages_electrique_societe',
                return_value=({'boucle_dc_max_m2': reglage}
                              if reglage is not None else {})):
            return evaluation_electrique(
                calepinage, materiel=_materiel(isc_max_mppt_a=45.0))

    def test_limite_saisie_avec_source_ajoute_une_alerte_nommee(self):
        evaluation = self._evaluer(
            {'valeur': 3, 'source': 'societe', 'reference': 'essai'})

        ligne = evaluation['boucles_dc'][0]
        self.assertEqual((ligne['limite_m2'], ligne['limite_source'],
                          ligne['depasse']), (3, 'societe', True))
        self.assertIn(
            "Chaîne 1 : boucle de 4,5 m², au-dessus de la limite de 3 m² "
            "fixée par la société (source : societe) — rapprochez le point "
            "de collecte du pan.", evaluation['alertes'])
        self.assertEqual(evaluation['verdict'], 'alerte')
        self.assertEqual(evaluation['bloquants'], [])
        self.assertTrue(evaluation['publiable'])

    def test_limite_sans_source_ou_vide_n_ajoute_aucune_alerte(self):
        for reglage in ({'valeur': 3, 'source': ''}, None):
            evaluation = self._evaluer(reglage)

            ligne = evaluation['boucles_dc'][0]
            self.assertIsNone(ligne['limite_m2'])
            self.assertIsNone(ligne['depasse'])
            self.assertFalse([a for a in evaluation['alertes']
                              if 'boucle' in a])
            self.assertIn('limite non saisie : réglage `boucle_dc_max_m2`',
                          ligne['indetermine'])

    def test_acal678_limite_saisie_sans_surface_ne_juge_pas(self):
        from unittest import mock

        # point de collecte absent : surface_m2 est null ; la limite saisie ne
        # permet pas de juger (depasse null, aucune alerte de boucle).
        with mock.patch(
                'apps.calepinage.services.electrique.'
                '_reglages_electrique_societe',
                return_value={'boucle_dc_max_m2': {
                    'valeur': 3, 'source': 'societe', 'reference': 'essai'}}):
            evaluation = evaluation_electrique(
                BoucleDeChaineTest._calepinage(),
                materiel=_materiel(isc_max_mppt_a=45.0))

        ligne = evaluation['boucles_dc'][0]
        self.assertIsNone(ligne['surface_m2'])
        self.assertEqual(ligne['limite_m2'], 3)
        self.assertIsNone(ligne['depasse'])
        self.assertFalse([a for a in evaluation['alertes'] if 'boucle' in a])

    def test_limite_au_dessus_de_la_surface_ne_depasse_pas(self):
        evaluation = self._evaluer(
            {'valeur': 10, 'source': 'societe', 'reference': 'essai'})

        self.assertIs(evaluation['boucles_dc'][0]['depasse'], False)
        self.assertFalse([a for a in evaluation['alertes'] if 'boucle' in a])


class ModulesSousSeuilTest(SimpleTestCase):
    """ACAL647 — ``modules_sous_seuil[]`` : les modules à proposer à un optimiseur."""

    ACCES = [0.95, 0.4, 0.3, 0.9]

    def _evaluer(self, reglage):
        from unittest import mock

        calepinage = BoucleDeChaineTest._calepinage()
        calepinage.roof_layout['zones'][0]['geometry']['solarAccess'] = {
            'values': list(self.ACCES)}
        with mock.patch(
                'apps.calepinage.services.electrique.'
                '_reglages_electrique_societe',
                return_value=({'seuil_acces_optimiseur': reglage}
                              if reglage is not None else {})):
            return evaluation_electrique(
                calepinage, materiel=_materiel(isc_max_mppt_a=45.0))

    def test_seuil_vide_rend_une_liste_vide(self):
        self.assertEqual(self._evaluer(None)['modules_sous_seuil'], [])
        self.assertEqual(self._evaluer(
            {'valeur': 0.5, 'source': ''})['modules_sous_seuil'], [])

    def test_seuil_saisi_rend_les_modules_sous_le_seuil(self):
        evaluation = self._evaluer({'valeur': 0.5, 'source': 'societe'})

        self.assertEqual(evaluation['modules_sous_seuil'], ['z1#2', 'z1#3'])

    def test_fiche_muette_garde_la_cle_vide(self):
        materiel = _materiel()
        del materiel['onduleur']['v_max_abs']

        evaluation = evaluation_electrique(
            BoucleDeChaineTest._calepinage(), materiel=materiel)

        self.assertEqual(evaluation['modules_sous_seuil'], [])


class SansChaineLaRaisonEstServieTest(SimpleTestCase):
    """D-ACAL-169 (rejeu 2, F-B) — « Raccorder automatiquement » sans chaîne : l'étape Électrique affiche les causes
    SERVIES par cette évaluation. Calepinage sans panneau enregistré (rejeu : calepinage 33, dessin non enregistré) :
    la raison et le geste, jamais le repli « vérifiez le module et l'onduleur »."""

    RIEN_A_RACCORDER = (
        "Aucun panneau posé sur ce calepinage : il n'y a rien à raccorder. Posez les panneaux à l'étape Panneaux et "
        "enregistrez le calepinage, puis relancez « Raccorder automatiquement ».")

    def test_aucun_panneau_pose_la_raison_et_le_geste_sont_servis(self):
        evaluation = evaluation_electrique(_Calepinage(0), materiel=_materiel(isc_max_mppt_a=45.0))

        self.assertEqual(evaluation['alertes'], [self.RIEN_A_RACCORDER])
        self.assertEqual(evaluation['bloquants'], [])

    def test_courant_du_panneau_au_dessus_de_l_entree_mppt_le_refus_est_nomme(self):
        # Une chaîne de 12 modules (Isc 18,4 A) sur une entrée qui publie 18,0 A : le bloquant nomme l'entrée,
        # le courant, la limite et l'onduleur.
        evaluation = evaluation_electrique(_Calepinage(12), materiel=_materiel(isc_max_mppt_a=18.0))

        self.assertEqual(evaluation['verdict'], 'bloquant')
        message = '\n'.join(evaluation['bloquants'])
        for morceau in ('MPPT 1', '18,4 A', '18,0 A', 'Onduleur d essai'):
            self.assertIn(morceau, message)

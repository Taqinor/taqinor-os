"""ACAL219/ACAL220 - l'inventaire ``documents/`` dit VRAI.

Calepinage fabrique par les VRAIS ecrivains (``calepinage_simule_reel``) : la
disponibilite de chaque carte est calculee sur le resultat SERVI (lu UNE fois
par appel), jamais sur la colonne brute qui ne porte ni ``electrique`` ni
``troncons``.

Les lectures en base (``versions[]``, ``images[]``) sont doublees par ``[]`` :
elles relevent des essais en base de CALX322/CALX302, pas de ces essais.

Run :
    python manage.py test apps.calepinage.tests.test_acal_inventaire_vrai -v2
"""
import copy
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.services.documents import inventaire_des_documents

from .acal_livrables_helpers import (
    LAYOUT_SIMULABLE, PivotSansBase, calepinage_simule_reel, patch_materiel,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS


#: ACAL942 - une simulation DEPOSEE (son empreinte) : sans elle, chaque carte
#: dit « il manque le calcul » ; ces essais portent sur le motif PROPRE a une
#: carte une fois la base acquise.
_SIMULATION_DEPOSEE = {'simulation': {'hash_entree': 'f' * 64}}


class SansBase:
    def setUp(self):
        super().setUp()
        for cible in ('apps.calepinage.services.documents._versions_pour',
                      'apps.calepinage.services.documents._images_pour'):
            patcheur = mock.patch(cible, return_value=[])
            patcheur.start()
            self.addCleanup(patcheur.stop)


def _par_code(calepinage):
    with patch_materiel():
        servi = inventaire_des_documents(calepinage)
    return {d['code']: d for d in servi['documents']}


class InventaireSurResultatServiTest(SansBase, SimpleTestCase):
    def test_plan_cablage_disponible_quand_chainage_present(self):
        pivot = calepinage_simule_reel()
        # La colonne brute ne porte NI electrique NI troncons.
        self.assertNotIn('electrique', pivot.resultat)
        self.assertNotIn('troncons', pivot.resultat)
        document = _par_code(pivot)['plan_cablage']
        self.assertTrue(document['disponible'], document['manque'])
        self.assertEqual(document['manque'], [])

    def test_plan_cablage_indisponible_sans_chainage_avec_manque_nomme(self):
        # Conception + une entree (donc un resultat stocke) mais aucun
        # materiel designe : rien n'est chaine.
        pivot = PivotSansBase(copy.deepcopy(LAYOUT_SIMULABLE),
                              resultat=dict(_SIMULATION_DEPOSEE,
                                            entree_electrique={}))
        with patch_materiel() as materiel:
            materiel.return_value = {
                'module': {}, 'onduleur': {}, 'optimiseur': None,
                'designations': {'module': '', 'onduleur': '',
                                 'optimiseur': ''},
                'absents': ('module PV non désigné',)}
            servi = inventaire_des_documents(pivot)
        document = {d['code']: d for d in servi['documents']}['plan_cablage']
        self.assertFalse(document['disponible'])
        self.assertEqual([m['champ'] for m in document['manque']],
                         ['electrique.chainage'])

    def test_p9406_le_schema_annonce_la_condition_de_l_export(self):
        """P94-06 — « Prêt · PDF », puis 409 « pas exportable » au clic :
        l'inventaire porte le refus même de l'export, ou aucun."""
        from apps.calepinage.services import sld_export
        from apps.calepinage.services.sld import SldRefuse

        pivot = calepinage_simule_reel()
        for document, attendu in (({'onduleurs': []}, False),
                                  ({'onduleurs': [{}]}, True)):
            with self.subTest(exportable=attendu), patch_materiel(), mock.patch(
                    'apps.calepinage.services.sld.'
                    'document_electrique_du_calepinage',
                    return_value=document):
                servi = inventaire_des_documents(pivot)['schema_unifilaire']
                self.assertEqual(servi['disponible'], attendu)
                if not attendu:
                    with self.assertRaises(SldRefuse) as refus:
                        sld_export.exporter_sld_pdf(pivot)
                    self.assertEqual(servi['motif_indisponible'],
                                     str(refus.exception))

    def test_inventaire_lit_le_servi_apres_simulation_reelle(self):
        pivot = calepinage_simule_reel()
        with patch_materiel(), mock.patch(
                'apps.calepinage.services.electrique.resultat_calepinage',
                wraps=__import__(
                    'apps.calepinage.services.electrique',
                    fromlist=['resultat_calepinage']).resultat_calepinage
        ) as lecture:
            inventaire_des_documents(pivot)
        # UNE execution de resultat_calepinage pour les neuf cartes.
        self.assertEqual(lecture.call_count, 1)

    def test_diagramme_suit_la_cascade_servie_pas_la_colonne_brute(self):
        from .acal_livrables_helpers import modifier_la_conception

        frais = _par_code(calepinage_simule_reel())['diagramme_pertes']
        perime = _par_code(
            modifier_la_conception(calepinage_simule_reel()))['diagramme_pertes']
        self.assertTrue(frais['disponible'])
        # Simulation perimee : la cascade servie vaut null.
        self.assertFalse(perime['disponible'])
        self.assertEqual(perime['manque'][0]['champ'], 'cascade')

    def _ombrage_sur(self, valeurs_par_pan, avec_matrice=True):
        """La carte ``rapport_ombrage`` d'une conception à deux pans dont
        ``valeurs_par_pan[i]`` est l'accès solaire du pan ``i`` (ou rien)."""
        layout = copy.deepcopy(LAYOUT_SIMULABLE)
        pan = layout['zones'][0]
        layout['zones'] = [copy.deepcopy(pan), dict(copy.deepcopy(pan),
                                                    id='b', label='PAN-B')]
        for zone, valeurs in zip(layout['zones'], valeurs_par_pan):
            if valeurs is not None:
                zone['geometry']['solarAccess'] = {'values': valeurs}
        if avec_matrice:
            layout['shading12x24'] = [[1.0] * 24 for _ in range(12)]
        pivot = PivotSansBase(layout, resultat=dict(_SIMULATION_DEPOSEE,
                                                    entree_electrique={}))
        return _par_code(pivot)['rapport_ombrage']

    def test_un_pan_a_acces_solaire_rend_le_rapport_ombrage_disponible(self):
        # ACAL1615 - cas 1936 : obstacle de 3 m, 13 valeurs sur le pan 1,
        # le pan 2 sans mesure. La grammaire ``valeur_au_chemin`` ne sait
        # qu'un ``[]`` FINAL : « zones[] » n'existait jamais.
        valeurs = [0.62, 0.7, 0.75, 0.8, 0.85, 0.9, 0.92, 0.95, 0.97,
                   0.98, 0.99, 1.0, 1.0]
        carte = self._ombrage_sur([valeurs, None])
        self.assertTrue(carte['disponible'], carte['motif_indisponible'])
        self.assertEqual(carte['manque'], [])
        # Le second pan seul mesuré suffit aussi.
        self.assertTrue(self._ombrage_sur([None, valeurs])['disponible'])

    def test_acces_solaire_sans_matrice_le_rapport_ombrage_est_indisponible(self):
        # Revue lot 69 : le PDF répond 409 sans la matrice 12 x 24 ; la
        # carte ne doit pas se dire disponible, elle nomme la matrice.
        from apps.calepinage.services.documents import (
            MOTIF_SANS_MATRICE_OMBRAGE,
        )

        carte = self._ombrage_sur([[0.9, 1.0], None], avec_matrice=False)
        self.assertFalse(carte['disponible'])
        self.assertEqual(carte['motif_indisponible'],
                         MOTIF_SANS_MATRICE_OMBRAGE)
        self.assertEqual([m['champ'] for m in carte['manque']],
                         ['shading12x24'])
        self.assertTrue(carte['manque'][0]['ou_saisir'])

    def test_sans_acces_solaire_le_rapport_ombrage_reste_indisponible(self):
        from apps.calepinage.services.documents import MOTIF_SANS_OMBRAGE

        for valeurs in ([None, None], [[], None], [[], []]):
            carte = self._ombrage_sur(valeurs)
            self.assertFalse(carte['disponible'], valeurs)
            self.assertEqual(carte['motif_indisponible'], MOTIF_SANS_OMBRAGE)
            self.assertEqual(
                [m['champ'] for m in carte['manque']],
                ['roof_layout.zones[].geometry.solarAccess.values'])

    def test_lot69_table_perimee_ne_rend_pas_le_rapport_ombrage_disponible(self):
        # Une table d'accès calculée pour une autre pose (2 valeurs, 12
        # panneaux posés) n'est pas lue : la carte dit de recalculer.
        layout = copy.deepcopy(LAYOUT_SIMULABLE)
        geometrie = layout['zones'][0]['geometry']
        geometrie.update(solarAccess={'values': [0.9, 0.8]},
                         panels=[{'u': i, 'v': 0} for i in range(12)])
        layout['shading12x24'] = [[1.0] * 24 for _ in range(12)]
        pivot = PivotSansBase(layout, resultat=dict(_SIMULATION_DEPOSEE, entree_electrique={}))
        carte = _par_code(pivot)['rapport_ombrage']
        self.assertFalse(carte['disponible'])
        self.assertIn('Ombrage à recalculer', carte['motif_indisponible'])
        pan = layout['zones'][0].get('label') or layout['zones'][0]['id']
        self.assertIn('« %s »' % pan, carte['motif_indisponible'])
        # La même table à la longueur de la pose rend la carte disponible.
        geometrie['solarAccess'] = {'values': [0.9] * 12}
        pivot = PivotSansBase(layout, resultat=dict(_SIMULATION_DEPOSEE, entree_electrique={}))
        self.assertTrue(_par_code(pivot)['rapport_ombrage']['disponible'])

    def test_rapport_etude_indisponible_quand_la_simulation_est_perimee(self):
        # ACAL1702 - cas 1952 : la conception a bougé depuis la simulation ;
        # le servi publie ``production: null`` et le PDF dirait « Production
        # non simulée ». La carte suit la MÊME règle que la note de calcul.
        from apps.calepinage.services.note_calcul import (
            motif_note_indisponible,
        )
        from .acal_livrables_helpers import modifier_la_conception

        frais = _par_code(calepinage_simule_reel())['rapport_etude']
        self.assertTrue(frais['disponible'], frais['motif_indisponible'])
        perime_pivot = modifier_la_conception(calepinage_simule_reel())
        carte = _par_code(perime_pivot)['rapport_etude']
        self.assertFalse(carte['disponible'])
        self.assertEqual([m['champ'] for m in carte['manque']],
                         ['simulation'])
        self.assertEqual(carte['manque'][0]['onglet'], 'production')
        with patch_materiel():
            motif_note = motif_note_indisponible(perime_pivot)
        self.assertEqual(motif_note,
                         'Note de calcul : %s' % carte['motif_indisponible'])

    def test_rapport_etude_indisponible_sans_production_totale(self):
        # ACAL1702 - un servi frais SANS ``production.total`` (rien de simulé
        # à imprimer) : la carte dit « il manque le calcul », jamais prête.
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT,
        )

        servi = {'simule': False, 'simulation_perimee': False, 'motif': '',
                 'production': None}
        with mock.patch(
                'apps.calepinage.services.rapport.resultat_du_rapport',
                return_value=(servi, {})):
            carte = _par_code(calepinage_simule_reel())['rapport_etude']
        self.assertFalse(carte['disponible'])
        self.assertEqual(carte['motif_indisponible'],
                         MOTIF_SANS_SIMULATION_DOCUMENT)
        self.assertEqual([m['champ'] for m in carte['manque']], ['resultat'])

    def test_acal1702_simulation_fraiche_sans_production_totale_n_offre_pas_le_rapport(self):
        """ACAL1702 — simulé et frais mais sans production.total : carte grisée « il manque le calcul »."""
        from apps.calepinage.services.documents import (
            MOTIF_SANS_SIMULATION_DOCUMENT,
        )

        servi = {'simule': True, 'simulation_perimee': False, 'motif': '',
                 'production': {'total': None}}
        with mock.patch(
                'apps.calepinage.services.rapport.resultat_du_rapport',
                return_value=(servi, {})):
            carte = _par_code(calepinage_simule_reel())['rapport_etude']
        self.assertFalse(carte['disponible'])
        self.assertEqual(carte['motif_indisponible'],
                         MOTIF_SANS_SIMULATION_DOCUMENT)
        self.assertEqual([m['champ'] for m in carte['manque']], ['resultat'])

    def test_deux_lectures_donnent_les_memes_cartes(self):
        pivot = calepinage_simule_reel()
        self.assertEqual(_par_code(pivot), _par_code(pivot))

    def test_acal1702_carte_prete_si_et_seulement_si_la_production_s_imprime(self):
        """ACAL1702 (C5) — sur la VRAIE chaîne : la carte « Rapport d'étude »
        est prête exactement quand la section « production » du rapport a
        toutes ses entrées (la règle de ``construire_rapport``) ; jamais un
        PDF « Production non simulée » offert comme prêt."""
        from apps.calepinage.services.rapport import (
            entrees_manquantes, resultat_du_rapport, sections_declarees,
        )
        from .acal_livrables_helpers import modifier_la_conception

        production = next(s for s in sections_declarees()
                          if s['code'] == 'production')
        frais = calepinage_simule_reel()
        perime = modifier_la_conception(calepinage_simule_reel())
        for nom, pivot, prete in (('frais', frais, True),
                                  ('perime', perime, False)):
            with self.subTest(nom):
                carte = _par_code(pivot)['rapport_etude']
                with patch_materiel():
                    servi, _ = resultat_du_rapport(pivot)
                manque = entrees_manquantes(servi, production)
                self.assertEqual(carte['disponible'], prete,
                                 carte['motif_indisponible'])
                self.assertEqual(manque == [], prete, manque)


# ═══════════════════════════════════════════════════════════════════════════
# ACAL220 - chaque carte dit vrai
# ═══════════════════════════════════════════════════════════════════════════

class CartesVraiesTest(SansBase, SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.pivot = calepinage_simule_reel()

    def _cartes(self, gabarit=None):
        with mock.patch(
                'apps.calepinage.services.documents.manuel_proprietaire.'
                '_gabarit_manuel_actif', return_value=gabarit):
            return _par_code(self.pivot)

    def test_toute_carte_disponible_se_telecharge_au_bon_format(self):
        # Le format annonce est celui de la route resolue : extension de
        # l'endpoint == format, et le diagramme est un SVG (plus le JSON
        # d'inventaire sous le nom d'un PNG).
        import re

        cartes = self._cartes(gabarit=object())
        for code, carte in cartes.items():
            if carte['code'] == 'dossier_fin_chantier':
                continue  # POST, verifie par le test dedie
            self.assertTrue(
                carte['endpoint'].rstrip('/').endswith(
                    '.' + carte['format']), code)
            self.assertIsNone(re.search(r'/documents/$', carte['endpoint']))
        self.assertEqual(cartes['diagramme_pertes']['format'], 'svg')
        self.assertTrue(cartes['diagramme_pertes']['endpoint'].endswith(
            'diagramme-pertes.svg/'))

    def test_dossier_fin_chantier_est_post_et_la_route_se_resout(self):
        from apps.calepinage.views import documents as vue

        carte = self._cartes()['dossier_fin_chantier']
        self.assertEqual(carte['methode'], 'POST')
        self.assertTrue(carte['endpoint'].endswith('dossier-fin-chantier/'))
        self.assertTrue(carte['disponible'])
        # La route existe bien, en POST (declaration de l'@action).
        self.assertEqual(vue.dossier_fin_chantier.url_path,
                         'dossier-fin-chantier')
        self.assertIn('post', vue.dossier_fin_chantier.mapping)

    def test_manuel_indisponible_sans_gabarit_avec_manque_nomme(self):
        sans = self._cartes(gabarit=None)['manuel_proprietaire']
        avec = self._cartes(gabarit=object())['manuel_proprietaire']
        self.assertFalse(sans['disponible'])
        self.assertEqual([m['champ'] for m in sans['manque']], ['gabarit'])
        self.assertIn('Réglages > Calepinage > Gabarits',
                      sans['manque'][0]['ou_saisir'])
        self.assertTrue(avec['disponible'])

    def test_asbuilt_disponible_avec_conception_et_resultat(self):
        carte = self._cartes()['document_asbuilt']
        self.assertTrue(carte['disponible'])
        self.assertEqual(carte['manque'], [])

    def test_langues_publiees_par_entree(self):
        cartes = self._cartes()
        for code in ('rapport_etude', 'rapport_ombrage', 'diagramme_pertes'):
            self.assertEqual(cartes[code]['langues'], ['fr', 'en'], code)
        for code in ('export_projet_json', 'plan_cablage',
                     'manuel_proprietaire', 'document_asbuilt',
                     'dossier_fin_chantier', 'presentation_compacte',
                     'pertes_en_postes'):
            self.assertEqual(cartes[code]['langues'], ['fr'], code)

    def test_apercu_et_autres_formats_publies(self):
        from apps.calepinage.services.documents import MISES_EN_PAGE

        cartes = self._cartes()
        for code, carte in cartes.items():
            self.assertEqual(carte['apercu'], code in MISES_EN_PAGE, code)
        self.assertEqual(
            [f['format'] for f in cartes['plan_cablage']['autres_formats']],
            ['dxf'])
        self.assertTrue(cartes['plan_cablage']['autres_formats'][0]
                        ['endpoint'].endswith('plan-cablage.dxf/'))

    def test_chaque_manque_publie_un_onglet_du_registre_ou_null(self):
        onglets = {'production', 'affectation', 'equipements-electriques',
                   'documents'}
        vide = _par_code(PivotSansBase(None))
        sans_chainage = _par_code(PivotSansBase(
            copy.deepcopy(LAYOUT_SIMULABLE),
            resultat={'entree_electrique': {}}))
        for cartes in (vide, sans_chainage):
            for carte in cartes.values():
                for manque in carte['manque']:
                    self.assertIn('onglet', manque)
                    self.assertTrue(manque['onglet'] is None
                                    or manque['onglet'] in onglets)


class FichePertesEnPostesInventaireTest(SansBase, SimpleTestCase):
    """ACAL697 — la fiche « pertes en 5 postes » est listée, une page, en
    français seulement, avec sa mise en page (aperçu) ; sur un résultat
    simulé réel, ses postes non comptés sont NOMMÉS, jamais écrits à 0."""

    def test_carte_listee_disponible_et_apercu(self):
        carte = _par_code(calepinage_simule_reel())['pertes_en_postes']
        self.assertTrue(carte['disponible'], carte['manque'])
        self.assertEqual(carte['langues'], ['fr'])
        self.assertTrue(carte['apercu'])
        self.assertTrue(carte['endpoint'].endswith('pertes-en-postes.pdf/'))

    def test_poste_non_compte_nomme_sur_resultat_reel(self):
        from apps.calepinage.services.documents.pertes_en_postes import (
            html_de_pertes_en_postes,
        )

        pivot = calepinage_simule_reel()
        postes = pivot.resultat['cascade']['postes_lisibles']['postes']
        with patch_materiel():
            html = html_de_pertes_en_postes(pivot, styles={}, etat={})
        for poste in postes:
            self.assertIn(poste['libelle'], html)
            if poste['statut'] == 'non_compte':
                self.assertIn('non compté', html)


class PompageSansSimulationInventaireTest(SansBase, SimpleTestCase):
    """D-ACAL-178 (04/12/2026) - le rapport d'un POMPAGE se telecharge sans
    simulation ; un autre calepinage garde l'exigence."""

    def _rapport_etude(self, *, pompage):
        pivot = PivotSansBase(copy.deepcopy(LAYOUT_SIMULABLE),
                              resultat={'entree_electrique': {}})
        with mock.patch('apps.calepinage.services.rapport.est_pompage',
                        return_value=pompage):
            return _par_code(pivot)['rapport_etude']

    def test_pompage_sans_simulation_telechargeable(self):
        carte = self._rapport_etude(pompage=True)
        self.assertTrue(carte['disponible'], carte['manque'])

    def test_sans_pompage_la_simulation_reste_exigee(self):
        carte = self._rapport_etude(pompage=False)
        self.assertFalse(carte['disponible'])

    def _plan_cablage(self, *, pompage):
        pivot = PivotSansBase(copy.deepcopy(LAYOUT_SIMULABLE),
                              resultat={'entree_electrique': {}})
        with mock.patch('apps.calepinage.services.rapport.est_pompage',
                        return_value=pompage):
            return _par_code(pivot)['plan_cablage']

    def test_pompage_schema_electrique_sans_objet_jamais_un_manque_vers_un_409(self):
        """N2 (lot 11) - un pompage n'a pas d'onduleur : la carte « Schema
        electrique » ne promet ni « Il manque : Schema unifilaire » ni un clic
        qui mene a un 409. Listee, indisponible, SANS entree ``manque`` (la
        pastille dit « Sans objet »), et le motif le dit en mots."""
        carte = self._plan_cablage(pompage=True)
        self.assertFalse(carte['disponible'])
        self.assertEqual(carte['manque'], [])
        self.assertEqual(carte['motif_indisponible'],
                         "Un pompage n'a pas de schéma d'onduleur : il n'y a "
                         "ni schéma unifilaire ni plan de câblage à produire.")

    def test_hors_pompage_le_manque_du_chainage_reste_nomme(self):
        # ACAL942 - la base (simulation deposee) acquise, le manque PROPRE a
        # la carte est le chainage.
        pivot = PivotSansBase(copy.deepcopy(LAYOUT_SIMULABLE),
                              resultat=dict(_SIMULATION_DEPOSEE,
                                            entree_electrique={}))
        with patch_materiel() as materiel, mock.patch(
                'apps.calepinage.services.rapport.est_pompage',
                return_value=False):
            materiel.return_value = {
                'module': {}, 'onduleur': {}, 'optimiseur': None,
                'designations': {'module': '', 'onduleur': '',
                                 'optimiseur': ''},
                'absents': ('module PV non désigné',)}
            carte = {d['code']: d for d in inventaire_des_documents(
                pivot)['documents']}['plan_cablage']
        self.assertFalse(carte['disponible'])
        self.assertEqual([m['champ'] for m in carte['manque']],
                         ['electrique.chainage'])

    def test_pompage_note_de_calcul_sans_objet_en_mots_jamais_une_cle(self):
        """N5 (lot 11) - la note de calcul d'un pompage (rapport sans
        simulation) est sans objet : le motif le dit en mots, sans nom de
        cle interne ni « relancez le calcul »."""
        from apps.calepinage.services.note_calcul import (
            motif_note_indisponible,
        )

        pivot = PivotSansBase(copy.deepcopy(LAYOUT_SIMULABLE),
                              resultat={'entree_electrique': {}})
        with mock.patch('apps.calepinage.services.rapport.est_pompage',
                        return_value=True):
            motif = motif_note_indisponible(pivot)
        self.assertTrue(motif)
        self.assertNotIn('production.', motif)
        self.assertNotIn('relancez', motif)
        self.assertIn('pompage', motif)

    def test_pompage_avec_chainage_servi_reste_sans_objet(self):
        """Meme avec un chainage servi (forme reelle ``calepinage_simule_reel``)
        : le schema unifilaire livre par la carte exige un onduleur."""
        pivot = calepinage_simule_reel()
        with mock.patch('apps.calepinage.services.rapport.est_pompage',
                        return_value=True):
            carte = _par_code(pivot)['plan_cablage']
        self.assertFalse(carte['disponible'])
        self.assertEqual(carte['manque'], [])

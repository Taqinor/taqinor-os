"""CAL175 — l'agrégat « sorties » SERT la forme que le contrat publie.

L'échantillon ``contract_samples/calepinage_sorties.json`` est parti SEUL sur la
branche avant toute lane (PACT10) ; ce fichier est l'autre moitié du contrat :
il confronte la réponse RÉELLE à l'échantillon, dans les deux sens. Sans lui,
l'échantillon pourrirait dans son coin — ce qui est pire que pas d'échantillon
du tout.

Deux niveaux :

1. PURS (exécutables ici) — la forme, les codes, les motifs et la discipline du
   null sont vérifiés sur un faux calepinage, sans base ;
2. HTTP (base) — la route existe, elle est bornée société et bornée permission.

Run :
    python manage.py test apps.calepinage.tests.test_cal175_sorties -v2
"""
import json
import pathlib
from unittest import mock

from django.test import SimpleTestCase

from apps.calepinage.views import sorties as vue_sorties
from apps.calepinage.views.sorties import SANS_RESULTAT

from .test_cal171_planche import LAYOUT

RACINE_APP = pathlib.Path(__file__).resolve().parents[1]
CONTRAT = json.loads(
    (RACINE_APP / 'contract_samples' / 'calepinage_sorties.json')
    .read_text(encoding='utf-8'))


def inventaire_des_sorties(calepinage):
    """L'inventaire, la lecture STRICTE du servi étant le SEAM (ACAL214).

    La disponibilité de la note ne dépend plus de « la colonne brute n'est
    pas vide » mais du lecteur strict du résultat servi, prouvé de bout en
    bout sur la chaîne RÉELLE par ``test_acal_resultat_servi_livrables.py``.
    Ici le faux calepinage n'a pas de simulation : le seam dit « lisible »
    quand un résultat est posé, et le motif d'absence sinon.
    """
    lisible = bool(calepinage.resultat)
    with mock.patch.object(vue_sorties, '_motif_note',
                           return_value=None if lisible else SANS_RESULTAT), \
            mock.patch('apps.calepinage.services.export_dxf.affectation_pour_dxf', return_value=()), \
            mock.patch(POURQUOI_SANS_CHAINE, return_value=('', '', None)):
        return vue_sorties.inventaire_des_sorties(calepinage)


#: Lot 73 (E) — la cause des lignes de chaîne de l'étape Électrique, lue aussi par la carte DXF.
POURQUOI_SANS_CHAINE = 'apps.calepinage.services.pret_a_envoyer.pourquoi_sans_chaine_du_calepinage'


class FauxCalepinage:
    """Les seuls champs que l'inventaire LIT — rien de plus."""

    def __init__(self, **champs):
        self.pk = champs.get('pk', 41)
        self.titre = champs.get('titre', 'Toiture atelier — Bouskoura')
        self.layout_hash = champs.get('layout_hash', '0' * 63 + '1')
        self.version_moteur = champs.get('version_moteur', 'calepinage-1.0.0')
        self.roof_layout = champs.get('roof_layout', LAYOUT)
        self.resultat = champs.get('resultat', {'pose': {'total_modules': 2}})
        self.roof_image = champs.get('roof_image', 'roofs/1/calepinage-41.png')


class FormeDuContratTest(SimpleTestCase):
    def setUp(self):
        self.reponse = inventaire_des_sorties(FauxCalepinage())

    def test_les_cles_de_racine_sont_celles_du_contrat(self):
        self.assertEqual(sorted(self.reponse),
                         sorted(CONTRAT['exemple']))

    def test_lot69_la_liste_dit_si_le_dxf_porte_les_chaines(self):
        self.assertIs(self.reponse['dxf_porte_les_chaines'], False)  # aucune affectation publiée
        module = {'module': 'P1#1', 'chaine': 'S1'}
        with mock.patch('apps.calepinage.services.export_dxf._geometrie_et_modules',
                        return_value=({}, [module])):
            self.assertIs(vue_sorties.inventaire_des_sorties(FauxCalepinage())['dxf_porte_les_chaines'], True)

    def test_acal1834_la_liste_dit_quand_le_plan_de_pose_n_a_que_des_points(self):
        """Cotes de module inconnues : le plan existe, ses panneaux n'y sont que des points."""
        import copy

        sans_cotes = copy.deepcopy(LAYOUT)
        sans_cotes.pop('modules', None)
        sans_cotes['panelWatt'] = 123
        self.assertIs(self.reponse['plan_pose_en_points'], False)
        self.assertIs(vue_sorties.inventaire_des_sorties(
            FauxCalepinage(roof_layout=sans_cotes))['plan_pose_en_points'], True)
        self.assertIs(vue_sorties.inventaire_des_sorties(FauxCalepinage(roof_layout={}))['plan_pose_en_points'], False)

    def test_lot70_acal2154_la_liste_dit_pourquoi_le_dxf_ne_porte_pas_les_chaines(self):
        self.assertEqual(self.reponse['dxf_sans_chaines_cause'], 'sans_affectation')  # enregistré, aucune affectation
        module = {'module': 'P1#1', 'chaine': 'S1'}
        with mock.patch('apps.calepinage.services.export_dxf._geometrie_et_modules',
                        return_value=({}, [module])):
            self.assertIsNone(vue_sorties.inventaire_des_sorties(FauxCalepinage())['dxf_sans_chaines_cause'])
        vide = vue_sorties.inventaire_des_sorties(FauxCalepinage(roof_layout={}))
        self.assertEqual(vide['dxf_sans_chaines_cause'], 'non_enregistre')
        refusee = vue_sorties.inventaire_des_sorties(FauxCalepinage(roof_layout={'pans': 'illisible'}))
        self.assertEqual(refusee['dxf_sans_chaines_cause'], 'planche_refusee')
        with mock.patch('apps.calepinage.services.equipements.conception_en_recalcul', return_value=True):
            recalcul = vue_sorties.inventaire_des_sorties(FauxCalepinage())
        self.assertEqual(recalcul['dxf_sans_chaines_cause'], 'en_recalcul')

    def test_lot73_sans_affectation_seulement_quand_l_electrique_ne_nomme_aucune_cause(self):
        """Lot 73 (E) — onduleur absent : la carte DXF ne dit plus « sans affectation » (qui menait à « Affecter les
        chaînes ») ; elle sert la cause et le geste des lignes de chaîne de l'étape Électrique."""
        self.assertIsNone(self.reponse['dxf_sans_chaines_motif'])  # rien de nommé : aucune chaîne affectée
        cible = {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''}
        nommee = ('Onduleur non désigné', 'Choisir le module et l’onduleur', cible)
        with mock.patch('apps.calepinage.services.export_dxf.affectation_pour_dxf', return_value=()), \
                mock.patch.object(vue_sorties, '_motif_note', return_value=None), \
                mock.patch(POURQUOI_SANS_CHAINE, return_value=nommee):
            reponse = vue_sorties.inventaire_des_sorties(FauxCalepinage())
        self.assertEqual(reponse['dxf_sans_chaines_cause'], 'chaines_non_calculables')
        self.assertEqual(reponse['dxf_sans_chaines_motif'],
                         {'cause': 'Onduleur non désigné', 'geste': 'Choisir le module et l’onduleur', 'cible': cible})

    def test_lot69_chaines_calculees_la_cause_ne_masque_pas_l_affectation(self):
        """Lot 69 — l'étape Électrique ne dit la cause que sur une ligne de chaîne ABSENTE : quand le calcul SERT des
        verdicts de chaîne, il ne manque que l'affectation, et la carte DXF garde « sans affectation » (donc
        « Affecter les chaînes ») au lieu de « chaînes non calculables »."""
        cible = {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''}
        nommee = ('Onduleur non désigné', 'Choisir le module et l’onduleur', cible)
        servi = {'electrique': {'verdicts': [{'code': 'voc_cold_under_vmax', 'conforme': True}]}}
        with mock.patch('apps.calepinage.services.export_dxf.affectation_pour_dxf', return_value=()), \
                mock.patch.object(vue_sorties, '_motif_note', return_value=None), \
                mock.patch(POURQUOI_SANS_CHAINE, return_value=nommee), \
                mock.patch('apps.calepinage.selectors.resultat_servi', return_value=servi):
            reponse = vue_sorties.inventaire_des_sorties(FauxCalepinage())
        self.assertEqual(reponse['dxf_sans_chaines_cause'], 'sans_affectation')
        self.assertIsNone(reponse['dxf_sans_chaines_motif'])

    def test_lot69_la_note_d_un_pompage_est_servie_sans_objet(self):
        from apps.calepinage.services.note_calcul import MOTIF_POMPAGE_SANS_NOTE

        self.assertFalse(any(s['sans_objet'] for s in self.reponse['sorties']))
        with mock.patch.object(vue_sorties, '_motif_note', return_value=MOTIF_POMPAGE_SANS_NOTE), \
                mock.patch('apps.calepinage.services.export_dxf.affectation_pour_dxf', return_value=()), \
                mock.patch(POURQUOI_SANS_CHAINE, return_value=('', '', None)):
            reponse = vue_sorties.inventaire_des_sorties(FauxCalepinage())
        self.assertEqual([s['code'] for s in reponse['sorties'] if s['sans_objet']],
                         ['note_calcul_pdf'])

    def test_les_cles_d_une_sortie_sont_celles_du_contrat(self):
        attendues = sorted(CONTRAT['exemple']['sorties'][0])
        for sortie in self.reponse['sorties']:
            self.assertEqual(sorted(sortie), attendues,
                             'sortie « %s » hors contrat' % sortie.get('code'))

    def test_les_codes_et_l_ordre_sont_ceux_du_contrat(self):
        self.assertEqual([s['code'] for s in self.reponse['sorties']],
                         [s['code'] for s in CONTRAT['exemple']['sorties']])

    def test_les_adresses_sont_celles_du_contrat_pour_ce_calepinage(self):
        attendues = [s['endpoint'] for s in CONTRAT['exemple']['sorties']]
        self.assertEqual([s['endpoint'] for s in self.reponse['sorties']],
                         attendues)

    def test_acal1307_seul_le_dxf_sert_une_image_d_apercu_celle_du_contrat(self):
        self.assertEqual([s['apercu'] for s in self.reponse['sorties']],
                         [s['apercu'] for s in CONTRAT['exemple']['sorties']])

    def test_le_png_est_produit_par_le_navigateur(self):
        png = [s for s in self.reponse['sorties']
               if s['code'] == 'planche_png'][0]
        svg = [s for s in self.reponse['sorties']
               if s['code'] == 'planche_svg'][0]
        self.assertEqual(png['produit_par'], 'navigateur')
        # Le navigateur convertit le SVG FRÈRE : même adresse, pas une route
        # `planche.png` qui n'existe pas côté serveur.
        self.assertEqual(png['endpoint'], svg['endpoint'])


class DisponibiliteTest(SimpleTestCase):
    def test_une_sortie_prete_ne_porte_aucun_motif(self):
        for sortie in inventaire_des_sorties(FauxCalepinage())['sorties']:
            if sortie['disponible']:
                self.assertIsNone(sortie['motif_indisponible'])

    def test_sans_conception_tout_est_indisponible_avec_son_motif(self):
        reponse = inventaire_des_sorties(
            FauxCalepinage(roof_layout=None, resultat=None, roof_image='',
                           layout_hash='', version_moteur=''))
        self.assertEqual(len(reponse['sorties']),
                         len(CONTRAT['exemple_vide']['sorties']))
        for sortie in reponse['sorties']:
            self.assertFalse(sortie['disponible'], sortie['code'])
            self.assertTrue(sortie['motif_indisponible'], sortie['code'])

    def test_une_sortie_indisponible_reste_listee(self):
        # La masquer laisserait l'écran muet sur une absence qui a une cause.
        codes = [s['code'] for s in inventaire_des_sorties(
            FauxCalepinage(roof_layout=None))['sorties']]
        self.assertIn('planche_pdf', codes)

    def test_sans_parcelle_seul_le_plan_de_masse_tombe(self):
        reponse = inventaire_des_sorties(FauxCalepinage())
        masse = [s for s in reponse['sorties']
                 if s['code'] == 'plan_masse_pdf'][0]
        toiture = [s for s in reponse['sorties']
                   if s['code'] == 'plan_toiture_pdf'][0]
        self.assertFalse(masse['disponible'])
        self.assertIn('parcelle', masse['motif_indisponible'])
        self.assertTrue(toiture['disponible'])

    def test_champ_au_sol_seul_aucun_plan_de_toiture_le_mixte_le_garde(self):
        champ = {'id': 'champ-1', 'kind': 'sol', 'label': 'Champ au sol 1', 'moduleWc': 550, 'engine': {'modules': 176}}
        sol = {s['code']: s['libelle'] for s in inventaire_des_sorties(
            FauxCalepinage(roof_layout={'zones': [], 'poseSurfaces': [champ]}))['sorties']}
        self.assertNotIn('plan_toiture_pdf', sol)
        self.assertNotIn('toiture', sol['image_3d'] + sol['plan_masse_pdf'])
        mixte = [s['code'] for s in inventaire_des_sorties(
            FauxCalepinage(roof_layout=dict(LAYOUT, poseSurfaces=[champ])))['sorties']]
        self.assertIn('plan_toiture_pdf', mixte)

    def test_sans_resultat_la_note_de_calcul_tombe_seule(self):
        reponse = inventaire_des_sorties(FauxCalepinage(resultat=None))
        note = [s for s in reponse['sorties']
                if s['code'] == 'note_calcul_pdf'][0]
        planche = [s for s in reponse['sorties']
                   if s['code'] == 'planche_pdf'][0]
        self.assertFalse(note['disponible'])
        self.assertTrue(planche['disponible'])

    def test_l_empreinte_non_calculee_vaut_null_jamais_chaine_vide(self):
        reponse = inventaire_des_sorties(
            FauxCalepinage(layout_hash='', version_moteur=''))
        self.assertIsNone(reponse['layout_hash'])
        self.assertIsNone(reponse['version_moteur'])


class MotifsAlignesSurLaConceptionTest(SimpleTestCase):
    """ACAL942 (20/12, preuve en direct) — une conception ENREGISTRÉE que la planche refuse dit la raison du refus
    (celle que sert l'endpoint), jamais « Aucune conception enregistrée » ; sans conception, la note de calcul ne dit
    pas « Conception enregistrée — il manque le calcul »."""

    def _sortie(self, reponse, code):
        return [s for s in reponse['sorties'] if s['code'] == code][0]

    def test_conception_enregistree_refusee_par_la_planche_dit_la_raison(self):
        from apps.calepinage.services.planche import PlancheRefusee, geometrie_de_planche

        vide = {'schema_version': 1}
        with self.assertRaises(PlancheRefusee) as refus:
            geometrie_de_planche(vide)
        reponse = inventaire_des_sorties(FauxCalepinage(roof_layout=vide))
        for code in ('plan_pose_pdf', 'planche_pdf', 'dxf', 'plan_lestage_pdf'):  # + lestage (tour 3, P3E1)
            self.assertEqual(self._sortie(reponse, code)['motif_indisponible'], str(refus.exception), code)

    def test_sans_conception_la_note_ne_dit_pas_conception_enregistree(self):
        from apps.calepinage.services.documents import MOTIF_SANS_SIMULATION_DOCUMENT

        with mock.patch.object(vue_sorties, '_motif_note', return_value=MOTIF_SANS_SIMULATION_DOCUMENT):
            reponse = vue_sorties.inventaire_des_sorties(FauxCalepinage(roof_layout=None, resultat=None))
        self.assertEqual(self._sortie(reponse, 'note_calcul_pdf')['motif_indisponible'], SANS_RESULTAT)

    def test_conception_enregistree_sans_toit_trace_ne_renvoie_pas_a_enregistrer(self):
        """Tour 3 (P3D1, cal 90) — enregistrée sans contour : la carte demande de TRACER le toit, jamais
        « Enregistrez la conception » (elle l'est), ni un mot en majuscules."""
        reponse = inventaire_des_sorties(FauxCalepinage(roof_layout={'schema_version': 1}))
        motif = self._sortie(reponse, 'plan_pose_pdf')['motif_indisponible']
        self.assertNotIn('Enregistrez la conception', motif)
        self.assertNotIn('STOCKÉS', motif)
        self.assertIn('tracez', motif.lower())


class MemoireDeLInventaireTest(SimpleTestCase):
    """Lot 69 (mémoire de l'onglet Fixation) — la liste des sorties est un
    INVENTAIRE : elle ne construit aucun rendu lourd, et la publication
    ``GET resultat/`` qu'elle lit (note de calcul + indicateur DXF) n'est
    calculée qu'UNE fois par liste, puis relâchée."""

    RENDUS_LOURDS = (
        'apps.calepinage.services.planche.rendre_planche_pdf',
        'apps.calepinage.services.export_dxf.exporter_dxf',
        'apps.calepinage.services.note_calcul.rendre_note_calcul',
        'apps.calepinage.services.plan_lestage.rendre_plan_lestage_pdf',
        'apps.calepinage.services.export_tableur.exporter_xlsx',
    )

    def _inventaire_espionne(self, calepinage):
        from contextlib import ExitStack
        from apps.calepinage.services import electrique

        servi = {'electrique': {'affectation': []}}
        with ExitStack() as pile:
            calcul = pile.enter_context(mock.patch.object(
                electrique, '_resultat_calepinage_calcule', return_value=servi))
            rendus = [pile.enter_context(mock.patch(
                chemin, side_effect=AssertionError(chemin)))
                for chemin in self.RENDUS_LOURDS]
            pile.enter_context(mock.patch(
                'apps.calepinage.services.equipements.conception_en_recalcul',
                return_value=None))
            sortie = vue_sorties.inventaire_des_sorties(calepinage)
        return sortie, calcul, rendus

    def test_la_liste_ne_construit_aucun_rendu_lourd(self):
        sortie, _, rendus = self._inventaire_espionne(FauxCalepinage())
        self.assertEqual(len(sortie['sorties']), len(CONTRAT['exemple']['sorties']))
        for rendu in rendus:
            rendu.assert_not_called()

    def test_la_publication_n_est_calculee_qu_une_fois_par_liste(self):
        calepinage = FauxCalepinage(resultat={
            'pose': {'total_modules': 2},
            'simulation': {'hash_entree': 'a' * 64}})
        _, calcul, _ = self._inventaire_espionne(calepinage)
        self.assertEqual(calcul.call_count, 1)

    def test_hors_de_la_liste_rien_n_est_retenu(self):
        from apps.calepinage.services import electrique, publication_unique

        calepinage = FauxCalepinage()
        self._inventaire_espionne(calepinage)  # la liste elle-même ne laisse rien derrière elle
        self.assertIsNone(publication_unique._PUBLICATION_PAR_LECTURE.get())
        with mock.patch.object(electrique, '_resultat_calepinage_calcule',
                               return_value={}) as calcul:
            electrique.resultat_calepinage(calepinage)
            electrique.resultat_calepinage(calepinage)
        self.assertEqual(calcul.call_count, 2)
        self.assertIsNone(publication_unique._PUBLICATION_PAR_LECTURE.get())


class ComptageSurCalculReelTest(SimpleTestCase):
    """ACAL2156 — le comptage sur un calepinage SIMULÉ par les vrais écrivains, publication RÉELLEMENT calculée
    (espionnée, jamais remplacée) : une liste = un calcul ; la liste suivante recalcule."""

    def _compter(self, lectures, inventaire):
        from apps.calepinage.services import electrique
        from .acal_livrables_helpers import (
            LAYOUT_PLANCHE_SIMULABLE, calepinage_simule_reel, patch_materiel, pvgis_injoignable)

        calepinage = calepinage_simule_reel(LAYOUT_PLANCHE_SIMULABLE)  # dessinable : la liste lit aussi le DXF
        reel = electrique._resultat_calepinage_calcule
        with patch_materiel(), pvgis_injoignable(), mock.patch.object(
                electrique, '_resultat_calepinage_calcule', wraps=reel) as calcul:
            for _ in range(lectures):
                inventaire(calepinage)
        return calcul.call_count

    def test_chaque_liste_calcule_la_publication_exactement_une_fois(self):
        self.assertEqual(self._compter(1, vue_sorties.inventaire_des_sorties), 1)
        self.assertEqual(self._compter(2, vue_sorties.inventaire_des_sorties), 2)

    def test_temoin_sans_le_cadre_la_meme_liste_calcule_plusieurs_fois(self):
        self.assertGreater(self._compter(1, vue_sorties._inventaire_des_sorties), 1)

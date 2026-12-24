"""CIQ117 — clés ``etude_params`` C&I v2 au schéma, propriétaire ``moteur_ci`` ;
le calepinage n'écrit plus d'économies sur un devis commercial/industriel.

SimpleTestCase : aucune base. Les clés viennent du contrat partagé
``contract_samples/etude_ci_preview.json`` (``cles_etude_params_ci_v2``).
"""
import json
import os
import re
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase
from django.utils import timezone

from apps.stock.models import FicheTechnique
from apps.ventes import electrical_service, tarif_ci
from apps.ventes.domain import etude_schema as es
from apps.ventes.domain.etudes import (
    CLES_DERIVEES_NON_COPIEES, etude_params_pour_copie)
from apps.ventes.models import Devis
from apps.ventes.services import build_devis_auto
from apps.ventes.tests.test_ciq120_devis_auto_ci import _Base, _tarif_grille

_CONTRAT = os.path.join(os.path.dirname(__file__), os.pardir,
                        'contract_samples', 'etude_ci_preview.json')


def _cles_v2():
    with open(_CONTRAT, encoding='utf-8') as fh:
        return json.load(fh)['cles_etude_params_ci_v2']


class SchemaCiV2Test(SimpleTestCase):
    def test_chaque_cle_v2_declaree_avec_son_proprietaire(self):
        cles = _cles_v2()
        for entree in cles['entrees']:
            with self.subTest(cle=entree['cle']):
                regle = es.SCHEMA.get(entree['cle'])
                self.assertIsNotNone(regle)
                self.assertEqual(regle['proprietaire'], entree['proprietaire'])
                self.assertEqual(regle['nature'], es.ENTREE)
        for derivee in cles['derivees']:
            with self.subTest(cle=derivee['cle']):
                regle = es.SCHEMA.get(derivee['cle'])
                self.assertIsNotNone(regle)
                self.assertEqual(regle['proprietaire'], es.MOTEUR_CI)
                self.assertEqual(derivee['proprietaire'], es.MOTEUR_CI)
                self.assertEqual(regle['nature'], es.DERIVEE)

    def test_derivee_etude_ci_ecrite_par_le_navigateur_refusee(self):
        self.assertEqual(
            es.cles_refusees_pour(es.ECRAN, ['etude_ci', 'production_figee']),
            ['etude_ci', 'production_figee'])
        with self.assertRaises(ValueError) as ctx:
            es.fusionner({}, proprietaire=es.ECRAN, etude_ci={'version': 1})
        self.assertIn('etude_ci', str(ctx.exception))
        # Le moteur, lui, a le droit.
        bloc = es.fusionner({}, proprietaire=es.MOTEUR_CI,
                            etude_ci={'version': 1})
        self.assertEqual(bloc['etude_ci'], {'version': 1})

    def test_entrees_ecran_acceptees(self):
        bloc = {
            'mode': 'commercial', 'site': {'ville': 'Marrakech'},
            'tension': 'bt', 'phases': 'tri', 'puissance_souscrite_kva': None,
            'consommation': {'kwh_mensuels': [1] * 12}, 'rythme': {},
            'courbe_mesuree': None, 'toit': {}, 'contraintes': {},
            'options': {}, 'taille_explicite_kwc': 120,
        }
        self.assertEqual(es.valider(bloc), [])
        self.assertEqual(es.cles_refusees_pour(es.ECRAN, bloc), [])

    def test_d_hyb_4_nb_batteries_entree_persistee_dans_options(self):
        """D-HYB-4 (17/11/2026) — ``options.nb_batteries`` est une FEUILLE
        d'entrée : lue dans le corps / le devis, recopiée dans
        ``etude_params.options`` ; une saisie non entière n'est pas un choix."""
        from apps.ventes.domain.etude_ci import FEUILLES, entrees_pour_etude_params
        from apps.ventes.domain.etude_ci_batterie import nb_batteries_choisi
        self.assertIn(('nb_batteries', 'options.nb_batteries'), FEUILLES)
        self.assertEqual(es.valider({'options': {'om': True, 'nb_batteries': 2}}), [])
        self.assertEqual(entrees_pour_etude_params({
            'om': {'valeur': True}, 'nb_batteries': {'valeur': 2}})['options'],
            {'om': True, 'nb_batteries': 2})
        for valeur, attendu in ((2, 2), (2.0, 2), ('3', 3), (1, 1), (0, None), (-1, None),
                                (1.5, None), (True, None), (None, None), ('deux', None),
                                (float('nan'), None), (float('inf'), None)):
            with self.subTest(valeur=valeur):
                self.assertEqual(nb_batteries_choisi(valeur), attendu)

    def test_cle_inconnue_nommee_en_francais(self):
        reproches = es.valider({'cle_inventee_ci': 1})
        self.assertEqual(len(reproches), 1)
        self.assertIn('cle_inventee_ci', reproches[0])
        self.assertIn('Clé inconnue', reproches[0])

    def test_provenance_tva_hors_vocabulaire_refusee_a_l_ecriture(self):
        """ERR-ACC-ETUDE-PARAMS-PROVENANCE — une ``provenance`` inconnue de
        ``tva_recuperable`` est refusée à l'écriture en nommant le champ (elle
        cassait ensuite ``GET …/economie-ci/``) ; les valeurs admises passent."""
        champ = 'saisies_economie_ci.tva_recuperable.provenance'
        with self.assertRaises(ValueError) as ctx:
            es.fusionner({}, proprietaire=es.ECRAN, saisies_economie_ci={
                'tva_recuperable': {'valeur': 'oui', 'provenance': 'devine'}})
        self.assertIn(champ, str(ctx.exception))
        for provenance in ('lead', 'declare_client', None):
            with self.subTest(provenance=provenance):
                self.assertEqual(es.valider({'saisies_economie_ci': {
                    'tva_recuperable': {'valeur': 'non',
                                        'provenance': provenance}}}), [])
        self.assertEqual(es.valider({'saisies_economie_ci': {}}), [])

    def test_cles_v1_retirees_par_ciq129(self):
        """CIQ129 — les clés `a_retirer_v1` ont quitté le schéma : chacune
        reçue est refusée en la nommant."""
        for cle in _cles_v2()['a_retirer_v1']:
            self.assertNotIn(cle, es.SCHEMA)
            self.assertIn(cle, es.CLES_RETIREES_CI_V1)

    def test_derivees_non_copiees(self):
        self.assertIn('etude_ci', CLES_DERIVEES_NON_COPIEES)
        self.assertIn('production_figee', CLES_DERIVEES_NON_COPIEES)
        copie = etude_params_pour_copie({
            'mode': 'industriel', 'etude_ci': {'version': 1},
            'production_figee': {'lat': 1}})
        self.assertEqual(copie, {'mode': 'industriel'})


class LayoutParMarcheTest(SimpleTestCase):
    RESULTAT = {'annualKwh': 180000, 'savings': 240005, 'kwc': 110}

    def test_industriel_mt_aucune_economie_du_layout(self):
        self.assertEqual(es.cles_etude_du_layout('industriel', self.RESULTAT),
                         {})
        self.assertEqual(es.cles_etude_du_layout('commercial', self.RESULTAT),
                         {})

    def test_residentiel_inchange(self):
        # Lot 24 (fondateur 15/12/2026) — ``savings`` du layout n'est plus
        # recopiée : le PDF n'imprime que l'économie du calcul horaire.
        self.assertEqual(
            es.cles_etude_du_layout('residentiel', self.RESULTAT),
            {'production_annuelle': 180000,
             'production_source': 'calepinage'})  # ACAL101 — provenance
        self.assertEqual(es.cles_etude_du_layout('agricole', {'annualKwh': 5}),
                         {'production_annuelle': 5,
                          'production_source': 'calepinage'})

    def _ecrire(self, mode):
        from apps.ventes.domain import pipeline
        devis = SimpleNamespace(pk=None, etude_params={},
                                mode_installation=mode)
        intention = SimpleNamespace(
            mode_installation=mode, layout={'result': self.RESULTAT},
            composition_les_deux=False)
        with mock.patch.object(pipeline, 'estampiller_provenance',
                               return_value=None), \
                mock.patch.object(pipeline, '_scenario_de',
                                  return_value='Sans batterie'):
            return pipeline.ecrire_etude_params(devis, intention, ())

    def test_lot23_economie_synchronisee_arrondie_jamais_tronquee(self):
        """Lot 23 (economie-arrondi) — l'entier annuel est ARRONDI par la
        fonction du bloc horaire (``round()`` au pair), plus tronqué.
        Lot 24 (fondateur 15/12/2026) — l'économie du layout n'est plus
        recopiée du tout (mutant : la recopier ⇒ rouge) ; la production
        garde l'arrondi."""
        from apps.ventes.quote_engine.montants import entier_annuel
        for brut in (17340.6, 17340.4):
            cles = es.cles_etude_du_layout(
                'residentiel', {'annualKwh': 8843.66, 'savings': brut})
            self.assertNotIn('economies_annuelles', cles)
            self.assertEqual(cles['production_annuelle'], 8844)
            # Le MÊME mode que le bloc horaire du moteur (``pricing``).
            self.assertEqual(entier_annuel(brut), round(brut))
        # Au pair, comme ``round()`` du bloc horaire : jamais deux modes.
        self.assertEqual(entier_annuel(12968.5), 12968)
        self.assertEqual(entier_annuel(12969.5), 12970)

    def test_lot23_pipeline_ecrit_l_economie_arrondie(self):
        """La synchronisation (``pipeline.ecrire_etude_params``) écrit l'entier
        arrondi de la production. Lot 24 (fondateur 15/12/2026) — et plus
        aucune économie du layout : le PDF ne l'imprime plus."""
        from apps.ventes.domain import pipeline
        devis = SimpleNamespace(pk=None, etude_params={},
                                mode_installation='residentiel')
        intention = SimpleNamespace(
            mode_installation='residentiel',
            layout={'result': {'annualKwh': 8843.66, 'savings': 17340.6, 'kwc': 5.76}},
            composition_les_deux=False)
        with mock.patch.object(pipeline, 'estampiller_provenance',
                               return_value=None), \
                mock.patch.object(pipeline, '_scenario_de',
                                  return_value='Sans batterie'):
            bloc = pipeline.ecrire_etude_params(devis, intention, ())
        self.assertNotIn('economies_annuelles', bloc)
        self.assertEqual(bloc['production_annuelle'], 8844)

    def test_pipeline_industriel_n_ecrit_pas_economies(self):
        bloc = self._ecrire('industriel')
        self.assertNotIn('economies_annuelles', bloc)
        self.assertNotIn('production_annuelle', bloc)

    def test_pipeline_residentiel_ecrit_comme_avant(self):
        bloc = self._ecrire('residentiel')
        # Lot 24 (fondateur 15/12/2026) — plus d'économie du layout rangée.
        self.assertNotIn('economies_annuelles', bloc)
        self.assertEqual(bloc['production_annuelle'], 180000)

    #: ACAL912 — zone 42 modules + champ au sol 176 ; ``result`` racine = le
    #: toit seul (40 424 kWh, rejeu REJEU-NEW-2).
    TOIT_ET_SOL = {
        'panelWatt': 710, 'result': {'annualKwh': 40424, 'savings': 30000},
        'zones': [{'id': 'Z1', 'geometry': {'count': 42}}],
        'poseSurfaces': [{'kind': 'sol', 'id': 'TERRAIN', 'label': 'Champ au sol',
                          'moduleWc': 550, 'engine': {'modules': 176}}]}

    def test_acal912_surface_de_pose_retire_la_production_du_toit_seul(self):
        """Mutant : écrire ``result.annualKwh`` malgré la surface ⇒ rouge."""
        self.assertEqual(
            es.cles_etude_du_layout('residentiel', self.TOIT_ET_SOL['result'], self.TOIT_ET_SOL),
            {'production_annuelle': None, 'production_source': None,
             'economies_annuelles': None})
        devis = SimpleNamespace(pk=None, mode_installation='residentiel', etude_params={
            'production_annuelle': 40424, 'production_source': 'calepinage',
            'economies_annuelles': 30000})
        intention = SimpleNamespace(mode_installation='residentiel', layout=self.TOIT_ET_SOL,
                                    composition_les_deux=False)
        from apps.ventes.domain import pipeline
        with mock.patch.object(pipeline, 'estampiller_provenance', return_value=None), \
                mock.patch.object(pipeline, '_scenario_de', return_value='Sans batterie'):
            bloc = pipeline.ecrire_etude_params(devis, intention, ())
        for cle in ('production_annuelle', 'production_source', 'economies_annuelles'):
            self.assertNotIn(cle, bloc)

    def test_acal912_toit_seul_inchange_au_bit_pres(self):
        toit = {k: v for k, v in self.TOIT_ET_SOL.items() if k != 'poseSurfaces'}
        self.assertEqual(es.cles_etude_du_layout('residentiel', toit['result'], toit),
                         es.cles_etude_du_layout('residentiel', toit['result']))
        vide = dict(self.TOIT_ET_SOL, poseSurfaces=[{'kind': 'sol', 'engine': {'modules': 0}}])
        self.assertEqual(es.cles_etude_du_layout('residentiel', vide['result'], vide)['production_annuelle'],
                         40424)
        self.assertEqual(es.cles_etude_du_layout('industriel', {}, self.TOIT_ET_SOL), {})


class OnduleursAnnoncesCiTest(_Base):
    """Le schéma, l'annexe et la page annoncent les onduleurs VENDUS : le
    disjoncteur « … — sortie Onduleur réseau … » n'en est pas un (100 kWc
    vendait 2 × 50 kW et le schéma annonçait 4 × 50 kW)."""

    def _devis(self, kwc):
        FicheTechnique.objects.filter(produit=self.panneau).update(
            temp_coeff_voc_pct_c=Decimal('-0.260'), temp_coeff_pmax_pct_c=Decimal('-0.340'))
        lead = self._lead(conso_mensuelle_kwh=Decimal('60000'))
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=_tarif_grille):
            devis = build_devis_auto(lead=lead, user=self.user, company=self.co,
                                     target_kwc=Decimal(kwc))
        electrical_service.build_electrical_design(Devis.objects.get(pk=devis.pk))
        return Devis.objects.get(pk=devis.pk)

    def _verifie(self, devis, vendus):
        relu = Devis.objects.get(pk=devis.pk)
        lignes = electrical_service._lignes_de_l_option(relu, 'sans')
        self.assertEqual(electrical_service._quantites_de_l_option(lignes)[1], vendus)
        svg = electrical_service.rendre_schema_electrique_du_devis(relu)
        self.assertEqual(re.findall(r'(\d+) × 50 kW', svg), [str(vendus)])
        page = electrical_service.schema_electrique_public(
            Devis.objects.get(pk=devis.pk), standard=False, option_totals={'sans_batterie': 1})
        self.assertEqual(
            [o['nombre'] for o in page['options']['sans_batterie']['onduleurs']], [vendus])

    def test_annonce_egale_vendu_a_100_et_200_kwc(self):
        for kwc, vendus in ((100, 2), (200, 4)):
            with self.subTest(kwc=kwc):
                devis = self._devis(kwc)
                self.assertEqual(sum(li.quantite for li in devis.lignes.all()
                                     if li.produit_id == self.onduleur.pk), vendus)
                organe = devis.lignes.get(produit=self.disjoncteur)
                self.assertIn('Onduleur', organe.designation)
                self.assertIsNone(organe.role_devis)
                self._verifie(devis, vendus)

    def test_devis_envoye_au_role_deja_range(self):
        devis = self._devis(100)
        devis.lignes.filter(produit=self.disjoncteur).update(role_devis='onduleur_reseau')
        Devis.objects.filter(pk=devis.pk).update(statut='envoye', date_envoi=timezone.now())
        avant = Devis.objects.values('electrical_design', 'electrical_design_hash').get(pk=devis.pk)
        self._verifie(devis, 2)
        self.assertEqual(Devis.objects.values(
            'electrical_design', 'electrical_design_hash').get(pk=devis.pk), avant)

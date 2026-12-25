"""CIQ117 — clés ``etude_params`` C&I v2 au schéma, propriétaire ``moteur_ci`` ;
le calepinage n'écrit plus d'économies sur un devis commercial/industriel.

Clés : SimpleTestCase, aucune base. Les clés viennent du contrat partagé
``contract_samples/etude_ci_preview.json`` (``cles_etude_params_ci_v2``).
"""
import json
import os
from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes import electrical_service, selectors_deploiement, tarif_ci
from apps.ventes.domain import etude_schema as es
from apps.ventes.domain.etudes import (
    CLES_DERIVEES_NON_COPIEES, etude_params_pour_copie)
from apps.ventes.models import Devis, DevisSignature, LigneDevis
from apps.ventes.services import build_devis_auto
from apps.ventes.tests.test_ciq120_devis_auto_ci import _Base, _semer_batterie, _tarif_grille
from apps.ventes.utils.options import option_totaux
from authentication.models import Company
from core.models import IdempotencyKey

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
    """Le disjoncteur « sortie Onduleur … » n'est pas un onduleur : le schéma, l'annexe
    et la page annonçaient « 4 × 50 kW » pour 2 onduleurs vendus."""

    def setUp(self):
        super().setUp()
        FicheTechnique.objects.filter(produit=self.panneau).update(
            temp_coeff_voc_pct_c=Decimal('-0.260'), temp_coeff_pmax_pct_c=Decimal('-0.340'))
        selectors_deploiement.oublier_instant_retrait_coupures()
        self.addCleanup(selectors_deploiement.oublier_instant_retrait_coupures)

    def _devis_100_kwc(self):
        with mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=_tarif_grille):
            return build_devis_auto(lead=self._lead(conso_mensuelle_kwh=Decimal('60000')),
                                    user=self.user, company=self.co, target_kwc=Decimal('100'))

    def _compte(self, devis, variante='sans'):
        frais = Devis.objects.get(pk=devis.pk)
        return electrical_service._quantites_de_l_option(
            electrical_service._lignes_de_l_option(frais, variante))[1]

    def _disjoncteurs(self, devis):
        return devis.lignes.filter(produit=self.disjoncteur)

    def _ecrit_avant(self):
        """Le devis tel que l'ancien code l'écrivait : disjoncteur rangé en onduleur."""
        devis = self._devis_100_kwc()
        self._disjoncteurs(devis).update(role_devis='onduleur_reseau')
        return devis

    def test_devis_neuf_role_compte_et_schema(self):
        devis = self._devis_100_kwc()
        self.assertEqual([li.role_devis for li in self._disjoncteurs(devis)], ['tableau'])
        self.assertEqual(self._compte(devis), 2)
        electrical_service.build_electrical_design(Devis.objects.get(pk=devis.pk))
        svg = str(electrical_service.rendre_schema_electrique_du_devis(Devis.objects.get(pk=devis.pk)))
        self.assertIn('2 × 50 kW', svg)
        self.assertNotIn('4 × 50 kW', svg)

    def test_devis_ecrit_avant_brouillon_et_envoye_corriges(self):
        devis = self._ecrit_avant()
        for statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE):
            with self.subTest(statut=statut):
                Devis.objects.filter(pk=devis.pk).update(statut=statut)
                self.assertEqual(self._compte(devis), 2)

    def test_devis_accepte_ou_signe_avant_garde_son_compte(self):
        devis = self._ecrit_avant()
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE, date_acceptation=timezone.localdate())
        # Mise en service pas encore posée, puis posée le jour même : rien ne change.
        self.assertEqual(self._compte(devis), 4)
        IdempotencyKey.objects.create(cle=selectors_deploiement.CLE_ONDULEURS_FICHE)
        selectors_deploiement.oublier_instant_retrait_coupures()
        self.assertEqual(self._compte(devis), 4)
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.EXPIRE)
        DevisSignature.objects.create(
            company=self.co, devis=devis, signataire_nom='Client', consentement_explicite=True,
            signed_at=timezone.now() - timedelta(days=30))
        self.assertEqual(self._compte(devis), 4)

    def test_devis_accepte_apres_la_mise_en_service_corrige(self):
        devis = self._ecrit_avant()
        IdempotencyKey.objects.create(cle=selectors_deploiement.CLE_ONDULEURS_FICHE)
        IdempotencyKey.objects.filter(cle=selectors_deploiement.CLE_ONDULEURS_FICHE).update(
            created_at=timezone.now() - timedelta(days=10))
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE, date_acceptation=timezone.localdate())
        self.assertEqual(self._compte(devis), 2)

    def test_un_onduleur_nomme_coffret_reste_un_onduleur(self):
        devis = self._devis_100_kwc()
        Produit.objects.filter(pk=self.onduleur.pk).update(nom='Coffret onduleur hybride Deye 8kW')
        devis.lignes.filter(produit=self.onduleur).update(designation='Coffret onduleur hybride Deye 8kW')
        self.assertEqual(self._compte(devis), 2)

    def test_disjoncteur_sans_role_ci_declare_lu_par_sa_fiche(self):
        """Le moteur déduit le rôle de la fiche (``role_ci_pour``) : le compte aussi."""
        devis = self._ecrit_avant()
        Produit.objects.filter(pk=self.disjoncteur.pk).update(role_ci='')
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)
        self.assertEqual(self._compte(devis), 2)
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE, date_acceptation=timezone.localdate())
        self.assertEqual(self._compte(devis), 4)

    def test_un_onduleur_a_fiche_mal_declaree_reste_compte(self):
        """Une puissance AC sur la fiche : un onduleur, quel que soit son ``role_ci``."""
        devis = self._devis_100_kwc()
        electrical_service.build_electrical_design(Devis.objects.get(pk=devis.pk))
        for role_ci in ('coffret_ac', 'protection_ac'):
            with self.subTest(role_ci=role_ci):
                Produit.objects.filter(pk=self.onduleur.pk).update(role_ci=role_ci)
                self.assertEqual(self._compte(devis), 2)
                svg = str(electrical_service.rendre_schema_electrique_du_devis(
                    Devis.objects.get(pk=devis.pk)))
                self.assertIn('2 × 50 kW', svg)

    def test_les_requetes_ne_croissent_pas_avec_les_lignes(self):
        """La fiche de chaque ligne se lit en lot : 25 disjoncteurs de plus ne
        coûtent pas 25 lectures de plus, ni au compte ni au schéma."""
        devis = self._devis_100_kwc()
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)

        def requetes(chemin):
            frais = Devis.objects.get(pk=devis.pk)
            with CaptureQueriesContext(connection) as vues:
                chemin(frais)
            return len(vues)

        chemins = {
            'compte': lambda d: electrical_service._quantites_de_l_option(
                electrical_service._lignes_de_l_option(d, 'sans')),
            'schema': electrical_service.schema_electrique_du_devis,
        }
        for chemin in chemins.values():
            requetes(chemin)  # amorce les caches du processus
        avant = {nom: requetes(chemin) for nom, chemin in chemins.items()}
        for i in range(25):
            produit = Produit.objects.create(
                company=self.co, nom='Disjoncteur AC %d' % i, sku='CIQ117-%d' % i,
                prix_vente=Decimal('1'), prix_achat=Decimal('1'))
            FicheTechnique.objects.create(
                company=self.co, produit=produit, type_fiche='protection', prot_cote='ac')
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom, role_devis='tableau',
                quantite=Decimal('1'), prix_unitaire=Decimal('1'))
        for nom, chemin in chemins.items():
            with self.subTest(chemin=nom):
                self.assertLessEqual(requetes(chemin) - avant[nom], 2)
        self.assertEqual(self._compte(devis), 2)

    def test_deux_options_le_role_suit_la_fusion(self):
        _semer_batterie(self)
        lead = self._lead(conso_mensuelle_kwh=Decimal('6000'), categorie_commerciale='boulangerie',
                          jours_ouverture=list(range(1, 8)), heure_debut=7, heure_fin=21,
                          surface_toiture_m2=Decimal('200'))
        devis = self._auto(lead)
        disjoncteurs = devis.lignes.filter(designation__startswith='Disjoncteur AC')
        self.assertEqual(sorted((li.variante, li.role_devis) for li in disjoncteurs),
                         [('avec', 'tableau'), ('sans', 'tableau')])
        for variante in ('sans', 'avec'):
            with self.subTest(variante=variante):
                onduleurs = devis.lignes.filter(variante=variante, designation__startswith='Onduleur')
                self.assertEqual(self._compte(devis, variante), sum(li.quantite for li in onduleurs))


class TotauxResidentielsFigesTest(TestCase):
    """La correction du compte des onduleurs ne touche AUCUN panier : le total d'un devis
    résidentiel à deux options portant un coffret « onduleur réseau / hybride » est figé."""

    def test_les_deux_totaux_ne_dependent_pas_de_la_fiche_du_coffret(self):
        co = Company.objects.create(slug='ciq117-res', nom='CIQ117 RES')
        devis = Devis.objects.create(
            company=co, reference='DEV-CIQ117-RES', statut=Devis.Statut.ENVOYE,
            client=Client.objects.create(company=co, nom='Client'),
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        coffret = Produit.objects.create(company=co, nom='Coffret', prix_vente=Decimal('1500'),
                                         prix_achat=Decimal('1'))
        for designation, role, prix, produit in (
                ('Panneau 550W', 'panneau', '10000', None),
                ('Onduleur réseau 5kW', 'onduleur_reseau', '14000', None),
                ('Onduleur hybride 5kW', 'onduleur_hybride', '17000', None),
                ('Batterie 5 kWh', 'batterie', '17000', None),
                ('Coffret de protection AC onduleur réseau / hybride', None, '1500', coffret)):
            LigneDevis.objects.create(
                devis=devis, designation=designation, role_devis=role, quantite=Decimal('1'),
                prix_unitaire=Decimal(prix), produit=produit or coffret)

        def totaux():
            frais = Devis.objects.get(pk=devis.pk)
            return [option_totaux(frais, option=o)['ht'] for o in ('sans_batterie', 'avec_batterie')]

        attendus = totaux()
        self.assertEqual(attendus, [Decimal('24000.00'), Decimal('44000.00')])
        for role_ci in ('coffret_ac', 'protection_ac', None):
            with self.subTest(role_ci=role_ci):
                Produit.objects.filter(pk=coffret.pk).update(role_ci=role_ci or '')
                self.assertEqual(totaux(), attendus)

    def _devis_deux_options(self, statut, designation, produit_en_plus):
        co = Company.objects.create(slug='ciq117-res-%s' % Company.objects.count(), nom='CIQ117 RES')
        devis = Devis.objects.create(
            company=co, reference='DEV-CIQ117-RES', statut=statut,
            client=Client.objects.create(company=co, nom='Client'),
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        produit = Produit.objects.create(company=co, prix_vente=Decimal('1500'),
                                         prix_achat=Decimal('1'), **produit_en_plus['produit'])
        FicheTechnique.objects.create(company=co, produit=produit, **produit_en_plus['fiche'])
        for libelle, role, prix, p in (
                ('Panneau 550W', 'panneau', '10000', None),
                ('Onduleur réseau 5kW', 'onduleur_reseau', '14000', None),
                ('Batterie 5 kWh', 'batterie', '17000', None),
                (designation, produit_en_plus['role'], '1500', produit)):
            autre = p or Produit.objects.create(
                company=co, nom=libelle, sku='%s-%s' % (co.pk, role), prix_vente=Decimal(prix),
                prix_achat=Decimal('1'))
            LigneDevis.objects.create(
                devis=devis, designation=libelle, role_devis=role, quantite=Decimal('1'),
                prix_unitaire=Decimal(prix), produit=autre)
        return devis

    def test_coffret_lu_par_sa_fiche_aucun_total_ni_ligne_ne_bouge(self):
        coffret = {'produit': {'nom': 'Coffret'}, 'role': None,
                   'fiche': {'type_fiche': 'protection', 'prot_cote': 'ac'}}
        for statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE,
                       Devis.Statut.EXPIRE):
            for designation in ('Coffret AC onduleur', 'Coffret de protection onduleur hybride',
                                'Disjoncteur AC 32A sortie onduleur réseau'):
                with self.subTest(statut=statut, designation=designation):
                    devis = self._devis_deux_options(statut, designation, coffret)

                    def vu():
                        frais = Devis.objects.get(pk=devis.pk)
                        return [(option_totaux(frais, option=o),
                                 [li.designation for li in electrical_service._lignes_de_l_option(frais, v)])
                                for o, v in (('sans_batterie', 'sans'), ('avec_batterie', 'avec'))]

                    avant = vu()
                    FicheTechnique.objects.filter(produit__company=devis.company).delete()
                    self.assertEqual(vu(), avant)

    def test_hybride_a_fiche_mal_declaree_reste_dans_l_option_avec(self):
        hybride = {'produit': {'nom': 'Onduleur hybride 5kW', 'role_ci': 'coffret_ac'},
                   'role': 'onduleur_hybride',
                   'fiche': {'type_fiche': 'onduleur', 'ond_ac_kw': Decimal('5')}}
        devis = self._devis_deux_options(Devis.Statut.ENVOYE, 'Onduleur hybride 5kW', hybride)
        frais = Devis.objects.get(pk=devis.pk)
        self.assertEqual(electrical_service._quantites_de_l_option(
            electrical_service._lignes_de_l_option(frais, 'avec'))[1], 1)
        self.assertIn('avec', [v for v, _ in electrical_service._variantes_du_schema(frais)])

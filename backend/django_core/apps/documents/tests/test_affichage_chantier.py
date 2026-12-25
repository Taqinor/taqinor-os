"""Documents de chantier : nombres français, ville non répétée, prénom puis nom.

Sans base : règles, gabarits et attestation sur des objets factices.
"""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.template.loader import get_template
from django.test import SimpleTestCase

from apps.documents import builders
from apps.documents.contrats.rendu import composants
from core.affichage_chantier import adresse_et_ville, nombre_compact

ADRESSE = 'Villa Chraibi, Souissi, Rabat'


class NombresTest(SimpleTestCase):
    def test_virgule_et_zeros_inutiles(self):
        for brut, attendu in (
                (Decimal('8.10'), '8,1'), (Decimal('14.00'), '14'),
                ('1.00', '1'), (2.5, '2,5'), (Decimal('0.00'), '0'),
                (10, '10'), (None, ''), ('', '')):
            self.assertEqual(nombre_compact(brut), attendu, brut)

    def test_bon_de_livraison_planifie_et_compte_rendu(self):
        bl = get_template('bon_livraison.html').render({
            'lignes': [{'designation': 'Panneau',
                        'quantite': Decimal('14.00')}]})
        self.assertIn('<td class="text-right">14</td>', bl)
        cr = get_template('compte_rendu_intervention.html').render({
            'consommation': [{
                'designation': 'Câble', 'quantite_prevue': Decimal('0.00'),
                'quantite_utilisee': Decimal('2.50'), 'variance': 0}],
            'photos': {}})
        self.assertIn('<td class="text-right">0</td>', cr)
        self.assertIn('<td class="text-right">2,5</td>', cr)

    def test_tableau_des_actes(self):
        html = composants.tableau_materiel(
            [{'designation': 'Câble', 'quantite': '2.5'}])
        self.assertIn('<td class="n">2,5</td>', html)


class VilleSansDoublonTest(SimpleTestCase):
    def test_ville_deja_en_fin_d_adresse(self):
        for adresse in (ADRESSE, 'Souissi, RABAT ', 'Souissi, 10170 Rabat',
                        'Souissi, Rabat, Maroc'):
            self.assertEqual(
                adresse_et_ville(adresse, 'Rabat'), adresse.strip())
        self.assertEqual(
            adresse_et_ville('Hay Riad, Kénitra', 'kenitra'),
            'Hay Riad, Kénitra')

    def test_rue_ou_quartier_homonyme_garde_la_ville(self):
        self.assertEqual(
            adresse_et_ville('Avenue Rabat', 'Rabat'), 'Avenue Rabat, Rabat')
        self.assertEqual(
            adresse_et_ville('Agdal, Rabat, Salé', 'Agdal'),
            'Agdal, Rabat, Salé, Agdal')
        self.assertEqual(adresse_et_ville('', 'Rabat'), 'Rabat')
        self.assertEqual(adresse_et_ville(None, None), '')

    def test_compte_rendu(self):
        cr = get_template('compte_rendu_intervention.html').render(
            {'site_adresse': ADRESSE, 'site_ville': 'Rabat', 'photos': {}})
        self.assertEqual(cr.count('Rabat'), 1)


class AttestationTest(SimpleTestCase):
    def test_nom_puissance_et_site(self):
        chantier = SimpleNamespace(
            company=None, reference='CH-1', statut=None,
            type_installation=None, raccordement=None,
            puissance_installee_kwc=Decimal('8.10'),
            site_adresse=ADRESSE, site_ville='Rabat',
            date_mise_en_service=None, date_pose_reelle=None,
            technicien_responsable=None,
            client=SimpleNamespace(nom='Chraibi', prenom='Omar'))
        with mock.patch.object(
                builders, '_company_context',
                return_value={'entreprise_nom': 'Société'}), \
                mock.patch.object(
                    builders, '_html_to_pdf', side_effect=lambda html: html), \
                mock.patch('apps.parametres.selectors.nom_intervenant',
                           return_value=''):
            for type_attestation in builders.ATTESTATION_TYPES:
                html = builders.generate_attestation(
                    chantier, type_attestation)
                self.assertNotIn('Rabat, Rabat', html)
                self.assertNotIn('Chraibi Omar', html)
                self.assertNotIn('8.10', html)
                self.assertIn('Omar Chraibi', html)
                self.assertIn('8,1 kWc', html)


class FicheDeRemiseTest(SimpleTestCase):
    def test_puissance_quantite_site_et_nom(self):
        from apps.ventes.quote_engine.extra_docs import build_fiche_remise_html
        html = build_fiche_remise_html(
            {'entreprise_nom': 'Co'}, {'nom': 'Chraibi', 'prenom': 'Omar'},
            {'reference': 'CH-1', 'puissance_kwc': Decimal('8.10'),
             'site_adresse': ADRESSE, 'site_ville': 'Rabat'},
            [{'designation': 'Panneau', 'quantite': Decimal('14.00'),
              'garantie': 'Garantie 12 ans'}])
        self.assertIn('8,1 kWc', html)
        self.assertIn('<td class="c">14</td>', html)
        self.assertIn('Omar Chraibi', html)
        self.assertEqual(html.count('Rabat'), 1)

    def test_une_prestation_n_a_ni_ligne_ni_garantie_constructeur(self):
        from apps.ventes.quote_engine import extra_docs

        def ligne(designation):
            return SimpleNamespace(designation=designation, produit=None)
        vendues = [(ligne('Panneau 550W'), 14),
                   (ligne('Installation et mise en service'), 1),
                   (ligne('Transport'), 1)]
        chantier = SimpleNamespace(devis=SimpleNamespace())
        with mock.patch.object(builders, '_equipements_poses', return_value=[]), \
                mock.patch('apps.ventes.utils.options.lignes_vendues',
                           return_value=vendues), \
                mock.patch.object(extra_docs, 'garantie_vendue', return_value=''):
            composants_lus = extra_docs._chantier_composants(chantier)
        self.assertEqual([c['designation'] for c in composants_lus], ['Panneau 550W'])

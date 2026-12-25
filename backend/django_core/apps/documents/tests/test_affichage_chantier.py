"""Documents de chantier : nombres français.

Sans base : règles, gabarits et attestation sur des objets factices.
"""
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.template.loader import get_template
from django.test import SimpleTestCase

from apps.documents import builders
from apps.documents.contrats.rendu import composants
from core.affichage_chantier import nombre_compact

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


class AttestationTest(SimpleTestCase):
    def test_puissance(self):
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
                self.assertNotIn('8.10', html)
                self.assertIn('8,1 kWc', html)

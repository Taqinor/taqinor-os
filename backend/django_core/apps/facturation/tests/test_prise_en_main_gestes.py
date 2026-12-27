"""PEM12 — « encaisser un paiement » se coche pour son seul auteur."""
import datetime
import json
from pathlib import Path

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from apps.facturation.models import Paiement
from apps.onboarding.preuves_prise_en_main import PALIERS_ESSENTIELS
from apps.onboarding.registre_gestes import collecter_gestes
from authentication.models import Company

CONTRAT = (
    Path(__file__).resolve().parents[2] / 'onboarding' / 'contract_samples'
    / 'prise_en_main_registre.json')


class GesteEncaisserTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='PEM12', slug='pem12-co')
        creer = get_user_model().objects.create_user
        self.auteur = creer(username='pem12_a', password='x',
                            company=self.company)
        self.collegue = creer(username='pem12_b', password='x',
                              company=self.company)
        # Contrat de frontière : le client crm est résolu à l'exécution.
        Client = django_apps.get_model('crm', 'Client')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Alaoui', prenom='Karim')
        self.geste = collecter_gestes()['encaisser_paiement']

    def _paiement(self, **champs):
        return Paiement.objects.create(
            company=self.company, client=self.client_obj,
            created_by=self.auteur, montant='4321.00',
            date_paiement=datetime.date(2026, 10, 1),
            statut_affectation=Paiement.StatutAffectation.NON_AFFECTE,
            **champs)

    def test_declaration_egale_au_contrat(self):
        attendu = next(
            g for g in json.loads(
                CONTRAT.read_text(encoding='utf-8'))['exemple']['gestes']
            if g['cle'] == 'encaisser_paiement')
        for champ, valeur in attendu.items():
            if champ == 'essentiel':  # calculé du palier (D-15)
                self.assertEqual(
                    self.geste.palier in PALIERS_ESSENTIELS, valeur, champ)
            elif champ not in ('en_service', 'masque'):
                self.assertEqual(getattr(self.geste, champ), valeur, champ)

    def test_auteur_seul(self):
        paiement = self._paiement()
        auteur, le, texte = self.geste.lire(self.auteur, None)
        self.assertEqual((auteur, le), (self.auteur, paiement.date_creation))
        heure = timezone.localtime(paiement.date_creation).strftime('%H:%M')
        self.assertEqual(
            texte, f'Paiement de Alaoui Karim enregistré à {heure}')
        self.assertNotIn('4321', texte)
        self.assertIsNone(self.geste.lire(self.collegue, None))

    def test_paiement_annule_ne_coche_rien(self):
        for statut in Paiement.STATUTS_NON_COMPTES:
            self._paiement(statut=statut)
        self.assertIsNone(self.geste.lire(self.auteur, None))

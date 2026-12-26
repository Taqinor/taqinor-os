"""ACAL2152 — la reprise 0046 des références enregistrées en capitales."""
import importlib

from django.apps import apps as registre
from django.test import TestCase

from apps.calepinage.models import ParametresCalepinage
from apps.calepinage.services.profil_depart import (
    charger_profil, est_valeur_de_depart, reference_ecrite,
)
from authentication.models import Company

reprise = importlib.import_module(
    'apps.calepinage.migrations.0046_acal2152_references_sans_capitales')


class RepriseReferencesTest(TestCase):
    def test_seul_l_ancien_texte_par_defaut_est_reecrit(self):
        ancienne = reprise.ANCIENNES_REFERENCES[0]
        retouchee = ancienne + ' (vu avec le bureau)'
        reglages = ParametresCalepinage.objects.create(
            company=Company.objects.create(
                nom='Société essai 2152', slug='essai-2152'),
            simulation={
                'intacte': {'valeur': 1, 'source': 's',
                            'reference': ancienne},
                'retouchee': {'valeur': 2, 'source': 's',
                              'reference': retouchee}})

        reprise.reprendre_les_references(registre, None)

        reglages.refresh_from_db()
        neuve = reglages.simulation['intacte']['reference']
        self.assertNotIn('SUPPOSÉE', neuve)
        self.assertNotIn('CONCEPTION', neuve)
        self.assertEqual(neuve.lower(), ancienne.lower())
        self.assertEqual(reglages.simulation['intacte']['valeur'], 1)
        self.assertEqual(
            reglages.simulation['retouchee']['reference'], retouchee)

    def test_la_reference_reprise_reste_une_valeur_de_depart(self):
        """La dernière rédaction reprise est celle du fichier d'aujourd'hui."""
        nouvelles = set(reprise.REECRITURES.values())
        reconnues = [
            ligne for ligne in charger_profil()['valeurs']
            if 'url' in ligne and reference_ecrite(ligne) in nouvelles]
        self.assertEqual(len(reconnues), 5)
        for ligne in reconnues:
            self.assertTrue(est_valeur_de_depart(ligne['cle'], {
                'valeur': ligne['valeur'], 'source': ligne['source'],
                'reference': reference_ecrite(ligne)}))

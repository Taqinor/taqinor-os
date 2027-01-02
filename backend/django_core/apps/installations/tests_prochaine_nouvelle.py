"""PT-12 — la prochaine nouvelle : dite au client si une personne l'a saisie, et
cette personne est rappelée ce jour-là."""
import json
import pathlib
from datetime import date, timedelta
from unittest.mock import patch

from django.test import TestCase

from apps.installations import tests_suivi_client
from apps.installations.models import Installation
from apps.installations.prochaine_nouvelle import RESUME_TACHE
from apps.installations.tasks import alerter_poses_depassees
from apps.installations.tests_suivi_client import _auth
from apps.notifications.models import Notification
from apps.records.models import Activity

CONTRAT = json.loads((pathlib.Path(__file__).parent / 'contract_samples'
                      / 'chantier_prochaine_nouvelle.json').read_text(encoding='utf-8'))


class ProchaineNouvelleTests(TestCase):
    setUp = tests_suivi_client.SuiviClientTests.setUp
    _user = tests_suivi_client.SuiviClientTests._user
    _public = tests_suivi_client.SuiviClientTests._public

    def _route(self):
        return f'/api/django/installations/chantiers/{self.inst.pk}/prochaine-nouvelle/'

    def _fixer(self, jour, user=None):
        return _auth(user or self.directeur).post(
            self._route(), {'date': jour and jour.isoformat()}, format='json')

    def _dite(self):
        return self._public().json()['suivi_client']['prochaine_nouvelle']

    def test_saisie_affichee_non_saisie_aucune_ligne(self):
        jour = date.today() + timedelta(days=5)
        self.assertIsNone(self._dite())
        r = self._fixer(jour)
        self.assertEqual((r.status_code, set(r.json())), (200, set(CONTRAT['exemple'])), r.content)
        self.assertEqual(self._dite(), jour.isoformat())
        tache = Activity.objects.get(summary=RESUME_TACHE, done=False)
        self.assertEqual((tache.assigned_to, tache.due_date), (self.directeur, jour))
        # changée : une seule promesse vivante ; cochée : plus rien n'est dit
        self._fixer(jour + timedelta(days=1))
        self.assertEqual(Activity.objects.filter(summary=RESUME_TACHE, done=False).count(), 1)
        Activity.objects.filter(summary=RESUME_TACHE).update(done=True)
        self.assertIsNone(self._dite())

    def test_date_passee_ou_retiree_plus_rien_n_est_dit(self):
        self._fixer(date.today() + timedelta(days=5))
        self.assertEqual(self._fixer(None).json(), CONTRAT['exemple_sans_date'])
        self.assertIsNone(self._dite())
        self._fixer(date.today() + timedelta(days=5))
        Activity.objects.filter(summary=RESUME_TACHE, done=False).update(
            due_date=date.today() - timedelta(days=1))
        self.assertIsNone(self._dite())

    def test_la_personne_est_rappelee_ce_jour_la_une_seule_fois(self):
        jour = date.today() + timedelta(days=5)
        self._fixer(jour)
        alerter_poses_depassees()
        recues = Notification.objects.filter(recipient=self.directeur, title__startswith=RESUME_TACHE)
        self.assertEqual(recues.count(), 0)
        with patch('apps.installations.tasks.casablanca_today', return_value=jour):
            alerter_poses_depassees()
            alerter_poses_depassees()
        self.assertEqual(recues.count(), 1)

    def test_refus_date_passee_trop_loin_technicien_et_chantier_annule(self):
        for jour in (date.today(), date.today() + timedelta(days=61)):
            r = self._fixer(jour)
            self.assertEqual((r.status_code, 'date' in r.json()), (400, True), r.content)
        self.assertEqual(self._fixer(date.today() + timedelta(days=5), self.chef).status_code, 403)
        Installation.objects.filter(pk=self.inst.pk).update(annule=True)
        self.assertEqual(self._fixer(date.today() + timedelta(days=5)).status_code, 409)
        self.assertFalse(Activity.objects.filter(summary=RESUME_TACHE).exists())

"""Chaque remplacement pour les approbations laisse une ligne au journal."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.test import TestCase
from rest_framework.test import APIClient

from apps.automation.models import ApprovalDelegation
from apps.parametres.models import SettingsAuditLog
from authentication.models import Company

URL = '/api/django/automation/approval-delegations/'


class JournalDelegationTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Relais', slug='relais')
        users = get_user_model().objects
        self.admin = users.create_user(
            username='relais_admin', password='x', company=self.co,
            role_legacy='admin', first_name='Salma', last_name='Idrissi')
        self.autre = users.create_user(
            username='relais_autre', password='x', company=self.co,
            role_legacy='responsable', first_name='Yassine', last_name='Amrani')
        self.api = APIClient(raise_request_exception=False)
        self.api.force_authenticate(self.admin)
        self.corps = {'suppleant': self.autre.pk,
                      'date_debut': '2027-03-01T09:00:00Z',
                      'date_fin': '2027-03-05T17:00:00Z'}

    def _lignes(self):
        return list(SettingsAuditLog.objects.filter(
            company=self.co, section='automatisations').order_by('id'))

    def test_ajout_changement_retrait(self):
        res = self.api.post(URL, self.corps, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        url = f"{URL}{res.data['id']}/"
        res = self.api.patch(
            url, {'date_fin': '2027-03-09T17:00:00Z'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        # Rien de changé : rien au journal.
        self.api.patch(url, {}, format='json')
        self.assertEqual(self.api.delete(url).status_code, 204)

        ajout, changement, retrait = self._lignes()
        self.assertEqual({x.user_id for x in self._lignes()}, {self.admin.pk})
        self.assertEqual(ajout.field_label, "Remplacement d'approbation créé")
        self.assertRegex(
            ajout.new_value,
            r'^Yassine Amrani remplace Salma Idrissi du 01/03/2027 à \d\d:00 '
            r'au 05/03/2027 à \d\d:00$')
        self.assertEqual(changement.field_label,
                         "Remplacement d'approbation modifié")
        self.assertEqual(changement.old_value, ajout.new_value)
        self.assertIn('au 09/03/2027', changement.new_value)
        self.assertEqual(retrait.field_label,
                         "Remplacement d'approbation supprimé")
        self.assertEqual(retrait.old_value, changement.new_value)

    def test_journal_en_panne_rien_ne_change(self):
        self.api.post(URL, self.corps, format='json')
        delegation = ApprovalDelegation.objects.get(company=self.co)
        url = f'{URL}{delegation.pk}/'

        def etat():
            return list(ApprovalDelegation.objects.filter(
                company=self.co).values('pk', 'date_fin'))

        avant = etat()
        for nom, appel in (
                ('ajout', lambda: self.api.post(
                    URL, self.corps, format='json')),
                ('changement', lambda: self.api.patch(
                    url, {'date_fin': '2027-03-09T17:00:00Z'}, format='json')),
                ('retrait', lambda: self.api.delete(url))):
            with self.subTest(nom=nom):
                with mock.patch.object(SettingsAuditLog, 'log_change',
                                       side_effect=DatabaseError('panne')):
                    self.assertEqual(appel().status_code, 500)
                self.assertEqual(etat(), avant)

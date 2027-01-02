"""Chaque remplacement pour les approbations laisse une ligne au journal."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import DatabaseError
from django.test import TestCase
from rest_framework.test import APIClient

from apps.automation.models import ApprovalDelegation, ApprovalRequestType
from apps.automation.services import journaliser_delegation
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
            r'^Yassine Amrani \(relais_autre\) remplace Salma Idrissi '
            r'\(relais_admin\) du 01/03/2027 à \d\d:00 '
            r'au 05/03/2027 à \d\d:00$')
        self.assertEqual(changement.field_label,
                         "Remplacement d'approbation modifié")
        self.assertEqual(changement.old_value, ajout.new_value)
        self.assertIn('au 09/03/2027', changement.new_value)
        self.assertEqual(retrait.field_label,
                         "Remplacement d'approbation supprimé")
        self.assertEqual(retrait.old_value, changement.new_value)

    def test_homonyme_et_compte_sans_societe(self):
        homonyme = get_user_model().objects.create_user(
            username='relais_autre2', password='x', company=self.co,
            role_legacy='responsable', first_name='Yassine', last_name='Amrani')
        pk = self.api.post(URL, self.corps, format='json').data['id']
        self.api.patch(f'{URL}{pk}/', {'suppleant': homonyme.pk}, format='json')
        self.assertEqual(len(self._lignes()), 2)
        self.assertIn('relais_autre2', self._lignes()[1].new_value)
        racine = get_user_model().objects.create_superuser(
            username='relais_racine', password='x')
        journaliser_delegation(
            racine, ApprovalDelegation.objects.get(pk=pk), 'supprimé')
        self.assertEqual(len(self._lignes()), 3)

    def test_remplacant_toujours_un_collegue_actif(self):
        creer = get_user_model().objects.create_user
        client = creer(username='relais_client', password='x', company=self.co,
                       portee='portail_client', portail_client_id=1)
        parti = creer(username='relais_parti', password='x', company=self.co,
                      role_legacy='responsable', is_active=False)
        for compte in (self.admin, client, parti):
            res = self.api.post(
                URL, {**self.corps, 'suppleant': compte.pk}, format='json')
            self.assertEqual(res.status_code, 409, res.data)
            self.assertIn('suppleant', res.data)
        self.assertFalse(ApprovalDelegation.objects.exists())
        # Une date se corrige sans renvoyer le remplaçant, devenu inactif.
        pk = self.api.post(URL, self.corps, format='json').data['id']
        self.autre.is_active = False
        self.autre.save()
        res = self.api.patch(f'{URL}{pk}/', {
            'date_fin': '2027-03-02T17:00:00Z'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)

    def test_le_montant_demande_est_un_nombre(self):
        type_ = ApprovalRequestType(nom='Achat', champs_requis=['montant'])
        for bon in (0, 1500, '1500', '1 500,50', '1500 DH', '1\u202f500 mad'):
            self.assertEqual(type_.validate_payload({'montant': bon}), [], bon)
        for faux in ('abc', '-5', True, '1,2,3', 'nan', [1]):
            self.assertIn('doit être un nombre',
                          type_.validate_payload({'montant': faux})[0], faux)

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

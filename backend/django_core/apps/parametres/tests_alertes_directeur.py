"""D-PP-43 — le Directeur est prévenu quand le RIB ou des droits changent."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.parametres.models import SettingsAuditLog
from apps.roles.models import Role
from authentication.models import Company

User = get_user_model()

RIB_A = '00011 780 0000112233445566'
RIB_B = '00230 810 0000998877665544'


@override_settings(EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
class AlertesDirecteurTests(TestCase):
    def setUp(self):
        configure = mock.patch(
            'apps.notifications.services._is_email_configured',
            return_value=True)
        configure.start()
        self.addCleanup(configure.stop)
        self.company = Company.objects.create(nom='Dpp43', slug='dpp43')
        autre = Company.objects.create(nom='Dpp43 bis', slug='dpp43-bis')
        self.directeur = self._user('dpp43_dir', self.company, 'Directeur')
        self._user('dpp43_ailleurs', autre, 'Directeur')
        inactif = self._user('dpp43_parti', self.company, 'Directeur')
        User.objects.filter(pk=inactif.pk).update(is_active=False)
        self.admin = User.objects.create_user(
            username='dpp43_admin', password='x', company=self.company,
            is_superuser=True, role_legacy='admin', first_name='Amal')
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def _user(self, nom, company, role_nom):
        role, _ = Role.objects.get_or_create(company=company, nom=role_nom)
        return User.objects.create_user(
            username=nom, password='x', company=company, role=role,
            email=f'{nom}@exemple.ma')

    def _profil(self, **champs):
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self.api.patch(
                '/api/django/parametres/update/', champs,
                format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)

    def test_rib_change_previent_le_directeur_sans_le_numero_entier(self):
        self._profil(rib=RIB_A)
        mail.outbox.clear()
        self._profil(rib=RIB_B)
        self.assertEqual(
            [m.to for m in mail.outbox], [['dpp43_dir@exemple.ma']])
        from apps.notifications.models import Notification
        self.assertEqual(
            Notification.objects.filter(recipient__username='dpp43_dir')
            .latest('pk').link, '/parametres/journal')
        corps = mail.outbox[0].body
        self.assertIn('5566', corps)
        self.assertIn('5544', corps)
        self.assertIn('Amal', corps)
        html = ''.join(c for c, _ in mail.outbox[0].alternatives)
        for entier in (RIB_A, RIB_B, RIB_A.replace(' ', ''),
                       RIB_B.replace(' ', '')):
            self.assertNotIn(entier, corps + html)

    def test_rib_inchange_ne_previent_personne(self):
        self._profil(rib=RIB_A)
        mail.outbox.clear()
        self._profil(rib=RIB_A)
        self.assertEqual(mail.outbox, [])

    def test_panne_d_envoi_ne_bloque_pas_l_enregistrement(self):
        with mock.patch(
                'apps.notifications.services.notify_security_change',
                side_effect=RuntimeError('panne')) as envoi:
            self._profil(rib=RIB_A)
        envoi.assert_called()

    def test_droits_d_un_role_changes(self):
        role = Role.objects.create(
            company=self.company, nom='Poseur', permissions=[])
        with self.captureOnCommitCallbacks(execute=True):
            reponse = self.api.patch(
                f'/api/django/roles/{role.pk}/',
                {'permissions': ['crm_voir']}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('Poseur', mail.outbox[0].body)

    def test_role_d_une_personne_change(self):
        with self.captureOnCommitCallbacks(execute=True):
            SettingsAuditLog.log_change(
                company=self.company, user=self.admin,
                section='utilisateurs', field='user:karim:role',
                field_label="Rôle de l'utilisateur",
                old='Poseur', new='Directeur')
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('karim : Poseur devient Directeur', mail.outbox[0].body)

    def test_semence_sans_auteur_n_envoie_rien(self):
        with self.captureOnCommitCallbacks(execute=True):
            SettingsAuditLog.log_change(
                company=self.company, user=None, section='roles',
                field='role:Poseur', field_label='Rôle modifié',
                old='[]', new='{"ajoutees": ["crm_voir"], "retirees": []}')
        self.assertEqual(mail.outbox, [])

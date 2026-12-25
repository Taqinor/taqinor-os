"""D-CHL5-73 — personne ne s'accorde l'accès d'urgence (Reda, 25/12/2026)."""
from unittest import mock

from django.test import SimpleTestCase
from rest_framework.exceptions import PermissionDenied

from apps.identity.breakglass import grant_break_glass
from apps.identity.models import BreakGlassGrant
from authentication.models import CustomUser
from testkit.base import TenantAPITestCase
from testkit.factories import UserFactory


class RegleSansBaseTests(SimpleTestCase):
    def _accorder(self, cible, par):
        with mock.patch.object(BreakGlassGrant.objects, 'create') as cree, \
                mock.patch.object(CustomUser, 'save'), \
                mock.patch('apps.identity.breakglass._audit'), \
                mock.patch('apps.identity.breakglass._notify_directeurs'):
            try:
                grant_break_glass(target=cible, motif='panne', duree_minutes=30, accorde_par=par)
            finally:
                self.octrois = cree.call_count

    def test_soi_meme_refuse_directeur_et_superutilisateur_compris(self):
        for compte in (CustomUser(pk=1, username='a', role_legacy='admin'),
                       CustomUser(pk=2, username='s', is_superuser=True)):
            with self.assertRaises(PermissionDenied) as refus:
                self._accorder(compte, CustomUser(pk=compte.pk, username=compte.username))
            self.assertEqual(refus.exception.detail['code'], 'acces_urgence_soi_meme')
            self.assertIn('demandez à un autre', str(refus.exception.detail['detail']))
            self.assertEqual(self.octrois, 0)

    def test_un_autre_ou_le_systeme_passe(self):
        for par in (CustomUser(pk=1, username='a'), None):
            self._accorder(CustomUser(pk=9, username='z'), par)
            self.assertEqual(self.octrois, 1)


class RouteTests(TenantAPITestCase):
    def test_route_403_et_rien_n_est_eleve(self):
        admin = UserFactory(company=self.company, username='seul', role_legacy=CustomUser.ROLE_ADMIN)
        admin.totp_enabled = True
        admin.save()
        reponse = self.client_as(user=admin).post(
            '/api/django/identity/break-glass/', {'user_id': admin.id, 'motif': 'panne'}, format='json')
        self.assertEqual(reponse.status_code, 403, reponse.content)
        self.assertEqual(reponse.json()['code'], 'acces_urgence_soi_meme')
        self.assertFalse(BreakGlassGrant.objects.filter(user=admin).exists())

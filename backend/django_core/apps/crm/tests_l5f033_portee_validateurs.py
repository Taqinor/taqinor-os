"""L5F-033 — GEL de la réponse rendue quand une relation d'une AUTRE société
passe par la vraie route HTTP, pour les quatre sérialiseurs dont le contrôle de
société était écrit à la main (rendez-vous, point de contact, profil site, vue
enregistrée) : statut, champ en erreur, code et message.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import (
    Appointment, Client, Lead, PointContact, SavedView, SiteProfile,
)
from authentication.models import Company

User = get_user_model()

BASE = '/api/django/crm/'
QUAND = '2030-01-15T10:00:00Z'


class _DeuxSocietes(TestCase):
    def setUp(self):
        self.a = Company.objects.create(nom='L5F33 A', slug='l5f33-a')
        self.b = Company.objects.create(nom='L5F33 B', slug='l5f33-b')
        self.resp_a = User.objects.create_user(
            username='l5f33-resp-a', password='x', company=self.a,
            role_legacy='responsable')
        self.resp_b = User.objects.create_user(
            username='l5f33-resp-b', password='x', company=self.b,
            role_legacy='responsable')
        # Superutilisateur plateforme : aucune société.
        self.plateforme = User.objects.create_superuser(
            username='l5f33-plateforme', password='x',
            email='plateforme@example.test')
        self.lead_a = Lead.objects.create(company=self.a, nom='Piste Alpha')
        self.lead_b = Lead.objects.create(company=self.b, nom='Piste Beta')
        self.client_a = Client.objects.create(company=self.a, nom='Compte A')
        self.client_b = Client.objects.create(company=self.b, nom='Compte B')

    def api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def assertRefus(self, resp, statut, champ, message, code):
        self.assertEqual(resp.status_code, statut, resp.data)
        # ``error`` : enveloppe commune des 400, hors contrôle de champ.
        self.assertEqual(set(resp.data) - {'error'}, {champ}, resp.data)
        self.assertEqual([str(m) for m in resp.data[champ]], [message])
        self.assertEqual([m.code for m in resp.data[champ]], [code])


class RendezVousLeadEtrangerTests(_DeuxSocietes):
    def test_creation(self):
        resp = self.api(self.resp_a).post(
            f'{BASE}appointments/',
            {'lead': self.lead_b.id, 'scheduled_at': QUAND}, format='json')
        self.assertRefus(resp, 400, 'lead', 'Lead introuvable.',
                         'does_not_exist')
        self.assertFalse(Appointment.objects.exists())

    def test_modification(self):
        rdv = Appointment.objects.create(
            company=self.a, lead=self.lead_a, scheduled_at=QUAND)
        resp = self.api(self.resp_a).patch(
            f'{BASE}appointments/{rdv.id}/', {'lead': self.lead_b.id},
            format='json')
        self.assertRefus(resp, 400, 'lead', 'Lead introuvable.',
                         'does_not_exist')
        rdv.refresh_from_db()
        self.assertEqual(rdv.lead_id, self.lead_a.id)

    def test_superutilisateur_sans_societe(self):
        resp = self.api(self.plateforme).post(
            f'{BASE}appointments/',
            {'lead': self.lead_b.id, 'scheduled_at': QUAND}, format='json')
        self.assertRefus(resp, 400, 'lead', 'Lead inconnu.', 'invalid')
        self.assertFalse(Appointment.objects.exists())


class PointContactLeadEtrangerTests(_DeuxSocietes):
    def test_creation(self):
        resp = self.api(self.resp_a).post(
            f'{BASE}points-contact/',
            {'lead': self.lead_b.id, 'canal': Lead.Canal.values[0]},
            format='json')
        self.assertRefus(resp, 404, 'lead', 'Lead introuvable.',
                         'does_not_exist')
        self.assertFalse(PointContact.objects.exists())

    def test_modification(self):
        point = PointContact.objects.create(
            company=self.a, lead=self.lead_a, canal=Lead.Canal.values[0],
            date_contact=QUAND)
        resp = self.api(self.resp_a).patch(
            f'{BASE}points-contact/{point.id}/', {'lead': self.lead_b.id},
            format='json')
        self.assertRefus(resp, 409, 'lead', 'Lead introuvable.',
                         'does_not_exist')
        point.refresh_from_db()
        self.assertEqual(point.lead_id, self.lead_a.id)

    def test_superutilisateur_sans_societe(self):
        resp = self.api(self.plateforme).post(
            f'{BASE}points-contact/',
            {'lead': self.lead_b.id, 'canal': Lead.Canal.values[0]},
            format='json')
        self.assertRefus(resp, 400, 'lead', 'Lead inconnu.', 'invalid')
        self.assertFalse(PointContact.objects.exists())


class ProfilSiteClientEtrangerTests(_DeuxSocietes):
    def test_creation(self):
        resp = self.api(self.resp_a).post(
            f'{BASE}site-profiles/', {'client': self.client_b.id},
            format='json')
        self.assertRefus(resp, 400, 'client', 'Client inconnu.',
                         'does_not_exist')
        self.assertFalse(SiteProfile.objects.exists())

    def test_modification(self):
        profil = SiteProfile.objects.create(
            company=self.a, client=self.client_a)
        resp = self.api(self.resp_a).patch(
            f'{BASE}site-profiles/{profil.id}/', {'client': self.client_b.id},
            format='json')
        self.assertRefus(resp, 400, 'client', 'Client inconnu.',
                         'does_not_exist')
        profil.refresh_from_db()
        self.assertEqual(profil.client_id, self.client_a.id)

    def test_superutilisateur_sans_societe(self):
        resp = self.api(self.plateforme).post(
            f'{BASE}site-profiles/', {'client': self.client_b.id},
            format='json')
        self.assertRefus(resp, 400, 'client', 'Client inconnu.',
                         'does_not_exist')
        self.assertFalse(SiteProfile.objects.exists())


class VueEnregistreeUtilisateurEtrangerTests(_DeuxSocietes):
    """``user`` n'est pas écrivable : l'id envoyé est ignoré, sans erreur."""

    def test_creation(self):
        resp = self.api(self.resp_a).post(
            f'{BASE}vues-enregistrees/',
            {'page': 'crm.leads', 'name': 'Ma vue', 'user': self.resp_b.id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        vue = SavedView.objects.get(id=resp.data['id'])
        self.assertEqual((vue.user_id, vue.company_id),
                         (self.resp_a.id, self.a.id))

    def test_modification(self):
        vue = SavedView.objects.create(
            company=self.a, user=self.resp_a, page='crm.leads', name='Ma vue')
        resp = self.api(self.resp_a).patch(
            f'{BASE}vues-enregistrees/{vue.id}/', {'user': self.resp_b.id},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        vue.refresh_from_db()
        self.assertEqual(vue.user_id, self.resp_a.id)

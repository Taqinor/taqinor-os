"""Liste des devis — l'adresse e-mail du client ne sort que pour un rôle qui peut lire
la fiche client ; les autres reçoivent ``client_a_email``, un oui ou non.

Réponses HTTP réelles : la liste, le détail, la réponse de « Envoyer par email » et
l'historique du devis (la note écrite après l'envoi, la réponse reçue du client)."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, DIRECTEUR_PERMISSIONS, VIEWER_PERMISSIONS)
from apps.ventes.inbound_email import _notify_devis_reply
from apps.ventes.models import Devis, DevisActivity
from authentication.models import Company

ADRESSE = 'client.secret@exemple.ma'
URL = '/api/django/ventes/devis/'
VENTES = ['ventes_voir', 'ventes_modifier']
#: (nom du rôle, droits, l'adresse est-elle lisible ?)
ROLES = (
    ('Directeur', DIRECTEUR_PERMISSIONS, True),
    ('Commercial', COMMERCIAL_PERMISSIONS, True),
    ('Lecture seule', VIEWER_PERMISSIONS, True),
    ('Ventes et fiches clients', VENTES + ['crm_voir', 'client_pii_voir'], True),
    ('SAV et fiches clients', VENTES + ['sav_voir', 'client_pii_voir'], True),
    ('Ventes sans fiches clients', VENTES + ['client_pii_voir'], False),
    ('Ventes, fiches sans coordonnées', VENTES + ['crm_voir'], False),
    ('Ventes seules', VENTES, False),
)


class EmailClientParRoleTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Adresse par rôle SARL')
        self.client_avec = Client.objects.create(
            company=self.company, nom='Avec', prenom='Adresse', email=ADRESSE)
        self.client_sans = Client.objects.create(company=self.company, nom='Sans', prenom='Adresse')
        self.avec, self.sans = (
            Devis.objects.create(company=self.company, client=c, reference=f'DEV-MAIL-{i}')
            for i, c in enumerate((self.client_avec, self.client_sans)))

    def _api(self, nom, droits):
        role = Role.objects.create(company=self.company, nom=nom, permissions=list(droits))
        api = APIClient()
        user = get_user_model().objects.create_user(
            username=f'mail_{role.pk}', password='x', company=self.company, role=role,
            role_legacy='responsable')
        # Certains rôles ne voient que leurs devis : ceux du test sont les leurs.
        Devis.objects.filter(company=self.company).update(created_by=user)
        api.force_authenticate(user)
        return api

    def _liste(self, api):
        reponse = api.get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse, {ligne['id']: ligne for ligne in reponse.json()['results']}

    def test_liste_et_detail_par_role(self):
        for nom, droits, lisible in ROLES:
            with self.subTest(role=nom):
                api = self._api(nom, droits)
                reponse, lignes = self._liste(api)
                detail = api.get(f'{URL}{self.avec.pk}/')
                self.assertEqual(detail.status_code, 200, detail.content)
                for corps in (lignes[self.avec.pk], detail.json()):
                    self.assertEqual(corps['client_email'], ADRESSE if lisible else None)
                    self.assertIs(corps['client_a_email'], True)
                self.assertIs(lignes[self.sans.pk]['client_a_email'], False)
                for brut in (reponse, detail):
                    self.assertEqual(ADRESSE in brut.content.decode(), lisible)

    def test_compte_sans_role_fin_garde_l_adresse(self):
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='mail_ancien', password='x', company=self.company, role_legacy='responsable'))
        self.assertEqual(self._liste(api)[1][self.avec.pk]['client_email'], ADRESSE)

    def test_envoyer_sans_voir_l_adresse_part_au_client_et_ne_la_dit_pas(self):
        for nom, droits, lisible in (ROLES[3], ROLES[-1]):
            with self.subTest(role=nom), patch(
                    'apps.ventes.views.devis_envoi._envoi_atomique', return_value='devis.pdf') as envoi:
                reponse = self._api(nom, droits).post(
                    f'{URL}{self.avec.pk}/envoyer-email/', {}, format='json')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                self.assertEqual(envoi.call_args.args[2], ADRESSE)
                self.assertEqual(ADRESSE in reponse.content.decode(), lisible)

    def test_historique_par_role_apres_un_envoi_reel(self):
        """La note est écrite par l'envoi lui-même ; seule sa lecture change, jamais la ligne en base."""
        for nom, droits, lisible in ROLES:
            with self.subTest(role=nom):
                DevisActivity.objects.filter(devis=self.avec).delete()
                # Un autre envoie : la lecture seule lit l'historique, elle n'envoie pas.
                envoyeur = self._api(f'Envoyeur pour {nom}', DIRECTEUR_PERMISSIONS)
                with patch('apps.ventes.views.devis_envoi._envoi_atomique', return_value='devis.pdf'):
                    envoi = envoyeur.post(f'{URL}{self.avec.pk}/envoyer-email/', {}, format='json')
                self.assertEqual(envoi.status_code, 200, envoi.content)
                _notify_devis_reply(self.avec, ADRESSE, 'Votre offre')
                en_base = list(self.avec.activites.values_list('body', flat=True))
                reponse = self._api(nom, droits).get(f'{URL}{self.avec.pk}/historique/')
                self.assertEqual(reponse.status_code, 200, reponse.content)
                servis = [ligne['body'] for ligne in reponse.json()]
                envoye = next(b for b in servis if b.startswith('Email du devis'))
                recue = next(b for b in servis if b.startswith('Réponse email'))
                if lisible:
                    self.assertEqual(envoye, f'Email du devis DEV-MAIL-0 — envoyé (à {ADRESSE}).')
                    self.assertEqual(recue, f'Réponse email reçue de {ADRESSE} : « Votre offre »')
                else:
                    self.assertEqual(envoye, 'Email du devis DEV-MAIL-0 — envoyé (adresse masquée).')
                    self.assertEqual(recue, 'Réponse email reçue (adresse masquée) : « Votre offre »')
                    self.assertNotIn(ADRESSE, reponse.content.decode())
                self.assertEqual(
                    list(self.avec.activites.values_list('body', flat=True)), en_base)
                self.assertTrue(all(ADRESSE in b for b in en_base if 'mail' in b))

    def test_historique_autres_notes_et_echec_d_envoi(self):
        """Une note tapée à la main ne perd que l'adresse du client ; un échec d'envoi se lit toujours."""
        for corps in (f"Email du devis DEV-MAIL-0 — échec d'envoi (à {ADRESSE}).",
                      f'Le client écrit depuis {ADRESSE.upper()} (à rappeler lundi).',
                      'Remise accordée (à valider).'):
            DevisActivity.objects.create(
                company=self.company, devis=self.avec, kind=DevisActivity.Kind.NOTE, body=corps)
        reponse = self._api(*ROLES[-1][:2]).get(f'{URL}{self.avec.pk}/historique/')
        self.assertCountEqual([ligne['body'] for ligne in reponse.json()], [
            "Email du devis DEV-MAIL-0 — échec d'envoi (adresse masquée).",
            'Le client écrit depuis (adresse masquée) (à rappeler lundi).',
            'Remise accordée (à valider).'])

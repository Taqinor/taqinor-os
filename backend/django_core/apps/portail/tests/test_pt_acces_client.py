"""PT-05, PT-06 — ouvrir un accès portail : le message porte l'adresse de
connexion ; quand il ne part pas, le bureau le sait et peut le renvoyer.

Run :
    python manage.py test apps.portail.tests.test_pt_acces_client -v2
"""
import json
from datetime import timedelta
from pathlib import Path

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.portail.models import ComptePortailClient, InvitationPortail, PreferencePortail
from apps.portail.services import inviter_membre_portail, provisionner_compte_portail_client
from apps.roles.models import Role
from authentication.models import Company, CustomUser

ENVOI_REEL = {'ANYMAIL': {'SENDGRID_API_KEY': 'sg-test-key'},
              'EMAIL_BACKEND': 'django.core.mail.backends.locmem.EmailBackend'}
SANS_ENVOI = {'ANYMAIL': {}, 'EMAIL_BACKEND': 'django.core.mail.backends.console.EmailBackend'}
CONTRAT = Path(__file__).resolve().parent.parent / 'contract_samples' / 'invitation_verifier.json'
ADRESSE = 'https://erp.exemple.test/portail/client'


@override_settings(PUBLIC_BASE_URL='https://erp.exemple.test', **ENVOI_REEL)
class AccesClientTests(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Solaire Exemple', slug='pt-acces')
        role = Role.objects.create(company=self.co, nom='pt-admin', est_systeme=True,
                                   permissions=['roles_gerer', 'crm_voir'])
        self.admin = CustomUser.objects.create_user(
            username='pt-admin', password='motdepasse-test-1234', company=self.co, role=role)
        self.client_crm = Client.objects.create(
            company=self.co, nom='Bennani', email='bennani@example.invalid')
        self.compte = ComptePortailClient.objects.create(
            company=self.co, client=self.client_crm, token_acces='token-pt-acces')
        self.api = APIClient()
        self.api.force_authenticate(user=self.admin)
        mail.outbox = []

    def _post(self, action, compte=None):
        return self.api.post(
            f'/api/django/portail/comptes-portail/{(compte or self.compte).pk}/{action}/', {}, format='json')

    def test_pt05_identifiants_et_invitation_portent_l_adresse_de_connexion(self):
        r = self._post('provisionner-acces')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn(ADRESSE, mail.outbox[0].body)
        inviter_membre_portail(self.co, self.client_crm.pk, 'collegue@example.invalid', 'lecture',
                               base_url='https://erp.exemple.test/')
        self.assertIn(ADRESSE, mail.outbox[1].body)

    def test_pt05_sans_adresse_connue_aucun_chemin_sans_hote(self):
        with override_settings(PUBLIC_BASE_URL=''):
            provisionner_compte_portail_client(self.co, self.client_crm.pk)
        self.assertNotIn('/portail/client', mail.outbox[0].body)

    def _ligne(self):
        r = self.api.get(f'/api/django/portail/comptes-portail/{self.compte.pk}/')
        return r.json()

    def test_pt06_mail_non_parti_dit_identifiant_montre_et_renvoi_possible(self):
        self.assertEqual(self._ligne()['identifiant'], '')  # aucun accès ouvert
        with override_settings(**SANS_ENVOI):
            r = self._post('provisionner-acces').json()
            self.assertFalse(r['email_envoye'])
            self.assertEqual((r['username'], r['adresse']), ('bennani@example.invalid', ADRESSE))
            user = CustomUser.objects.get(portail_client_id=self.client_crm.pk)
            avant = user.password
            r = self._post('renvoyer-identifiants')
            self.assertEqual((r.status_code, r.json()['email_envoye']), (200, False), r.content)
            user.refresh_from_db()
            self.assertEqual(user.password, avant)  # rien n'a changé
        self.assertEqual(self._ligne()['identifiant'], 'bennani@example.invalid')
        # L'adresse était fausse : corrigée sur la fiche, le renvoi la suit.
        Client.objects.filter(pk=self.client_crm.pk).update(email='juste@example.invalid')
        r = self._post('renvoyer-identifiants')
        self.assertTrue(r.json()['email_envoye'], r.content)
        self.assertEqual(mail.outbox[-1].to, ['juste@example.invalid'])
        user.refresh_from_db()
        self.assertIsNone(user.liens_a_partir_de)  # un client n'attend pas
        mot_de_passe = mail.outbox[-1].body.split('Mot de passe temporaire : ')[1].split('\n')[0]
        self.assertTrue(user.check_password(mot_de_passe))
        self.assertTrue(user.must_change_password)
        self.assertNotIn(mot_de_passe, r.content.decode())

    def test_une_adresse_corrigee_previent_l_ancienne_et_s_ecrit(self):
        """Décidé le 02/01/2027 : l'ancienne adresse est prévenue, sans lire la
        nouvelle ; l'historique garde le changement ; aucune attente."""
        from apps.parametres.models import SettingsAuditLog
        self._post('provisionner-acces')
        mail.outbox.clear()
        Client.objects.filter(pk=self.client_crm.pk).update(email='neuve@example.invalid')
        for envois in (['neuve@example.invalid', 'bennani@example.invalid'], ['neuve@example.invalid']):
            mail.outbox.clear()
            with self.captureOnCommitCallbacks(execute=True):
                self.assertEqual(self._post('renvoyer-identifiants').status_code, 200)
            self.assertEqual([m.to[0] for m in mail.outbox], envois)  # une seule fois
            if len(envois) == 2:
                self.assertNotIn('neuve', mail.outbox[1].body)
                self.assertIn(self.co.nom, mail.outbox[1].body)
        ligne = SettingsAuditLog.objects.get(company=self.co, field__endswith=':courriel')
        self.assertEqual((ligne.old_value, ligne.new_value),
                         ('bennani@example.invalid', 'neuve@example.invalid'))

    def test_pt06_renvoi_refuse_sans_acces_ou_revoque_ou_sans_droit(self):
        self.assertEqual(self._post('renvoyer-identifiants').status_code, 409)
        self._post('provisionner-acces')
        CustomUser.objects.filter(portail_client_id=self.client_crm.pk).update(is_active=False)
        r = self._post('renvoyer-identifiants')
        self.assertEqual(r.status_code, 409)
        self.assertIn('révoqué', r.json()['detail'])
        # Dernier jour d'accès passé : un nouveau mot de passe n'ouvrirait rien.
        mail.outbox = []
        CustomUser.objects.filter(portail_client_id=self.client_crm.pk).update(
            is_active=True, acces_jusquau=timezone.localdate() - timedelta(days=1))
        r = self._post('renvoyer-identifiants')
        self.assertEqual((r.status_code, mail.outbox), (409, []))
        self.assertIn("dernier jour d'accès", r.json()['detail'])
        autre = Company.objects.create(nom='Autre', slug='pt-autre')
        etranger = ComptePortailClient.objects.create(
            company=autre, client=Client.objects.create(company=autre, nom='X', email='x@example.invalid'),
            token_acces='token-pt-autre')
        self.assertEqual(self._post('renvoyer-identifiants', etranger).status_code, 404)
        simple = CustomUser.objects.create_user(
            username='pt-simple', password='motdepasse-test-1234', company=self.co,
            role=Role.objects.create(company=self.co, nom='pt-resp', permissions=['crm_voir', 'crm_modifier']))
        self.api.force_authenticate(user=simple)
        self.assertEqual(self._post('renvoyer-identifiants').status_code, 403)

    def test_pt09_lien_d_invitation_verifie_avant_toute_saisie(self):
        titulaire, _ = provisionner_compte_portail_client(self.co, self.client_crm.pk)
        PreferencePortail.objects.create(company=self.co, utilisateur=titulaire, langue='ar')
        inv = inviter_membre_portail(self.co, self.client_crm.pk, 'collegue@example.invalid', 'lecture')
        anonyme = APIClient()

        def verifier(token):
            return anonyme.post('/api/django/public/portail/invitations/verifier/',
                                {'token': token}, format='json')

        r = verifier(inv.token_invitation)
        self.assertEqual(r.status_code, 200, r.content)
        modele = json.loads(CONTRAT.read_text(encoding='utf-8'))
        self.assertEqual(set(r.json()), set(modele['exemple']))
        self.assertEqual(set(r.json()['marque']), set(modele['exemple']['marque']))
        self.assertEqual(r.json()['langue'], 'ar')
        self.assertEqual(r.json()['marque']['nom_affichage'], 'Solaire Exemple')
        self.assertNotIn('collegue', r.content.decode())
        faux = verifier('jeton-inconnu')
        self.assertEqual((faux.status_code, faux.json()), (404, modele['exemple_jeton_invalide']))
        for champs in ({'expire_le': timezone.now() - timedelta(minutes=1)},
                       {'statut': InvitationPortail.Statut.REVOQUEE}):
            InvitationPortail.objects.filter(pk=inv.pk).update(**champs)
            mort = verifier(inv.token_invitation)
            self.assertEqual((mort.status_code, mort.content), (404, faux.content))

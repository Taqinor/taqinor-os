"""« M'envoyer un essai » : l'essai part à la personne connectée et à personne
d'autre, marqué comme un essai."""
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.crm.models import Client
from authentication.models import Company

from .models_email import EMAIL_TEMPLATE_DEFAULTS, EmailTemplate
from .views_apercu_emails import EssaiEmailThrottle

URL = '/api/django/parametres/email-templates/essai/'
MOI = 'karim@atlas-essai.ma'
DU_CLIENT = 'cliente@gmail.com'


@override_settings(ANYMAIL={'SENDINBLUE_API_KEY': 'cle-de-test'})
class EssaiEmailTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.societe = Company.objects.create(nom='Atlas Essai', slug='atlas-essai')
        self.admin = get_user_model().objects.create_user(
            username='essai_admin', password='x', role_legacy='admin',
            company=self.societe, email=MOI)
        Client.objects.create(
            company=self.societe, nom='Alami', prenom='Samira', email=DU_CLIENT)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def essayer(self, **corps):
        return self.api.post(URL, {
            'cle': 'ticket_recu', 'langue': 'fr', 'sujet': 'Reçu {reference}',
            'corps': 'Bonjour {nom}', **corps}, format='json')

    def test_l_essai_part_a_soi_et_il_est_marque(self):
        r = self.essayer()
        self.assertEqual((r.status_code, r.data), (200, {'envoye_a': MOI}))
        (message,) = mail.outbox
        self.assertEqual(message.recipients(), [MOI])
        self.assertTrue(message.subject.startswith('[Essai] Reçu '))
        self.assertIn('Ceci est un essai', message.body)
        self.assertIn('Bonjour Karim Alami', message.body)
        self.assertFalse(EmailTemplate.objects.filter(company=self.societe).exists())

    def test_rien_ne_part_au_client_meme_si_l_ecran_donne_son_adresse(self):
        for cle in EMAIL_TEMPLATE_DEFAULTS:
            cache.clear()
            self.essayer(cle=cle, **{champ: DU_CLIENT for champ in (
                'email', 'to', 'to_email', 'destinataire', 'envoye_a', 'cc', 'bcc')})
        self.assertEqual(len(mail.outbox), len(EMAIL_TEMPLATE_DEFAULTS))
        self.assertEqual({a for m in mail.outbox for a in m.recipients()}, {MOI})

    def test_sans_envoi_branche_le_message_est_clair_et_rien_ne_part(self):
        with override_settings(ANYMAIL={}):
            r = self.essayer()
        self.assertEqual(r.status_code, 409)
        self.assertIn("n'est pas encore branché", r.data['detail'])
        self.assertEqual(mail.outbox, [])

    def test_sans_adresse_utilisable_sur_le_compte_rien_ne_part(self):
        for adresse in ('', 'karim@poste.local'):
            self.admin.email = adresse
            self.admin.save()
            r = self.essayer()
            self.assertEqual(r.status_code, 409)
            self.assertIn('votre compte', r.data['detail'])
        self.assertEqual(mail.outbox, [])

    def test_un_texte_jamais_utilise_ne_s_essaie_pas(self):
        r = self.essayer(cle='facture', corps='')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(mail.outbox, [])

    def test_un_texte_a_lien_s_essaie_avec_un_lien_d_exemple(self):
        r = self.essayer(cle='facture', corps='Payez ici {lien}')  # D-PP-47
        self.assertEqual(r.status_code, 200)
        self.assertIn('Payez ici https://exemple.com/suivi', mail.outbox[0].body)

    def test_un_echec_d_envoi_n_est_jamais_annonce_comme_parti(self):
        with mock.patch.object(
                mail.EmailMultiAlternatives, 'send', side_effect=OSError('coupé')):
            r = self.essayer()
        self.assertEqual(r.status_code, 409)
        self.assertIn("n'est pas parti", r.data['detail'])

    def test_le_nombre_d_essais_par_heure_est_limite(self):
        limite = int(EssaiEmailThrottle.rate.split('/')[0])
        codes = [self.essayer().status_code for _ in range(limite + 1)]
        self.assertEqual(codes, [200] * limite + [429])
        self.assertEqual(len(mail.outbox), limite)

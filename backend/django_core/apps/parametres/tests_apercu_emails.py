"""L'aperçu d'un e-mail : le texte à l'écran, avant l'enregistrement, rendu par
le même moteur que l'envoi, avec des valeurs d'exemple."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from authentication.models import Company

from .apercu_emails import LANGUES, apercu_email, valeurs_exemple
from .models_email import (
    EMAIL_TEMPLATE_DEFAULTS, EMAIL_TEMPLATE_PLACEHOLDERS, EmailTemplate,
)

URL = '/api/django/parametres/email-templates/apercu/'
TEXTES = {
    'sujet': 'Sujet {reference}', 'corps': 'Bonjour {civilite} {nom}',
    'sujet_en': 'Subject {reference}', 'corps_en': 'Hello {nom}',
    'sujet_ar': 'الموضوع {reference}', 'corps_ar': 'مرحبا {nom}',
}


class ApercuEmailsTests(TestCase):
    def setUp(self):
        self.societe = Company.objects.create(nom='Atlas Aperçu', slug='atlas-apercu')
        self.admin = get_user_model().objects.create_user(
            username='apercu_admin', password='x', role_legacy='admin',
            company=self.societe)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def demander(self, **corps):
        return self.api.post(
            URL, {'cle': 'ticket_recu', 'langue': 'fr', **corps}, format='json')

    def test_l_apercu_change_avant_l_enregistrement(self):
        r = self.demander(sujet='Premier {reference}', corps='Un')
        self.assertEqual(r.status_code, 200, r.data)
        autre = self.demander(sujet='Second {reference}', corps='Deux')
        self.assertTrue(r.data['sujet'].startswith('Premier '))
        self.assertNotIn('{', r.data['sujet'])
        self.assertTrue(autre.data['sujet'].startswith('Second '))
        self.assertEqual(autre.data['corps'], 'Deux')
        self.assertFalse(EmailTemplate.objects.filter(company=self.societe).exists())

    def test_meme_rendu_que_l_envoi_pour_chaque_email_et_chaque_langue(self):
        for cle in EMAIL_TEMPLATE_DEFAULTS:
            EmailTemplate.objects.create(company=self.societe, cle=cle, **TEXTES)
            for langue in LANGUES:
                with self.subTest(cle=cle, langue=langue):
                    envoi = EmailTemplate.render(
                        self.societe, cle, langue, **valeurs_exemple(cle))
                    apercu = apercu_email(self.societe, cle, TEXTES, langue)
                    self.assertEqual(apercu['sujet'], envoi['sujet'])
                    self.assertEqual(
                        apercu['corps'],
                        '' if cle == 'rappel_rdv' else envoi['corps'])

    def test_chaque_email_a_une_valeur_d_exemple_pour_chaque_mot_entre_accolades(self):
        for cle, jetons in EMAIL_TEMPLATE_PLACEHOLDERS.items():
            with self.subTest(cle=cle):
                fournis = {'{%s}' % nom for nom in valeurs_exemple(cle)}
                self.assertEqual(set(jetons) - fournis - {'{entreprise}'}, set())

    def test_sans_traduction_l_apercu_dit_que_le_francais_part(self):
        r = self.demander(langue='ar', sujet='Sujet', corps='Bonjour')
        self.assertEqual((r.data['sujet'], r.data['repli_francais']), ('Sujet', True))
        r = self.demander(langue='en', **{
            c: v for c, v in TEXTES.items() if not c.endswith('ar')})
        self.assertFalse(r.data['repli_francais'])

    def test_un_texte_que_l_envoi_remplacerait_est_signale(self):
        """Devis, facture et relance : un champ laissé vide est remplacé par le
        texte standard ; un texte à {lien} part avec le lien (D-PP-47). Comparé
        ici à la fonction même de l'envoi."""
        from apps.crm.models import Client
        from apps.ventes.email_service import _modele_email_personnalise
        client = Client.objects.create(
            company=self.societe, nom='Alami', prenom='Karim')
        client.civilite = 'M.'
        reference = valeurs_exemple('facture')['reference']
        for cle in ('devis', 'facture', 'relance'):
            for corps in ('Payez ici {lien}', ''):
                with self.subTest(cle=cle, corps=corps):
                    textes = {'sujet': 'Facture {reference}', 'corps': corps}
                    EmailTemplate.objects.update_or_create(
                        company=self.societe, cle=cle, defaults=textes)
                    envoi = _modele_email_personnalise(
                        self.societe, cle, client, reference,
                        lien=lambda: valeurs_exemple(cle)['lien'])
                    apercu = apercu_email(self.societe, cle, textes, 'fr')
                    self.assertEqual(apercu['sujet'], envoi['sujet'])
                    self.assertEqual(apercu['corps'], envoi.get('corps', ''))
                    self.assertEqual(
                        apercu['remplaces'], [] if 'corps' in envoi else ['corps'])

    def test_un_mot_inconnu_ou_une_langue_inconnue_est_refuse(self):
        r = self.demander(corps='Bonjour {prix_achat}')
        self.assertEqual(r.status_code, 400)
        self.assertIn('corps', r.data)
        self.assertEqual(self.demander(langue='zz').status_code, 400)
        self.assertEqual(self.demander(cle='inconnue').status_code, 400)

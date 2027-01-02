"""D-PP-47 — une accolade seule est refusée à l'enregistrement d'un message."""
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.parametres.models import MessageTemplate
from apps.parametres.texte_modele import refus_accolade
from authentication.models import Company

URL = '/api/django/parametres/messages/'


class AccoladeMessageTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Accolade', slug='dpp47')
        user = get_user_model().objects.create_user(
            username='dpp47_admin', password='x', company=self.company,
            role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(user)

    def test_accolade_seule_refusee_sous_le_bon_champ(self):
        for champ, texte, fautif in (
                ('corps_fr', 'Bonjour {nom du client', '« {nom ». Écrivez {nom}.'),
                ('corps_darija', 'Salam nom}, {lien}', '« nom} ». Écrivez {nom}.'),
                ('corps_fr', 'Devis {{reference}}', '« {{reference}} ». Écrivez {reference}.'),
                ('corps_fr', 'Reste 5 }', '« } ». Un mot remplacé')):
            with self.subTest(texte=texte):
                reponse = self.api.put(
                    URL, {'cle': 'facture', champ: texte}, format='json')
                self.assertEqual(reponse.status_code, 400)
                self.assertIn('Accolade seule', reponse.data[champ][0])
                self.assertIn(fautif, reponse.data[champ][0])
        self.assertFalse(
            MessageTemplate.objects.filter(company=self.company).exists())

    def test_accolades_bien_fermees_acceptees(self):
        reponse = self.api.put(
            URL, {'cle': 'facture', 'corps_fr': 'Bonjour {nom} : {lien}'},
            format='json')
        self.assertEqual(reponse.status_code, 200)

    def test_import_de_configuration_refuse_aussi(self):
        reponse = self.api.post(
            '/api/django/parametres/config-import/',
            {'message_templates': [{'cle': 'facture', 'corps_fr': 'Oui {nom'}]},
            format='json')
        self.assertIn('« {nom »', str(reponse.data))
        self.assertFalse(
            MessageTemplate.objects.filter(company=self.company).exists())

    def test_modele_d_email_nomme_le_mot_fautif(self):
        for texte, fautif in (('Devis {reference', '« {reference »'),
                              ('Devis {{reference}}', '« {{reference}} »')):
            with self.subTest(texte=texte):
                reponse = self.api.put(
                    '/api/django/parametres/email-templates/bulk/',
                    {'templates': [{'cle': 'envoi_devis', 'sujet': 'Devis',
                                    'corps': texte}]}, format='json')
                self.assertEqual(reponse.status_code, 400)
                self.assertIn(fautif, str(reponse.data['corps']))

    def test_message_d_automatisation_et_gabarit_whatsapp(self):
        regle = {'nom': 'R', 'trigger_type': 'devis_accepted',
                 'action_type': 'send_whatsapp'}
        url = '/api/django/automation/rules/'
        for config in ({'message': 'Bonjour {client_nom'},
                       {'sous_actions': [{'action_type': 'send_email',
                                          'action_config': {
                                              'body': 'Bonjour {client_nom'}}]}):
            with self.subTest(config=config):
                reponse = self.api.post(
                    url, {**regle, 'action_config': config}, format='json')
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertIn('« {client_nom »',
                              reponse.data['action_config'][0])
        reponse = self.api.post(
            url, {**regle, 'action_config': {'message': 'Bonjour {client_nom}'}},
            format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        url = '/api/django/notifications/whatsapp-templates/'
        reponse = self.api.post(
            url, {'name': 'a', 'body_fr': 'Bonjour {{1}, devis {{2}}'},
            format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('{{1}', reponse.data['body_fr'][0])
        reponse = self.api.post(
            url, {'name': 'a', 'body_fr': 'Bonjour {{1}}'}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)

    def test_un_texte_deja_casse_n_est_ni_reecrit_ni_bloquant(self):
        from apps.automation.models import AutomationRule
        regle = AutomationRule.objects.create(
            company=self.company, nom='Ancienne', trigger_type='devis_accepted',
            action_type='send_whatsapp',
            action_config={'message': 'Bonjour {client_nom'})
        MessageTemplate.objects.create(
            company=self.company, cle='facture', corps_fr='Bonjour {nom')
        reponse = self.api.patch(f'/api/django/automation/rules/{regle.pk}/',
                                 {'nom': 'Renommée'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        reponse = self.api.put(
            URL, {'cle': 'facture', 'corps_darija': 'Salam {nom}'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(MessageTemplate.objects.get().corps_fr, 'Bonjour {nom')

    def test_niveau_de_relance_refuse_ce_que_la_relance_ne_remplit_pas(self):
        from apps.ventes.models import FollowupLevel
        url = '/api/django/ventes/niveaux-relance/'
        corps = {'ordre': 1, 'nom': 'Rappel', 'delai_jours': 7}
        for texte, fautif in (('Facture {reference', '« { »'),
                              ('Payez ici {lien}', '« {lien} »')):
            with self.subTest(texte=texte):
                reponse = self.api.post(
                    url, {**corps, 'message': texte}, format='json')
                self.assertEqual(reponse.status_code, 409)
                self.assertIn(fautif, reponse.data['message'][0])
        reponse = self.api.post(
            url, {**corps, 'message': 'Facture {reference}, {montant_du} MAD'},
            format='json')
        self.assertEqual(reponse.status_code, 201)
        # Un ancien texte fautif n'empêche pas de changer le délai.
        niveau = FollowupLevel.objects.get(pk=reponse.data['id'])
        FollowupLevel.objects.filter(pk=niveau.pk).update(message='Ancien {x')
        reponse = self.api.patch(
            f'{url}{niveau.pk}/', {'delai_jours': 9, 'message': 'Ancien {x'},
            format='json')
        self.assertEqual(reponse.status_code, 200)


class ConseilAccoladeTests(SimpleTestCase):
    def test_sans_mot_pas_de_conseil_absurde(self):
        for texte in ('Merci :}', '{"a": 1}', 'Salut {:>5}', '{- -:x}',
                      'voir (x)} ici', '{{"a"}}'):
            with self.subTest(texte=texte):
                refus = refus_accolade(texte)
                self.assertIsNotNone(refus)
                self.assertNotIn('Écrivez', refus)
                self.assertIn('Les accolades ne servent qu', refus)
                self.assertIn('{reference}', refus)

    def test_un_mot_reste_propose(self):
        for texte, mot in (('Bonjour {nom du client', '{nom}'),
                           ('Devis {{reference}}', '{reference}'),
                           ('Total {montant:>9}', '{montant}'),
                           ('Lot {client.nom!r}', '{client.nom}')):
            with self.subTest(texte=texte):
                self.assertIn(f'Écrivez {mot}.', refus_accolade(texte))

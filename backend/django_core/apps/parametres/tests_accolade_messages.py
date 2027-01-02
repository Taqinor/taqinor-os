"""D-PP-47 — une accolade seule est refusée à l'enregistrement d'un message."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.parametres.models import MessageTemplate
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
        for champ, texte in (('corps_fr', 'Bonjour {nom'),
                             ('corps_darija', 'Salam nom}'),
                             ('corps_fr', 'Devis {{reference}}')):
            with self.subTest(texte=texte):
                reponse = self.api.put(
                    URL, {'cle': 'facture', champ: texte}, format='json')
                self.assertEqual(reponse.status_code, 400)
                self.assertIn('Accolade seule', reponse.data[champ][0])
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
        self.assertIn('Accolade seule', str(reponse.data))
        self.assertFalse(
            MessageTemplate.objects.filter(company=self.company).exists())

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

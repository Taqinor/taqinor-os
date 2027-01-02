"""PT-33 (D-PP-24) — demander une modification d'un devis, ou le refuser."""
import json
import pathlib
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.portail import lien_dossier
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_portal_user
from apps.ventes.models import Devis, DevisActivity, ShareLink
from authentication.models import CustomUser

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'dossier_client.json').read_text(encoding='utf-8'))


class ReponseDevisTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('pt33-co', 'PT33')
        self.vendeur = CustomUser.objects.create_user(
            username='pt33-vendeur', password='x', company=self.company, role_legacy='admin')
        self.client_ = make_client(self.company, 'Alpha')
        self.devis = self._devis(self.client_, 'DEV-PT33-1')
        lien = lien_dossier.ouvrir(self.company, self.client_, None)
        self.page = f'/api/django/public/portail/dossier/{lien.token}/'
        self.api = APIClient()

    def _devis(self, client, reference):
        return Devis.objects.create(company=self.company, client=client, reference=reference,
                                    statut='envoye', created_by=self.vendeur)

    def _repondre(self, devis=None, **corps):
        return self.api.post(f'{self.page}devis/{(devis or self.devis).pk}/reponse/', corps, format='json')

    def _ligne(self):
        return self.api.get(self.page).json()['devis'][0]

    def test_modification_puis_refus_notes_et_annonces_sans_changer_le_statut(self):
        self.assertEqual(set(self._ligne()), set(CONTRAT['exemple']['devis'][0]))
        self.assertIn('texte', self._repondre(type='modifier').json())
        r = self._repondre(type='modifier', texte='Six panneaux, pas huit')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(set(r.json()['reponse']), set(CONTRAT['exemple_reponse_devis']['reponse']))
        self.assertEqual(self._ligne()['reponse'], r.json()['reponse'])
        # RES-4 — le même envoi (réponse perdue) n'est noté qu'une fois ; d'autres mots sont refusés.
        self.assertEqual(self._repondre(type='modifier', texte='Six panneaux, pas huit').json(), r.json())
        self.assertEqual(self._repondre(type='modifier', texte='Encore').status_code, 409)
        self.assertIn('motif', self._repondre(type='refuser').json())
        self.assertIn('texte', self._repondre(type='refuser', motif='autre').json())
        self.assertEqual(self._repondre(type='refuser', motif='prix').status_code, 201)
        notes = list(DevisActivity.objects.filter(field='reponse_client').order_by('pk'))
        self.assertEqual([n.new_value for n in notes], ['modifier', 'refuser'])
        self.assertIn('Six panneaux, pas huit', notes[0].body)
        self.assertEqual(Notification.objects.filter(recipient=self.vendeur,
                                                     event_type='client_contact_request').count(), 2)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, 'envoye')

    def test_un_devis_corrige_depuis_attend_une_nouvelle_reponse(self):
        self._repondre(type='modifier', texte='Moins cher')
        DevisActivity.objects.update(created_at='2026-12-01T10:00:00Z')
        Devis.objects.filter(pk=self.devis.pk).update(
            etude_params={'resync_apres_envoi': {'date': '2026-12-01T10:05:00+00:00'}})
        self.assertIsNone(self._ligne()['reponse'])

    def test_refuse_hors_de_propos(self):
        autre = self._devis(make_client(self.company, 'Beta'), 'DEV-PT33-2')
        self.assertEqual(self._repondre(autre, type='refuser', motif='prix').status_code, 404)
        # Un lien qui exige un code de lecture garde ses réponses sur la proposition.
        lien = ShareLink.for_devis(self.devis)
        ShareLink.objects.filter(pk=lien.pk).update(otp_lecture=True)
        self.assertEqual(self._repondre(type='refuser', motif='prix').status_code, 409)
        ShareLink.objects.all().delete()
        Devis.objects.filter(pk=self.devis.pk).update(statut='accepte')
        self.assertEqual(self._repondre(type='refuser', motif='prix').status_code, 409)
        self.assertFalse(DevisActivity.objects.filter(field='reponse_client').exists())

    def test_depuis_l_espace_client_la_meme_reponse(self):
        """C7 — le client connecté n'avait aucun moyen de demander un changement."""
        autre = self._devis(make_client(self.company, 'Beta'), 'DEV-PT33-3')
        api = APIClient()
        api.force_authenticate(make_portal_user(
            self.company, 'pt33-client', CustomUser.PORTEE_PORTAIL_CLIENT, self.client_.pk))
        url = f'/api/django/portail/mes-devis/{self.devis.pk}/reponse/'
        corps = {'type': 'modifier', 'texte': 'Six panneaux'}
        with patch('apps.portail.services.peut_ecrire_portail_client', return_value=False):
            self.assertEqual(api.post(url, corps, format='json').status_code, 403)
            self.assertFalse(api.get('/api/django/portail/mes-devis/').json()['results'][0]['repondable'])
        accueil = '/api/django/portail/client/tableau-de-bord/'
        self.assertEqual(api.get(accueil).json()['devis_en_attente'], 1)
        r = api.post(url, corps, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        ligne = api.get('/api/django/portail/mes-devis/').json()['results'][0]
        self.assertEqual((ligne['repondable'], ligne['reponse']), (True, r.json()['reponse']))
        self.assertEqual(self._ligne()['reponse'], r.json()['reponse'])
        # Refusé, il n'attend plus rien du client.
        api.post(url, {'type': 'refuser', 'motif': 'prix'}, format='json')
        self.assertEqual(api.get(accueil).json()['devis_en_attente'], 0)
        ailleurs = f'/api/django/portail/mes-devis/{autre.pk}/reponse/'
        self.assertEqual(api.post(ailleurs, corps, format='json').status_code, 404)

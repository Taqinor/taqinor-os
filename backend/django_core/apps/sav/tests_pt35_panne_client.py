"""PT-35 (D-PP-24) — la panne signalée depuis le lien de suivi devient un ticket
SAV ; le client y répond sans en ouvrir un second. Seul MinIO est mocké."""
import json
from datetime import timedelta
from pathlib import Path
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.installations.suivi_client import suivi_client
from apps.notifications.models import Notification
from apps.records.models import Attachment
from apps.sav.activity import log_note
from apps.sav.models import Ticket
from authentication.models import Company, CustomUser

PNG = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32
APPS = Path(__file__).resolve().parents[1]


class PanneClientTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = Company.objects.create(nom='PT35', slug='pt35')
        self.chef = CustomUser.objects.create_user(
            username='pt35-chef', password='x', company=self.company, role_legacy='admin')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-PT35', statut=Installation.Statut.RECEPTIONNE,
            client=Client.objects.create(company=self.company, nom='Alaoui', prenom='Nadia'))
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose')
        self.url = ('/api/django/public/installations/intervention/'
                    f'{interv.ensure_lien_client_token()}/panne/')
        self.api = APIClient()
        for cible in ('get_minio_client', 'ensure_uploads_bucket'):
            p = mock.patch(f'apps.records.storage.{cible}')
            p.start()
            self.addCleanup(p.stop)

    def _post(self, url, contenu=None, nom='p.png', **corps):
        if contenu:
            corps['photo'] = SimpleUploadedFile(nom, contenu)
        return self.api.post(url, corps, format='multipart')

    def test_signaler_suivre_repondre(self):
        r = self._post(self.url, PNG, description='Voyant rouge')
        self.assertEqual(r.status_code, 201, r.content)
        contrat = json.loads((APPS / 'installations/contract_samples/chantier_panne_client.json').read_text())
        self.assertEqual(set(r.json()), set(contrat['exemple']))
        ticket = Ticket.objects.get(company=self.company)
        self.assertEqual((ticket.client_id, ticket.installation_id, ticket.type, ticket.description),
                         (self.inst.client_id, self.inst.pk, 'correctif', 'Voyant rouge'))
        self.assertEqual(Attachment.objects.filter(object_id=ticket.pk).count(), 1)
        # Une panne neuve fait UNE alerte (« ticket ouvert »), pas en plus « le client a répondu ».
        self.assertFalse(Notification.objects.filter(title__contains='a répondu').exists())
        # Le même envoi deux fois : le même ticket.
        self.assertEqual(self._post(self.url, description='Voyant rouge').json(), r.json())
        self.assertEqual(Ticket.objects.count(), 1)
        ligne, = suivi_client(self.inst)['pannes']
        self.assertEqual(set(ligne), set(contrat['exemple_pannes'][0]))
        self.assertEqual(ligne['jeton'], r.json()['jeton'])

        # Le fil : la note interne reste au bureau, la note visible se lit.
        log_note(ticket, self.chef, 'Interne : fil dénudé')
        log_note(ticket, self.chef, 'Coupez le disjoncteur.', visible_client=True)
        page = f"/api/django/public/sav/ticket/{ticket.share_token}/"
        avant = Notification.objects.filter(recipient=self.chef).count()
        rep = self._post(f'{page}repondre/', PNG, texte="C'est fait.")
        self.assertEqual(rep.status_code, 201, rep.content)
        self.assertEqual(Notification.objects.filter(recipient=self.chef).count(), avant + 1)
        vu = self.api.get(page).json()
        self.assertEqual([(m['texte'], m['du_client']) for m in vu['messages']],
                         [('Voyant rouge\n(Photo jointe)', True), ('Coupez le disjoncteur.', False),
                          ("C'est fait.\n(Photo jointe)", True)])
        self.assertEqual(vu['messages'], rep.json()['messages'])
        self.assertEqual(Ticket.objects.count(), 1)
        self.assertEqual(Attachment.objects.filter(object_id=ticket.pk).count(), 2)

        Ticket.objects.filter(pk=ticket.pk).update(statut=Ticket.Statut.CLOTURE)
        self.assertFalse(self.api.get(page).json()['peut_repondre'])
        self.assertEqual(self._post(f'{page}repondre/', texte='Encore').status_code, 409)

    def test_res2_un_envoi_refait_n_est_ecrit_qu_une_fois(self):
        from apps.sav.signalement_client import signaler_panne
        jeton = self._post(self.url, description='Voyant rouge').json()['jeton']
        url = f'/api/django/public/sav/ticket/{jeton}/repondre/'
        fil = Ticket.objects.get().activites.filter(field='reponse_client')
        for _ in range(2):
            self.assertEqual(self._post(url, PNG, texte='Toujours en panne').status_code, 201)
        self.assertEqual(fil.count(), 2)
        self.assertEqual(Attachment.objects.count(), 1)
        self.assertEqual(Notification.objects.filter(title__contains='a répondu').count(), 1)
        # La photo ajoutée en renvoyant la panne n'est pas perdue, et ne compte qu'une fois.
        for _ in range(2):
            self._post(self.url, PNG, description='Voyant rouge')
        self.assertEqual((fil.count(), Attachment.objects.count()), (3, 2))
        # Redit plus d'une heure après : c'est un nouveau message.
        fil.update(created_at=timezone.now() - timedelta(hours=2))
        self._post(url, PNG, texte='Toujours en panne')
        self.assertEqual(fil.count(), 4)
        # Au-delà du plafond, le message ajouté au dernier ticket n'est pas doublé non plus.
        for i in (1, 2, 4, 4):
            signaler_panne(self.inst, f'Panne {i}')
        self.assertEqual(Ticket.objects.filter(activites__body='Panne 4').count(), 1)

    def test_refus_sans_rien_creer(self):
        r = self._post(self.url, b'GIF89a' + b'\x00' * 32, nom='p.gif', description='Panne')
        self.assertEqual(r.status_code, 400)
        self.assertIn('photo', r.json())
        self.assertIn('description', self._post(self.url, description='  ').json())
        self.assertEqual(self._post(self.url.replace('/panne/', 'x/panne/'), description='P').status_code, 404)
        Installation.objects.filter(pk=self.inst.pk).update(statut=Installation.Statut.PLANIFIE)
        self.assertEqual(self._post(self.url, description='Panne').status_code, 409)
        self.assertEqual(Ticket.objects.count(), 0)

    def test_plafond_de_trois_en_24_h(self):
        from apps.sav.signalement_client import signaler_panne
        for i in range(3):
            signaler_panne(self.inst, f'Panne {i}')
        self.assertEqual(signaler_panne(self.inst, 'Panne 4').description, 'Panne 2')
        self.assertEqual(Ticket.objects.count(), 3)
        self.assertEqual(Ticket.objects.get(description='Panne 2').activites.filter(
            field='reponse_client').latest('pk').body, 'Panne 4')

    def test_panne_revenue_apres_cloture(self):
        from apps.sav.signalement_client import signaler_panne
        premier = signaler_panne(self.inst, 'Voyant rouge')
        Ticket.objects.filter(pk=premier.pk).update(statut=Ticket.Statut.CLOTURE)
        second = signaler_panne(self.inst, 'Voyant rouge')
        self.assertNotEqual(second.pk, premier.pk)
        self.assertEqual(signaler_panne(self.inst, 'Voyant rouge').pk, second.pk)

    def test_la_panne_suit_le_reglage_d_affectation_automatique(self):
        """Une panne signalée par le lien est une demande du client, comme au QR."""
        from apps.sav.models import SavSlaSettings
        from apps.sav.signalement_client import signaler_panne
        reglage = SavSlaSettings.get(self.company)
        with mock.patch('apps.sav.services.assign_technicien_auto', return_value=self.chef):
            self.assertIsNone(signaler_panne(self.inst, 'Éteint').technicien_responsable)
            reglage.affectation_auto_sav = True
            reglage.save()
            self.assertEqual(signaler_panne(self.inst, 'Allumé').technicien_responsable, self.chef)

    def test_le_lien_eteint_ne_recoit_plus_de_reponse(self):
        """D2 — 90 jours après la clôture, répondre rend 404 comme la page."""
        from apps.sav.signalement_client import signaler_panne
        ticket = signaler_panne(self.inst, 'Panne')
        page = f'/api/django/public/sav/ticket/{ticket.share_token}/'
        for jours, attendus in ((90, (200, 409)), (91, (404, 404))):
            Ticket.objects.filter(pk=ticket.pk).update(
                statut=Ticket.Statut.CLOTURE,
                date_resolution=timezone.localdate() - timedelta(days=jours))
            self.assertEqual((self.api.get(page).status_code,
                              self._post(f'{page}repondre/', texte='Encore').status_code), attendus)

    def test_un_message_du_sav_date_la_page(self):
        from apps.sav.signalement_client import signaler_panne
        ticket = signaler_panne(self.inst, 'Panne')
        page = f'/api/django/public/sav/ticket/{ticket.share_token}/'
        avant = self.api.get(page).json()['date_modification']
        log_note(ticket, self.chef, 'Interne')
        self.assertEqual(self.api.get(page).json()['date_modification'], avant)
        log_note(ticket, self.chef, 'Nous passons demain.', visible_client=True)
        self.assertGreater(self.api.get(page).json()['date_modification'], avant)

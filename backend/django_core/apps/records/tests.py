"""Tests activités planifiées + pièces jointes (génériques)."""
from datetime import date, timedelta
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Lead, LeadActivity
from apps.records.models import (
    Activity, ActivityType, Attachment, Comment, Follower, Tag, TaggedItem,
)
from apps.records.openapi import CibleModelFieldExtension, cibles_autorisees
from apps.records.serializers import AttachmentSerializer, TaggedItemSerializer

User = get_user_model()


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestActivities(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Act Co', slug='act-co')
        # Seed migration ne s'exécute pas sur la base de test fraîche par
        # société créée ici → on crée les types nous-mêmes.
        cls.type_appel = ActivityType.objects.create(
            company=cls.company, nom='Appel', ordre=10)
        cls.user = User.objects.create_user(
            username='act_resp', password='x', role_legacy='responsable',
            company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Prospect')

    def setUp(self):
        self.api = auth(self.user)

    def test_plan_then_list_for_record(self):
        resp = self.api.post('/api/django/records/activities/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'activity_type': self.type_appel.id,
            'summary': 'Appeler le client', 'due_date': str(date.today()),
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lst = self.api.get(
            f'/api/django/records/activities/?model=crm.lead&id={self.lead.id}')
        self.assertEqual(lst.status_code, 200)
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['state'], 'today')

    def test_creation_sans_corps_est_refusee_en_400(self):
        # Le schéma déclare le corps obligatoire : une requête SANS corps ne
        # crée plus d'à-faire vide ; ``{}`` reste un corps valide (à-faire perso).
        avant = Activity.objects.count()
        resp = self.api.post('/api/django/records/activities/')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertEqual(Activity.objects.count(), avant)
        resp = self.api.post(
            '/api/django/records/activities/', {}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_patch_sans_assigne_sert_assigned_to_nom(self):
        act = Activity.objects.create(
            company=self.company, summary='X', assigned_to=None,
            created_by=self.user)
        resp = self.api.patch(
            f'/api/django/records/activities/{act.id}/',
            {'summary': 'Y'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIn('assigned_to_nom', resp.data)
        self.assertIsNone(resp.data['assigned_to_nom'])

    def test_mark_done_logs_historique_and_clears_open(self):
        act = Activity.objects.create(
            company=self.company,
            content_type=_ct_lead(), object_id=self.lead.id,
            activity_type=self.type_appel, summary='Appel',
            due_date=date.today() - timedelta(days=1),
            assigned_to=self.user)
        resp = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        act.refresh_from_db()
        self.assertTrue(act.done)
        # Historique du lead reçoit une note « Activité faite ».
        notes = LeadActivity.objects.filter(lead=self.lead, kind='note')
        self.assertTrue(any('Appel' in (n.body or '') and 'faite' in (n.body or '')
                            for n in notes))
        # La carte ne montre plus d'activité ouverte.
        from apps.crm.serializers import LeadSerializer
        self.lead.refresh_from_db()
        ser = LeadSerializer(self.lead, context={'request': None})
        self.assertIsNone(ser.data['next_activity'])

    def test_mine_buckets(self):
        Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=date.today() - timedelta(days=2), assigned_to=self.user)
        Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=date.today() + timedelta(days=5), assigned_to=self.user)
        resp = self.api.get('/api/django/records/activities/mine/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(len(resp.data['en_retard']), 1)
        self.assertEqual(len(resp.data['a_venir']), 1)

    def test_relance_date_creates_activity(self):
        # Poser une relance via l'API lead crée l'activité Relance auto.
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.id}/',
            {'relance_date': str(date.today() + timedelta(days=7))},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        act = Activity.objects.filter(
            content_type=_ct_lead(), object_id=self.lead.id,
            auto_relance=True, done=False).first()
        self.assertIsNotNone(act)
        self.assertEqual(act.due_date, date.today() + timedelta(days=7))

    def test_cross_company_target_rejected(self):
        other = Company.objects.create(nom='Other', slug='other-act')
        other_lead = Lead.objects.create(company=other, nom='Etranger')
        resp = self.api.post('/api/django/records/activities/', {
            'model': 'crm.lead', 'id': other_lead.id,
            'activity_type': self.type_appel.id,
        }, format='json')
        # ENF7 — une cible hors société est « introuvable » (404), sans fuite.
        self.assertEqual(resp.status_code, 404)

    def test_snooze_is_non_destructive_and_excludes_from_mine(self):
        # VX85(a) — « ⏰ Plus tard » pose `snoozed_until` SANS toucher
        # `due_date`. Tant que non échu, l'item est exclu de `mine`.
        original_due = date.today() - timedelta(days=1)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=original_due, assigned_to=self.user)
        resp = self.api.post(
            f'/api/django/records/activities/{act.id}/snooze/',
            {'snoozed_until': str(date.today() + timedelta(days=1))},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        act.refresh_from_db()
        # due_date d'origine INTACTE.
        self.assertEqual(act.due_date, original_due)
        self.assertIsNotNone(act.snoozed_until)
        # Exclue de `mine` tant que le snooze n'est pas échu.
        mine = self.api.get('/api/django/records/activities/mine/')
        ids = [a['id'] for bucket in mine.data.values() for a in bucket]
        self.assertNotIn(act.id, ids)

    def test_snooze_expired_reappears_with_original_due_date(self):
        original_due = date.today() - timedelta(days=5)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=original_due, assigned_to=self.user,
            snoozed_until=date.today() - timedelta(days=1))
        mine = self.api.get('/api/django/records/activities/mine/')
        ids = [a['id'] for bucket in mine.data.values() for a in bucket]
        self.assertIn(act.id, ids)
        act.refresh_from_db()
        self.assertEqual(act.due_date, original_due)

    def test_reassignment_notifies_new_owner_with_link(self):
        # VX85(c) — changer `assigned_to` notifie le NOUVEAU propriétaire
        # avec un lien profond ; l'ancien ne reçoit rien.
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType
        colleague = User.objects.create_user(
            username='act_colleague', password='x', role_legacy='commercial',
            company=self.company)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=date.today(), assigned_to=self.user)
        resp = self.api.patch(
            f'/api/django/records/activities/{act.id}/',
            {'assigned_to': colleague.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        notifs = Notification.objects.filter(
            recipient=colleague, event_type=EventType.LEAD_ASSIGNED)
        self.assertEqual(notifs.count(), 1)
        self.assertEqual(notifs.first().link, f'/crm/leads?lead={self.lead.id}')
        self.assertFalse(
            Notification.objects.filter(
                recipient=self.user, event_type=EventType.LEAD_ASSIGNED
            ).exists())

    def test_reassignment_to_same_user_does_not_notify(self):
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=self.type_appel,
            due_date=date.today(), assigned_to=self.user)
        resp = self.api.patch(
            f'/api/django/records/activities/{act.id}/',
            {'summary': 'Sans changement d\'assigné'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(
            Notification.objects.filter(
                recipient=self.user, event_type=EventType.LEAD_ASSIGNED).exists())


class TestAttachments(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Att Co', slug='att-co')
        cls.user = User.objects.create_user(
            username='att_resp', password='x', role_legacy='responsable',
            company=cls.company)
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ALL_PERMISSIONS
        admin_role = Role.objects.create(
            company=cls.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        cls.admin = User.objects.create_user(
            username='att_admin', password='x', role=admin_role,
            role_legacy='admin', company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Doc Lead')

    def setUp(self):
        self.api = auth(self.user)

    def test_upload_roundtrip_and_delete(self):
        from io import BytesIO
        png = (b'\x89PNG\r\n\x1a\n' + b'\x00' * 64)

        def fake_store(file, **kwargs):  # accepte company= (SCA42)
            return ({'file_key': 'attachments/test.png',
                     'filename': 'test.png', 'size': len(png),
                     'mime': 'image/png'}, None)

        with mock.patch('apps.records.views.store_attachment', side_effect=fake_store):
            up = BytesIO(png)
            up.name = 'test.png'
            resp = self.api.post('/api/django/records/attachments/', {
                'model': 'crm.lead', 'id': self.lead.id, 'file': up,
            }, format='multipart')
        self.assertEqual(resp.status_code, 201, resp.data)
        att_id = resp.data['id']
        # Listé pour le record.
        lst = self.api.get(
            f'/api/django/records/attachments/?model=crm.lead&id={self.lead.id}')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)
        # Compteur badge.
        cnt = self.api.get(
            f'/api/django/records/attachments-count/?model=crm.lead&id={self.lead.id}')
        self.assertEqual(cnt.data['count'], 1)
        # Un collègue ne peut PAS supprimer la pièce d'un autre (DT-29).
        with mock.patch('apps.records.views.delete_attachment'):
            collegue = User.objects.create_user(
                username='att_autre', password='x', role_legacy='responsable', company=self.company)
            d1 = auth(collegue).delete(f'/api/django/records/attachments/{att_id}/')
            self.assertEqual(d1.status_code, 403)
            d2 = auth(self.admin).delete(
                f'/api/django/records/attachments/{att_id}/')
            self.assertEqual(d2.status_code, 204)
        self.assertFalse(Attachment.objects.filter(id=att_id).exists())

    def test_cle_tenue_ailleurs_conservee(self):
        """ADOC193 (C-ADOC-VER4-010) — une clé encore tenue par un détenteur
        enregistré (version GED, créatif) n'est pas effacée ; tenue par
        personne d'autre, elle l'est comme avant."""
        from django.contrib.contenttypes.models import ContentType
        from apps.adsengine.models import CreativeAsset
        from apps.ged.models import Cabinet, Document, DocumentVersion, Folder
        from apps.records.storage import delete_attachment
        # Une fiche sans corbeille (DT-08 : lead et client gardent le fichier).
        from apps.stock.models import Produit
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', prix_vente=1)
        ct = ContentType.objects.get_for_model(Produit)

        def piece(cle):
            return Attachment.objects.create(
                company=self.company, content_type=ct, object_id=produit.id,
                uploaded_by=self.user, file_key=cle, filename='f.pdf',
                size=1, mime='application/pdf')

        partagee, seule = piece('attachments/ged.pdf'), piece('attachments/x.pdf')
        folder = Folder.objects.create(
            company=self.company, nom='R', cabinet=Cabinet.objects.create(
                company=self.company, nom='Cab'))
        DocumentVersion.objects.create(
            company=self.company, version=1, file_key=partagee.file_key,
            document=Document.objects.create(
                company=self.company, folder=folder, nom='D'))
        CreativeAsset.objects.create(
            company=self.company, asset_type='static',
            file_key='attachments/photo.jpg')
        client = mock.MagicMock()
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=client):
            # (1) DELETE de la pièce jointe importée en GED : binaire gardé.
            r = auth(self.admin).delete(
                f'/api/django/records/attachments/{partagee.id}/')
            self.assertEqual(r.status_code, 204)
            self.assertFalse(Attachment.objects.filter(
                pk=partagee.pk).exists())
            # Photo copiée en créatif : False, clé lisible.
            self.assertFalse(delete_attachment('attachments/photo.jpg'))
            client.delete_object.assert_not_called()
            # Clé tenue par personne d'autre : effacée comme avant.
            r = auth(self.admin).delete(
                f'/api/django/records/attachments/{seule.id}/')
            self.assertEqual(r.status_code, 204)
        self.assertEqual(
            [c.kwargs['Key'] for c in client.delete_object.call_args_list],
            ['attachments/x.pdf'])

    def test_set_phase_retags_attachment(self):
        """L5 — déplacer une pièce jointe entre phases (avant/pendant/après)
        sans supprimer/ré-uploader : le re-tag persiste, scopé société."""
        from apps.installations.models import Installation
        from apps.crm.models import Client
        from django.contrib.contenttypes.models import ContentType
        client = Client.objects.create(company=self.company, nom='Cli Phase')
        inst = Installation.objects.create(
            company=self.company, reference='CHT-PHASE', client=client)
        ct = ContentType.objects.get_for_model(Installation)
        att = Attachment.objects.create(
            company=self.company, content_type=ct, object_id=inst.id,
            uploaded_by=self.user, phase='avant',
            file_key='attachments/p.png', filename='p.png',
            size=1, mime='image/png')
        # Re-tag avant → apres.
        r = self.api.patch(
            f'/api/django/records/attachments/{att.id}/phase/',
            {'phase': 'apres'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        att.refresh_from_db()
        self.assertEqual(att.phase, 'apres')
        self.assertEqual(r.data['phase'], 'apres')
        # Phase invalide refusée.
        r2 = self.api.patch(
            f'/api/django/records/attachments/{att.id}/phase/',
            {'phase': 'n_importe_quoi'}, format='json')
        self.assertEqual(r2.status_code, 400, r2.data)

    def test_set_phase_cross_company_404(self):
        """Une autre société ne peut pas re-taguer une pièce jointe étrangère."""
        from apps.installations.models import Installation
        from apps.crm.models import Client
        from django.contrib.contenttypes.models import ContentType
        client = Client.objects.create(company=self.company, nom='Cli P2')
        inst = Installation.objects.create(
            company=self.company, reference='CHT-P2', client=client)
        ct = ContentType.objects.get_for_model(Installation)
        att = Attachment.objects.create(
            company=self.company, content_type=ct, object_id=inst.id,
            uploaded_by=self.user, phase='avant',
            file_key='attachments/p2.png', filename='p2.png',
            size=1, mime='image/png')
        other = Company.objects.create(nom='Autre P', slug='autre-phase')
        ouser = User.objects.create_user(
            username='att_other', password='x', role_legacy='responsable',
            company=other)
        r = auth(ouser).patch(
            f'/api/django/records/attachments/{att.id}/phase/',
            {'phase': 'apres'}, format='json')
        self.assertEqual(r.status_code, 404, getattr(r, 'data', r))

    def test_download_via_same_origin_endpoint(self):
        """B1 — l'URL servie est l'endpoint Django MÊME ORIGINE (pas une URL
        MinIO interne) et le téléchargement renvoie bien les octets + le type."""
        from io import BytesIO
        pdf = b'%PDF-1.4\n%%EOF\n'

        def fake_store(file, **kwargs):  # accepte company= (SCA42)
            return ({'file_key': 'attachments/rt.pdf', 'filename': 'rt.pdf',
                     'size': len(pdf), 'mime': 'application/pdf'}, None)

        with mock.patch('apps.records.views.store_attachment',
                        side_effect=fake_store):
            up = BytesIO(pdf)
            up.name = 'rt.pdf'
            resp = self.api.post('/api/django/records/attachments/', {
                'model': 'crm.lead', 'id': self.lead.id, 'file': up,
            }, format='multipart')
        self.assertEqual(resp.status_code, 201, resp.data)
        att_id = resp.data['id']
        # L'URL n'est PAS une URL MinIO : c'est le proxy Django même origine.
        self.assertEqual(
            resp.data['url'],
            f'/api/django/records/attachments/{att_id}/download/')
        # Le proxy renvoie les octets stockés avec le bon Content-Type.
        with mock.patch('apps.records.views.fetch_attachment',
                        return_value=(pdf, None)):
            dl = self.api.get(
                f'/api/django/records/attachments/{att_id}/download/')
        self.assertEqual(dl.status_code, 200)
        self.assertEqual(dl['Content-Type'], 'application/pdf')
        self.assertEqual(dl.content, pdf)

    def test_download_missing_object_returns_404(self):
        """Objet introuvable → 404 propre (jamais d'icône cassée silencieuse)."""
        att = Attachment.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, uploaded_by=self.user,
            file_key='attachments/none.pdf', filename='none.pdf',
            size=1, mime='application/pdf')
        with mock.patch('apps.records.views.fetch_attachment',
                        return_value=(None, 'Fichier introuvable.')):
            dl = self.api.get(
                f'/api/django/records/attachments/{att.id}/download/')
        self.assertEqual(dl.status_code, 404)

    def test_upload_real_storage_persists_and_downloads(self):
        """N104 — régression : exerce le VRAI chemin de stockage (storage.py),
        pas un store mocké. Seul le client MinIO (boto3) est simulé par un
        backend objet en mémoire, donc la validation par octets magiques, la
        génération de clé et ``upload_fileobj``/``get_object`` s'exécutent
        réellement. On vérifie 201, la persistance de la ligne Attachment, puis
        que le proxy de téléchargement renvoie les octets exacts stockés."""
        from io import BytesIO
        png = (b'\x89PNG\r\n\x1a\n' + b'\x00' * 200)

        # Backend objet en mémoire : upload_fileobj écrit, get_object relit.
        objects = {}

        def _upload_fileobj(fileobj, bucket, key, **kwargs):
            objects[key] = fileobj.read()

        def _get_object(Bucket=None, Key=None):
            return {'Body': BytesIO(objects[Key])}

        fake_client = mock.MagicMock()
        fake_client.upload_fileobj.side_effect = _upload_fileobj
        fake_client.get_object.side_effect = _get_object

        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=fake_client):
            up = BytesIO(png)
            up.name = 'preuve.png'
            resp = self.api.post('/api/django/records/attachments/', {
                'model': 'crm.lead', 'id': self.lead.id, 'file': up,
            }, format='multipart')
            self.assertEqual(resp.status_code, 201, resp.data)
            att_id = resp.data['id']

            # La ligne persiste, scopée société, avec les métadonnées réelles.
            att = Attachment.objects.get(id=att_id)
            self.assertEqual(att.company_id, self.company.id)
            self.assertEqual(att.mime, 'image/png')
            self.assertEqual(att.size, len(png))
            self.assertEqual(att.filename, 'preuve.png')
            self.assertTrue(att.file_key.startswith('attachments/'))
            self.assertTrue(att.file_key.endswith('.png'))
            # Le fichier a bien été téléversé dans le stockage objet.
            self.assertIn(att.file_key, objects)
            self.assertEqual(objects[att.file_key], png)

            # Le proxy de téléchargement (même origine) relit les octets exacts.
            self.assertEqual(
                resp.data['url'],
                f'/api/django/records/attachments/{att_id}/download/')
            dl = self.api.get(resp.data['url'])
            self.assertEqual(dl.status_code, 200)
            self.assertEqual(dl['Content-Type'], 'image/png')
            self.assertEqual(dl.content, png)

    def test_upload_rejects_unsupported_type_real_storage(self):
        """N104 — la validation par octets magiques (storage.py réel) refuse un
        binaire non supporté avec un 400 FR, sans rien téléverser."""
        from io import BytesIO
        bogus = b'PK\x03\x04 ceci est une archive zip, pas une image'

        fake_client = mock.MagicMock()
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=fake_client):
            up = BytesIO(bogus)
            up.name = 'archive.zip'
            resp = self.api.post('/api/django/records/attachments/', {
                'model': 'crm.lead', 'id': self.lead.id, 'file': up,
            }, format='multipart')
        self.assertEqual(resp.status_code, 400)
        self.assertFalse(fake_client.upload_fileobj.called)
        self.assertEqual(Attachment.objects.count(), 0)

    def test_upload_self_heals_absent_bucket(self):
        """N108 — un upload réussit même si le bucket erp-uploads n'existe pas
        encore : ensure_uploads_bucket le crée (head_bucket échoue →
        create_bucket) juste avant le téléversement, au lieu de renvoyer un 500
        NoSuchBucket comme en production."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.records.storage import store_attachment

        pdf = SimpleUploadedFile(
            'doc.pdf', b'%PDF-1.4 contenu de test', content_type='application/pdf')

        fake_client = mock.MagicMock()
        # Bucket absent : head_bucket lève, comme le ferait MinIO (NoSuchBucket).
        fake_client.head_bucket.side_effect = Exception('NoSuchBucket')

        # ensure_uploads_bucket appelle get_minio_client depuis SON module ; on
        # patche les deux références pour ne jamais toucher un vrai stockage.
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=fake_client), \
                mock.patch('apps.ventes.utils.minio_client.get_minio_client',
                           return_value=fake_client):
            result, err = store_attachment(pdf)

        self.assertIsNone(err)
        self.assertIsNotNone(result)
        self.assertEqual(result['mime'], 'application/pdf')
        # Le bucket manquant a été auto-créé avant le téléversement…
        fake_client.create_bucket.assert_called_once()
        # …puis le fichier a bien été téléversé.
        self.assertTrue(fake_client.upload_fileobj.called)

    def test_sca42_new_attachment_key_is_company_prefixed(self):
        """SCA42 — un upload via l'endpoint records (store_attachment RÉEL, seul
        MinIO est mocké) produit une clé préfixée société
        (``attachments/{company_id}/{uuid}.ext``). Isole le stockage par tenant."""
        from io import BytesIO
        png = b'\x89PNG\r\n\x1a\n' + b'\x00' * 64

        fake_client = mock.MagicMock()
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=fake_client), \
                mock.patch('apps.ventes.utils.minio_client.get_minio_client',
                           return_value=fake_client):
            up = BytesIO(png)
            up.name = 'cover.png'
            resp = self.api.post('/api/django/records/attachments/', {
                'model': 'crm.lead', 'id': self.lead.id, 'file': up,
            }, format='multipart')
        self.assertEqual(resp.status_code, 201, resp.data)
        att = Attachment.objects.get(id=resp.data['id'])
        self.assertTrue(
            att.file_key.startswith(f'attachments/{self.company.id}/'),
            f'clé non préfixée société : {att.file_key}')

    def test_sca42_store_attachment_without_company_is_flat(self):
        """SCA42 — appel historique SANS company : clé plate rétro-compatible
        (``attachments/{uuid}.ext``), aucune régression pour les appelants non
        encore migrés."""
        from io import BytesIO
        from apps.records.storage import store_attachment
        pdf = BytesIO(b'%PDF-1.4 test')
        pdf.name = 'x.pdf'
        pdf.size = 12
        fake_client = mock.MagicMock()
        with mock.patch('apps.records.storage.get_minio_client',
                        return_value=fake_client), \
                mock.patch('apps.ventes.utils.minio_client.get_minio_client',
                           return_value=fake_client):
            meta, err = store_attachment(pdf)
        self.assertIsNone(err)
        self.assertTrue(meta['file_key'].startswith('attachments/'))
        # Pas de segment société inséré (forme plate historique).
        self.assertNotIn(f'attachments/{self.company.id}/', meta['file_key'])


def _ct_lead():
    from django.contrib.contenttypes.models import ContentType
    return ContentType.objects.get_for_model(Lead)


class TestMaFile(TestCase):
    """VX83 — « Ma file » : la file de travail unique cross-module agrège les
    activités de l'utilisateur, les mentions non lues et les items commerciaux
    (relances/leads chauds/devis) en UNE liste classée + un total unique, et le
    quick-add « + À faire » crée bien une activité personnelle assignée à soi."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='File Co', slug='file-co')
        cls.other = Company.objects.create(nom='Autre Co', slug='autre-co')
        cls.type_appel = ActivityType.objects.create(
            company=cls.company, nom='Appel', ordre=10)
        cls.user = User.objects.create_user(
            username='file_resp', password='x', role_legacy='responsable',
            company=cls.company)

    def setUp(self):
        self.api = auth(self.user)

    def test_ma_file_aggregates_activities_relances_and_total(self):
        # Activité en retard assignée à l'utilisateur.
        lead = Lead.objects.create(company=self.company, nom='Retard')
        Activity.objects.create(
            company=self.company, content_type=_ct_lead(), object_id=lead.id,
            activity_type=self.type_appel, summary='À rappeler',
            due_date=date.today() - timedelta(days=2),
            assigned_to=self.user, created_by=self.user)
        # Lead avec relance en retard (family relance) — possédé par l'user.
        Lead.objects.create(
            company=self.company, nom='Relance', owner=self.user,
            # ALEA65 — « en retard » se compte en jours OUVRÉS : la veille
            # d'un dimanche/lundi n'est pas encore en retard. 10 jours = en
            # retard quel que soit le jour d'exécution.
            relance_date=date.today() - timedelta(days=10))
        # Lead chaud jamais contacté.
        Lead.objects.create(
            company=self.company, nom='Chaud', owner=self.user, score=80)

        resp = self.api.get('/api/django/records/activities/ma-file/')
        self.assertEqual(resp.status_code, 200, resp.data)
        kinds = {it['kind'] for it in resp.data['items']}
        self.assertIn('activite', kinds)
        self.assertIn('relance', kinds)
        self.assertIn('lead_chaud', kinds)
        self.assertEqual(resp.data['total'], len(resp.data['items']))
        # En-tête compté : 1 activité en retard.
        self.assertGreaterEqual(resp.data['resume']['en_retard'], 1)
        # Classement plus-urgent-d'abord : le 1er item est en retard.
        self.assertEqual(resp.data['items'][0]['urgency'], 'overdue')

    def test_ma_file_mentions_unread_only_and_company_scoped(self):
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType
        # Mention non lue de l'utilisateur → présente avec son lien.
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.CHAT_MENTION,
            title='Sami vous a mentionné', link='/messages?thread=9',
            read=False)
        # Mention DÉJÀ lue → exclue.
        Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.CHAT_MENTION, title='Vieux', read=True)

        resp = self.api.get('/api/django/records/activities/ma-file/')
        mentions = [it for it in resp.data['items'] if it['kind'] == 'mention']
        self.assertEqual(len(mentions), 1)
        self.assertEqual(mentions[0]['link'], '/messages?thread=9')

    def test_quick_add_todo_creates_personal_activity_for_self(self):
        resp = self.api.post('/api/django/records/activities/', {
            'summary': 'Ma tâche perso',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        act = Activity.objects.get(summary='Ma tâche perso')
        self.assertTrue(act.personnelle)
        self.assertEqual(act.assigned_to_id, self.user.id)
        self.assertEqual(act.company_id, self.company.id)
        # Elle apparaît dans Ma file (bucket activité, sans lien profond).
        resp2 = self.api.get('/api/django/records/activities/ma-file/')
        titres = [it['title'] for it in resp2.data['items']
                  if it['kind'] == 'activite']
        self.assertIn('Ma tâche perso', titres)

    def test_ma_file_activites_requetes_plates(self):
        """ERR-PERF-CRM-N1 — rejeu APRF42 : « Ma file » 42 vs ~270 requêtes
        selon la société. Chaque activité payait l'assigné, sa cible (GFK) et
        le téléphone de la cible (``crm.selectors``) : 2 à 3 requêtes PAR
        activité. Chargés en lot, 5 puis 25 activités (leads ET clients)
        coûtent le même nombre de requêtes (±1), items identiques au chemin
        unitaire d'avant. Test-du-test : retirer ``target_phone_map`` du
        contexte ⇒ +1 requête par activité, l'égalité tombe."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.crm.models import Client
        from apps.records.serializers import ActivitySerializer
        from apps.records.views import _ma_file_activity_link

        ct_client = ContentType.objects.get_for_model(Client)
        self.n = 0

        def activites(nombre):
            for _ in range(nombre):
                self.n += 1
                if self.n % 2:
                    cible = Lead.objects.create(
                        company=self.company, nom=f'Cible {self.n}',
                        telephone=f'06120000{self.n:02d}')
                    ct = _ct_lead()
                else:
                    cible = Client.objects.create(
                        company=self.company, nom=f'Client {self.n}',
                        telephone=f'06130000{self.n:02d}')
                    ct = ct_client
                Activity.objects.create(
                    company=self.company, content_type=ct, object_id=cible.id,
                    activity_type=self.type_appel, summary=f'Appel {self.n}',
                    due_date=date.today() - timedelta(days=1),
                    assigned_to=self.user, created_by=self.user)

        def mesure():
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get('/api/django/records/activities/ma-file/')
            self.assertEqual(resp.status_code, 200, resp.data)
            return len(ctx.captured_queries), [
                it for it in resp.data['items'] if it['kind'] == 'activite']

        activites(5)
        mesure()  # échauffement des caches de processus
        a_5, items_5 = mesure()
        self.assertEqual(len(items_5), 5)
        activites(20)
        a_25, items_25 = mesure()
        self.assertEqual(len(items_25), 25)
        self.assertLessEqual(abs(a_25 - a_5), 1, (a_5, a_25))
        # Items identiques au chemin unitaire (activité relue, sans carte).
        from apps.records.views import _telephones_cibles
        requete = SimpleNamespace(user=self.user)
        acts = list(Activity.objects.filter(
            pk__in=[it['activity_id'] for it in items_25]))
        carte = _telephones_cibles(acts, self.company)
        for it in items_25:
            act = Activity.objects.get(pk=it['activity_id'])
            data = ActivitySerializer(act, context={'request': requete}).data
            self.assertEqual(it['title'], data['summary'])
            self.assertEqual(it['link'], _ma_file_activity_link(data))
            self.assertIsNotNone(data['target_phone'])
            self.assertIsNotNone(data['target_label'])
            en_lot = ActivitySerializer(act, context={
                'request': requete, 'target_phone_map': carte}).data
            self.assertEqual(en_lot, data)


class TestResolveTargetErrors(TestCase):
    """ERR56 — un `model` valide + `id` inexistant ou de mauvais type doit
    produire une 400/200-vide propre (jamais un 500 non rattrapé)."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Res Co', slug='res-co')
        cls.type_appel = ActivityType.objects.create(
            company=cls.company, nom='Appel', ordre=10)
        cls.user = User.objects.create_user(
            username='res_resp', password='x', role_legacy='responsable',
            company=cls.company)

    def setUp(self):
        self.api = auth(self.user)

    def test_resolve_target_nonexistent_pk_raises_valueerror(self):
        from apps.records.serializers import resolve_target
        with self.assertRaises(ValueError):
            resolve_target('crm.lead', 999999, self.company)

    def test_resolve_target_bad_type_pk_raises_valueerror(self):
        from apps.records.serializers import resolve_target
        with self.assertRaises(ValueError):
            resolve_target('crm.lead', 'pas-un-entier', self.company)

    def test_create_activity_nonexistent_target_is_404_not_500(self):
        resp = self.api.post('/api/django/records/activities/', {
            'model': 'crm.lead', 'id': 999999,
            'activity_type': self.type_appel.id, 'summary': 'X',
        }, format='json')
        self.assertEqual(resp.status_code, 404, getattr(resp, 'data', resp))

    def test_create_activity_bad_type_id_is_400_not_500(self):
        resp = self.api.post('/api/django/records/activities/', {
            'model': 'crm.lead', 'id': 'pas-un-entier',
            'activity_type': self.type_appel.id, 'summary': 'X',
        }, format='json')
        self.assertEqual(resp.status_code, 400, getattr(resp, 'data', resp))

    def test_list_activities_nonexistent_target_is_clean_empty(self):
        resp = self.api.get(
            '/api/django/records/activities/?model=crm.lead&id=999999')
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        data = resp.data['results'] if 'results' in resp.data else resp.data
        self.assertEqual(len(data), 0)

    def test_attachments_count_bad_type_id_is_400(self):
        # ERR-ENF11-FUZZ-RECORDS (2e tour) : id est un entier au schema -> 400
        # nommant le parametre (c etait un 200 count: 0).
        resp = self.api.get(
            '/api/django/records/attachments-count/'
            '?model=crm.lead&id=pas-un-entier')
        self.assertEqual(resp.status_code, 400, getattr(resp, 'data', resp))


class TestVentesAttachmentTargets(TestCase):
    """ventes.devis et facturation.facture sont des cibles de pièce jointe
    valides : on peut RÉELLEMENT y joindre un fichier (persiste + listable)."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Vts Att', slug='vts-att')
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        role = Role.objects.create(
            company=cls.company, nom='Commercial',
            permissions=COMMERCIAL_PERMISSIONS, est_systeme=True)
        cls.user = User.objects.create_user(
            username='vts_com', password='x', role=role, company=cls.company)

    def setUp(self):
        self.api = auth(self.user)

    def _client(self):
        from apps.crm.models import Client
        return Client.objects.create(company=self.company, nom='Cli VA')

    def _upload(self, model, oid):
        from io import BytesIO
        pdf = b'%PDF-1.4\n%%EOF\n'

        def fake_store(file, **kwargs):  # accepte company= (SCA42)
            return ({'file_key': f'attachments/{model}.pdf',
                     'filename': 'piece.pdf', 'size': len(pdf),
                     'mime': 'application/pdf'}, None)

        with mock.patch('apps.records.views.store_attachment',
                        side_effect=fake_store):
            up = BytesIO(pdf)
            up.name = 'piece.pdf'
            return self.api.post('/api/django/records/attachments/', {
                'model': model, 'id': oid, 'file': up,
            }, format='multipart')

    def test_attach_to_devis(self):
        from apps.ventes.models import Devis
        devis = Devis.objects.create(
            company=self.company, reference='DEV-VA-1', client=self._client(), created_by=self.user)
        resp = self._upload('ventes.devis', devis.id)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            Attachment.objects.filter(object_id=str(devis.id)).count(), 1)
        lst = self.api.get(
            f'/api/django/records/attachments/?model=ventes.devis&id={devis.id}')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)

    def test_attach_to_facture(self):
        from apps.facturation.models import Facture
        facture = Facture.objects.create(
            company=self.company, reference='FAC-VA-1', client=self._client(), created_by=self.user)
        resp = self._upload('facturation.facture', facture.id)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            Attachment.objects.filter(object_id=str(facture.id)).count(), 1)


class TestComments(TestCase):
    """FG7 — Commentaires génériques + @mentions."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Cmt Co', slug='cmt-co')
        cls.resp = User.objects.create_user(
            username='cmt_resp', password='x', role_legacy='responsable',
            company=cls.company)
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ALL_PERMISSIONS
        admin_role = Role.objects.create(
            company=cls.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        cls.admin = User.objects.create_user(
            username='cmt_admin', password='x', role=admin_role,
            role_legacy='admin', company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Lead Cmt')

    def setUp(self):
        self.api = auth(self.resp)

    def test_create_and_list_comment(self):
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Premier commentaire.',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['body'], 'Premier commentaire.')
        self.assertEqual(res.data['author_username'], 'cmt_resp')
        # Liste filtrée par record.
        lst = self.api.get(
            f'/api/django/records/comments/?model=crm.lead&id={self.lead.id}')
        self.assertEqual(lst.status_code, 200)
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)

    def test_mention_notifies_user(self):
        """@mention dans un commentaire → notification in-app pour l'utilisateur mentionné."""
        from apps.notifications.models import Notification
        # L'admin s'appelle 'cmt_admin'. Le responsable le mentionne.
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Bonjour @cmt_admin, peux-tu vérifier ?',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        notifs = Notification.objects.filter(recipient=self.admin)
        self.assertGreater(notifs.count(), 0)
        notif = notifs.first()
        self.assertIn('cmt_resp', notif.title)

    def test_mention_notification_has_deep_link(self):
        # VX85(b) — avant ce fix, `_notify_mentions` notifiait SANS `link` :
        # la mention n'était cliquable nulle part. Elle doit désormais porter
        # le même lien que « Ma file » (crm.lead → /crm/leads?lead=<id>).
        from apps.notifications.models import Notification
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Regarde ça @cmt_admin',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        notif = Notification.objects.filter(recipient=self.admin).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.link, f'/crm/leads?lead={self.lead.id}')

    def test_mention_emits_chat_mention_event_type(self):
        """VX209(b) — une @mention émet `CHAT_MENTION` (pas `LEAD_ASSIGNED`) :
        couper la préférence d'assignation de lead ne doit plus couper
        silencieusement les mentions, et `notifications.selectors.
        mentions_non_lues` (VX83, « Ma file ») filtre justement sur
        `CHAT_MENTION`."""
        from apps.notifications.models import Notification
        from apps.notifications.types_evenements import EventType
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Regarde ça @cmt_admin',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        notif = Notification.objects.filter(recipient=self.admin).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.event_type, EventType.CHAT_MENTION)

    def test_mention_own_name_no_self_notification(self):
        """@auto-mention → pas de notification envoyée à soi-même."""
        from apps.notifications.models import Notification
        self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': '@cmt_resp je me rappelle à moi-même.',
        }, format='json')
        self.assertEqual(
            Notification.objects.filter(recipient=self.resp).count(), 0)

    def test_delete_by_admin(self):
        """L'admin peut supprimer n'importe quel commentaire."""
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'À supprimer.',
        }, format='json')
        cmt_id = res.data['id']
        # Le responsable (auteur) ne peut pas supprimer (admin only).
        d1 = self.api.delete(f'/api/django/records/comments/{cmt_id}/')
        self.assertEqual(d1.status_code, 403)
        # L'admin peut.
        d2 = auth(self.admin).delete(f'/api/django/records/comments/{cmt_id}/')
        self.assertEqual(d2.status_code, 204)
        self.assertFalse(Comment.objects.filter(id=cmt_id).exists())

    def test_cross_company_target_rejected(self):
        """Commenter un enregistrement étranger → 404 (ENF7)."""
        other = Company.objects.create(nom='Other Cmt', slug='other-cmt')
        other_lead = Lead.objects.create(company=other, nom='Prospect autre')
        res = self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': other_lead.id,
            'body': 'Commentaire interdit.',
        }, format='json')
        self.assertEqual(res.status_code, 404)

    def test_company_scoped_listing(self):
        """Un utilisateur ne voit que les commentaires de sa société."""
        from django.contrib.contenttypes.models import ContentType
        other = Company.objects.create(nom='Other Cmt2', slug='other-cmt2')
        other_lead = Lead.objects.create(company=other, nom='Lead Autre')
        ct = ContentType.objects.get_for_model(Lead)
        # Commentaire inséré directement pour l'autre société.
        Comment.objects.create(
            company=other, content_type=ct, object_id=other_lead.id,
            body='Commentaire autre société.', author=None)
        # Notre commentaire.
        self.api.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id, 'body': 'Mon commentaire.',
        }, format='json')
        lst = self.api.get('/api/django/records/comments/')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        # On ne voit que le nôtre.
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['body'], 'Mon commentaire.')


class TestTags(TestCase):
    """FG9 — Vocabulaire de tags partagés + TaggedItems."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='Tag Co', slug='tag-co')
        cls.resp = User.objects.create_user(
            username='tag_resp', password='x', role_legacy='responsable',
            company=cls.company)
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ALL_PERMISSIONS
        admin_role = Role.objects.create(
            company=cls.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        cls.admin = User.objects.create_user(
            username='tag_admin', password='x', role=admin_role,
            role_legacy='admin', company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Lead Tag')

    def setUp(self):
        self.api = auth(self.resp)

    def test_create_and_list_tags(self):
        res = auth(self.admin).post('/api/django/records/tags/', {
            'nom': 'Priorité haute', 'couleur': '#ef4444',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['nom'], 'Priorité haute')
        self.assertEqual(Tag.objects.filter(company=self.company).count(), 1)
        # La liste est visible par tout rôle.
        lst = self.api.get('/api/django/records/tags/')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)

    def test_tag_scoped_per_company(self):
        """Les tags d'une société ne sont pas visibles par une autre."""
        other = Company.objects.create(nom='Other Tag', slug='other-tag')
        Tag.objects.create(company=other, nom='Tag Autre')
        Tag.objects.create(company=self.company, nom='Tag Nôtre')
        lst = self.api.get('/api/django/records/tags/')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['nom'], 'Tag Nôtre')

    def test_apply_and_list_tagged_items(self):
        """Appliquer un tag à un enregistrement et le retrouver par filtrage."""
        tag = Tag.objects.create(company=self.company, nom='Important')
        res = self.api.post('/api/django/records/tagged-items/', {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': tag.id,
        }, format='json')
        self.assertIn(res.status_code, (200, 201))
        self.assertEqual(TaggedItem.objects.count(), 1)
        # Liste filtrée par record.
        lst = self.api.get(
            f'/api/django/records/tagged-items/?model=crm.lead&id={self.lead.id}')
        data = lst.data['results'] if 'results' in lst.data else lst.data
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['tag_nom'], 'Important')

    def test_apply_tag_is_idempotent(self):
        """Appliquer le même tag deux fois → une seule ligne TaggedItem."""
        tag = Tag.objects.create(company=self.company, nom='Idempotent')
        self.api.post('/api/django/records/tagged-items/', {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': tag.id,
        }, format='json')
        self.api.post('/api/django/records/tagged-items/', {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': tag.id,
        }, format='json')
        self.assertEqual(TaggedItem.objects.count(), 1)

    def test_remove_tagged_item(self):
        """Retirer un tag d'un enregistrement (DELETE TaggedItem)."""
        tag = Tag.objects.create(company=self.company, nom='À retirer')
        res = self.api.post('/api/django/records/tagged-items/', {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': tag.id,
        }, format='json')
        item_id = res.data['id']
        d = self.api.delete(f'/api/django/records/tagged-items/{item_id}/')
        self.assertEqual(d.status_code, 204)
        self.assertEqual(TaggedItem.objects.count(), 0)

    def test_foreign_tag_rejected(self):
        """Appliquer un tag d'une autre société → 404 (ENF7)."""
        other = Company.objects.create(nom='Other T2', slug='other-t2')
        foreign_tag = Tag.objects.create(company=other, nom='Tag Étranger')
        res = self.api.post('/api/django/records/tagged-items/', {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': foreign_tag.id,
        }, format='json')
        self.assertEqual(res.status_code, 404)

    def test_tag_search_filter(self):
        """Le filtre ?q= sur /records/tags/ filtre par nom (insensible à la casse)."""
        Tag.objects.create(company=self.company, nom='Solar VIP')
        Tag.objects.create(company=self.company, nom='Résidentiel')
        res = self.api.get('/api/django/records/tags/?q=solar')
        data = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['nom'], 'Solar VIP')

    def test_apply_tag_to_produit(self):
        """DC27 — le produit catalogue est désormais une cible taggable."""
        from apps.stock.models import Produit
        produit = Produit.objects.create(
            company=self.company, nom='Panneau 550W', prix_vente=1200)
        tag = Tag.objects.create(company=self.company, nom='Catalogue VIP')
        res = self.api.post('/api/django/records/tagged-items/', {
            'model': 'stock.produit', 'id': produit.id, 'tag': tag.id,
        }, format='json')
        self.assertIn(res.status_code, (200, 201), getattr(res, 'data', res))
        self.assertEqual(TaggedItem.objects.count(), 1)


class TestAttachmentsAll(TestCase):
    """FG10 — Centre de pièces jointes de la société (GET records/attachments/all/)."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='AttAll Co', slug='attall-co')
        cls.user = User.objects.create_user(
            username='attall_user', password='x', role_legacy='responsable',
            company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Lead AttAll')

    def setUp(self):
        self.api = auth(self.user)

    def _make_att(self, filename, mime='application/pdf', phase=''):
        from django.contrib.contenttypes.models import ContentType
        ct = ContentType.objects.get_for_model(Lead)
        return Attachment.objects.create(
            company=self.company, content_type=ct, object_id=self.lead.id,
            uploaded_by=self.user, file_key=f'attachments/{filename}',
            filename=filename, size=1, mime=mime, phase=phase)

    def test_all_returns_company_attachments(self):
        """L'endpoint retourne toutes les pièces jointes de la société."""
        self._make_att('doc1.pdf')
        self._make_att('doc2.pdf')
        res = self.api.get('/api/django/records/attachments/all/')
        self.assertEqual(res.status_code, 200, res.data)
        count = res.data.get('count', len(res.data))
        self.assertEqual(count, 2)

    def test_mime_filter(self):
        """Filtre ?mime= filtre exactement sur le type MIME."""
        self._make_att('img.png', mime='image/png')
        self._make_att('doc.pdf', mime='application/pdf')
        res = self.api.get('/api/django/records/attachments/all/?mime=image/png')
        data = res.data.get('results', res.data)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['filename'], 'img.png')

    def test_mime_like_filter(self):
        """Filtre ?mime_like=image filtre tous les types image/*."""
        self._make_att('img.png', mime='image/png')
        self._make_att('img2.jpg', mime='image/jpeg')
        self._make_att('doc.pdf', mime='application/pdf')
        res = self.api.get('/api/django/records/attachments/all/?mime_like=image')
        data = res.data.get('results', res.data)
        self.assertEqual(len(data), 2)

    def test_phase_filter(self):
        """Filtre ?phase= filtre sur la phase (avant/pendant/apres)."""
        self._make_att('avant.pdf', phase='avant')
        self._make_att('apres.pdf', phase='apres')
        self._make_att('sans_phase.pdf', phase='')
        res = self.api.get('/api/django/records/attachments/all/?phase=avant')
        data = res.data.get('results', res.data)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['filename'], 'avant.pdf')

    def test_model_filter(self):
        """Filtre ?model= filtre sur le content_type."""
        from apps.crm.models import Client
        from django.contrib.contenttypes.models import ContentType
        self._make_att('lead.pdf')
        # PJ sur un Client.
        cli = Client.objects.create(company=self.company, nom='Cli All')
        ct_cli = ContentType.objects.get_for_model(Client)
        Attachment.objects.create(
            company=self.company, content_type=ct_cli, object_id=cli.id,
            uploaded_by=self.user, file_key='attachments/cli.pdf',
            filename='cli.pdf', size=1, mime='application/pdf')
        res = self.api.get('/api/django/records/attachments/all/?model=crm.lead')
        data = res.data.get('results', res.data)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['filename'], 'lead.pdf')

    def test_cross_company_isolation(self):
        """Les pièces jointes d'une autre société ne sont jamais retournées."""
        from django.contrib.contenttypes.models import ContentType
        other = Company.objects.create(nom='Other All', slug='other-all')
        other_lead = Lead.objects.create(company=other, nom='Lead Other')
        ct = ContentType.objects.get_for_model(Lead)
        Attachment.objects.create(
            company=other, content_type=ct, object_id=other_lead.id,
            uploaded_by=None, file_key='attachments/other.pdf',
            filename='other.pdf', size=1, mime='application/pdf')
        self._make_att('mine.pdf')
        res = self.api.get('/api/django/records/attachments/all/')
        data = res.data.get('results', res.data)
        self.assertEqual(len(data), 1)
        self.assertEqual(data[0]['filename'], 'mine.pdf')

    def test_centre_exclut_les_pieces_des_leads_hors_portee(self):
        """APFS21 (C-APFS-023) — le centre applique le filtre de
        ``records/attachments/`` : C2 « soi » et Admin RH ne voient pas la
        pièce du lead de C1 ; C1 et Directeur la voient."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS)
        roles = dict(CANONICAL_SYSTEM_ROLES)
        comptes = {}
        for nom, perms in (('C1', COMMERCIAL_PERMISSIONS),
                           ('C2', COMMERCIAL_PERMISSIONS),
                           ('Admin RH', roles['Admin RH']),
                           ('Directeur', roles['Directeur'])):
            comptes[nom] = User.objects.create_user(
                username=f'apfs21-{nom}', password='x', company=self.company,
                role=Role.objects.create(company=self.company, nom=f'APFS21 {nom}',
                                         permissions=list(perms)))
        lead = Lead.objects.create(company=self.company, nom='Tazi023',
                                   owner=comptes['C1'])
        piece = Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Lead),
            object_id=lead.id, uploaded_by=comptes['C1'],
            file_key='attachments/cin.pdf', filename='CIN-Tazi023.pdf', size=1,
            mime='application/pdf')
        for nom, voit in (('C2', False), ('Admin RH', False), ('C1', True),
                          ('Directeur', True)):
            for params in ({}, {'model': 'crm.lead'}):
                res = auth(comptes[nom]).get(
                    '/api/django/records/attachments/all/', params)
                self.assertEqual(res.status_code, 200, (nom, res.data))
                ids = [r['id'] for r in res.data.get('results', res.data)]
                self.assertEqual(piece.id in ids, voit, (nom, params))


# ── XKB4 — à-faire personnel (sans cible métier) ────────────────────────────
# SOLMVP20 — la conversion en tâche projet (``vers-tache-projet``, déléguée à
# la gestion de projet, app PARQUÉE Groupe SOLMVP) a été retirée avec elle.
class TestActivitesPersonnelles(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='XKB4 Co', slug='xkb4-co')
        cls.type_todo = ActivityType.objects.create(
            company=cls.company, nom='À faire', ordre=5)
        cls.user = User.objects.create_user(
            username='xkb4_u', password='x', role_legacy='responsable',
            company=cls.company)
        cls.collegue = User.objects.create_user(
            username='xkb4_collegue', password='x', role_legacy='responsable',
            company=cls.company)

    def setUp(self):
        self.api = auth(self.user)

    def test_create_personal_todo_without_target(self):
        resp = self.api.post('/api/django/records/activities/', {
            'activity_type': self.type_todo.id,
            'summary': 'Racheter des câbles',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertTrue(resp.data['personnelle'])
        self.assertIsNone(resp.data['target_model'])
        act = Activity.objects.get(pk=resp.data['id'])
        self.assertTrue(act.personnelle)
        self.assertIsNone(act.content_type_id)
        self.assertIsNone(act.object_id)

    def test_personal_todo_invisible_to_colleague(self):
        Activity.objects.create(
            company=self.company, activity_type=self.type_todo,
            summary='Privé', personnelle=True,
            created_by=self.user, assigned_to=self.user)
        # Le créateur la voit.
        mine = self.api.get(
            '/api/django/records/activities/?personnelle=1')
        data = mine.data['results'] if 'results' in mine.data else mine.data
        self.assertEqual(len(data), 1)
        # Un collègue de la même société ne la voit jamais.
        other_api = auth(self.collegue)
        listed = other_api.get('/api/django/records/activities/')
        data2 = listed.data['results'] if 'results' in listed.data else listed.data
        self.assertEqual(len(data2), 0)

    def test_drapeaux_de_liste_stricts(self):
        # CI #956 (fuzz « accepted schema-violating ») : `personnelle`/`open`
        # sont déclarés enum ['1'] ; une autre valeur répond 400 nommé.
        for params in ({'personnelle': 'AAA'}, {'open': '0'},
                       {'personnelle': 'true'}):
            resp = self.api.get('/api/django/records/activities/', params)
            self.assertEqual(resp.status_code, 400, (params, resp.data))
            self.assertIn(next(iter(params)), resp.data)
        resp = self.api.get('/api/django/records/activities/',
                            {'personnelle': '1', 'open': '1'})
        self.assertEqual(resp.status_code, 200, resp.data)


# ── ZSAL1 — Enchaînement d'activités sur les types d'activité ───────────────
class TestEnchainementActivites(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ZSAL1 Co', slug='zsal1-co')
        cls.user = User.objects.create_user(
            username='zsal1_u', password='x', role_legacy='responsable',
            company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='ZSAL1 lead')

    def setUp(self):
        self.api = auth(self.user)

    def test_declencher_creates_exactly_one_followup(self):
        relance = ActivityType.objects.create(
            company=self.company, nom='Email de relance', ordre=2)
        appel = ActivityType.objects.create(
            company=self.company, nom='Appel', ordre=1,
            type_suivant=relance,
            mode_enchainement=ActivityType.ModeEnchainement.DECLENCHER,
            delai_jours=2)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=appel,
            due_date=date.today(), assigned_to=self.user)

        resp = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNotNone(resp.data['chained'])
        self.assertEqual(resp.data['chained']['activity_type'], relance.id)
        self.assertEqual(
            resp.data['chained']['due_date'],
            str(date.today() + timedelta(days=2)))

        # Une seule activité de suivi a été créée.
        suivis = Activity.objects.filter(
            content_type=_ct_lead(), object_id=self.lead.id,
            activity_type=relance)
        self.assertEqual(suivis.count(), 1)

        # Re-clôturer (idempotent no-op) n'en crée pas une 2ᵉ.
        resp2 = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {}, format='json')
        self.assertEqual(resp2.status_code, 200, resp2.data)
        self.assertIsNone(resp2.data['chained'])
        self.assertEqual(
            Activity.objects.filter(
                content_type=_ct_lead(), object_id=self.lead.id,
                activity_type=relance).count(),
            1)

    def test_suggerer_creates_nothing_but_proposes(self):
        relance = ActivityType.objects.create(
            company=self.company, nom='Email de relance', ordre=2)
        appel = ActivityType.objects.create(
            company=self.company, nom='Appel', ordre=1,
            type_suivant=relance,
            mode_enchainement=ActivityType.ModeEnchainement.SUGGERER,
            delai_jours=3)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=appel,
            due_date=date.today(), assigned_to=self.user)

        resp = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(resp.data['chained'])
        self.assertIsNotNone(resp.data['suggestion'])
        self.assertEqual(resp.data['suggestion']['activity_type'], relance.id)
        # Rien n'a été créé.
        self.assertEqual(
            Activity.objects.filter(
                content_type=_ct_lead(), object_id=self.lead.id,
                activity_type=relance).count(),
            0)

    def test_aucun_mode_unchanged_behaviour(self):
        appel = ActivityType.objects.create(
            company=self.company, nom='Appel simple', ordre=1)
        act = Activity.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, activity_type=appel,
            due_date=date.today(), assigned_to=self.user)
        resp = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(resp.data['chained'])
        self.assertIsNone(resp.data['suggestion'])


# ── XKB34 — S'abonner aux enregistrements (followers) ───────────────────────
class TestFollowers(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='XKB34 Co', slug='xkb34-co')
        cls.owner = User.objects.create_user(
            username='xkb34_owner', password='x', role_legacy='responsable',
            company=cls.company)
        cls.follower_user = User.objects.create_user(
            username='xkb34_follower', password='x', role_legacy='responsable',
            company=cls.company)
        cls.other = User.objects.create_user(
            username='xkb34_other', password='x', role_legacy='responsable',
            company=cls.company)
        cls.lead = Lead.objects.create(company=cls.company, nom='Follow Me')

    def setUp(self):
        self.api_follower = auth(self.follower_user)
        self.api_owner = auth(self.owner)

    def test_corps_activite_publie_le_texte_sans_nul(self):
        """4e drainage api-fuzz : ``summary``/``note`` d'une activité portent le
        motif « sans NUL » au schéma (le serveur les refuse déjà)."""
        from core.champs_stricts import ChaineStricte
        from apps.records.views import _ACTIVITE_CREATION
        for nom in ('summary', 'note'):
            self.assertIsInstance(_ACTIVITE_CREATION.fields[nom], ChaineStricte)
        resp = self.api_follower.post(
            '/api/django/records/activities/',
            {'activity_type': 1, 'summary': 'a\x00b',
             'model': 'crm.lead', 'id': self.lead.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)

    def test_sous_type_avec_nul_ou_demi_substitut_400_pas_500(self):
        """4e drainage api-fuzz : U+0000 dans ``sous_type`` cassait l'INSERT
        (500) ; refus nommé, rien d'écrit."""
        import json
        for sous_type in ('a\x00b', 'a\ud800b'):
            resp = self.api_follower.post(
                '/api/django/records/followers/',
                json.dumps({'model': 'crm.lead', 'id': self.lead.id,
                            'sous_type': sous_type}),
                content_type='application/json')
            self.assertEqual(resp.status_code, 400, (sous_type, resp.content))
            self.assertIn('sous_type', resp.json())
        from apps.records.models import Follower
        self.assertFalse(Follower.objects.filter(
            object_id=self.lead.id).exists())

    def test_follow_then_comment_notifies_follower(self):
        resp = self.api_follower.post('/api/django/records/followers/', {
            'model': 'crm.lead', 'id': self.lead.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        follower_id = resp.data['id']

        from apps.notifications.models import Notification
        note_resp = self.api_owner.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Un point important',
        }, format='json')
        self.assertEqual(note_resp.status_code, 201, note_resp.data)
        self.assertTrue(
            Notification.objects.filter(recipient=self.follower_user).exists())
        # Le commentateur ne se notifie jamais lui-même.
        self.assertFalse(
            Notification.objects.filter(recipient=self.owner).exists())
        # VX85(b) — la notification followers porte désormais un lien profond
        # (même mapping que les mentions / « Ma file »).
        follower_notif = Notification.objects.filter(
            recipient=self.follower_user).first()
        self.assertEqual(follower_notif.link, f'/crm/leads?lead={self.lead.id}')

        # Se désabonner arrête les notifications futures.
        del_resp = self.api_follower.delete(
            f'/api/django/records/followers/{follower_id}/')
        self.assertEqual(del_resp.status_code, 204)
        Notification.objects.all().delete()
        self.api_owner.post('/api/django/records/comments/', {
            'model': 'crm.lead', 'id': self.lead.id,
            'body': 'Un autre point',
        }, format='json')
        self.assertFalse(
            Notification.objects.filter(recipient=self.follower_user).exists())

    def test_follow_is_idempotent(self):
        self.api_follower.post('/api/django/records/followers/', {
            'model': 'crm.lead', 'id': self.lead.id,
        }, format='json')
        self.api_follower.post('/api/django/records/followers/', {
            'model': 'crm.lead', 'id': self.lead.id,
        }, format='json')
        self.assertEqual(
            Follower.objects.filter(
                user=self.follower_user, object_id=self.lead.id).count(), 1)

    def test_unfollow_only_own_subscription(self):
        follower_obj = Follower.objects.create(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, user=self.follower_user)
        resp = self.api_owner.delete(
            f'/api/django/records/followers/{follower_obj.id}/')
        self.assertEqual(resp.status_code, 403)
        self.assertTrue(Follower.objects.filter(pk=follower_obj.id).exists())

    def test_auto_follow_service_subscribes_user(self):
        """L'assignation (appelée par l'app métier propriétaire) auto-abonne."""
        from apps.records import services as records_services
        records_services.auto_follow(
            company=self.company, content_type=_ct_lead(),
            object_id=self.lead.id, user=self.other)
        self.assertTrue(records_services.is_following(
            content_type=_ct_lead(), object_id=self.lead.id, user=self.other))


# ENF7 — contrat OpenAPI exact de ``records`` : statuts et parseurs réels.
# * une cible incomplète (``model`` sans ``id``) ou introuvable est un 404, pas un
#   400 (le corps est conforme au schéma) ;
# * seul le dépôt de pièce jointe est multipart ; le reste n'accepte que le JSON
#   (décision D2) ;
# * le schéma énumère les cibles autorisées (``CibleModelField``).
class Enf7ContratTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ENF7 Records')
        self.user = User.objects.create_user(
            username='enf7_rec', password='pw', company=self.company,
            role_legacy='admin')
        self.type = ActivityType.objects.create(
            company=self.company, nom='Appel', icone='📞')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def test_cible_incomplete_est_404(self):
        resp = self.api.post('/api/django/records/activities/', {
            'model': 'crm.lead', 'activity_type': self.type.id,
        }, format='json')
        self.assertEqual(resp.status_code, 404, getattr(resp, 'data', resp))
        resp = self.api.post('/api/django/records/activities/', {
            'id': 5, 'activity_type': self.type.id,
        }, format='json')
        self.assertEqual(resp.status_code, 404, getattr(resp, 'data', resp))

    def test_type_de_cible_non_autorise_reste_400(self):
        resp = self.api.post('/api/django/records/comments/', {
            'model': 'auth.user', 'id': 1, 'body': 'x',
        }, format='json')
        self.assertEqual(resp.status_code, 400, getattr(resp, 'data', resp))

    def test_json_seul_hors_depot_de_fichier(self):
        resp = self.api.post(
            '/api/django/records/tags/', {'nom': 'T'}, format='multipart')
        self.assertEqual(resp.status_code, 415, getattr(resp, 'data', resp))
        resp = self.api.post(
            '/api/django/records/tags/', {'nom': 'T'}, format='json')
        self.assertEqual(resp.status_code, 201, getattr(resp, 'data', resp))

    def test_enum_des_cibles_dans_le_schema(self):
        cibles = cibles_autorisees()
        self.assertIn('crm.lead', cibles)
        schema = CibleModelFieldExtension(None).map_serializer_field(
            None, 'request')
        self.assertEqual(schema['enum'], cibles)

# ── ENF17 — FK des sérialiseurs records bornées société ─────────────────
# ``TaggedItemSerializer.tag`` : le PUT/PATCH générique du TaggedItemViewSet
# re-pointait une association vers le tag d'une AUTRE société ; désormais
# id d'ailleurs = id absent (400). ``AttachmentSerializer.uploaded_by`` :
# faux positif de la garde (sérialiseur entièrement en lecture).


ID_ABSENT = 99999999


class TaggedItemTagBorneTests(TestCase):
    def setUp(self):
        self.co_a = Company.objects.create(nom='enf17-rec-a', slug='enf17-rec-a')
        self.co_b = Company.objects.create(nom='enf17-rec-b', slug='enf17-rec-b')
        self.resp_a = User.objects.create_user(
            username='enf17-rec-resp-a', password='x',
            role_legacy='responsable', company=self.co_a)
        self.lead_a = Lead.objects.create(company=self.co_a, nom='Lead A')
        self.tag_a = Tag.objects.create(company=self.co_a, nom='Tag A')
        self.tag_a2 = Tag.objects.create(company=self.co_a, nom='Tag A2')
        self.tag_b = Tag.objects.create(company=self.co_b, nom='TAG-B-SECRET')
        self.item = TaggedItem.objects.create(
            tag=self.tag_a, content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead_a.id)
        self.ctx = {'request': SimpleNamespace(user=self.resp_a)}

    def test_serializer_tag_etranger_comme_absent(self):
        ser = TaggedItemSerializer(data={'tag': self.tag_b.pk}, partial=True,
                                   context=self.ctx)
        self.assertFalse(ser.is_valid())
        self.assertEqual(ser.errors['tag'][0].code, 'does_not_exist')
        absent = TaggedItemSerializer(data={'tag': ID_ABSENT}, partial=True,
                                      context=self.ctx)
        self.assertFalse(absent.is_valid())
        self.assertEqual(
            str(ser.errors['tag'][0]).replace(str(self.tag_b.pk), '<ID>'),
            str(absent.errors['tag'][0]).replace(str(ID_ABSENT), '<ID>'))
        champ = TaggedItemSerializer(context=self.ctx).fields['tag']
        self.assertEqual(champ.to_internal_value(self.tag_a2.pk), self.tag_a2)

    def test_patch_tag_etranger_400(self):
        api = auth(self.resp_a)
        url = f'/api/django/records/tagged-items/{self.item.pk}/'
        # ERR-ENF11-FUZZ-RECORDS : id bien formé mais inconnu de la société
        # (autre société = absent) -> 404, plus 400.
        r = api.patch(url, {'tag': self.tag_b.pk}, format='json')
        self.assertEqual(r.status_code, 409, r.data)  # ENF45 a : mise à jour = 409
        self.assertIn('tag', r.data)
        self.assertNotIn('TAG-B-SECRET', str(r.data))
        r0 = api.put(url, {'tag': 0}, format='json')
        self.assertEqual(r0.status_code, 409, r0.data)  # ENF45 a : mise à jour = 409
        self.item.refresh_from_db()
        self.assertEqual(self.item.tag_id, self.tag_a.pk)
        r_ok = api.patch(url, {'tag': self.tag_a2.pk}, format='json')
        self.assertEqual(r_ok.status_code, 200, r_ok.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.tag_id, self.tag_a2.pk)


class AttachmentUploadedByLectureSeuleTests(TestCase):
    def test_uploaded_by_en_lecture_seule(self):
        champs = AttachmentSerializer().fields
        self.assertTrue(champs['uploaded_by'].read_only)
        # Rien n'est inscriptible sur ce sérialiseur (pièce posée par l'upload).
        self.assertEqual(
            [nom for nom, champ in champs.items() if not champ.read_only], [])


# ── ERR-ENF11-FUZZ-RECORDS (2e tour) — entrées hors schéma = 400 ──────────
class Enf11Records2eTourTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ENF11 R2')
        self.user = User.objects.create_user(
            username='enf11_r2', password='pw', company=self.company,
            role_legacy='admin')
        self.type = ActivityType.objects.create(
            company=self.company, nom='Appel', icone='📞')
        self.lead = Lead.objects.create(company=self.company, nom='Lead R2')
        self.api = auth(self.user)
        self.act = Activity.objects.create(
            company=self.company, activity_type=self.type, summary='A',
            assigned_to=self.user, created_by=self.user,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead.id)

    def test_filtre_de_cible_hors_schema_400(self):
        for liste in ('activities', 'attachments', 'comments', 'followers',
                      'tagged-items', 'attachments-count'):
            base = f'/api/django/records/{liste}/'
            for requete in ('?model=zzz.zzz&id=1', '?model=crm.lead&id=abc',
                            '?model=CRM.Lead&id=1'):
                r = self.api.get(base + requete)
                self.assertEqual(r.status_code, 400, (liste, requete))
            ok = self.api.get(base + f'?model=crm.lead&id={self.lead.id}')
            self.assertEqual(ok.status_code, 200, (liste, ok.content))

    def test_resolved_booleen_strict(self):
        base = '/api/django/records/comments/'
        self.assertEqual(self.api.get(base + '?resolved=maybe').status_code, 400)
        for valeur in ('true', 'false'):
            self.assertEqual(
                self.api.get(base + f'?resolved={valeur}').status_code, 200)

    def test_id_de_cible_mal_type_400_mais_chaine_numerique_toleree(self):
        url = '/api/django/records/comments/'
        for id_ in (True, 1.5, [1], {'a': 1}, 'x1'):
            r = self.api.post(url, {
                'model': 'crm.lead', 'id': id_, 'body': 'n'}, format='json')
            self.assertEqual(r.status_code, 400, (id_, r.content))
        r = self.api.post(url, {
            'model': 'crm.lead', 'id': str(self.lead.id), 'body': 'n'},
            format='json')
        self.assertEqual(r.status_code, 201, r.content)
        r = self.api.post(url, {
            'model': ['crm.lead'], 'id': self.lead.id, 'body': 'n'},
            format='json')
        self.assertEqual(r.status_code, 400, r.content)

    def test_tag_mal_type_400(self):
        tag = Tag.objects.create(company=self.company, nom='T')
        url = '/api/django/records/tagged-items/'
        for tag_id in (1.5, 'abc', True, 2 ** 40):
            r = self.api.post(url, {
                'model': 'crm.lead', 'id': self.lead.id, 'tag': tag_id},
                format='json')
            self.assertEqual(r.status_code, 400, (tag_id, r.content))
        r = self.api.post(url, {
            'model': 'crm.lead', 'id': self.lead.id, 'tag': tag.id},
            format='json')
        self.assertEqual(r.status_code, 201, r.content)

    def test_done_suite_illisible_400_et_suite_valide_creee(self):
        url = f'/api/django/records/activities/{self.act.id}/done/'
        for suite in ('x', [1], {'activity_type': 'abc'},
                      {'activity_type': self.type.id, 'due_date': 'pas-une-date'}):
            r = self.api.post(url, {'next': suite}, format='json')
            self.assertEqual(r.status_code, 400, (suite, r.content))
        self.act.refresh_from_db()
        self.assertFalse(self.act.done)
        r = self.api.post(url, {'next': {
            'activity_type': self.type.id, 'summary': 'Suite',
            'due_date': '2030-01-01'}}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['next']['summary'], 'Suite')

    def test_snooze_date_hors_schema_400(self):
        url = f'/api/django/records/activities/{self.act.id}/snooze/'
        for valeur in ('', 0, False, 'demain', 5):
            r = self.api.post(url, {'snoozed_until': valeur}, format='json')
            self.assertEqual(r.status_code, 400, (valeur, r.content))
        r = self.api.post(url, {'snoozed_until': None}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    def test_snooze_approbation_id_mal_type_400(self):
        url = '/api/django/records/activities/snooze-approbation/'
        for id_ in ('5', 5.5, 0, -1, True, 2 ** 40):
            r = self.api.post(url, {
                'source': 'installations', 'id': id_}, format='json')
            self.assertEqual(r.status_code, 400, (id_, r.content))

    def test_set_phase_corps_non_objet_400(self):
        att = Attachment.objects.create(
            company=self.company, uploaded_by=self.user,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead.id, file_key='attachments/p.pdf',
            filename='p.pdf', size=1, mime='application/pdf')
        url = f'/api/django/records/attachments/{att.id}/phase/'
        for corps in ([], ['avant'], 'avant'):
            r = self.api.patch(url, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.content))
        r = self.api.patch(url, {'phase': 3}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        # ENF11 nocturne : ``null`` explicite contredit le schéma (chaîne).
        r = self.api.patch(url, {'phase': None}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('phase', r.json())
        r = self.api.patch(url, {'phase': ''}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    def test_attachments_count_model_vide_400(self):
        # ERR-ENF11-FUZZ-RECORDS : ``?model=`` (présent mais vide) viole
        # l'énumération du schéma -> 400 nommant le paramètre (c'était 200).
        for qs in ('?model=', '?model=crm.lead&id='):
            r = self.api.get(
                '/api/django/records/attachments-count/' + qs)
            self.assertEqual(r.status_code, 400, (qs, r.content))

    def test_attachments_all_model_sans_point_sans_500(self):
        # ERR-ENF11-FUZZ-RECORDS : ``model`` sans « . » -> ValueError au split
        # puis ``ContentType`` non lié dans le ``except`` (UnboundLocalError).
        r = self.api.get('/api/django/records/attachments/all/',
                         {'model': 'fournisseur'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['count'], 0)

    def test_attachments_all_since_borne_sans_500(self):
        base = '/api/django/records/attachments/all/'
        for since in ('2020-01-01', '0001-01-01T00:00:00+14:00',
                      '9999-12-31T23:59:59-14:00', 'pas-une-date'):
            r = self.api.get(base, {'since': since})
            self.assertEqual(r.status_code, 200, (since, r.content))

    def test_done_activite_sans_type_200(self):
        """ENF11 nocturne : « Fait » sur une activité sans type = 200 (pas 500)."""
        act = Activity.objects.create(
            company=self.company, activity_type=None, summary='Sans type',
            assigned_to=self.user, created_by=self.user,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead.id)
        r = self.api.post(
            f'/api/django/records/activities/{act.id}/done/', {},
            format='json')
        self.assertEqual(r.status_code, 200, r.content)
        act.refresh_from_db()
        self.assertTrue(act.done)
        self.assertIsNone(r.data['chained'])

    def test_nocturne_2410_nul_et_type_suivant_inconnu(self):
        # api-fuzz-full 24/10 : ``?q=`` à caractère nul (Postgres : 500) -> 400 ;
        # ``type_suivant`` bien formé mais inconnu -> 404 (plus 400).
        r = self.api.get('/api/django/records/tags/', {'q': 'a' + chr(0)})
        self.assertEqual(r.status_code, 400, r.content)
        r = self.api.patch(
            f'/api/django/records/activity-types/{self.type.id}/',
            {'type_suivant': 987654321}, format='json')
        self.assertEqual(r.status_code, 409, r.content)  # ENF45 a : mise à jour = 409
        r = self.api.post(
            f'/api/django/records/activities/{self.act.id}/snooze/',
            {'snoozed_until': '2999-01-01',
             'snooze_trigger_event': 'devis_signed:1' + chr(0)},
            format='json')
        self.assertEqual(r.status_code, 400, r.content)


# ── TCH16 — sélecteurs lus par l'app Tâches (records/selectors.py) ──────────
class TestSelecteursTaches(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co = Company.objects.create(nom='TCH16 Co', slug='tch16-co')
        cls.co2 = Company.objects.create(nom='TCH16 Autre', slug='tch16-autre')
        cls.type = ActivityType.objects.create(company=cls.co, nom='Appel')
        cls.a = User.objects.create_user(
            username='tch16_a', password='x', role_legacy='responsable',
            company=cls.co)
        cls.b = User.objects.create_user(
            username='tch16_b', password='x', role_legacy='responsable',
            company=cls.co)
        cls.c = User.objects.create_user(
            username='tch16_c', password='x', role_legacy='responsable',
            company=cls.co2)
        cls.lead = Lead.objects.create(company=cls.co, nom='Vivant')
        cls.lead_archive = Lead.objects.create(
            company=cls.co, nom='Archivé', is_archived=True)

    def _act(self, **champs):
        champs.setdefault('company', self.co)
        champs.setdefault('activity_type', self.type)
        champs.setdefault('assigned_to', self.b)
        champs.setdefault('created_by', self.b)
        return Activity.objects.create(**champs)

    def _cible(self, lead):
        return {'content_type': ContentType.objects.get_for_model(Lead),
                'object_id': lead.pk}

    def test_meme_lignes_que_mine_moins_les_a_faire_d_un_autre(self):
        from apps.records.selectors import activites_ouvertes_pour
        from apps.records.services import log_note
        j = date.today()
        attendues = {
            self._act(summary='jour', due_date=j).pk,
            self._act(summary='retard', due_date=j - timedelta(days=2)).pk,
            self._act(summary='sans type', activity_type=None, due_date=j).pk,
            self._act(summary='report échu', due_date=j - timedelta(days=1),
                      snoozed_until=j - timedelta(days=3)).pk,
            self._act(summary='lead vivant', due_date=j, **self._cible(self.lead)).pk,
            self._act(summary='perso à moi', personnelle=True, due_date=j).pk,
        }
        etranger = self._act(summary='perso de A', personnelle=True,
                             created_by=self.a, due_date=j)
        self._act(summary='demain', due_date=j + timedelta(days=1))
        self._act(summary='sans date', due_date=None)
        self._act(summary='reporté', due_date=j - timedelta(days=1),
                  snoozed_until=j + timedelta(days=3))
        self._act(summary='faite', due_date=j, done=True)
        self._act(summary='à A', due_date=j, assigned_to=self.a)
        self._act(summary='lead archivé', due_date=j,
                  **self._cible(self.lead_archive))
        self._act(company=self.co2, activity_type=None, summary='autre société',
                  due_date=j)
        note = log_note(self.lead, self.b, 'Note de chatter')
        self.assertIsNone(note.activity_type_id)
        rendues = set(activites_ouvertes_pour(self.b).values_list('pk', flat=True))
        self.assertEqual(rendues, attendues)
        # Oracle : `mine` (en retard + aujourd'hui) rend les mêmes lignes, plus
        # l'à-faire que A a créé et assigné à B (constat XKB4, spec-6a §10).
        mine = auth(self.b).get('/api/django/records/activities/mine/')
        self.assertEqual(mine.status_code, 200, mine.data)
        ids_mine = {x['id'] for k in ('en_retard', 'aujourdhui')
                    for x in mine.data[k]}
        self.assertEqual(ids_mine, attendues | {etranger.pk})
        self.assertNotIn(etranger.pk, rendues)
        self.assertNotIn(note.pk, rendues | ids_mine)

    def test_a_faire_de_a_assigne_a_b_jamais_rendu_a_b(self):
        from apps.records.selectors import (
            activites_ouvertes_pour, nb_a_faire_personnels)
        j = date.today()
        self._act(summary='perso de A', personnelle=True, created_by=self.a,
                  due_date=j)
        self.assertFalse(activites_ouvertes_pour(self.b).exists())
        self.assertFalse(activites_ouvertes_pour(
            self.b, jusquau=j + timedelta(days=30)).exists())
        self.assertEqual(nb_a_faire_personnels(self.b), 0)
        self.assertEqual(nb_a_faire_personnels(self.a), 0)  # assigné à B

    def test_jusquau_et_societe(self):
        from apps.records.selectors import activites_ouvertes_pour
        j = date.today()
        demain = self._act(summary='demain', due_date=j + timedelta(days=1))
        self.assertFalse(activites_ouvertes_pour(self.b).exists())
        self.assertEqual(list(activites_ouvertes_pour(
            self.b, jusquau=j + timedelta(days=1))), [demain])
        # B dans une autre société ne voit rien des lignes de la première.
        self.assertFalse(activites_ouvertes_pour(
            self.c, jusquau=j + timedelta(days=1)).exists())
        sans_societe = SimpleNamespace(pk=self.b.pk, company_id=None)
        self.assertFalse(activites_ouvertes_pour(sans_societe).exists())

    def test_nb_a_faire_personnels(self):
        from apps.records.selectors import nb_a_faire_personnels
        j = date.today()
        self._act(summary='p1', personnelle=True)
        self._act(summary='p2 reporté', personnelle=True,
                  snoozed_until=j + timedelta(days=5))
        self._act(summary='p3 faite', personnelle=True, done=True)
        self._act(summary='p4 pour A', personnelle=True, assigned_to=self.a)
        self._act(summary='pas perso', due_date=j)
        self._act(company=self.co2, summary='autre société', personnelle=True,
                  activity_type=None)
        self.assertEqual(nb_a_faire_personnels(self.b), 2)
        self.assertEqual(nb_a_faire_personnels(self.c), 0)

    def test_peut_cloturer_egale_post_done_par_role_systeme(self):
        from apps.records.selectors import peut_cloturer_activites
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        vus = set()
        for nom, permissions in CANONICAL_SYSTEM_ROLES:
            role = Role.objects.create(company=self.co, nom=nom, est_systeme=True,
                                       permissions=list(permissions))
            user = User.objects.create_user(
                username=f'tch16-{nom}', password='x', company=self.co, role=role)
            act = self._act(summary=nom, personnelle=True, activity_type=None,
                            assigned_to=user, created_by=user)
            api = APIClient()
            api.force_authenticate(user)
            r = api.post(f'/api/django/records/activities/{act.pk}/done/', {},
                         format='json')
            attendu = r.status_code != 403
            self.assertEqual(peut_cloturer_activites(user), attendu,
                             (nom, r.status_code))
            vus.add(attendu)
        self.assertEqual(vus, {True, False})  # la grille distingue bien

    # ── TCH17 — clôture / réouverture d'un à-faire personnel (services) ─────
    def test_cloture_idempotente_puis_reouverture(self):
        from apps.records.services import (
            cloturer_a_faire_personnel, rouvrir_a_faire_personnel)
        act = self._act(summary='perso', personnelle=True, activity_type=None)
        self.assertIs(cloturer_a_faire_personnel(act, self.b), act)
        act.refresh_from_db()
        self.assertTrue(act.done)
        self.assertEqual(act.done_by, self.b)
        premiere = act.done_at
        self.assertIsNotNone(premiere)
        cloturer_a_faire_personnel(act, self.b)  # idempotent : rien ne bouge
        act.refresh_from_db()
        self.assertEqual((act.done, act.done_at), (True, premiere))
        rouvrir_a_faire_personnel(act, self.b)
        act.refresh_from_db()
        self.assertEqual((act.done, act.done_at, act.done_by), (False, None, None))
        rouvrir_a_faire_personnel(act, self.b)  # idempotent aussi
        act.refresh_from_db()
        self.assertFalse(act.done)

    def test_cloture_refusee_hors_createur(self):
        from apps.records.services import (
            cloturer_a_faire_personnel, rouvrir_a_faire_personnel)
        perso_de_a = self._act(summary='de A pour B', personnelle=True,
                               created_by=self.a)
        perso_pour_a = self._act(summary='de B pour A', personnelle=True,
                                 assigned_to=self.a)
        pas_perso = self._act(summary='ERP', due_date=date.today())
        autre = self._act(company=self.co2, activity_type=None, summary='co2',
                          personnelle=True, created_by=self.c, assigned_to=self.c)
        fait = self._act(summary='faite par A', personnelle=True,
                         created_by=self.a, assigned_to=self.a, done=True)
        refus = [(perso_de_a, self.b), (perso_de_a, self.a), (perso_pour_a, self.b),
                 (pas_perso, self.b), (autre, self.b), (autre, self.a)]
        for act, user in refus:
            with self.assertRaises(Activity.DoesNotExist, msg=(act.summary, user)):
                cloturer_a_faire_personnel(act, user)
            act.refresh_from_db()
            self.assertFalse(act.done, act.summary)
        with self.assertRaises(Activity.DoesNotExist):
            rouvrir_a_faire_personnel(fait, self.b)
        fait.refresh_from_db()
        self.assertTrue(fait.done)

    # ── TCH73 — à-faire personnels créés par l'utilisateur, tous états ──────
    def test_a_faire_personnels_de_tous_etats_du_seul_createur(self):
        from apps.records.selectors import a_faire_personnels_de
        ouvert = self._act(summary='ouvert', personnelle=True)
        fait = self._act(summary='fait', personnelle=True, done=True)
        pour_a = self._act(summary='pour A', personnelle=True, assigned_to=self.a)
        self._act(summary='de A', personnelle=True, created_by=self.a)
        self._act(summary='pas perso', due_date=date.today())
        self._act(company=self.co2, activity_type=None, summary='co2',
                  personnelle=True, created_by=self.c, assigned_to=self.c)
        self.assertEqual(set(a_faire_personnels_de(self.b).values_list('pk', flat=True)),
                         {ouvert.pk, fait.pk, pour_a.pk})
        self.assertEqual(list(a_faire_personnels_de(self.b, ids=[fait.pk, 999999])), [fait])
        self.assertEqual(list(a_faire_personnels_de(self.c).values_list('summary', flat=True)), ['co2'])
        self.assertFalse(a_faire_personnels_de(SimpleNamespace(pk=self.b.pk, company_id=None)).exists())

    # ── Raccord F2 — lier toute activité ouverte ; activités closes par lui ──
    def test_activite_ouverte_de_sans_date_reportee_comprises(self):
        from apps.records.selectors import activite_ouverte_de
        sans_date = self._act(summary='sans date')
        reportee = self._act(summary='reportée', due_date=date.today(),
                             snoozed_until=date.today() + timedelta(days=5))
        refus = (self._act(summary='faite', done=True), self._act(summary='pour A', assigned_to=self.a),
                 self._act(summary='de A', personnelle=True, created_by=self.a),
                 self._act(summary='archivé', **self._cible(self.lead_archive)))
        for activite in (sans_date, reportee):
            self.assertEqual(activite_ouverte_de(self.b, activite.pk), activite)
        for activite in refus:
            self.assertIsNone(activite_ouverte_de(self.b, activite.pk), activite.summary)

    def test_activites_closes_par_lui_dans_la_fenetre(self):
        from django.utils import timezone

        from apps.records.selectors import activites_closes_par
        maintenant = timezone.now()
        par_b = self._act(summary='close par b', done=True, done_by=self.b, done_at=maintenant)
        self._act(summary='close par a', done=True, done_by=self.a, done_at=maintenant)
        self._act(summary='hier', done=True, done_by=self.b, done_at=maintenant - timedelta(days=1))
        self._act(summary='ouverte')
        fenetre = (maintenant - timedelta(hours=1), maintenant + timedelta(hours=1))
        self.assertEqual(list(activites_closes_par(self.b, *fenetre)), [par_b])
        self.assertFalse(activites_closes_par(self.c, *fenetre).exists())

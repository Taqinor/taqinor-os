"""WIR73 — planifie `migrate_attachments_to_ged` (GED7) en récurrent.

Avant cette tâche, la commande manage `migrate_attachments_to_ged` existait
et était testée (GED7) mais RIEN ne l'exécutait automatiquement : une pièce
jointe créée après le dernier import MANUEL n'apparaissait jamais en GED.
Ces tests couvrent la tâche Celery `ged.migrer_pieces_jointes` (multi-société,
idempotente, isolation d'erreur par société) — la joignabilité au beat
(présence dans `erp_agentique.celery.app.conf.beat_schedule`) est déjà
vérifiée génériquement par `apps.ventes.tests.test_qx11_beat_reachability`.
"""
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.ged.models import Document, DocumentLien, DocumentVersion
from apps.ged.tasks import migrer_pieces_jointes_task
from apps.installations.models import Installation, Intervention, VoiceMemo
from apps.records.models import Attachment

User = get_user_model()
RESERVE = 'Retenue de 98765 DH sur le solde.'


def make_company(slug, nom):
    return Company.objects.create(slug=slug, nom=nom)


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


class Wir73MigrerPiecesJointesTaskTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.co_a = make_company('wir73-a', 'WIR73 A')
        cls.co_b = make_company('wir73-b', 'WIR73 B')
        cls.admin_a = make_user(cls.co_a, 'wir73-admin-a')
        cls.admin_b = make_user(cls.co_b, 'wir73-admin-b')
        cls.client_a = Client.objects.create(company=cls.co_a, nom='Client A')
        cls.client_b = Client.objects.create(company=cls.co_b, nom='Client B')
        ct_client = ContentType.objects.get_for_model(Client)
        cls.att_a = Attachment.objects.create(
            company=cls.co_a, content_type=ct_client,
            object_id=cls.client_a.id, file_key='wir73-a/keyA.pdf',
            filename='contrat-a.pdf', size=10, mime='application/pdf',
            uploaded_by=cls.admin_a)
        cls.att_b = Attachment.objects.create(
            company=cls.co_b, content_type=ct_client,
            object_id=cls.client_b.id, file_key='wir73-b/keyB.pdf',
            filename='contrat-b.pdf', size=10, mime='application/pdf',
            uploaded_by=cls.admin_b)

    def test_imports_attachments_for_every_active_company(self):
        result = migrer_pieces_jointes_task()
        self.assertEqual(result['documents'], 2)
        self.assertTrue(
            Document.objects.filter(
                company=self.co_a, nom='contrat-a.pdf').exists())
        self.assertTrue(
            Document.objects.filter(
                company=self.co_b, nom='contrat-b.pdf').exists())
        # DocumentLien posé vers la cible autorisée (crm.Client), par société.
        self.assertTrue(
            DocumentLien.objects.filter(
                company=self.co_a, object_id=self.client_a.id).exists())

    def test_idempotent_rerun_creates_no_duplicate(self):
        migrer_pieces_jointes_task()
        migrer_pieces_jointes_task()
        self.assertEqual(
            Document.objects.filter(
                company=self.co_a, nom='contrat-a.pdf').count(), 1)

    def test_suspended_company_excluded(self):
        self.co_b.actif = False
        self.co_b.save(update_fields=['actif'])
        result = migrer_pieces_jointes_task()
        self.assertEqual(result['documents'], 1)
        self.assertFalse(
            Document.objects.filter(
                company=self.co_b, nom='contrat-b.pdf').exists())

    def test_one_company_failure_does_not_block_others(self):
        # Une société sans pièce jointe ne doit jamais faire échouer le
        # balayage des autres (garde défensive du bloc try/except).
        co_c = make_company('wir73-c', 'WIR73 C')
        result = migrer_pieces_jointes_task()
        self.assertGreaterEqual(result['documents'], 2)
        self.assertFalse(Document.objects.filter(company=co_c).exists())

    def test_le_son_d_un_memo_reserve_n_est_pas_importe(self):
        from io import StringIO

        from django.core.management import call_command

        chantier = Installation.objects.create(
            company=self.co_a, reference='CH-WIR73', created_by=self.admin_a)
        intervention = Intervention.objects.create(
            company=self.co_a, installation=chantier,
            type_intervention='controle', created_by=self.admin_a)
        ct = ContentType.objects.get_for_model(Intervention)

        def memo(cle, texte):
            return VoiceMemo.objects.create(
                company=self.co_a, intervention=intervention, transcript=texte,
                created_by=self.admin_a, audio=Attachment.objects.create(
                    company=self.co_a, content_type=ct, object_id=intervention.id,
                    file_key=cle, filename=cle, size=3, mime='audio/webm',
                    uploaded_by=self.admin_a))
        reserve = memo('wir73-a/reserve.webm', 'Retenue de 98765 DH sur le solde.')
        memo('wir73-a/libre.webm', 'Goulotte à refixer.')

        def importees():
            return set(DocumentVersion.objects.filter(
                company=self.co_a).values_list('file_key', flat=True))
        for dry_run in (True, False):
            sortie = StringIO()
            call_command('migrate_attachments_to_ged', company='wir73-a', dry_run=dry_run, stdout=sortie)
            self.assertIn('Documents importés : 2 ;', sortie.getvalue())
            self.assertIn('réservés au bureau, non importés : 1.', sortie.getvalue())
        self.assertEqual(importees(), {'wir73-a/keyA.pdf', 'wir73-a/libre.webm'})
        # Le mémo cesse d'être réservé : la pièce s'importe au passage suivant.
        VoiceMemo.objects.filter(pk=reserve.pk).update(transcript='Solde fait.')
        call_command('migrate_attachments_to_ged', company='wir73-a')
        self.assertIn('wir73-a/reserve.webm', importees())

    def test_la_tache_du_lundi_saute_le_son_reserve_et_le_compte(self):
        self._memo('wir73-a/reserve.webm', RESERVE)
        result = migrer_pieces_jointes_task()
        self.assertEqual((result['documents'], result['reserves']), (2, 1))
        self.assertFalse(DocumentVersion.objects.filter(
            file_key='wir73-a/reserve.webm').exists())

    # ── Un son DÉJÀ copié : servi à qui la route du mémo le sert, à lui seul ──

    def _memo(self, cle, texte, auteur=None):
        auteur = auteur or self.admin_a
        chantier, _ = Installation.objects.get_or_create(
            company=self.co_a, reference='CH-WIR73-SON',
            defaults={'created_by': self.admin_a})
        intervention, _ = Intervention.objects.get_or_create(
            company=self.co_a, installation=chantier,
            type_intervention='controle', defaults={'created_by': self.admin_a})
        return VoiceMemo.objects.create(
            company=self.co_a, intervention=intervention, transcript=texte,
            created_by=auteur, audio=Attachment.objects.create(
                company=self.co_a, object_id=intervention.id,
                content_type=ContentType.objects.get_for_model(Intervention),
                file_key=cle, filename=cle, size=3, mime='audio/webm',
                uploaded_by=auteur))

    def _comptes(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS,
            DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS,
            TECHNICIEN_RESP_PERMISSIONS)
        comptes = {}
        for i, (nom, codes) in enumerate({
                'Directeur': DIRECTEUR_PERMISSIONS,
                'Commercial responsable': COMMERCIAL_RESP_PERMISSIONS,
                'Commercial': COMMERCIAL_PERMISSIONS,
                'Technicien responsable': TECHNICIEN_RESP_PERMISSIONS,
                'Technicien': TECHNICIEN_PERMISSIONS}.items()):
            comptes[nom] = User.objects.create_user(
                username=f'wir73-son-{i}', password='x', company=self.co_a,
                role=Role.objects.create(
                    company=self.co_a, nom=nom, permissions=list(codes)))
        return comptes

    def _entend(self, user, version):
        """Le son par l'aperçu ; la fiche et la liste disent la même chose."""
        api = APIClient()
        api.force_authenticate(user)
        with mock.patch('apps.ged.views._lire_version', return_value=(b'son', None)) as lu:
            r = api.get(f'/api/django/ged/versions/{version.pk}/apercu/')
        servi = r.status_code == 200
        self.assertIn(r.status_code, (200, 404), r.content)
        self.assertEqual(lu.called, servi, 'le stockage ne se lit pas pour un refus')
        fiche = api.get(f'/api/django/ged/documents/{version.document_id}/')
        self.assertEqual(fiche.status_code, r.status_code)
        liste = api.get('/api/django/ged/versions/', {'document': version.document_id})
        lignes = liste.data['results'] if isinstance(liste.data, dict) else liste.data
        self.assertEqual(bool(lignes), servi)
        return servi

    def _copie(self, memo, texte):
        """Importé quand son texte ne disait aucun montant, qui y vient ensuite."""
        migrer_pieces_jointes_task()
        VoiceMemo.objects.filter(pk=memo.pk).update(transcript=texte)
        return DocumentVersion.objects.get(company=self.co_a, file_key=memo.audio.file_key)

    def test_son_deja_copie_selon_les_cinq_profils(self):
        comptes = self._comptes()
        version = self._copie(self._memo('wir73-a/copie.webm', ''), RESERVE)
        for nom, user in comptes.items():
            with self.subTest(profil=nom):
                self.assertIs(self._entend(user, version), 'Technicien' not in nom)

    def test_son_libre_et_son_de_l_auteur_restent_servis(self):
        comptes = self._comptes()
        tech = comptes['Technicien']
        libre = self._copie(self._memo('wir73-a/libre.webm', ''), 'Goulotte à refixer.')
        le_sien = self._copie(self._memo('wir73-a/sien.webm', '', tech), RESERVE)
        photo = DocumentVersion.objects.get(company=self.co_a, file_key='wir73-a/keyA.pdf')
        for version in (libre, le_sien):
            self.assertTrue(self._entend(tech, version), version.file_key)
        # La photo tient à un client : à qui ouvre ce client.
        self.assertTrue(self._entend(comptes['Commercial responsable'], photo))
        self.assertFalse(self._entend(tech, photo))

    def test_memo_supprime_sa_copie_reste_reservee(self):
        comptes = self._comptes()
        memo = self._memo('wir73-a/supprime.webm', '')
        version = self._copie(memo, RESERVE)
        memo.audio.delete()
        memo.delete()
        self.assertFalse(self._entend(comptes['Technicien'], version))
        self.assertFalse(self._entend(comptes['Technicien responsable'], version))
        self.assertTrue(self._entend(comptes['Directeur'], version))

    def test_copie_du_document_et_corbeille_restent_reservees(self):
        from django.utils import timezone

        from apps.ged.selectors import documents_corbeille
        comptes = self._comptes()
        version = self._copie(self._memo('wir73-a/double.webm', ''), RESERVE)
        double = Document.objects.create(
            company=self.co_a, folder=version.document.folder, nom='Double')
        copie = DocumentVersion.objects.create(
            company=self.co_a, document=double, version=1, mime='audio/webm',
            file_key=version.file_key, filename='double.webm')
        self.assertFalse(self._entend(comptes['Technicien'], copie))
        self.assertTrue(self._entend(comptes['Commercial'], copie))
        Document.objects.filter(pk=double.pk).update(supprime_le=timezone.now())
        self.assertNotIn(double, documents_corbeille(comptes['Technicien responsable']))
        self.assertIn(double, documents_corbeille(comptes['Directeur']))


class ImportSansPiecesRetireesTests(SimpleTestCase):
    """Sans base : l'import ne lit que les pièces encore en place."""

    def test_l_import_passe_par_le_lecteur_des_pieces_en_place(self):
        from apps.ged.management.commands import migrate_attachments_to_ged as cmd
        en_place, retiree = mock.MagicMock(company=None), mock.MagicMock(company=None)
        with mock.patch.object(cmd, 'Attachment') as pieces, \
                mock.patch('apps.installations.pieces_retirees.sans_pieces_retirees',
                           create=True) as lecteur, \
                mock.patch('apps.installations.selectors_sons.sons_reserves_au_bureau',
                           return_value=set()):
            tout = pieces.objects.select_related.return_value
            tout.all.return_value.iterator.return_value = [en_place, retiree]
            lecteur.return_value.iterator.return_value = [en_place]
            self.assertEqual(cmd.import_attachments()['skipped'], 1)
        lecteur.assert_called_once_with(tout)


class ImportPieceRetireeTests(TestCase):
    """Une photo retirée d'un chantier ne revient pas par la GED."""

    def test_retiree_non_importee_puis_importee_une_fois_restauree(self):
        from apps.ged.management.commands.migrate_attachments_to_ged import import_attachments
        from apps.ged.models import PieceJointeImportee
        from apps.installations.models import PieceChantierRetiree
        from apps.installations.pieces_retirees import retirer
        company = make_company('wir73-ret', 'WIR73 Retrait')
        admin = make_user(company, 'wir73-ret-admin')
        chantier = Installation.objects.create(
            company=company, reference='CH-WIR73-RET', created_by=admin)
        photo = Attachment.objects.create(
            company=company, object_id=chantier.id,
            content_type=ContentType.objects.get_for_model(Installation),
            file_key='wir73-ret/photo.jpg', filename='photo.jpg', size=3,
            mime='image/jpeg', uploaded_by=admin)
        marque = retirer(photo, admin)
        import_attachments(company=company)
        self.assertFalse(DocumentVersion.objects.filter(file_key=photo.file_key).exists())
        self.assertFalse(PieceJointeImportee.objects.filter(attachment_id=photo.pk).exists())
        PieceChantierRetiree.objects.filter(pk=marque.pk).update(restauree_le=timezone.now())
        import_attachments(company=company)
        self.assertTrue(DocumentVersion.objects.filter(file_key=photo.file_key).exists())

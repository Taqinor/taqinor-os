"""GED25 — Purge automatique de la corbeille échue (DRY-RUN d'abord).

Couvre :
  * DRY-RUN par défaut : aucun document effacé, seulement compté ;
  * `apply=True` efface réellement les documents en corbeille échue ;
  * le délai de grâce : un document en corbeille trop récent n'est pas éligible ;
  * un document VIVANT (hors corbeille) n'est jamais purgé ;
  * gardes légales : un document archivé (GED23) ou sous legal hold (GED24)
    en corbeille échue est EXCLU (protégé), jamais effacé ni 500 ;
  * isolation par société (la purge de A ne touche pas B) ;
  * la tâche Celery `ged.purge_corbeille_echue` reste dry-run sans opt-in.
"""
import datetime

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from authentication.models import Company
from apps.ged import services
from apps.ged.models import Cabinet, Document, Folder

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


class PurgeBase(TestCase):
    def setUp(self):
        self.co_a = make_company('ged25-a', 'Ged25 A')
        self.co_b = make_company('ged25-b', 'Ged25 B')
        self.admin_a = make_user(self.co_a, 'ged25-admin-a', 'admin')
        self.admin_b = make_user(self.co_b, 'ged25-admin-b', 'admin')
        self.cab_a = Cabinet.objects.create(company=self.co_a, nom='Admin')
        self.cab_b = Cabinet.objects.create(company=self.co_b, nom='Admin')
        self.folder_a = Folder.objects.create(
            company=self.co_a, cabinet=self.cab_a, nom='Dossier A')
        self.folder_b = Folder.objects.create(
            company=self.co_b, cabinet=self.cab_b, nom='Dossier B')

    def _doc(self, company, folder, nom):
        return Document.objects.create(company=company, folder=folder, nom=nom)

    def _en_corbeille_depuis(self, document, jours):
        """Met le document en corbeille avec une date `supprime_le` reculée."""
        document.supprime_le = timezone.now() - datetime.timedelta(days=jours)
        document.supprime_par = self.admin_a
        document.save(update_fields=['supprime_le', 'supprime_par'])
        return document


class PurgeServiceTests(PurgeBase):
    def test_dry_run_compte_sans_effacer(self):
        doc = self._doc(self.co_a, self.folder_a, 'vieux corbeille')
        self._en_corbeille_depuis(doc, 40)
        res = services.purger_corbeille_echue(self.co_a, apply=False)
        self.assertTrue(res['dry_run'])
        self.assertEqual(res['eligibles'], 1)
        self.assertEqual(res['purges'], 1)
        # Rien n'est réellement effacé en dry-run.
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    def test_apply_efface_reellement(self):
        doc = self._doc(self.co_a, self.folder_a, 'a purger')
        self._en_corbeille_depuis(doc, 40)
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertFalse(res['dry_run'])
        self.assertEqual(res['purges'], 1)
        self.assertFalse(Document.objects.filter(pk=doc.pk).exists())

    def test_delai_de_grace_protege_recent(self):
        doc = self._doc(self.co_a, self.folder_a, 'recent corbeille')
        self._en_corbeille_depuis(doc, 5)  # < 30 j de grâce
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertEqual(res['eligibles'], 0)
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    def test_document_vivant_jamais_purge(self):
        doc = self._doc(self.co_a, self.folder_a, 'vivant')
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertEqual(res['eligibles'], 0)
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    def test_archive_legalement_exclu(self):
        doc = self._doc(self.co_a, self.folder_a, 'archive en corbeille')
        services.add_version(
            doc, file_key='k/archive.pdf', company=self.co_a, filename='a.pdf')
        # ADOC22 — un document en corbeille ne s'archive plus : on archive
        # d'abord, puis on simule (hors save(), write-once) une mise en
        # corbeille ancienne — état hérité d'avant la garde.
        services.archiver_legalement(doc, user=self.admin_a, motif='preuve')
        Document.objects.filter(pk=doc.pk).update(
            supprime_le=timezone.now() - datetime.timedelta(days=40),
            supprime_par=self.admin_a)
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertEqual(res['proteges'], 1)
        self.assertEqual(res['purges'], 0)
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    def test_legal_hold_exclu(self):
        doc = self._doc(self.co_a, self.folder_a, 'hold en corbeille')
        self._en_corbeille_depuis(doc, 40)
        services.placer_legal_hold(doc, user=self.admin_a, motif='litige')
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertEqual(res['proteges'], 1)
        self.assertEqual(res['purges'], 0)
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    def test_isolation_societe(self):
        doc_a = self._doc(self.co_a, self.folder_a, 'a')
        doc_b = self._doc(self.co_b, self.folder_b, 'b')
        self._en_corbeille_depuis(doc_a, 40)
        doc_b.supprime_le = timezone.now() - datetime.timedelta(days=40)
        doc_b.supprime_par = self.admin_b
        doc_b.save(update_fields=['supprime_le', 'supprime_par'])
        services.purger_corbeille_echue(self.co_a, apply=True)
        # B intact (purge bornée à A).
        self.assertTrue(Document.objects.filter(pk=doc_b.pk).exists())
        self.assertFalse(Document.objects.filter(pk=doc_a.pk).exists())

    def test_toutes_societes_agrege(self):
        doc_a = self._doc(self.co_a, self.folder_a, 'a')
        doc_b = self._doc(self.co_b, self.folder_b, 'b')
        self._en_corbeille_depuis(doc_a, 40)
        doc_b.supprime_le = timezone.now() - datetime.timedelta(days=40)
        doc_b.save(update_fields=['supprime_le'])
        res = services.purger_corbeille_toutes_societes(apply=False)
        self.assertTrue(res['dry_run'])
        self.assertGreaterEqual(res['eligibles'], 2)

    def test_document_empoisonne_n_arrete_pas_la_purge(self):
        """ACEL64 (C-ACEL-027) — un document dont le stockage objet lève reste
        en corbeille, compté en `echecs` et consigné ; les autres documents
        et l'autre société sont purgés."""
        from unittest import mock

        from apps.ged.models import DocumentVersion
        poison = self._doc(self.co_a, self.folder_a, 'poison')
        DocumentVersion.objects.create(
            company=self.co_a, document=poison, version=1, file_key='ged/acel64/poison.pdf')
        docs = [poison, self._doc(self.co_a, self.folder_a, 'a2'),
                self._doc(self.co_b, self.folder_b, 'b1'),
                self._doc(self.co_b, self.folder_b, 'b2')]
        for jours, doc in zip((50, 45, 45, 44), docs):
            self._en_corbeille_depuis(doc, jours)

        def effacer(cle, lever=False):
            if cle == 'ged/acel64/poison.pdf':
                raise OSError('stockage objet en panne')

        with mock.patch('apps.records.storage.delete_attachment', side_effect=effacer), \
                mock.patch('apps.reporting.journal_problemes.consigner_echec_tache') as consigne:
            res = services.purger_corbeille_toutes_societes(apply=True)
        self.assertEqual(res['purges'], 3)
        self.assertEqual(res['echecs'], 1)
        consigne.assert_called_once()
        self.assertEqual(
            list(Document.objects.filter(pk__in=[d.pk for d in docs]).values_list('pk', flat=True)),
            [poison.pk])
        self.assertIsNotNone(Document.objects.get(pk=poison.pk).supprime_le)
        with mock.patch('apps.records.storage.delete_attachment'):
            services.purger_corbeille_toutes_societes(apply=True)
        self.assertFalse(Document.objects.filter(pk=poison.pk).exists())

    def test_grace_days_surchargeable(self):
        doc = self._doc(self.co_a, self.folder_a, 'recent')
        self._en_corbeille_depuis(doc, 5)
        # Avec un délai de grâce de 1 jour, 5 j en corbeille devient éligible.
        res = services.purger_corbeille_echue(
            self.co_a, grace_days=1, apply=False)
        self.assertEqual(res['eligibles'], 1)


class PurgeTaskTests(PurgeBase):
    @override_settings(GED_PURGE_AUTO_APPLY=False)
    def test_task_dry_run_par_defaut(self):
        from apps.ged.tasks import purge_corbeille_echue
        doc = self._doc(self.co_a, self.folder_a, 'task dry')
        self._en_corbeille_depuis(doc, 40)
        result = purge_corbeille_echue()
        self.assertTrue(result['dry_run'])
        self.assertTrue(Document.objects.filter(pk=doc.pk).exists())

    @override_settings(GED_PURGE_AUTO_APPLY=True)
    def test_task_apply_opt_in(self):
        from apps.ged.tasks import purge_corbeille_echue
        doc = self._doc(self.co_a, self.folder_a, 'task apply')
        self._en_corbeille_depuis(doc, 40)
        result = purge_corbeille_echue()
        self.assertFalse(result['dry_run'])
        self.assertFalse(Document.objects.filter(pk=doc.pk).exists())


class PieceComptableTests(PurgeBase):
    """DT-07 — facture de vente ou justificatif de dépense : jamais effacé
    pour de bon, sauf par le Directeur qui passe outre (tracé)."""
    ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

    def setUp(self):
        super().setUp()
        self.facture = self._doc(self.co_a, self.folder_a, 'FAC-202701-0001.pdf')
        self.facture.custom_data = {
            'routage_reference': 'FAC-202701-0001',
            'routage_source': 'ventes_facture'}
        self.facture.save(update_fields=['custom_data'])
        self._en_corbeille_depuis(self.facture, 40)

    def _api(self, nom, codes):
        from apps.roles.models import Role
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken
        user = User.objects.create_user(
            username=f'dt07-{nom}', password='x', company=self.co_a,
            role=Role.objects.create(
                company=self.co_a, nom=f'dt07 {nom}', permissions=codes))
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _purger(self, api, document=None, **entetes):
        pk = (document or self.facture).pk
        return api.post(f'/api/django/ged/documents/{pk}/purger/', **entetes)

    def test_dt07_refus_explique_et_passe_outre_du_directeur(self):
        from apps.audit.models import AuditLog
        codes = ['ged_voir', 'ged_gerer', 'ged_gouvernance']
        # Sans le droit de lire une facture, la corbeille ne la nomme pas.
        self.assertEqual(self._purger(self._api('sans-montants', codes)).status_code, 404)
        codes += ['client_pii_voir', 'ventes_voir', 'prix_vente_voir']
        equipe = self._api('equipe', codes)
        for entetes in ({}, self.ENTETE):
            resp = self._purger(equipe, **entetes)
            self.assertEqual(resp.status_code, 409, resp.content)
            self.assertIn('une facture de vente', resp.data['detail'])
            self.assertIn('restaurée', resp.data['detail'])
            self.assertNotIn('passe_outre', resp.data)
        directeur = self._api('directeur', [*codes, 'passe_outre_directeur'])
        resp = self._purger(directeur)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.data['passe_outre'], 'directeur')
        self.assertTrue(Document.objects.filter(pk=self.facture.pk).exists())
        resp = self._purger(directeur, **self.ENTETE)
        self.assertEqual(resp.status_code, 204, resp.content)
        self.assertFalse(Document.objects.filter(pk=self.facture.pk).exists())
        self.assertTrue(AuditLog.objects.filter(
            detail__contains='FAC-202701-0001.pdf').exists())

    def test_dt07_ce_qui_est_une_piece_comptable(self):
        from django.contrib.contenttypes.models import ContentType
        from apps.ged.models import DocumentLien
        from apps.ged.pieces_comptables import nature
        doc = self._doc(self.co_a, self.folder_a, 'x.pdf')
        for donnees, attendu in (
                ({}, ''), ({'categorie': 'photo'}, ''),
                ({'routage_source': 'ventes_remise'}, ''),
                ({'routage_source': 'ventes_avoir'}, 'un avoir'),
                # Critique C2 — routée avant que la source soit notée.
                ({'routage_reference': 'FAC-202611-0001'}, 'une pièce de vente'),
                ({'type_piece': 'facture'}, 'une facture'),
                ({'type': 'Reçu'}, 'un justificatif de dépense')):
            doc.custom_data = donnees
            self.assertEqual(nature(doc), attendu, donnees)
        doc.custom_data = {}
        DocumentLien.objects.create(
            company=self.co_a, document=doc, object_id=1,
            content_type=ContentType.objects.get(
                app_label='installations', model='demandeachat'))
        self.assertEqual(nature(doc), 'un justificatif de dépense')

    def test_dt07_modifier_les_metadonnees_garde_la_protection(self):
        """Critique C2 — ``custom_data: {}`` n'efface pas ce que le serveur a
        posé : la facture reste une pièce comptable."""
        from apps.ged.pieces_comptables import nature
        Document.objects.filter(pk=self.facture.pk).update(supprime_le=None)
        api = self._api('meta', ['ged_voir', 'ged_gerer', 'ventes_voir', 'prix_vente_voir', 'client_pii_voir'])
        url = f'/api/django/ged/documents/{self.facture.pk}/'
        for envoi in ({}, {'routage_source': 'autre'}):
            resp = api.patch(url, {'custom_data': envoi}, format='json')
            self.assertEqual(resp.status_code, 200, resp.content)
            self.facture.refresh_from_db()
            self.assertEqual(nature(self.facture), 'une facture de vente')

    def test_dt07_purge_automatique_et_destruction_la_gardent(self):
        ordinaire = self._en_corbeille_depuis(
            self._doc(self.co_a, self.folder_a, 'brouillon'), 40)
        res = services.purger_corbeille_echue(self.co_a, apply=True)
        self.assertEqual((res['purges'], res['proteges']), (1, 1))
        self.assertFalse(Document.objects.filter(pk=ordinaire.pk).exists())
        from apps.ged.models import DemandeDisposition
        demande = DemandeDisposition.objects.create(
            company=self.co_a, libelle='Lot', action='detruire',
            statut='approuvee', documents=[self.facture.pk])
        self.assertEqual(
            services.executer_demande_disposition(demande, user=self.admin_a), [])
        self.assertTrue(Document.objects.filter(pk=self.facture.pk).exists())

    def test_dt07_effacer_la_version_ne_contourne_pas(self):
        from apps.ged.models import DocumentVersion
        version = DocumentVersion.objects.create(
            company=self.co_a, document=self.facture, version=1,
            file_key='attachments/dt07.pdf', filename='f.pdf', size=1,
            mime='application/pdf')
        api = self._api('version', ['ged_voir', 'ged_gerer', 'ged_gouvernance'])
        # Visible de ce compte (une pièce de vente routée exige le droit ventes).
        Document.objects.filter(pk=self.facture.pk).update(
            supprime_le=None, custom_data={'categorie': 'facture'})
        resp = api.delete(f'/api/django/ged/versions/{version.pk}/')
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertTrue(DocumentVersion.objects.filter(pk=version.pk).exists())

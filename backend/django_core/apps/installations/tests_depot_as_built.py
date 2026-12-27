"""Déposer le dossier as-built depuis la Réception (contrat
``contract_samples/chantier_dossier_as_built.json``) : droit, société, présence
de la pièce, révisions, et le bloc ``pieces_a_fournir`` lu par l'écran."""
import datetime
import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from PIL import Image
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.depot_as_built import indice_suivant
from apps.installations.models import DocumentProjet, Installation, RevisionDocument
from apps.records.models import Attachment
from apps.roles.models import Role
from apps.ventes.models import Devis, RegulatoryDossier
from authentication.models import Company
from core.dates import aujourd_hui_local

User = get_user_model()
BASE = '/api/django/installations/chantiers'
PROFILS = ('Directeur', 'Responsable', 'Technicien')


def image():
    tampon = io.BytesIO()
    Image.new('RGB', (4, 4), 'white').save(tampon, 'PNG')
    return SimpleUploadedFile('schema.png', tampon.getvalue(), content_type='image/png')


class IndiceSuivantTests(SimpleTestCase):
    def test_suite_des_indices(self):
        """Mutant : repartir du premier trou ⇒ échec sur ['B']."""
        for lus, attendu in ([], 'A'), (['A'], 'B'), (['B'], 'C'), (['Z', 'A'], 'AA'), \
                (['AZ'], 'BA'), (['1', 'v2'], 'A'):
            self.assertEqual(indice_suivant(lus), attendu, lus)


class DepotAsBuiltTests(TestCase):
    def setUp(self):
        self.company, self.comptes = self._societe('depot-ab')
        self.client_fiche = Client.objects.create(company=self.company, nom='Chraibi')
        self.inst = self._chantier('CHT-AB-1')
        # Le stockage objet n'existe pas dans les tests : seul l'envoi est simulé.
        for cible in ('get_minio_client', 'ensure_uploads_bucket'):
            simule = patch(f'apps.records.storage.{cible}')
            simule.start()
            self.addCleanup(simule.stop)

    def _societe(self, slug):
        company = Company.objects.create(slug=slug, nom=slug)
        call_command('init_roles', verbosity=0)
        return company, {nom: User.objects.create_user(
            username=f'{slug}-{nom}', password='x', company=company,
            role=Role.objects.get(company=company, nom=nom)) for nom in PROFILS}

    def _chantier(self, reference, **champs):
        return Installation.objects.create(
            company=self.company, reference=reference, client=self.client_fiche,
            technicien_responsable=self.comptes['Technicien'], **champs)

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _deposer(self, inst, compte=None, **corps):
        corps = {'type_doc': 'schema_unifilaire', 'file': image(), **corps}
        return self._api(compte or self.comptes['Responsable']).post(
            f'{BASE}/{inst.pk}/dossier-as-built/', corps, format='multipart')

    def _reception(self, nom, inst=None):
        r = self._api(self.comptes[nom]).get(f'{BASE}/{(inst or self.inst).pk}/reception/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.json()['pieces_a_fournir']

    def test_depot_cree_le_document_et_la_piece_est_presente(self):
        r = self._deposer(self.inst)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.json()['detail'], 'Document déposé.')
        self.assertIs(r.json()['piece']['present'], True)
        revision = RevisionDocument.objects.get(document__installation=self.inst)
        self.assertEqual(
            (revision.company, revision.indice, revision.date_revision, revision.auteur),
            (self.company, 'A', aujourd_hui_local(), self.comptes['Responsable']))
        self.assertEqual(revision.fichier.company, self.company)
        self.assertEqual(revision.fichier.object_id, self.inst.pk)

    def test_second_depot_ajoute_une_revision(self):
        """Mutant : remplacer le fichier de la révision ⇒ échec."""
        seme = DocumentProjet.objects.create(
            company=self.company, installation=self.inst,
            type_doc='schema_unifilaire', titre='Schéma du devis', notes='pointeur')
        for indice in 'AB':
            self.assertEqual(self._deposer(self.inst).json()['indice'], indice)
        self.assertEqual(DocumentProjet.objects.filter(installation=self.inst).count(), 1)
        seme.refresh_from_db()
        self.assertEqual((seme.titre, seme.notes), ('Schéma du devis', 'pointeur'))
        self.assertEqual(
            seme.inst_revisions.values('fichier').distinct().count(), 2)

    def test_site_pro_compte_apres_la_pose_seulement(self):
        """La règle du pack est inchangée ; la réponse dit ce qui manque."""
        jour = aujourd_hui_local()
        for n, (pose, present, dit) in enumerate((
                (jour - datetime.timedelta(days=2), True, None),
                (jour, False, 'après le jour de la pose'),
                (None, False, 'date de pose réelle'))):
            inst = self._chantier(f'CHT-AB-CI-{n}', type_installation='industriel',
                                  date_pose_reelle=pose)
            condition = self._reception('Responsable', inst)['condition_as_built']
            r = self._deposer(inst, type_doc='plan_chaines')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertIs(r.json()['piece']['present'], present, pose)
            if dit is None:
                self.assertIsNone(condition)
            else:
                self.assertIn(dit, condition)
                self.assertIn(condition, r.json()['detail'])

    def test_refuse_au_technicien_et_a_une_autre_societe(self):
        r = self._deposer(self.inst, self.comptes['Technicien'])
        self.assertEqual(r.status_code, 403)
        self.assertTrue(r.json()['detail'])
        _, autres = self._societe('depot-ab-autre')
        r = self._deposer(self.inst, autres['Directeur'], company=self.company.pk)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.json()['detail'], 'Chantier introuvable.')
        self.assertFalse(DocumentProjet.objects.filter(installation=self.inst).exists())
        self.assertFalse(Attachment.objects.exists())

    def test_fichier_et_type_refuses(self):
        r = self._deposer(self.inst, file=SimpleUploadedFile('x.pdf', b'pas un pdf'))
        self.assertEqual(r.status_code, 400)
        self.assertIn('Format non support', r.json()['detail'])
        self.assertEqual(self._deposer(self.inst, type_doc='plan_prevention').status_code, 400)
        self.assertFalse(DocumentProjet.objects.filter(installation=self.inst).exists())

    def test_chantier_annule(self):
        self.inst.annule = True
        self.inst.save(update_fields=['annule'])
        r = self._deposer(self.inst)
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.json()['detail'],
                         'Chantier annulé : le dossier as-built ne se dépose plus.')
        self.assertIs(self._reception('Responsable')['peut_deposer_as_built'], False)

    def test_drapeaux_de_la_reception_disent_la_route(self):
        for nom in PROFILS:
            lu = self._reception(nom)
            accepte = self._deposer(self.inst, self.comptes[nom]).status_code == 201
            self.assertIs(lu['peut_deposer_as_built'], accepte, nom)
            self.assertIs(lu['peut_completer_8221'], nom != 'Technicien', nom)

    def test_dossier_8221_lie(self):
        self.assertIsNone(self._reception('Responsable')['dossier_8221'])
        devis = Devis.objects.create(
            company=self.company, reference='DEV-AB-1', client=self.client_fiche)
        self.inst.devis = devis
        self.inst.save(update_fields=['devis'])
        dossier = RegulatoryDossier.objects.create(company=self.company, devis=devis)
        self.assertEqual(self._reception('Responsable')['dossier_8221'], dossier.pk)

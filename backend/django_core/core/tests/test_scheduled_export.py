"""Tests FG383 — extraits planifiés vers SFTP/S3 (gated).

Couvre :
  * rendu CSV depuis un dataset (FG382) ;
  * runner no-op propre quand la destination n'est pas configurée ;
  * connecteurs SFTP/S3 enregistrés + non configurés → aucun transfert ;
  * lecture et écriture au Directeur seul (REP-5) ;
  * company imposée côté serveur ; isolation société ;
  * découplage : dataset enregistré sur un modèle de FONDATION (Company).
"""
from importlib import import_module
from unittest import mock

from django.apps import apps
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate

from authentication.models import Company
from core import data_explorer, scheduled_export
from core.integrations import get_provider_class
from core.models import ScheduledExport
from core.views import ScheduledExportViewSet

User = get_user_model()


def _companies_dataset(company, user):
    return Company.objects.filter(pk=company.pk)


class ScheduledExportEngineTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ACME')

    def setUp(self):
        data_explorer.register_dataset(
            'societes', 'Sociétés', ['id', 'nom'], _companies_dataset)

    def test_destinations_registered(self):
        self.assertIsNotNone(
            get_provider_class(scheduled_export.TYPE_EXPORT_DEST, 'sftp'))
        self.assertIsNotNone(
            get_provider_class(scheduled_export.TYPE_EXPORT_DEST, 's3'))

    def test_rendre_extrait_csv(self):
        exp = ScheduledExport.objects.create(
            company=self.company, titre='ACME export', dataset='societes',
            spec={'select': ['nom']}, format='csv', destination='sftp')
        filename, data, content_type = scheduled_export.rendre_extrait(exp)
        self.assertTrue(filename.endswith('.csv'))
        self.assertEqual(content_type, 'text/csv')
        self.assertIn(b'nom', data)
        self.assertIn(b'ACME', data)

    def test_executer_noop_when_unconfigured(self):
        exp = ScheduledExport.objects.create(
            company=self.company, titre='X', dataset='societes',
            spec={'select': ['nom']}, format='csv', destination='s3')
        scheduled_export.executer(exp)
        exp.refresh_from_db()
        self.assertEqual(exp.dernier_statut, 'non_configure')
        self.assertIsNotNone(exp.derniere_execution_le)


class ScheduledExportViewSetTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ACME')
        cls.other = Company.objects.create(nom='Autre')
        cls.admin = User.objects.create_user(
            username='exp_admin', password='x', role_legacy='admin',
            company=cls.company)
        cls.user = User.objects.create_user(
            username='exp_user', password='x', role_legacy='normal',
            company=cls.company)
        cls.factory = APIRequestFactory()

    def setUp(self):
        data_explorer.register_dataset('societes', 'Sociétés', ['id', 'nom'], _companies_dataset)

    def test_create_requires_admin_tier(self):
        body = {'titre': 'E', 'dataset': 'societes', 'destination': 'sftp'}
        req = self.factory.post('/scheduled-exports/', body, format='json')
        force_authenticate(req, user=self.user)
        resp = ScheduledExportViewSet.as_view({'post': 'create'})(req)
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_create_imposes_company(self):
        body = {'titre': 'E', 'dataset': 'societes', 'destination': 'sftp'}
        req = self.factory.post('/scheduled-exports/', body, format='json')
        force_authenticate(req, user=self.admin)
        resp = ScheduledExportViewSet.as_view({'post': 'create'})(req)
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        exp = ScheduledExport.objects.get(pk=resp.data['id'])
        self.assertEqual(exp.company, self.company)

    def test_types_stricts_post_put_patch(self):
        # CI #985 (api-fuzz) — ``"champ_curseur": 0`` (chaîne) et
        # ``"actif": 0`` (booléen) étaient convertis en silence : 400.
        exp = ScheduledExport.objects.create(
            company=self.company, titre='Fuzz', dataset='societes',
            destination='minio')
        base = {'titre': '0', 'dataset': '0', 'spec': {}, 'format': 'csv',
                'destination': 'minio', 'cron': '', 'actif': False,
                'mode': 'complet'}
        for corps, champ in (({**base, 'champ_curseur': 0}, 'champ_curseur'),
                             ({**base, 'actif': 0}, 'actif'),
                             ({**base, 'cron': 5}, 'cron')):
            for methode, action, kwargs in (
                    ('post', 'create', {}),
                    ('put', 'update', {'pk': exp.pk}),
                    ('patch', 'partial_update', {'pk': exp.pk})):
                with self.subTest(methode=methode, champ=champ):
                    req = getattr(self.factory, methode)(
                        '/scheduled-exports/', corps, format='json')
                    force_authenticate(req, user=self.admin)
                    resp = ScheduledExportViewSet.as_view(
                        {methode: action})(req, **kwargs)
                    self.assertEqual(resp.status_code,
                                     status.HTTP_400_BAD_REQUEST)
                    self.assertIn(champ, resp.data)
        exp.refresh_from_db()
        self.assertEqual(exp.champ_curseur, '')

    def _appels(self, user, export):
        """Le statut de chaque geste, par les vraies adresses."""
        api, base = APIClient(), '/api/django/core/scheduled-exports/'
        api.force_authenticate(user)
        fiche = f'{base}{export.pk}/'
        corps = {'titre': 'E', 'dataset': 'societes', 'destination': 'sftp'}
        return {
            'liste': api.get(base).status_code, 'fiche': api.get(fiche).status_code,
            'creer': api.post(base, corps, format='json').status_code,
            'remplacer': api.put(fiche, corps, format='json').status_code,
            'changer': api.patch(fiche, {'actif': True}, format='json').status_code,
            'lancer': api.post(f'{fiche}executer/').status_code,
            'supprimer': api.delete(fiche).status_code}

    def test_rep5_le_directeur_seul(self):
        """Décidé le 02/01/2027 — ni Responsable, ni Administrateur, ni un droit d'export."""
        Role = apps.get_model('roles', 'Role')
        registre = import_module('apps.roles.permissions_registre')
        for nom, palier, droits, ouvert in (
                ('Directeur', 'admin', registre.DIRECTEUR_PERMISSIONS, True),
                ('Administrateur', 'admin', registre.ADMIN_PERMISSIONS, False),
                ('Commercial responsable', 'responsable', registre.COMMERCIAL_RESP_PERMISSIONS, False),
                ('Responsable', 'responsable', registre.RESPONSABLE_PERMISSIONS, False),
                ('Commercial', 'normal', registre.COMMERCIAL_PERMISSIONS, False)):
            with self.subTest(role=nom):
                role = Role.objects.create(company=self.company, nom=nom, permissions=list(droits))
                compte = User.objects.create_user(
                    username=f'rep5-{nom}', password='x', company=self.company, role=role, role_legacy=palier)
                export = ScheduledExport.objects.create(
                    company=self.company, titre='T', dataset='societes', destination='sftp', created_by=self.user)
                obtenus = self._appels(compte, export)
                attendus = (dict.fromkeys(obtenus, 200) | {'creer': 201, 'supprimer': 204}
                            if ouvert else dict.fromkeys(obtenus, 403))
                self.assertEqual(obtenus, attendus)
                self.assertEqual(ScheduledExport.objects.filter(pk=export.pk).exists(), not ouvert)

    def test_rep5_un_export_deja_planifie_continue_et_reste_visible(self):
        """Créé par un compte qui n'y a plus accès : lancé, et montré au Directeur."""
        ancien = ScheduledExport.objects.create(
            company=self.company, titre='Ancien', dataset='societes', destination='sftp',
            cron='* * * * *', created_by=self.user)
        scheduled_export.executer(ancien)
        ancien.refresh_from_db()
        self.assertIsNotNone(ancien.derniere_execution_le)
        api = APIClient()
        api.force_authenticate(self.admin)
        self.assertIn(ancien.pk, [e['id'] for e in api.get('/api/django/core/scheduled-exports/').data])

    def test_rep5_un_jeu_inconnu_est_refuse(self):
        api, base = APIClient(), '/api/django/core/scheduled-exports/'
        api.force_authenticate(self.admin)
        resp = api.post(base, {'titre': 'E', 'dataset': 'nimporte'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('dataset', resp.data)
        self.assertFalse(ScheduledExport.objects.filter(dataset='nimporte').exists())
        # Un ancien export dont le jeu n'existe plus se met encore en pause.
        vieux = ScheduledExport.objects.create(company=self.company, titre='V', dataset='parti')
        self.assertEqual(api.patch(f'{base}{vieux.pk}/', {'actif': False}, format='json').status_code, 200)
        self.assertEqual(api.patch(f'{base}{vieux.pk}/', {'dataset': 'autre'}, format='json').status_code, 400)

    def test_company_isolation_on_list(self):
        ScheduledExport.objects.create(
            company=self.other, titre='Autre', dataset='x', destination='s3')
        req = self.factory.get('/scheduled-exports/')
        force_authenticate(req, user=self.admin)
        resp = ScheduledExportViewSet.as_view({'get': 'list'})(req)
        titres = {row['titre'] for row in resp.data}
        self.assertNotIn('Autre', titres)


class ExportsHorsDeLeurEcranTests(TestCase):
    """REP-5 — ni l'état du système ni le lancement d'un job ne contournent
    « le Directeur seul »."""

    def setUp(self):
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS
        from apps.roles.models import Role
        self.co = Company.objects.create(nom='Hors écran', slug='hors-ecran')
        self.comptes = [
            (User.objects.create_user(username=nom, password='x', company=self.co, role=Role.objects.create(
                company=self.co, nom=nom, permissions=list(droits))), voit)
            for nom, droits, voit in (
                ('vendeur', ['crm_voir'], False),
                ('gerant', [c for c in ADMIN_PERMISSIONS if c != 'passe_outre_directeur'], False),
                ('patron', DIRECTEUR_PERMISSIONS, True))]
        ScheduledExport.objects.create(
            company=self.co, titre='Vers le comptable', dataset='devis', dernier_statut='echec')

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(user=compte)
        return api

    def test_l_etat_du_systeme_tait_les_exports(self):
        for compte, voit in self.comptes:
            with self.subTest(compte=compte.username):
                incidents = self._api(compte).get('/api/django/core/status/').data['incidents']
                self.assertEqual([i['message'] for i in incidents], ['Vers le comptable'] if voit else [])

    def test_lancer_le_passage_des_exports(self):
        for compte, permis in self.comptes[1:]:
            with self.subTest(compte=compte.username), \
                    mock.patch('core.jobs.run_job', return_value='id-1') as lance:
                resp = self._api(compte).post('/api/django/core/jobs/run/', {
                    'task': 'core.executer_exports_planifies'}, format='json')
                self.assertEqual((resp.status_code, lance.called), (202, True) if permis else (403, False))
                resp = self._api(compte).post('/api/django/core/jobs/run/', {
                    'task': 'notifications.daily_digest'}, format='json')
                self.assertEqual(resp.status_code, 202)  # les autres jobs : inchangés

    def test_relancer_un_export_suspendu_en_fait_le_sien(self):
        """Son créateur est parti : le Directeur qui le relance en répond ; une
        simple correction ne change pas de créateur."""
        directeur, parti = self.comptes[2][0], self.comptes[0][0]
        export = ScheduledExport.objects.create(
            company=self.co, titre='Arrêté', dataset='devis', actif=False, created_by=parti)
        adresse = f'/api/django/core/scheduled-exports/{export.pk}/'
        for corps, createur in (({'titre': 'Renommé'}, parti), ({'actif': True}, directeur)):
            resp = self._api(directeur).patch(adresse, corps, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            export.refresh_from_db()
            self.assertEqual(export.created_by, createur)

    def test_une_planification_illisible_est_refusee(self):
        directeur = self._api(self.comptes[2][0])
        corps = {'titre': 'Hebdo', 'dataset': 'rep5_jeu', 'destination': 'sftp'}
        data_explorer.register_dataset('rep5_jeu', 'Sociétés', ['id'], _companies_dataset)
        for cron, attendu in (('tous les lundis', 400), ('0 99 * * *', 400), ('0 6 * * 1', 201), ('', 201)):
            with self.subTest(cron=cron):
                resp = directeur.post('/api/django/core/scheduled-exports/', {**corps, 'cron': cron}, format='json')
                self.assertEqual(resp.status_code, attendu, resp.data)
        fiche = f'/api/django/core/scheduled-exports/{resp.data["id"]}/'
        self.assertEqual(directeur.patch(fiche, {'cron': 'lundi'}, format='json').status_code, 400)

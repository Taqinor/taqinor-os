"""Tests apps.adminops (NTADM5/10-17/33/34/36/38)."""
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company

from ..models import (
    AdminOpsSettings, EvenementUsage, HealthScoreSnapshot,
    SandboxEnvironment,
)

User = get_user_model()


def _company(nom='AdminOpsCo'):
    return Company.objects.create(nom=nom)


def _admin(company, username='admin'):
    return User.objects.create_user(
        username=username, password='pw', company=company,
        role_legacy='admin', is_staff=True)


class HealthScoreTests(TestCase):
    def setUp(self):
        self.company = _company()

    def test_score_varie_avec_completude(self):
        from ..health_score import calculer_health_score
        base = calculer_health_score(self.company)
        self.assertIn('score', base)
        self.assertIn('completude', base['sous_scores'])
        # Ajouter un rôle custom augmente la complétude.
        from apps.roles.models import Role
        Role.objects.create(company=self.company, nom='Custom', est_systeme=False)
        apres = calculer_health_score(self.company)
        self.assertGreaterEqual(apres['sous_scores']['completude'],
                                base['sous_scores']['completude'])

    def test_scope_company(self):
        from ..health_score import calculer_health_score
        r = calculer_health_score(self.company)
        self.assertTrue(0 <= r['score'] <= 100)


class SandboxTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.admin = _admin(self.company)

    def test_creer_puis_clone_sync(self):
        from ..sandbox_service import cloner_sandbox_sync, creer_sandbox
        env = creer_sandbox(self.company, self.admin)
        self.assertEqual(env.statut, SandboxEnvironment.Statut.EN_CREATION)
        cloner_sandbox_sync(env.id)
        env.refresh_from_db()
        self.assertEqual(env.statut, SandboxEnvironment.Statut.PRET)
        self.assertIsNotNone(env.sandbox_company)
        # jamais d'écriture dans le tenant source
        self.assertNotEqual(env.sandbox_company_id, self.company.id)

    def test_rate_limit_un_sandbox_actif(self):
        from ..sandbox_service import SandboxDejaActif, creer_sandbox
        creer_sandbox(self.company, self.admin)
        with self.assertRaises(SandboxDejaActif):
            creer_sandbox(self.company, self.admin)

    def test_creation_bloquee_reprise_apres_30_min(self):
        """ACEL11 — une création tuée restée « en création » plus de 30 min
        passe en échec au lieu de bloquer toute nouvelle sandbox."""
        from ..sandbox_service import creer_sandbox
        bloque = SandboxEnvironment.objects.create(
            company=self.company,
            statut=SandboxEnvironment.Statut.EN_CREATION,
            date_expiration=timezone.now() + timezone.timedelta(days=7))
        SandboxEnvironment.objects.filter(pk=bloque.pk).update(
            date_creation=timezone.now() - timezone.timedelta(minutes=45))
        nouveau = creer_sandbox(self.company, self.admin)
        bloque.refresh_from_db()
        self.assertEqual(bloque.statut, SandboxEnvironment.Statut.ECHEC)
        self.assertNotEqual(nouveau.pk, bloque.pk)

    def test_sandbox_non_autorise(self):
        from ..sandbox_service import SandboxNonAutorise, creer_sandbox
        AdminOpsSettings.objects.create(
            company=self.company, sandbox_autorise=False)
        with self.assertRaises(SandboxNonAutorise):
            creer_sandbox(self.company, self.admin)

    def test_prolonger_max_deux_fois(self):
        from ..sandbox_service import cloner_sandbox_sync, creer_sandbox, prolonger_sandbox
        env = creer_sandbox(self.company, self.admin)
        cloner_sandbox_sync(env.id)
        env.refresh_from_db()
        prolonger_sandbox(env)
        prolonger_sandbox(env)
        with self.assertRaises(ValueError):
            prolonger_sandbox(env)

    def test_purge_sandbox_expire(self):
        from ..sandbox_service import cloner_sandbox_sync, creer_sandbox
        from ..tasks import purger_sandbox_expires
        env = creer_sandbox(self.company, self.admin)
        cloner_sandbox_sync(env.id)
        env.refresh_from_db()
        env.date_expiration = timezone.now() - timezone.timedelta(days=1)
        env.save(update_fields=['date_expiration'])
        purger_sandbox_expires()
        env.refresh_from_db()
        self.assertEqual(env.statut, SandboxEnvironment.Statut.EXPIRE)
        env.sandbox_company.refresh_from_db()
        self.assertFalse(env.sandbox_company.actif)

    def test_purge_sandbox_delete_en_echec_garde_le_lien(self):
        """ACEL16 — un `delete` qui lève garde le lien de son env et n'arrête
        pas la purge des suivants."""
        from unittest import mock

        from ..tasks import purger_sandbox_expires
        echu = timezone.now() - timezone.timedelta(days=30)
        envs = []
        for i in range(2):
            bac = Company.objects.create(nom=f'Bac ACEL16 {i}', slug=f'bac-acel16-{i}')
            envs.append(SandboxEnvironment.objects.create(
                company=self.company, sandbox_company=bac,
                statut=SandboxEnvironment.Statut.EXPIRE, date_expiration=echu))
        supprimes = []

        def _delete(societe, *args, **kwargs):
            if societe.pk == envs[0].sandbox_company_id:
                raise RuntimeError('suppression impossible')
            supprimes.append(societe.pk)
            return (1, {})

        with mock.patch.object(Company, 'delete', autospec=True, side_effect=_delete):
            resultat = purger_sandbox_expires()
        premier, second = envs
        premier.refresh_from_db()
        second.refresh_from_db()
        self.assertIsNotNone(premier.sandbox_company_id)
        self.assertIsNone(second.sandbox_company_id)
        self.assertEqual(len(supprimes), 1)
        self.assertEqual(resultat['echecs'], 1)


class ConfigPackageTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.admin = _admin(self.company)

    def test_export_puis_diff_idempotent(self):
        from ..config_package_service import (
            appliquer_import, exporter_config, previsualiser_import)
        from apps.roles.models import Role
        Role.objects.create(company=self.company, nom='Vendeur', est_systeme=False,
                            permissions=['crm_voir'])
        package = exporter_config(self.company, nom='Test', user=self.admin)
        self.assertNotIn('leads', package.contenu)  # jamais de donnée métier
        # Nouvelle société cible sans ce rôle : diff détecte 1 ajout.
        cible = _company('Cible')
        diff = previsualiser_import(cible, package.contenu)
        self.assertEqual(len(diff['roles_custom']['ajouts']), 1)
        # Appliquer, puis re-diff => vide (idempotent).
        appliquer_import(cible, package.contenu, user=self.admin)
        diff2 = previsualiser_import(cible, package.contenu)
        self.assertEqual(len(diff2['roles_custom']['ajouts']), 0)
        self.assertEqual(len(diff2['roles_custom']['modifications']), 0)

    def test_import_passe_outre_reserve_au_directeur(self):
        """APOD1 — un package n'octroie (ni ne retire) le passe-outre que
        dans les mains d'un Directeur ; refus nommé, aucun rôle écrit."""
        from django.core.management import call_command
        from apps.roles.models import Role
        call_command('init_roles', verbosity=0)
        contenu = {'roles_custom': [
            {'nom': 'A', 'permissions': ['crm_voir']},
            {'nom': 'X', 'permissions': ['crm_voir', 'passe_outre_directeur']}]}
        roles = Role.objects.filter(company=self.company, nom__in=['A', 'X'])
        for nom, statut in (('Administrateur', 400), ('Directeur', 200)):
            with self.subTest(profil=nom):
                api = APIClient()
                api.force_authenticate(User.objects.create_user(
                    username=f'apod1-{nom}', password='pw', company=self.company,
                    role=Role.objects.get(company=self.company, nom=nom)))
                r = api.post('/api/django/adminops/config-packages/appliquer/',
                             {'contenu': contenu}, format='json')
                self.assertEqual(r.status_code, statut, r.content)
                if statut == 400:
                    self.assertEqual(r.json()['roles_custom'], [
                        'Seul le Directeur octroie le passe-outre.'])
                self.assertEqual(roles.count(), 0 if statut == 400 else 2)

    def test_permission_hors_catalogue_refusee(self):
        """APUB53 — un rôle importé ne porte que des codes au motif du rôle
        (``RoleSerializer``) : ``code_inexistant`` → 400 nommé, en
        prévisualisation comme en application, aucun rôle écrit ; un package
        aux codes du catalogue s'applique (Administrateur livré)."""
        from django.core.management import call_command
        from apps.roles.models import Role
        call_command('init_roles', verbosity=0)
        admin = User.objects.create_user(
            username='apub53-admin', password='pw', company=self.company,
            role=Role.objects.get(company=self.company, nom='Administrateur'))
        api = APIClient()
        api.force_authenticate(admin)
        base = '/api/django/adminops/config-packages/'
        mauvais = {'roles_custom': [
            {'nom': 'X', 'permissions': ['crm_voir', 'code_inexistant']}]}
        for action in ('previsualiser', 'appliquer'):
            with self.subTest(action=action):
                resp = api.post(f'{base}{action}/', {'contenu': mauvais},
                                format='json')
                self.assertEqual(resp.status_code, 400, resp.content)
                self.assertEqual(resp.json()['roles_custom'], [
                    "Permissions invalides : ['code_inexistant']"])
        self.assertFalse(Role.objects.filter(company=self.company, nom='X').exists())
        bon = {'roles_custom': [{'nom': 'X', 'permissions': ['crm_voir']}]}
        resp = api.post(f'{base}appliquer/', {'contenu': bon}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(
            Role.objects.get(company=self.company, nom='X').permissions,
            ['crm_voir'])

    def test_versionning(self):
        from ..config_package_service import exporter_config
        p1 = exporter_config(self.company, nom='Cfg', user=self.admin)
        p2 = exporter_config(self.company, nom='Cfg', user=self.admin)
        self.assertEqual(p1.version, 1)
        self.assertEqual(p2.version, 2)


class AdoptionTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.admin = _admin(self.company)

    def test_evenements_agreges_par_module(self):
        from ..selectors import adoption_par_module
        for ecran in ('crm.leads', 'crm.leads', 'ventes.devis'):
            EvenementUsage.objects.create(
                company=self.company, module=ecran.split('.')[0],
                ecran=ecran, utilisateur=self.admin)
        agg = adoption_par_module(self.company)
        self.assertEqual(agg['crm']['nb_evenements'], 2)
        self.assertEqual(agg['ventes']['nb_evenements'], 1)

    def test_purge_evenements(self):
        from ..tasks import purger_evenements_usage
        vieux = EvenementUsage.objects.create(
            company=self.company, module='crm', utilisateur=self.admin)
        EvenementUsage.objects.filter(pk=vieux.pk).update(
            horodatage=timezone.now() - timezone.timedelta(days=200))
        purger_evenements_usage()
        self.assertFalse(EvenementUsage.objects.filter(pk=vieux.pk).exists())

    def test_purge_evenements_societe_suspendue(self):
        """ACEL12 — la rétention s'applique aussi à une société suspendue."""
        from ..tasks import purger_evenements_usage
        suspendue = Company.objects.create(
            nom='AdminOps suspendue', slug='adminops-suspendue', actif=False)
        il_y_a_200 = timezone.now() - timezone.timedelta(days=200)
        gardes, purges = [], []
        for company in (suspendue, self.company):
            vieux = EvenementUsage.objects.create(
                company=company, module='crm', utilisateur=self.admin)
            recent = EvenementUsage.objects.create(
                company=company, module='crm', utilisateur=self.admin)
            EvenementUsage.objects.filter(pk=vieux.pk).update(
                horodatage=il_y_a_200)
            EvenementUsage.objects.filter(pk=recent.pk).update(
                horodatage=timezone.now() - timezone.timedelta(days=10))
            purges.append(vieux.pk)
            gardes.append(recent.pk)
        purger_evenements_usage()
        self.assertFalse(EvenementUsage.objects.filter(pk__in=purges).exists())
        self.assertEqual(
            EvenementUsage.objects.filter(pk__in=gardes).count(), 2)


class AdminOpsApiTests(TestCase):
    def setUp(self):
        self.company = _company()
        self.admin = _admin(self.company)
        self.client_api = APIClient()
        self.client_api.force_authenticate(self.admin)

    def test_health_score_endpoint(self):
        resp = self.client_api.get('/api/django/adminops/health-score/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('score', resp.data)

    def test_tracker_usage(self):
        resp = self.client_api.post(
            '/api/django/adminops/tracker-usage/',
            {'module': 'crm', 'ecran': 'crm.leads'}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(EvenementUsage.objects.filter(company=self.company).count(), 1)

    def test_settings_borne_validation(self):
        resp = self.client_api.patch(
            '/api/django/adminops/settings/',
            {'sandbox_duree_defaut_jours': 999}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_settings_ok(self):
        resp = self.client_api.patch(
            '/api/django/adminops/settings/',
            {'seuil_alerte_sieges_pct': 80}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['seuil_alerte_sieges_pct'], 80)

    def test_diagnostic_scope(self):
        resp = self.client_api.get('/api/django/adminops/diagnostic/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('nb_utilisateurs', resp.data)

    def test_non_admin_health_score_refuse(self):
        normal = User.objects.create_user(
            username='u', password='pw', company=self.company, role_legacy='normal')
        c = APIClient()
        c.force_authenticate(normal)
        resp = c.get('/api/django/adminops/health-score/')
        self.assertIn(resp.status_code, (401, 403))


class HealthScoreSnapshotTaskTests(TestCase):
    def test_recalcul_persiste_snapshot(self):
        company = _company()
        from ..tasks import recalculer_health_score_tenants
        recalculer_health_score_tenants()
        self.assertTrue(HealthScoreSnapshot.objects.filter(company=company).exists())


class EnfSchemaValidationTests(TestCase):
    """ENF10 — 400 (jamais 500) sur entrées invalides, schéma == réel."""

    def setUp(self):
        self.company = _company('EnfCo')
        self.admin = _admin(self.company, 'enf_admin')
        self.client_api = APIClient()
        self.client_api.force_authenticate(self.admin)

    def test_config_package_corps_non_objet_400_et_nom_numerique_400(self):
        """ENF11 — corps liste → 400 (était 500) ; ``nom`` numérique refusé."""
        base = '/api/django/adminops/config-packages/'
        for action in ('previsualiser', 'appliquer'):
            resp = self.client_api.post(
                f'{base}{action}/', [None, None], format='json')
            self.assertEqual(resp.status_code, 400, (action, resp.content))
        resp = self.client_api.post(
            f'{base}exporter/', {'nom': 0}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)

    def test_config_package_contenu_mal_forme_400(self):
        """ENF11 — contenu structurellement faux = 400 (était 500)."""
        base = '/api/django/adminops/config-packages/'
        mauvais = [
            {'roles_custom': 5},
            {'roles_custom': [{'permissions': []}]},
            {'custom_fields': [{'code': ['x']}]},
            {'message_templates': ['a']},
            {'_version': 'x'},
            {'_nom': 'a' * 200},
        ]
        for action in ('previsualiser', 'appliquer'):
            for contenu in mauvais:
                resp = self.client_api.post(
                    f'{base}{action}/', {'contenu': contenu}, format='json')
                self.assertEqual(
                    resp.status_code, 400, (action, contenu, resp.content))

    def test_config_package_caractere_nul_409_et_forme_publiee(self):
        """api-fuzz full 24/10 — un caractère nul (clé ou valeur libre) est
        inexprimable au schéma : 409, plus 400 ; la forme validée est publiée."""
        base = '/api/django/adminops/config-packages/'
        for action in ('previsualiser', 'appliquer'):
            for contenu in ({'libre': {'a': ['x\x00']}}, {'\x00': 1},
                            {'_nom': 'a\x00'}):
                resp = self.client_api.post(
                    f'{base}{action}/', {'contenu': contenu}, format='json')
                self.assertEqual(
                    resp.status_code, 409, (action, contenu, resp.content))
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        schema = SchemaGenerator(patterns=[path(
            'api/django/adminops/', include('apps.adminops.urls'))]
        ).get_schema(request=None, public=True)
        contenu = schema['components']['schemas']['ContenuConfigRequest'][
            'properties']['contenu']
        self.assertEqual(contenu['properties']['_nom']['maxLength'], 150)
        self.assertEqual(contenu['properties']['roles_custom']['items'][
            'required'], ['nom'])

    def test_champ_personnalise_importe_aux_regles_du_modele(self):
        """api-fuzz-full 28/10 (ENF11) — ``code`` hors slug ou ``type`` hors
        ``FieldType`` étaient écrits par « appliquer » puis servis hors schéma
        par ``custom-fields/definitions/`` : publiés et refusés 400, rien
        d'écrit ; l'énumération publiée est celle du modèle."""
        from apps.customfields.models import CustomFieldDef
        from ..config_package_service import TYPES_CHAMP
        self.assertEqual(set(TYPES_CHAMP),
                         set(CustomFieldDef.FieldType.values))
        base = '/api/django/adminops/config-packages/appliquer/'
        for champ in ({'code': 'é÷d', 'module': 'lead'},
                      {'code': 'ok_1', 'module': 'lead', 'type': ''},
                      {'code': 'ok_1', 'module': 'lead', 'type': 'xx'},
                      # api-fuzz PR #1370 — module borné à 20 comme la définition.
                      {'code': 'ok_1', 'module': '0' * 21, 'type': 'text'}):
            resp = self.client_api.post(base, {'contenu': {
                'custom_fields': [champ]}}, format='json')
            self.assertEqual(resp.status_code, 400, (champ, resp.content))
        self.assertFalse(CustomFieldDef.objects.filter(
            company=self.company).exists())
        resp = self.client_api.post(base, {'contenu': {'custom_fields': [
            {'code': 'ok_1', 'module': 'lead', 'type': 'number'}]}},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    def test_reglages_booleen_strict(self):
        # api-fuzz (#988) : `sandbox_autorise: 0` n'est pas un booléen JSON.
        resp = self.client_api.patch(
            '/api/django/adminops/settings/',
            {'sandbox_autorise': 0}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_tracker_usage_texte_strict_et_bornes_reglages(self):
        """ENF11 — ``ecran`` numérique = 400 ; bornes des réglages = 400."""
        resp = self.client_api.post(
            '/api/django/adminops/tracker-usage/',
            {'module': '0', 'ecran': 0}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        resp = self.client_api.patch(
            '/api/django/adminops/settings/',
            {'sandbox_duree_defaut_jours': 0}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        resp = self.client_api.patch(
            '/api/django/adminops/settings/',
            {'sandbox_duree_defaut_jours': 10,
             'retention_evenements_usage_jours': 60}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    def test_settings_date_modification_nulle_avant_enregistrement(self):
        resp = self.client_api.get('/api/django/adminops/settings/')
        self.assertEqual(resp.status_code, 200)
        self.assertIsNone(resp.data['date_modification'])

    def test_listes_paginees_refusent_page_size_non_entier(self):
        # ERR-ENF11-FUZZ-ADMINOPS — ``page_size`` est UN entier au schéma :
        # ``null`` ou un paramètre répété ne retombent plus sur la taille par
        # défaut (200 « accepté » hors schéma) mais répondent 400.
        for liste in ('sandbox', 'config-packages'):
            url = f'/api/django/adminops/{liste}/'
            for requete in ('?page_size=null', '?page_size=AAA',
                            '?page_size=null&page_size=null'):
                resp = self.client_api.get(url + requete)
                self.assertEqual(resp.status_code, 400, (url, resp.content))
            self.assertEqual(self.client_api.get(url).status_code, 200)

    def test_schema_exporter_nom_sans_nul_et_reglages_date_nullable(self):
        # ERR-ENF11-FUZZ-ADMINOPS — le corps publié de l'export refuse le
        # caractère nul (que DRF refuse) ; la date des réglages par défaut est
        # publiée nullable (la réponse est ``null`` avant tout enregistrement).
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator
        schema = SchemaGenerator(patterns=[path(
            'api/django/adminops/', include('apps.adminops.urls'))]
        ).get_schema(request=None, public=True)
        composants = schema['components']['schemas']
        nom = composants['ExporterConfigRequest']['properties']['nom']
        self.assertIn('\\u0000', nom['pattern'])
        self.assertTrue(
            composants['AdminOpsSettings']['properties'][
                'date_modification']['nullable'])

    def test_tracker_usage_module_requis(self):
        resp = self.client_api.post(
            '/api/django/adminops/tracker-usage/', {}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_adoption_periode_invalide_400(self):
        resp = self.client_api.get(
            '/api/django/adminops/adoption/?periode=abc')
        self.assertEqual(resp.status_code, 400)

    def test_adoption_periode_hors_plage_400(self):
        """ENF11 nocturne - periode gigantesque/nulle : 400 nommant periode."""
        for valeur in ('1864951132', '0', '99999999999999999999'):
            resp = self.client_api.get(
                '/api/django/adminops/adoption/?periode=' + valeur)
            self.assertEqual(resp.status_code, 400, valeur)
            self.assertIn('periode', resp.json())
        resp = self.client_api.get('/api/django/adminops/adoption/?periode=90')
        self.assertEqual(resp.status_code, 200)


class Enf17FkLectureSeuleTests(TestCase):
    """ENF17 — FK des sérialiseurs console en lecture seule : un id d'une
    autre société posté n'est jamais écrit (bornées si redevenues écrivables)."""

    def test_fk_etrangere_jamais_ecrite(self):
        from apps.roles.models import Role

        from ..serializers import (
            AnnonceProduitSerializer, DemandeInscriptionSerializer,
            SandboxEnvironmentSerializer, SessionImpersonationSerializer,
        )
        admin = _admin(_company('Enf17A'), 'enf17_admin_a')
        autre_co = _company('Enf17B')
        etranger = _admin(autre_co, 'enf17_admin_b')
        role_b = Role.objects.create(company=autre_co, nom='Enf17 B')
        ctx = {'request': SimpleNamespace(user=admin)}
        cas = (
            (DemandeInscriptionSerializer, 'traite_par', etranger.pk),
            (AnnonceProduitSerializer, 'auteur', etranger.pk),
            (AnnonceProduitSerializer, 'cible_roles', [role_b.pk]),
            (SessionImpersonationSerializer, 'utilisateur_cible', etranger.pk),
            (SessionImpersonationSerializer, 'initiee_par', etranger.pk),
            (SessionImpersonationSerializer, 'consentement_par', etranger.pk),
            (SandboxEnvironmentSerializer, 'cree_par', etranger.pk),
        )
        for cls, champ, valeur in cas:
            with self.subTest(serializer=cls.__name__, champ=champ):
                ser = cls(data={champ: valeur}, partial=True, context=ctx)
                self.assertTrue(ser.is_valid(), ser.errors)
                self.assertNotIn(champ, ser.validated_data)
                self.assertIn(champ, cls.same_company_fields)

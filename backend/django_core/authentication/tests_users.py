"""Tests gestion employés (admin) : poste, avatar, mot de passe.

L'upload réel de la photo passe par MinIO (boto3) — même chemin éprouvé que
le logo d'entreprise. On teste ici la surface API (édition du poste, garde
admin, validation d'upload, réinitialisation de mot de passe), sans dépendre
du conteneur objet pour rester hermétique.
"""
from io import BytesIO
from unittest import mock
from urllib.parse import quote

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ALL_PERMISSIONS,
    RESPONSABLE_PERMISSIONS,
)

User = get_user_model()

# En-tête PNG minimal valide (octets magiques reconnus par _detect_image_type).
_PNG_BYTES = b'\x89PNG\r\n\x1a\n' + b'\x00' * 40


class _FakeMinio:
    """Client MinIO en mémoire : prouve le round-trip upload → fetch sans réseau.

    Stocke les octets par (bucket, key) ; ``get_object`` les rend via un flux
    ``Body`` au contrat boto3 (.read())."""

    def __init__(self, store):
        self._store = store

    def upload_fileobj(self, fileobj, bucket, key, ExtraArgs=None):
        self._store[(bucket, key)] = fileobj.read()

    def get_object(self, Bucket, Key):
        data = self._store[(Bucket, Key)]
        return {'Body': BytesIO(data)}

    def delete_object(self, Bucket, Key):
        self._store.pop((Bucket, Key), None)

    def head_bucket(self, Bucket):
        return {}

    def create_bucket(self, Bucket):
        return {}


class TestEmployeeAdmin(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Emp Co', slug='emp-co')
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True,
        )
        self.admin = User.objects.create_user(
            username='emp_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company,
        )
        self.employee = User.objects.create_user(
            username='emp_one', password='oldpass', role_legacy='normal',
            company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.admin))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_admin_can_edit_poste(self):
        resp = self.api.patch(
            f'/api/django/users/{self.employee.id}/',
            {'poste': 'Commerciale'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.poste, 'Commerciale')
        self.assertEqual(resp.data['poste'], 'Commerciale')

    def test_creation_nom_deja_pris_409_et_rien_cree(self):
        # ERR-ENF11-FUZZ-USERS — corps conforme au schéma, nom en conflit :
        # 409 ``unique_conflict`` (plus un 400), aucun compte créé.
        avant = User.objects.filter(company=self.company).count()
        resp = self.api.post(
            '/api/django/users/', {'username': 'emp_one'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertEqual(resp.json()['error']['code'], 'unique_conflict')
        self.assertEqual(list(resp.json()['error']['fields']), ['username'])
        self.assertEqual(
            User.objects.filter(company=self.company).count(), avant)

    def test_creation_fonction_inconnue_404_meme_avec_doublon(self):
        # api-fuzz-full 28/10 (ENF11) : ``fonction`` bien formée mais absente
        # (+ nom déjà pris) répondait 400 ; l'id inconnu l'emporte → 404.
        avant = User.objects.filter(company=self.company).count()
        for corps in ({'username': 'emp_one', 'fonction': 999999},
                      {'username': 'nouveau_28', 'fonction': 999999}):
            resp = self.api.post('/api/django/users/', corps, format='json')
            self.assertEqual(resp.status_code, 404, (corps, resp.content))
        self.assertEqual(
            User.objects.filter(company=self.company).count(), avant)
        resp = self.api.patch(f'/api/django/users/{self.employee.id}/',
                              {'fonction': 999999}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)  # ENF45 a : mise à jour = 409

    def test_liste_refuse_page_size_non_entier_et_repete(self):
        # La liste est paginée (``core.pagination``) : ``page_size`` non entier
        # ou répété est refusé, comme le schéma le déclare (un seul entier).
        for requete in ('?page_size=null', '?page_size=AAA',
                        '?page_size=null&page_size=null'):
            resp = self.api.get('/api/django/users/' + requete)
            self.assertEqual(resp.status_code, 400, (requete, resp.content))
        self.assertEqual(
            self.api.get('/api/django/users/?page_size=1').status_code, 200)

    def test_admin_can_set_new_password(self):
        # ASEC3 — le mot de passe passe désormais par l'action dédiée (le PATCH
        # générique le refuse : tests_asec3_reinit_mdp).
        resp = self.api.post(
            f'/api/django/users/{self.employee.id}/reinitialiser-mot-de-passe/',
            {'password': 'brandnew-12345'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertTrue(self.employee.check_password('brandnew-12345'))
        # Le mot de passe n'est jamais renvoyé en clair.
        self.assertNotIn('password', resp.data)

    def test_avatar_key_not_writable_via_patch(self):
        resp = self.api.patch(
            f'/api/django/users/{self.employee.id}/',
            {'avatar_key': 'avatars/forged.png'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.avatar_key, '')

    def test_avatar_upload_requires_file(self):
        resp = self.api.post(
            f'/api/django/users/{self.employee.id}/avatar/', {}, format='multipart')
        self.assertEqual(resp.status_code, 400)

    def test_avatar_contenu_refuse_415_et_413(self):
        # ENF11 : le type réel / la taille ne se publient pas au schéma :
        # 415 / 413 déclarés (même corps {"detail"}), jamais un 400.
        faux = SimpleUploadedFile('x.png', b'pas une image 1234567',
                                  content_type='image/png')
        url = f'/api/django/users/{self.employee.id}/avatar/'
        r = self.api.post(url, {'file': faux}, format='multipart')
        self.assertEqual(r.status_code, 415, r.content)
        self.assertIn('Format non supporté', r.json()['detail'])
        gros = SimpleUploadedFile('g.png', _PNG_BYTES + b'0' * (2 * 1024 * 1024),
                                  content_type='image/png')
        r = self.api.post(url, {'file': gros}, format='multipart')
        self.assertEqual(r.status_code, 413, r.content)

    def test_avatar_endpoint_blocks_limited_tier_allows_responsable(self):
        # Gestion des utilisateurs (dont l'avatar) : ouverte à l'Administrateur
        # ET au Responsable (promu), fermée au palier limité.
        commerciale_role = Role.objects.create(
            company=self.company, nom='Commerciale',
            permissions=['crm_voir', 'ventes_voir'], est_systeme=False,
        )
        commerciale = User.objects.create_user(
            username='emp_comm', password='x', role=commerciale_role,
            company=self.company,
        )
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(commerciale)}')
        resp = api.post(
            f'/api/django/users/{self.employee.id}/avatar/', {}, format='multipart')
        self.assertEqual(resp.status_code, 403)

        # Le Responsable est autorisé : 400 (aucun fichier) prouve que la garde
        # de permission est passée.
        resp_role = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=RESPONSABLE_PERMISSIONS, est_systeme=True,
        )
        resp_user = User.objects.create_user(
            username='emp_resp', password='x', role=resp_role,
            company=self.company,
        )
        api2 = APIClient()
        api2.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(resp_user)}')
        resp2 = api2.post(
            f'/api/django/users/{self.employee.id}/avatar/', {}, format='multipart')
        self.assertEqual(resp2.status_code, 400)

    def test_user_serializer_exposes_avatar_url_field(self):
        resp = self.api.get(f'/api/django/users/{self.employee.id}/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('avatar_url', resp.data)
        self.assertIn('poste', resp.data)

    # ── T-U13 : la photo de profil se téléverse ET se RÉAFFICHE ─────────────
    def _upload_png(self, store, *, name='photo.png'):
        """Téléverse un PNG via l'endpoint avatar avec un MinIO en mémoire."""
        fake = _FakeMinio(store)
        upload = SimpleUploadedFile(name, _PNG_BYTES, content_type='image/png')
        with mock.patch('authentication.avatars.get_minio_client',
                        return_value=fake), \
             mock.patch('authentication.avatars.ensure_uploads_bucket'):
            return self.api.post(
                f'/api/django/users/{self.employee.id}/avatar/',
                {'file': upload}, format='multipart')

    def test_avatar_url_is_reachable_same_origin_not_internal_minio(self):
        """RÉGRESSION T-U13 — bug racine : ``avatar_url`` pointait sur l'hôte
        INTERNE MinIO (``minio:9000``), injoignable depuis le navigateur. La
        photo ne s'affichait jamais (initiales seules). L'URL doit désormais
        être un chemin de MÊME ORIGINE vers le proxy Django."""
        store = {}
        resp = self._upload_png(store)
        self.assertEqual(resp.status_code, 200, resp.data)
        url = resp.data['avatar_url']
        self.assertIsNotNone(url)
        # Chemin relatif de même origine — jamais l'hôte interne MinIO.
        self.assertTrue(url.startswith('/api/django/users/avatar-image/'), url)
        self.assertNotIn('minio', url)
        self.assertNotIn(':9000', url)  # le port MinIO, pas un « 9000 » tiré au hasard dans la clé
        self.assertNotIn('http://', url)
        # La clé stockée est bien transportée (encodée) dans l'URL.
        self.employee.refresh_from_db()
        self.assertTrue(self.employee.avatar_key.startswith('avatars/'))
        self.assertIn(quote(self.employee.avatar_key, safe=''), url)

    def test_avatar_upload_then_fetch_renders_stored_bytes(self):
        """Chaîne complète : upload → clé stockée → URL atteignable → octets
        servis. Le proxy renvoie l'image avec un type MIME image."""
        store = {}
        resp = self._upload_png(store)
        self.assertEqual(resp.status_code, 200, resp.data)
        url = resp.data['avatar_url']

        fake = _FakeMinio(store)
        with mock.patch('authentication.avatars.get_minio_client',
                        return_value=fake):
            img = self.api.get(url)
        self.assertEqual(img.status_code, 200)
        self.assertTrue(img['Content-Type'].startswith('image/'), img)
        self.assertEqual(img.content, _PNG_BYTES)

    def test_sca42_new_avatar_key_is_company_prefixed(self):
        """SCA42 — la clé du NOUVEL upload est préfixée par la société
        (``avatars/{company_id}/{uuid}.ext``), pas plate. Isole le stockage
        objet par tenant (motif ERR75)."""
        store = {}
        resp = self._upload_png(store)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        key = self.employee.avatar_key
        self.assertTrue(
            key.startswith(f'avatars/{self.company.id}/'),
            f'clé non préfixée société : {key}')

    def test_sca42_old_flat_avatar_key_still_served(self):
        """SCA42 — un objet DÉJÀ stocké sous une clé PLATE (ancien format
        ``avatars/{uuid}.png``) reste servi : la lecture utilise la clé
        STOCKÉE, aucune migration de données n'est requise."""
        old_key = 'avatars/legacyflatkey.png'
        store = {('erp-uploads', old_key): _PNG_BYTES}
        self.employee.avatar_key = old_key
        self.employee.save(update_fields=['avatar_key'])
        url = f'/api/django/users/avatar-image/?key={quote(old_key, safe="")}'
        fake = _FakeMinio(store)
        with mock.patch('authentication.avatars.get_minio_client',
                        return_value=fake):
            img = self.api.get(url)
        self.assertEqual(img.status_code, 200)
        self.assertEqual(img.content, _PNG_BYTES)

    def test_avatar_image_requires_authentication(self):
        store = {}
        self._upload_png(store)
        self.employee.refresh_from_db()
        key = self.employee.avatar_key
        anon = APIClient()
        resp = anon.get(
            f'/api/django/users/avatar-image/?key={quote(key, safe="")}')
        self.assertEqual(resp.status_code, 401)

    def test_avatar_image_rejects_non_avatar_key(self):
        """Le proxy ne relaie JAMAIS un objet hors du préfixe ``avatars/`` —
        pas de lecture arbitraire du bucket (logos, signatures, pièces jointes)."""
        for bad in ('logos/secret.png', 'avatars/../logos/x.png', '', 'x.png'):
            resp = self.api.get(
                '/api/django/users/avatar-image/?key=' + quote(bad, safe=''))
            self.assertEqual(resp.status_code, 404, bad)

    def test_avatar_image_open_to_limited_tier_authenticated_user(self):
        """La photo s'affiche partout (sélecteur de responsable côté
        Commerciale, kanban…), donc le PROXY de lecture est ouvert à tout
        utilisateur authentifié — même si l'écran Utilisateurs reste admin."""
        store = {}
        self._upload_png(store)
        self.employee.refresh_from_db()
        key = self.employee.avatar_key
        viewer_role = Role.objects.create(
            company=self.company, nom='Commerciale',
            permissions=['crm_voir'], est_systeme=False)
        viewer = User.objects.create_user(
            username='emp_view', password='x', role=viewer_role,
            company=self.company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(viewer)}')
        fake = _FakeMinio(store)
        with mock.patch('authentication.avatars.get_minio_client',
                        return_value=fake):
            resp = api.get(
                f'/api/django/users/avatar-image/?key={quote(key, safe="")}')
        self.assertEqual(resp.status_code, 200)

    def test_la_photo_d_une_autre_societe_reste_introuvable(self):
        """TR-09 — connaître la clé ne suffit pas : la photo d'un compte d'une
        autre société répond 404, comme une photo absente ; les siens la voient."""
        ailleurs = Company.objects.create(nom='Ailleurs', slug='avatar-ailleurs')
        cles = (f'avatars/{ailleurs.id}/photo.png', 'avatars/ancienne.png')
        store = {('erp-uploads', cle): _PNG_BYTES for cle in cles}
        with mock.patch('authentication.avatars.get_minio_client',
                        return_value=_FakeMinio(store)):
            for rang, cle in enumerate(cles):
                with self.subTest(cle=cle):
                    voisin = User.objects.create_user(
                        username=f'avatar_voisin{rang}', password='x',
                        company=ailleurs, avatar_key=cle)
                    url = f'/api/django/users/avatar-image/?key={quote(cle, safe="")}'
                    resp = self.api.get(url)
                    self.assertEqual(resp.status_code, 404)
                    self.assertEqual(resp.data, {'detail': 'Photo introuvable.'})
                    api = APIClient()
                    api.force_authenticate(voisin)
                    self.assertEqual(api.get(url).status_code, 200)


class TestRoleAssignmentN103(TestCase):
    """Régression N103 : un Directeur ET un Administrateur doivent pouvoir
    lister utilisateurs + rôles et changer FACILEMENT le rôle de n'importe quel
    utilisateur (persistant, effectif immédiatement), et assigner un superviseur.
    Le palier limité (Viewer/Commercial) reste bloqué (aucun affaiblissement).

    Cause racine : le palier de menu dérivait du nom + ``est_systeme`` du rôle.
    Un Directeur/Administrateur réel dont la ligne Role a dérivé (mapping
    rétroactif laissant ``est_systeme=False``) résolvait au palier limité → 403
    sur /users/ et /roles/ → l'écran ne chargeait plus → impossible de changer
    les rôles. Le palier dérive désormais d'abord du signal ``roles_gerer``."""

    def setUp(self):
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS,
            ADMIN_PERMISSIONS,
            COMMERCIAL_PERMISSIONS,
            VIEWER_PERMISSIONS,
        )
        self.company = Company.objects.create(nom='N103 Co', slug='n103-co')
        self.directeur_role = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS), est_systeme=True)
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(ADMIN_PERMISSIONS), est_systeme=True)
        self.commercial_role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS), est_systeme=True)
        self.viewer_role = Role.objects.create(
            company=self.company, nom='Viewer',
            permissions=list(VIEWER_PERMISSIONS), est_systeme=True)

        # Propriétaire Directeur + un second admin (pour que rétrograder un admin
        # ne soit jamais bloqué par la garde « dernier propriétaire »).
        self.directeur = User.objects.create_user(
            username='dir', password='x', role=self.directeur_role,
            role_legacy='admin', company=self.company, is_protected=True)
        self.administrateur = User.objects.create_user(
            username='adm', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company)
        # Cible ordinaire dont on change le rôle.
        self.employee = User.objects.create_user(
            username='emp', password='x', role=self.commercial_role,
            role_legacy='normal', company=self.company)

    def _client_for(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    # ── Endpoints atteignables par Directeur ET Administrateur ──────────────
    def test_directeur_reaches_users_and_roles(self):
        api = self._client_for(self.directeur)
        self.assertEqual(api.get('/api/django/users/').status_code, 200)
        self.assertEqual(api.get('/api/django/roles/').status_code, 200)

    def test_administrateur_reaches_users_and_roles(self):
        api = self._client_for(self.administrateur)
        self.assertEqual(api.get('/api/django/users/').status_code, 200)
        self.assertEqual(api.get('/api/django/roles/').status_code, 200)

    # ── Changement de rôle par Directeur ET Administrateur ──────────────────
    def test_directeur_can_change_user_role(self):
        api = self._client_for(self.directeur)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'role': self.viewer_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.role_id, self.viewer_role.id)

    def test_administrateur_can_change_user_role(self):
        api = self._client_for(self.administrateur)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'role': self.viewer_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.role_id, self.viewer_role.id)

    def test_admin_can_promote_user_to_admin_role(self):
        # Promotion vers un rôle admin : doit passer et réaligner le palier.
        api = self._client_for(self.directeur)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'role': self.admin_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.role_id, self.admin_role.id)
        self.assertEqual(self.employee.role_legacy, 'admin')
        self.assertEqual(self.employee.menu_tier, 'admin')

    def test_admin_can_demote_other_admin_role(self):
        # Rétrograder un admin qui n'est PAS le dernier propriétaire : autorisé.
        api = self._client_for(self.directeur)
        resp = api.patch(f'/api/django/users/{self.administrateur.id}/',
                         {'role': self.commercial_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.administrateur.refresh_from_db()
        self.assertEqual(self.administrateur.role_id, self.commercial_role.id)

    # ── Cause racine : Directeur dérivé (est_systeme=False) garde l'accès ────
    def test_drifted_directeur_still_admin_tier_and_reaches_endpoints(self):
        # Reproduit l'état laissé par le mapping rétroactif : la ligne Role
        # « Directeur » est restée est_systeme=False.
        self.directeur_role.est_systeme = False
        self.directeur_role.save(update_fields=['est_systeme'])
        self.directeur.refresh_from_db()
        self.assertEqual(self.directeur.menu_tier, 'admin')
        api = self._client_for(self.directeur)
        self.assertEqual(api.get('/api/django/users/').status_code, 200)
        self.assertEqual(api.get('/api/django/roles/').status_code, 200)
        # Et il peut toujours changer un rôle.
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'role': self.viewer_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    # ── Assignation du superviseur (Paramètres → Équipe) ────────────────────
    def test_admin_can_assign_supervisor(self):
        api = self._client_for(self.directeur)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'supervisor': self.administrateur.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.supervisor_id, self.administrateur.id)
        self.assertEqual(resp.data['supervisor'], self.administrateur.id)

    def test_admin_can_clear_supervisor(self):
        self.employee.supervisor = self.administrateur
        self.employee.save(update_fields=['supervisor'])
        api = self._client_for(self.directeur)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'supervisor': None}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.employee.refresh_from_db()
        self.assertIsNone(self.employee.supervisor_id)

    # ── Négatif : le palier limité reste bloqué (aucun affaiblissement) ─────
    def test_viewer_blocked_from_users_and_roles(self):
        viewer = User.objects.create_user(
            username='vw', password='x', role=self.viewer_role,
            company=self.company)
        api = self._client_for(viewer)
        self.assertEqual(api.get('/api/django/users/').status_code, 403)
        self.assertEqual(api.get('/api/django/roles/').status_code, 403)
        resp = api.patch(f'/api/django/users/{self.employee.id}/',
                         {'role': self.admin_role.id}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_commercial_blocked_from_users_and_roles(self):
        commercial = User.objects.create_user(
            username='cm', password='x', role=self.commercial_role,
            company=self.company)
        api = self._client_for(commercial)
        self.assertEqual(api.get('/api/django/users/').status_code, 403)
        self.assertEqual(api.get('/api/django/roles/').status_code, 403)


class TestSystemRoleSeedingSelfHealsN103(TestCase):
    """N103 : le seeding des rôles système est auto-réparateur — une ligne du
    même nom laissée ``est_systeme=False`` est promue, pour qu'un Directeur/
    Administrateur ne reste jamais coincé au palier limité."""

    def test_init_roles_promotes_drifted_system_role(self):
        from django.core.management import call_command
        company = Company.objects.create(nom='Heal Co', slug='heal-co')
        # Ligne « Directeur » préexistante, mais est_systeme=False (dérive).
        drifted = Role.objects.create(
            company=company, nom='Directeur',
            permissions=['crm_voir'], est_systeme=False)
        owner = User.objects.create_user(
            username='healowner', password='x', role=drifted,
            role_legacy='admin', company=company, is_protected=True)

        call_command('init_roles')

        drifted.refresh_from_db()
        self.assertTrue(drifted.est_systeme)
        self.assertIn('roles_gerer', drifted.permissions)
        owner.refresh_from_db()
        self.assertEqual(owner.menu_tier, 'admin')


class TestRoleAssignmentGuards(TestCase):
    """ERR21 : l'assignation d'un ``role`` à un utilisateur est validée — le
    rôle doit appartenir à l'entreprise de l'assignateur, et seul un
    administrateur peut octroyer un rôle de palier admin (anti-escalade)."""

    def setUp(self):
        self.company = Company.objects.create(nom='Assign Co', slug='assign-co')
        self.other = Company.objects.create(nom='Autre Co', slug='autre-assign')
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.resp_role = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=RESPONSABLE_PERMISSIONS, est_systeme=True)
        self.foreign_admin_role = Role.objects.create(
            company=self.other, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.admin = User.objects.create_user(
            username='ra_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company)
        # Responsable (palier promu, non-admin) : porte ``users_voir`` donc passe
        # IsAdminOrResponsableTier, mais n'est PAS admin (pas de roles_gerer).
        self.resp = User.objects.create_user(
            username='ra_resp', password='x', role=self.resp_role,
            role_legacy='responsable', company=self.company)
        self.target = User.objects.create_user(
            username='ra_target', password='x', role_legacy='normal',
            company=self.company)

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_responsable_cannot_grant_admin_role(self):
        resp = self._api(self.resp).patch(
            f'/api/django/users/{self.target.id}/',
            {'role': self.admin_role.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.target.refresh_from_db()
        self.assertNotEqual(self.target.role_id, self.admin_role.id)

    def test_admin_can_grant_admin_role(self):
        resp = self._api(self.admin).patch(
            f'/api/django/users/{self.target.id}/',
            {'role': self.admin_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.target.refresh_from_db()
        self.assertEqual(self.target.role_id, self.admin_role.id)

    def test_cannot_assign_foreign_company_role(self):
        resp = self._api(self.admin).patch(
            f'/api/django/users/{self.target.id}/',
            {'role': self.foreign_admin_role.id}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.target.refresh_from_db()
        self.assertNotEqual(self.target.role_id, self.foreign_admin_role.id)

    def test_responsable_can_grant_non_admin_role(self):
        resp = self._api(self.resp).patch(
            f'/api/django/users/{self.target.id}/',
            {'role': self.resp_role.id}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.target.refresh_from_db()
        self.assertEqual(self.target.role_id, self.resp_role.id)


class TestTelephoneDuCompte(TestCase):
    """Le numéro du compte : saisi par le Directeur (création, modification) ou
    par l'employé lui-même dans « Mes préférences », validé côté serveur."""

    def setUp(self):
        self.company = Company.objects.create(nom='Tel Co', slug='tel-co')
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True,
        )
        self.admin = User.objects.create_user(
            username='tel_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company,
        )
        self.employee = User.objects.create_user(
            username='tel_one', password='x', role_legacy='normal',
            company=self.company,
        )

    def api(self, user):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return client

    def numero(self, user):
        user.refresh_from_db()
        return user.phone_number

    def test_le_directeur_le_saisit_a_la_creation(self):
        resp = self.api(self.admin).post('/api/django/users/', {
            'username': 'tel_neuf', 'password': 'Nouv-Compte-2026!',
            'phone_number': '06 61 00 06 14'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            User.objects.get(username='tel_neuf').phone_number, '0661000614')

    def test_le_directeur_le_modifie_puis_l_efface(self):
        url = f'/api/django/users/{self.employee.id}/'
        api = self.api(self.admin)
        resp = api.patch(
            url, {'phone_number': '+212 (6) 61-85.04.10'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['phone_number'], '+212661850410')
        resp = api.patch(url, {'phone_number': ''}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(self.numero(self.employee))

    def test_format_refuse_avec_un_message_clair(self):
        for saisie in ('mon numéro', '12', '0661 85 04 10 / 0522', '1' * 20):
            with self.subTest(saisie=saisie):
                for client, verbe, url in (
                        (self.api(self.admin), 'patch',
                         f'/api/django/users/{self.employee.id}/'),
                        (self.api(self.employee), 'patch',
                         '/api/django/auth/me/telephone/')):
                    resp = getattr(client, verbe)(
                        url, {'phone_number': saisie}, format='json')
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertIn(
                        'Numéro de téléphone invalide',
                        str(resp.data['phone_number']))
                self.assertFalse(self.numero(self.employee))

    def test_l_employe_saisit_le_sien_et_lui_seul(self):
        api = self.api(self.employee)
        resp = api.patch('/api/django/auth/me/telephone/', {
            'phone_number': '06 12 00 00 01', 'id': self.admin.id},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data, {'phone_number': '0612000001'})
        self.assertEqual(self.numero(self.employee), '0612000001')
        self.assertIsNone(self.numero(self.admin))
        self.assertEqual(
            api.get('/api/django/auth/me/').data['phone_number'], '0612000001')
        resp = api.patch('/api/django/auth/me/telephone/',
                         {'phone_number': None}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertIsNone(self.numero(self.employee))

    def test_le_compte_portail_est_refuse(self):
        portail = User.objects.create_user(
            username='tel_portail', password='x', company=self.company,
            portee=User.PORTEE_PORTAIL_CLIENT, portail_client_id=424242)
        resp = self.api(portail).patch(
            '/api/django/auth/me/telephone/',
            {'phone_number': '0612000002'}, format='json')
        self.assertEqual(resp.status_code, 403, resp.data)
        self.assertIsNone(self.numero(portail))

    def test_corps_vide_refuse_et_anonyme_ecarte(self):
        resp = self.api(self.employee).patch(
            '/api/django/auth/me/telephone/', {}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        resp = APIClient().patch(
            '/api/django/auth/me/telephone/', {'phone_number': ''},
            format='json')
        self.assertEqual(resp.status_code, 401)


class TestAccompagneDansMe(TestCase):
    """D-14 — /auth/me/ dit si ce compte accompagne quelqu'un : l'écran ne
    demande ``prise-en-main/suivi/`` (403 sinon) que dans ce cas."""

    def setUp(self):
        self.company = Company.objects.create(nom='Acc Co', slug='acc-co')
        self.referent, self.employe = [
            User.objects.create_user(
                username=nom, password='x', role_legacy='normal',
                company=self.company)
            for nom in ('acc_referent', 'acc_employe')]
        self.accord = apps.get_model('onboarding', 'PriseEnMainAccord')

    def accompagne(self, user):
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return client.get('/api/django/auth/me/').data['accompagne']

    def test_vrai_pour_le_seul_referent_d_un_accord_en_cours(self):
        self.assertIs(self.accompagne(self.referent), False)
        accord = self.accord.objects.create(
            company=self.company, user=self.employe, referent=self.referent,
            accorde=True)
        self.assertIs(self.accompagne(self.referent), True)
        self.assertIs(self.accompagne(self.employe), False)
        accord.accorde = False
        accord.save()
        self.assertIs(self.accompagne(self.referent), False)

    def test_un_employe_desactive_ne_compte_plus(self):
        self.accord.objects.create(
            company=self.company, user=self.employe, referent=self.referent,
            accorde=True)
        self.employe.is_active = False
        self.employe.save()
        self.assertIs(self.accompagne(self.referent), False)

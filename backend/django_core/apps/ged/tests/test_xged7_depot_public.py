"""XGED7 — Lien public de DÉPÔT (upload-request).

Couvre :
  * un visiteur dépose un fichier via le lien public → apparaît dans le bon
    dossier, sans visibilité sur le contenu existant (isolation) ;
  * lien expiré/quota épuisé → 410 ;
  * jeton inconnu/révoqué → 404 ;
  * scoping société de la gestion (DepotPublicViewSet).
"""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.ged import services
from apps.ged.models import Cabinet, Document, DepotPublic, Folder

User = get_user_model()

_PDF_BYTES = (
    b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class XGed7Base(TestCase):
    def setUp(self):
        self.co_a = make_company('xged7-a', 'Xged7 A')
        self.admin_a = make_user(self.co_a, 'xged7-admin-a', 'admin')
        self.cab_a = Cabinet.objects.create(company=self.co_a, nom='Admin')
        self.folder_a = Folder.objects.create(
            company=self.co_a, cabinet=self.cab_a, nom='Pièces clients')
        # Document PRÉEXISTANT — ne doit jamais être visible via le dépôt public.
        self.doc_existant = Document.objects.create(
            company=self.co_a, folder=self.folder_a, nom='Secret interne')


class ServiceDepositTests(XGed7Base):
    def test_deposer_via_lien_public_creates_document(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a, created_by=self.admin_a)
        doc = services.deposer_via_lien_public(
            depot, file_key='attachments/x.pdf', filename='cin.pdf',
            size=1234, mime='application/pdf',
            uploader_nom='Karim', uploader_email='karim@x.com')
        self.assertEqual(doc.folder_id, self.folder_a.pk)
        self.assertEqual(doc.custom_data['uploader_nom'], 'Karim')
        depot.refresh_from_db()
        self.assertEqual(depot.depots_effectues, 1)
        self.assertEqual(depot.octets_deposes, 1234)

    def test_quota_fichiers_exhausted_rejects(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a, quota_fichiers=1)
        services.deposer_via_lien_public(
            depot, file_key='a.pdf', filename='a.pdf', size=10,
            mime='application/pdf')
        depot.refresh_from_db()
        with self.assertRaises(ValueError):
            services.deposer_via_lien_public(
                depot, file_key='b.pdf', filename='b.pdf', size=10,
                mime='application/pdf')

    def test_resolve_expired_returns_expire(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a,
            expires_at=timezone.now() - timedelta(days=1))
        statut, resolved = services.resolve_depot_public(depot.token)
        self.assertEqual(statut, services.DEPOT_EXPIRE)
        self.assertIsNone(resolved)

    def test_resolve_unknown_token_returns_introuvable(self):
        statut, resolved = services.resolve_depot_public('does-not-exist')
        self.assertEqual(statut, services.DEPOT_INTROUVABLE)
        self.assertIsNone(resolved)

    def test_revoked_link_is_introuvable(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a)
        services.revoke_depot_public(depot)
        statut, _ = services.resolve_depot_public(depot.token)
        self.assertEqual(statut, services.DEPOT_INTROUVABLE)


class MemeFichierTests(XGed7Base):
    def envoyer(self, depot, contenu=_PDF_BYTES):
        return APIClient().post(f'/api/django/ged/depot/{depot.token}/', {
            'file': SimpleUploadedFile('cin.pdf', contenu, 'application/pdf')}, format='multipart')

    def test_reessayer_apres_une_reponse_perdue_ne_double_pas(self):
        depot, autre = (services.create_depot_public(
            folder=self.folder_a, company=self.co_a, created_by=self.admin_a, quota_fichiers=3) for _ in range(2))
        premier = self.envoyer(depot)
        self.assertEqual((premier.status_code, premier.data['quota_fichiers_restant']), (201, 2))
        encore = self.envoyer(depot)
        self.assertEqual((encore.status_code, encore.data), (200, premier.data))
        # Un autre contenu compte ; un autre lien ne dit rien de ce que le premier a reçu.
        self.assertEqual(self.envoyer(depot, _PDF_BYTES + b' ').data['quota_fichiers_restant'], 1)
        ailleurs = self.envoyer(autre)
        self.assertEqual(ailleurs.status_code, 201)
        self.assertNotEqual(ailleurs.data['document'], premier.data['document'])
        self.assertEqual(APIClient().get(f'/api/django/ged/depot/{depot.token}/').data['deja_recus'], 2)
        # Jeté par le bureau, il se redépose.
        Document.objects.filter(pk=premier.data['document']).update(supprime_le=timezone.now())
        self.assertEqual(self.envoyer(depot).status_code, 201)
        # Lien rempli : on dit qu'il l'est, et le dernier fichier renvoyé est reconnu.
        self.assertEqual(self.envoyer(depot).status_code, 200)
        ferme = APIClient().get(f'/api/django/ged/depot/{depot.token}/')
        self.assertEqual((ferme.status_code, ferme.data['code'], ferme.data['deja_recus']), (410, 'rempli', 3))
        self.assertEqual(self.envoyer(depot, _PDF_BYTES + b'x').status_code, 410)
        # Échu, il ne dit plus combien il a reçu.
        DepotPublic.objects.filter(pk=depot.pk).update(expires_at=timezone.now() - timedelta(days=1))
        self.assertNotIn('code', APIClient().get(f'/api/django/ged/depot/{depot.token}/').data)

    def test_le_meme_fichier_envoye_deux_fois_a_la_fois_arrive_une_fois(self):
        from apps.ged import views
        vrai = views.store_attachment
        for quota in (3, 1):
            pendant = []
            depot = services.create_depot_public(
                folder=self.folder_a, company=self.co_a, created_by=self.admin_a, quota_fichiers=quota)

            def rangement(file, **options):
                if not pendant:  # le second envoi passe pendant que le premier se range
                    pendant.append(None)
                    pendant[0] = self.envoyer(depot)
                return vrai(file, **options)
            with self.subTest(quota=quota), mock.patch.object(views, 'store_attachment', rangement):
                premier = self.envoyer(depot)
                self.assertEqual(premier.data['document'], pendant[0].data['document'])
                self.assertEqual((premier.data['deja_recus'], premier.data['quota_fichiers_restant']), (1, quota - 1))


class LiensOuvertsTests(XGed7Base):
    """DT-04 — ce que l'écran « Liens ouverts » lit et coupe."""

    def lignes(self, user, chemin='depots-publics/'):
        resp = auth(user).get(f'/api/django/ged/{chemin}')
        self.assertEqual(resp.status_code, 200)
        return resp.data['results'] if isinstance(resp.data, dict) else resp.data

    def test_dt04_depot_cree_liste_puis_coupe(self):
        api = auth(self.admin_a)
        cree = api.post('/api/django/ged/depots-publics/',
                        {'folder': self.folder_a.pk}, format='json')
        self.assertEqual(cree.status_code, 201)
        ligne = [x for x in self.lignes(self.admin_a) if x['id'] == cree.data['id']]
        self.assertEqual([x['is_accessible'] for x in ligne], [True])
        url = f"/api/django/ged/depot/{cree.data['token']}/"
        self.assertEqual(APIClient().get(url).status_code, 200)
        coupe = api.post(
            f"/api/django/ged/depots-publics/{cree.data['id']}/revoquer/")
        self.assertEqual(coupe.status_code, 200)
        self.assertFalse(coupe.data['is_accessible'])
        public = APIClient().get(url)
        self.assertEqual(public.status_code, 404)
        self.assertIn('révoqué', public.data['detail'])

    def test_dt03_depot_sans_date_dure_trente_jours_puis_se_ferme(self):
        """D-PP-12 — rien de réglé : 30 jours ; passée, la page refuse ; la
        date se change sur le lien."""
        api = auth(self.admin_a)
        cree = api.post('/api/django/ged/depots-publics/',
                        {'folder': self.folder_a.pk}, format='json')
        self.assertEqual(cree.status_code, 201)
        depot = DepotPublic.objects.get(pk=cree.data['id'])
        self.assertIsNotNone(depot.expires_at)
        reste = depot.expires_at - timezone.now()
        self.assertTrue(timedelta(days=29) < reste <= timedelta(days=31), reste)
        lien = f'/api/django/ged/depots-publics/{depot.pk}/'
        public = f'/api/django/ged/depot/{depot.token}/'
        for jours, attendu in ((-1, 410), (7, 200)):
            change = api.patch(lien, {
                'expires_at': (timezone.now() + timedelta(days=jours)).isoformat(),
            }, format='json')
            self.assertEqual(change.status_code, 200, change.content)
            self.assertEqual(APIClient().get(public).status_code, attendu)

    def test_dt04_depot_d_un_dossier_illisible_non_liste(self):
        """Un dépôt vise un dossier : qui ne lit pas ce dossier ne voit ni son
        nom ni son lien (même règle que les partages, ADOC6)."""
        from apps.ged.models import AclGed
        from apps.roles.models import Role
        reserve = Folder.objects.create(
            company=self.co_a, cabinet=self.cab_a, nom='Paie')
        AclGed.objects.create(
            company=self.co_a, folder=reserve, niveau='lecture',
            role=Role.objects.create(company=self.co_a, nom='RH dt04'))
        ouvert = services.create_depot_public(
            folder=self.folder_a, company=self.co_a, created_by=self.admin_a)
        ferme = services.create_depot_public(
            folder=reserve, company=self.co_a, created_by=self.admin_a)
        lecteur = User.objects.create_user(
            username='dt04-lecteur', password='x', company=self.co_a,
            role=Role.objects.create(
                company=self.co_a, nom='Lecteur dt04', permissions=['ged_voir']))
        self.assertEqual([x['id'] for x in self.lignes(lecteur)], [ouvert.pk])
        self.assertEqual({x['id'] for x in self.lignes(self.admin_a)},
                         {ouvert.pk, ferme.pk})


class PublicEndpointTests(XGed7Base):
    def test_get_returns_message_without_leaking_existing_documents(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a, message='Merci de déposer votre CIN')
        api = APIClient()
        resp = api.get(f'/api/django/ged/depot/{depot.token}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['message'], 'Merci de déposer votre CIN')
        self.assertNotIn('documents', resp.data)

    def test_dt19_dit_qui_demande_quels_formats_et_quelle_taille(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a)
        url = f'/api/django/ged/depot/{depot.token}/'
        lu = APIClient().get(url).data
        self.assertEqual(lu['societe'], self.co_a.nom)
        self.assertEqual(lu['formats'], [
            'application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
        self.assertEqual(lu['taille_max_octets'], 10 * 1024 * 1024)
        self.assertEqual(lu['expires_at'], depot.expires_at)
        depot.quota_octets, depot.octets_deposes = 3000, 1000
        depot.save(update_fields=['quota_octets', 'octets_deposes'])
        self.assertEqual(APIClient().get(url).data['taille_max_octets'], 2000)

    def test_post_deposits_file(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a)
        api = APIClient()
        from django.core.files.uploadedfile import SimpleUploadedFile
        upload = SimpleUploadedFile('x.pdf', _PDF_BYTES, content_type='application/pdf')
        resp = api.post(
            f'/api/django/ged/depot/{depot.token}/',
            {'file': upload, 'nom': 'Visiteur', 'email': 'v@x.com'},
            format='multipart')
        self.assertEqual(resp.status_code, 201)
        self.assertTrue(
            Document.objects.filter(pk=resp.data['document']).exists())

    def test_unknown_token_404(self):
        api = APIClient()
        resp = api.get('/api/django/ged/depot/unknown-token/')
        self.assertEqual(resp.status_code, 404)

    def test_expired_link_410(self):
        depot = services.create_depot_public(
            folder=self.folder_a, company=self.co_a,
            expires_at=timezone.now() - timedelta(days=1))
        api = APIClient()
        resp = api.get(f'/api/django/ged/depot/{depot.token}/')
        self.assertEqual(resp.status_code, 410)


class GestionViewsetTests(XGed7Base):
    def test_jeton_reserve_au_createur_et_admin(self):
        """ALEC36 (C-ALEC-033) — le Commercial livré ne relit pas le `token`
        d'un lien de dépôt créé par un Directeur ; le Directeur, si."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        roles = dict(CANONICAL_SYSTEM_ROLES)

        def compte(nom):
            role = Role.objects.create(company=self.co_a, nom=nom,
                                       permissions=list(roles[nom]))
            return User.objects.create_user(
                username=f'alec36-{nom}', password='x', company=self.co_a,
                role=role)

        directeur, commercial = compte('Directeur'), compte('Commercial')
        cree = auth(directeur).post('/api/django/ged/depots-publics/', {
            'folder': self.folder_a.pk}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        self.assertIn('token', cree.data)
        for user, voit in ((commercial, False), (directeur, True)):
            api = auth(user)
            liste = api.get('/api/django/ged/depots-publics/').data
            lignes = liste['results'] if isinstance(liste, dict) else liste
            detail = api.get(
                f"/api/django/ged/depots-publics/{cree.data['id']}/").data
            for ligne in (lignes[0], detail):
                self.assertEqual('token' in ligne, voit, user.username)

    def test_create_and_revoke(self):
        api = auth(self.admin_a)
        resp = api.post('/api/django/ged/depots-publics/', {
            'folder': self.folder_a.pk, 'message': 'Envoyez vos pièces',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        depot_id = resp.data['id']
        self.assertTrue(DepotPublic.objects.filter(
            pk=depot_id, company=self.co_a, created_by=self.admin_a).exists())
        resp2 = api.post(f'/api/django/ged/depots-publics/{depot_id}/revoquer/')
        self.assertEqual(resp2.status_code, 200)
        self.assertFalse(resp2.data['actif'])

"""ADOC6 — les liens publics GED respectent l'ACL et la corbeille.

Rejoue les sondes #41/#49 de l'audit documents (2026-10-05) : un employé
« normal » lisait le jeton d'un partage d'un document du coffre d'autrui ; un
responsable partageait un document qu'il ne voit pas (201) ; un PATCH
réactivait un lien révoqué ; un document en corbeille restait servi (200).
"""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.ged import selectors, services
from apps.ged import views as vues
from apps.ged.models import (
    DepotPublic,
    Cabinet, Coffre, Document, DocumentVersion, ExigenceDossier, Folder, JournalAcces, PartageGed,
)
from authentication.models import Company

User = get_user_model()
BASE = '/api/django/ged/'
PDF = b'%PDF-1.4\n%%EOF'


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def lignes(resp):
    data = resp.data
    return data['results'] if isinstance(data, dict) and 'results' in data else data


class PartagesPublicsTests(TestCase):
    def setUp(self):
        self.co = Company.objects.get_or_create(
            slug='adoc6', defaults={'nom': 'ADOC6'})[0]
        self.admin = User.objects.create_user(
            username='adoc6-admin', password='x', company=self.co,
            role_legacy='admin')
        self.emp1 = User.objects.create_user(
            username='adoc6-emp1', password='x', company=self.co,
            role_legacy='normal')
        self.emp2 = User.objects.create_user(
            username='adoc6-emp2', password='x', company=self.co,
            role_legacy='normal')
        self.resp = User.objects.create_user(
            username='adoc6-resp', password='x', company=self.co,
            role_legacy='responsable')
        cab = Cabinet.objects.create(company=self.co, nom='Cab')
        folder = Folder.objects.create(company=self.co, cabinet=cab, nom='R')
        coffre = Coffre.objects.create(
            company=self.co, nom='Coffre emp1', proprietaire=self.emp1)
        self.doc_secret = Document.objects.create(
            company=self.co, folder=folder, coffre=coffre, nom='Secret')
        self.partage_secret = services.create_partage(
            document=self.doc_secret, company=self.co, created_by=self.admin)
        self.doc_public = Document.objects.create(
            company=self.co, folder=folder, nom='Public')
        DocumentVersion.objects.create(
            company=self.co, document=self.doc_public, version=1,
            file_key='attachments/p.pdf', filename='p.pdf', size=len(PDF),
            mime='application/pdf')
        self.partage_public = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin)

    def test_jeton_masque(self):
        resp = auth(self.emp2).get(f'{BASE}partages/')
        self.assertEqual(resp.status_code, 200)
        rows = lignes(resp)
        ids = [r['id'] for r in rows]
        self.assertNotIn(self.partage_secret.pk, ids)
        self.assertNotIn(self.partage_secret.token, str(resp.content))
        ligne = next(r for r in rows if r['id'] == self.partage_public.pk)
        self.assertNotIn('token', ligne)
        self.assertNotIn('public_url', ligne)
        # Le créateur (admin) voit toujours le jeton.
        resp = auth(self.admin).get(f'{BASE}partages/')
        ligne = next(r for r in lignes(resp) if r['id'] == self.partage_public.pk)
        self.assertEqual(ligne['token'], self.partage_public.token)

    def test_dt02_liste_refusee_sans_droit_du_module(self):
        """DT-02 — un rôle sans aucun code du module Documents ne lit ni les
        noms ni les échéances des partages ; avec ``ged_voir``, il les lit."""
        from apps.roles.models import Role
        for nom, codes, attendu in (('Sans GED', ['stock_voir'], 403),
                                    ('Avec GED', ['ged_voir'], 200)):
            role = Role.objects.create(
                company=self.co, nom=nom, permissions=codes)
            compte = User.objects.create_user(
                username=f'dt02-{attendu}', password='x', company=self.co,
                role=role)
            for url in ('partages/', f'partages/{self.partage_public.pk}/'):
                resp = auth(compte).get(f'{BASE}{url}')
                self.assertEqual(resp.status_code, attendu, (nom, url))

    def test_dt13_partage_sans_date_dure_trente_jours_puis_le_dit(self):
        """D-PP-12 — rien de réglé : 30 jours, ligne à ligne comme en lot ;
        la date se change ; échu, la page publique le dit."""
        api = auth(self.admin)
        cree = api.post(f'{BASE}partages/', {'document': self.doc_public.pk},
                        format='json')
        self.assertEqual(cree.status_code, 201, cree.content)
        partage = PartageGed.objects.get(pk=cree.data['id'])
        for lien in (partage, self.partage_public):
            self.assertIsNotNone(lien.expires_at)
            reste = lien.expires_at - timezone.now()
            self.assertTrue(timedelta(days=29) < reste <= timedelta(days=31))
        change = api.patch(f'{BASE}partages/{partage.pk}/', {
            'expires_at': (timezone.now() - timedelta(days=1)).isoformat()},
            format='json')
        self.assertEqual(change.status_code, 200, change.content)
        echu = APIClient().get(f'{BASE}public/{partage.token}/')
        self.assertEqual(echu.status_code, 410)
        self.assertIn('expiré', echu.data['detail'])

    def test_dt16_la_page_dit_qui_envoie_quoi_sans_user_le_lien(self):
        self.admin.first_name, self.admin.last_name = 'Salma', 'Idrissi'
        self.admin.save(update_fields=['first_name', 'last_name'])
        partage = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin,
            quota_max=1)
        url = f'{BASE}public/{partage.token}/infos/'
        lu = APIClient().get(url)
        self.assertEqual(lu.status_code, 200, lu.content)
        self.assertEqual(lu.data['societe'], 'ADOC6')
        self.assertEqual(lu.data['document_nom'], self.doc_public.nom)
        self.assertEqual(lu.data['envoye_par'], 'Salma Idrissi')
        self.assertEqual(lu.data['expires_at'], partage.expires_at)
        self.assertFalse(lu.data['mot_de_passe_requis'])
        self.assertNotIn('prix', lu.content.decode())
        self.assertIn('noindex', lu['X-Robots-Tag'])
        partage.refresh_from_db()
        self.assertEqual(partage.telechargements, 0)

        # Gardé par un mot de passe : son nom ne sort pas avant.
        garde = services.create_partage(
            document=self.doc_public, company=self.co, created_by=self.admin,
            password='s3cret')
        lu = APIClient().get(f'{BASE}public/{garde.token}/infos/')
        self.assertTrue(lu.data['mot_de_passe_requis'])
        self.assertNotIn(self.doc_public.nom, lu.content.decode())

        services.revoke_partage(partage)
        self.assertEqual(APIClient().get(url).status_code, 404)

    def test_dt22_un_morceau_du_nom_de_fichier_suffit(self):
        doc = Document.objects.create(
            company=self.co, folder=self.doc_public.folder, nom='Pièce du client')
        DocumentVersion.objects.create(
            company=self.co, document=doc, version=1, file_key='k/1',
            filename='2027-01_facture_Benzorgati_2027.pdf')
        autre = Document.objects.create(
            company=self.co, folder=self.doc_public.folder, nom='Plan de toiture')
        for mot in ('Benzorgati', 'fact', 'benzor fact'):
            with self.subTest(mot=mot):
                ids = [d.id for d in selectors.search_documents(self.admin, mot)]
                self.assertEqual(ids, [doc.id])
        ids = [d.id for d in selectors.search_documents(self.admin, 'toit')]
        self.assertEqual(ids, [autre.id])

    def test_creation_doc_invisible_404_comme_absent(self):
        api = auth(self.resp)
        self.assertEqual(
            api.get(f'{BASE}documents/{self.doc_secret.pk}/').status_code, 404)
        avant = PartageGed.objects.count()
        resp = api.post(f'{BASE}partages/', {'document': self.doc_secret.pk},
                        format='json')
        # ERR-ENF11-FUZZ-GED : invisible = absent → 404, même corps.
        self.assertEqual(resp.status_code, 404, resp.content)
        absent = api.post(f'{BASE}partages/', {'document': 999999},
                          format='json')
        self.assertEqual(absent.status_code, 404, absent.content)
        self.assertEqual(
            [str(m).replace(str(self.doc_secret.pk), '{pk}')
             for m in resp.data['document']],
            [str(m).replace('999999', '{pk}') for m in absent.data['document']])
        self.assertEqual(PartageGed.objects.count(), avant)

    def test_reactivation_patch_ignoree(self):
        services.revoke_partage(self.partage_public)
        resp = auth(self.admin).patch(
            f'{BASE}partages/{self.partage_public.pk}/', {'actif': True},
            format='json')
        self.assertIn(resp.status_code, (200, 400), resp.content)
        self.partage_public.refresh_from_db()
        self.assertFalse(self.partage_public.actif)

    def test_corbeille_404(self):
        url = f'{BASE}public/{self.partage_public.token}/'
        with mock.patch('apps.ged.views.fetch_attachment',
                        return_value=(PDF, None)):
            avant = APIClient().get(url)
            self.assertNotEqual(avant.status_code, 404)
            services.mettre_en_corbeille(self.doc_public, self.admin)
            apres = APIClient().get(url)
        self.assertEqual(apres.status_code, 404)
        statut, _ = services.resolve_partage_public(self.partage_public.token)
        self.assertEqual(statut, services.PARTAGE_INTROUVABLE)

    def test_obsolete_404(self):
        """ASOC47 (C-ASOC-150) — un document passé OBSOLÈTE n'est plus servi
        par son lien public (404, corps du jeton inconnu) ; « archivé » : servi."""
        from apps.ged.models import LIFECYCLE_ARCHIVE, LIFECYCLE_OBSOLETE
        url = f'{BASE}public/{self.partage_public.token}/'
        docs = Document.objects.filter(pk=self.doc_public.pk)
        with mock.patch('apps.ged.views.fetch_attachment',
                        return_value=(PDF, None)):
            docs.update(statut=LIFECYCLE_ARCHIVE)
            self.assertNotEqual(APIClient().get(url).status_code, 404)
            docs.update(statut=LIFECYCLE_OBSOLETE)
            apres = APIClient().get(url)
        inconnu = APIClient().get(f'{BASE}public/jeton-inconnu-asoc47/')
        self.assertEqual(apres.status_code, 404)
        self.assertEqual(apres.content, inconnu.content)
        statut, _ = services.resolve_partage_public(self.partage_public.token)
        self.assertEqual(statut, services.PARTAGE_INTROUVABLE)


class VieDUnLienTests(TestCase):
    """Un lien envoyé à un client, de sa création à sa fin : durée, mot de
    passe, ce que la page dit avant, coupure page ouverte, ligne au journal."""

    def setUp(self):
        self.co = Company.objects.create(nom='lien', slug='lien')
        self.chef = User.objects.create_user(
            username='chef-lien', password='x', company=self.co, role_legacy='admin')
        cabinet = Cabinet.objects.create(company=self.co, nom='C')
        self.doc = Document.objects.create(
            company=self.co, nom='CIN Alaoui.pdf',
            folder=Folder.objects.create(company=self.co, cabinet=cabinet, nom='Identité'))
        DocumentVersion.objects.create(
            company=self.co, document=self.doc, version=1, file_key='k/cin',
            filename='CIN Alaoui.pdf', mime='application/pdf', size=5)
        self.stockage = mock.patch('apps.ged.views.fetch_attachment', return_value=(b'%PDF-', None)).start()
        self.addCleanup(mock.patch.stopall)
        cache.clear()

    def lien(self, **champs):
        cree = auth(self.chef).post(f'{BASE}partages/', {'document': self.doc.pk, **champs}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        return PartageGed.objects.get(pk=cree.data['id'])

    def ouvrir(self, lien, mot=None):
        entete = {'HTTP_X_PARTAGE_PASSWORD': mot} if mot else {}
        return APIClient().get(f'{BASE}public/{lien.token}/', **entete)

    def page(self, lien):
        return APIClient().get(f'{BASE}public/{lien.token}/infos/')

    def journal(self):
        return list(JournalAcces.objects.filter(document=self.doc, type_acces='public').order_by('pk'))

    def test_duree_la_page_et_le_fichier_finissent_a_la_meme_minute(self):
        fin = timezone.now() + timedelta(days=3)
        lien = self.lien(expires_at=fin.isoformat())
        for instant, attendu in ((fin - timedelta(minutes=1), 200), (fin + timedelta(minutes=1), 410)):
            with mock.patch('django.utils.timezone.now', return_value=instant):
                self.assertEqual([r.status_code for r in (self.page(lien), self.ouvrir(lien))], [attendu] * 2)

    def test_duree_vider_la_date_ne_rend_pas_le_lien_eternel(self):
        """D-PP-12 — sans date, trente jours ; à la modification comme à la création."""
        lien = self.lien()
        instant = timezone.now()
        with mock.patch('django.utils.timezone.now', return_value=instant):
            change = auth(self.chef).patch(f'{BASE}partages/{lien.pk}/', {'expires_at': None}, format='json')
        self.assertEqual(change.status_code, 200, change.data)
        lien.refresh_from_db()
        self.assertEqual(lien.expires_at, instant + timedelta(days=30))
        depot = services.create_depot_public(folder=self.doc.folder, company=self.co, created_by=self.chef)
        change = auth(self.chef).patch(f'{BASE}depots-publics/{depot.pk}/', {'expires_at': None}, format='json')
        self.assertEqual(change.status_code, 200, change.data)
        self.assertIsNotNone(change.data['expires_at'])

    def test_duree_changer_le_mot_de_passe_garde_la_date(self):
        lien = self.lien(expires_at=(timezone.now() + timedelta(days=3)).isoformat())
        avant = lien.expires_at
        auth(self.chef).patch(f'{BASE}partages/{lien.pk}/', {'password': 'neuf'}, format='json')
        lien.refresh_from_db()
        self.assertEqual(lien.expires_at, avant)
        self.assertEqual([self.ouvrir(lien, mot).status_code for mot in (None, 'neuf')], [403, 200])

    def test_mot_de_passe_ni_dans_l_adresse_ni_dans_une_reponse(self):
        lien = self.lien(password='s3cret')
        self.assertEqual([self.ouvrir(lien, mot).status_code for mot in (None, 'faux', 's3cret')], [403, 403, 200])
        self.assertEqual(
            APIClient().get(f'{BASE}public/{lien.token}/', {'password': 's3cret'}).status_code, 400)
        self.assertNotIn('s3cret', auth(self.chef).get(f'{BASE}partages/{lien.pk}/').content.decode())
        self.assertNotEqual(lien.password_hash, 's3cret')

    def test_mot_de_passe_trop_d_essais_gele_le_lien(self):
        lien = self.lien(password='s3cret')
        for _ in range(vues.PARTAGE_ECHECS_MAX):
            cache.clear()  # le frein par adresse a son propre test : ici, toutes adresses
            self.ouvrir(lien, 'faux')
        cache.clear()
        gele = self.ouvrir(lien, 's3cret')
        self.assertEqual(gele.status_code, 403)
        self.assertEqual(self.journal(), [])

    def test_avant_le_mot_de_passe_ni_nom_ni_type(self):
        """D-PP-34 — la société, l'expéditeur, la fin, le nombre de fichiers :
        rien d'autre, ni sur la page ni dans un refus."""
        lien = self.lien(password='s3cret')
        lu = self.page(lien)
        self.assertEqual({cle for cle, valeur in lu.data.items() if valeur} - {'telephone', 'envoye_par'},
                         {'societe', 'expires_at', 'mot_de_passe_requis', 'nombre'})
        for reponse in (lu, self.ouvrir(lien), self.ouvrir(lien, 'faux')):
            dit = reponse.content.decode() + str(dict(reponse.items()))
            for secret in ('CIN', 'Alaoui', 'pdf', 'Identité'):
                self.assertNotIn(secret, dit)

    def test_coupe_page_ouverte_le_fichier_ne_part_plus(self):
        lien = self.lien(password='s3cret')
        self.assertEqual(self.page(lien).status_code, 200)  # la page est à l'écran
        self.assertEqual(auth(self.chef).post(f'{BASE}partages/{lien.pk}/revoquer/').status_code, 200)
        refus = self.ouvrir(lien, 's3cret')
        self.assertEqual(refus.status_code, 404)
        self.assertIn('révoqué', refus.data['detail'])
        inconnu = APIClient().get(f'{BASE}public/{"x" * 43}/')
        self.assertEqual(refus.data, inconnu.data)  # rien ne dit qu'il a existé
        self.assertEqual(self.journal(), [])

    def test_journal_une_ligne_par_ouverture_servie(self):
        lien = self.lien(password='s3cret')
        self.page(lien)
        self.ouvrir(lien, 'faux')
        self.assertEqual(self.journal(), [])  # lire la page ou se tromper n'ouvre rien
        for _ in '12':
            self.ouvrir(lien, 's3cret')
        lignes_du_journal = self.journal()
        self.assertEqual(len(lignes_du_journal), 2)
        for ligne in lignes_du_journal:
            self.assertIsNone(ligne.utilisateur)
            self.assertEqual((ligne.source_ref, ligne.adresse_ip), (f'ged.partage:{lien.pk}', '127.0.0.1'))

    def test_un_fichier_illisible_ne_mange_pas_le_telechargement_du_client(self):
        lien = self.lien(quota_max=1)
        self.stockage.return_value = (None, 'stockage injoignable')
        self.assertEqual(self.ouvrir(lien).status_code, 503)  # une panne, pas un lien mort
        self.assertEqual(self.journal(), [])
        self.stockage.return_value = (b'%PDF-', None)
        self.assertEqual([self.ouvrir(lien).status_code for _ in '12'], [200, 410])


class PiecesDUneFicheTests(TestCase):
    """DT-35, DT-39 — les pièces d'une fiche en une liste, d'où qu'elles viennent."""

    def setUp(self):
        from django.apps import apps
        self.co, self.autre = (
            Company.objects.create(nom=nom, slug=nom) for nom in ('pieces-a', 'pieces-b'))
        self.chef, self.voisin = (
            User.objects.create_user(username=f'chef-{co.slug}', password='x', company=co, role_legacy='admin')
            for co in (self.co, self.autre))
        modele = apps.get_model
        self.client_crm = modele('crm', 'Client').objects.create(company=self.co, nom='Benzorgati')
        self.lead = modele('crm', 'Lead').objects.create(
            company=self.co, nom='Benzorgati', client=self.client_crm)
        self.facture = modele('facturation', 'Facture').objects.create(
            company=self.co, client=self.client_crm, reference='FAC-202701-0007', created_by=self.chef)
        self.chantier = modele('installations', 'Installation').objects.create(
            company=self.co, client=self.client_crm, reference='CHT-202701-0003', created_by=self.chef)
        self.etranger = modele('crm', 'Client').objects.create(company=self.autre, nom='Benzorgati')
        self.joindre(self.chantier, 'toit.jpg', 'image/jpeg')
        self.joindre(self.lead, 'facade.jpg', 'image/jpeg')
        self.joindre(self.etranger, 'secret.jpg', 'image/jpeg', co=self.autre, qui=self.voisin)
        self.classer('FAC-202701-0007.pdf', self.co, routage_source='ventes_facture',
                     routage_reference='FAC-202701-0007', routage_client_id=self.client_crm.pk)
        self.classer('ailleurs.pdf', self.autre, routage_client_id=self.client_crm.pk)

    def joindre(self, fiche, nom, mime, co=None, qui=None):
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        return Attachment.objects.create(
            company=co or self.co, content_type=ContentType.objects.get_for_model(type(fiche)),
            object_id=fiche.pk, filename=nom, mime=mime, size=10, file_key=f'attachments/{nom}',
            uploaded_by=qui or self.chef)

    def classer(self, nom, co, **donnees):
        cab, _ = Cabinet.objects.get_or_create(company=co, nom=f'Cab {nom}')
        dossier, _ = Folder.objects.get_or_create(company=co, cabinet=cab, nom='Factures')
        doc = Document.objects.create(company=co, folder=dossier, nom=nom, custom_data=donnees)
        DocumentVersion.objects.create(
            company=co, document=doc, version=1, file_key=f'attachments/{nom}', filename=nom,
            mime='application/pdf', size=20)
        return doc

    def pieces(self, fiche, modele, user=None):
        resp = auth(user or self.chef).get(f'{BASE}pieces/', {'model': modele, 'id': fiche.pk})
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_dt35_pieces_du_client_jointes_et_classees_en_une_liste(self):
        # Le créneau d'une photo de terrain est une marque interne : il ne se lit jamais dans le nom.
        from apps.records.models import Attachment
        Attachment.objects.filter(filename='toit.jpg').update(filename='slot:panneaux_en_pose|toit.jpg')
        pieces = {p['nom']: p for p in self.pieces(self.client_crm, 'crm.client')}
        self.assertEqual(set(pieces), {'toit.jpg', 'facade.jpg', 'FAC-202701-0007.pdf'})
        self.assertEqual(pieces['toit.jpg']['origine'], {
            'model': 'installations.installation', 'id': self.chantier.pk, 'libelle': 'chantier CHT-202701-0003'})
        self.assertEqual(pieces['facade.jpg']['origine']['model'], 'crm.lead')
        # Renommer : un administrateur, ou qui a ajouté la pièce ; un document de la bibliothèque, non.
        self.assertEqual({p['nom']: p['peut_renommer'] for p in pieces.values()},
                         {'toit.jpg': True, 'facade.jpg': True, 'FAC-202701-0007.pdf': False})
        facture = pieces['FAC-202701-0007.pdf']
        self.assertEqual(facture['origine']['libelle'], 'facture FAC-202701-0007')
        self.assertEqual((facture['source'], facture['mime']), ('document', 'application/pdf'))

    def test_dt35_chaque_piece_s_ouvre_a_son_adresse(self):
        pieces = self.pieces(self.client_crm, 'crm.client')
        with mock.patch('apps.ged.views.fetch_attachment', return_value=(b'%PDF-', None)), \
                mock.patch('apps.records.views.fetch_attachment', return_value=(b'jpeg', None)):
            codes = {p['nom']: auth(self.chef).get(p['url']).status_code for p in pieces}
        self.assertEqual(codes, {'toit.jpg': 200, 'facade.jpg': 200, 'FAC-202701-0007.pdf': 200})

    def test_dt46_vignette_des_photos_seulement(self):
        import io

        from PIL import Image
        photo = io.BytesIO()
        Image.new('RGB', (1600, 900), 'navy').save(photo, 'JPEG')
        pieces = {p['nom']: p for p in self.pieces(self.client_crm, 'crm.client')}
        adresse = {nom: f"{BASE}vignettes/{p['source']}/{p['id']}/" for nom, p in pieces.items()}
        with mock.patch('apps.ged.vignettes.fetch_attachment', return_value=(photo.getvalue(), None)):
            resp = auth(self.chef).get(adresse['toit.jpg'])
            facture = auth(self.chef).get(adresse['FAC-202701-0007.pdf'])
            ailleurs = auth(self.voisin).get(adresse['toit.jpg'])
        self.assertEqual((resp.status_code, resp['Content-Type']), (200, 'image/jpeg'))
        self.assertLessEqual(max(Image.open(io.BytesIO(resp.content)).size), 128)
        self.assertEqual((facture.status_code, ailleurs.status_code), (404, 404))
        with mock.patch('apps.ged.vignettes.fetch_attachment', return_value=(b'pas une image', None)):
            self.assertEqual(auth(self.chef).get(adresse['toit.jpg']).status_code, 404)

    def test_dt44_la_liste_dit_le_client(self):
        doc = Document.objects.get(company=self.co, nom='FAC-202701-0007.pdf')
        self.classer('notice.pdf', self.co)
        lignes = auth(self.chef).get(f'{BASE}documents/').data['results']
        self.assertEqual({d['nom']: d['client_nom'] for d in lignes},
                         {doc.nom: 'Benzorgati', 'notice.pdf': ''})

    def une_fiche_de_chaque_type(self):
        """``{'app.modele': objet}`` pour tout ce qui porte des pièces jointes :
        une cible ajoutée demain casse ce décor tant qu'elle n'y est pas."""
        from django.apps import apps

        from apps.records.models import ALLOWED_TARGETS
        devis = apps.get_model('ventes', 'Devis').objects.create(
            company=self.co, client=self.client_crm, reference='DEV-202701-0004')
        champs = {
            ('calepinage', 'calepinage'): {'client': self.client_crm},
            ('entites', 'entite'): {'nom': 'Siège', 'code': 'S1'},
            ('ged', 'document'): {'folder': Folder.objects.filter(company=self.co).first(), 'nom': 'Dossier.pdf'},
            ('installations', 'demandeachat'): {'reference': 'DA-1', 'objet': 'Câble'},
            ('outillage', 'outillage'): {'nom': 'Perceuse'},
            ('sav', 'ticket'): {'reference': 'TCK-1', 'client': self.client_crm},
            ('stock', 'fournisseur'): {'nom': 'Fournisseur'}, ('stock', 'produit'): {'nom': 'Panneau', 'prix_vente': 1},
            ('ventes', 'boncommande'): {'reference': 'BC-1', 'client': self.client_crm, 'devis': devis},
            ('ventes', 'regulatorydossier'): {'devis': devis},
        }
        fiches = {('crm', 'client'): self.client_crm, ('crm', 'lead'): self.lead, ('ventes', 'devis'): devis,
                  ('facturation', 'facture'): self.facture, ('installations', 'installation'): self.chantier}
        self.assertEqual(set(ALLOWED_TARGETS), set(champs) | set(fiches))
        for cle, valeurs in champs.items():
            fiches[cle] = apps.get_model(*cle).objects.create(company=self.co, **valeurs)
        return {'.'.join(cle): fiche for cle, fiche in fiches.items()}

    def test_dt35_toute_fiche_ouvre_ses_pieces_et_la_recherche_les_trouve(self):
        for modele, fiche in self.une_fiche_de_chaque_type().items():
            nom = f"piece-{modele.replace('.', '-')}.pdf"
            self.joindre(fiche, nom, 'application/pdf')
            with self.subTest(modele):
                self.assertIn(nom, {p['nom'] for p in self.pieces(fiche, modele)})
                self.assertEqual(set(self.trouver(q=nom)), {nom})

    def test_dt35_la_facture_ouverte_montre_son_pdf_range(self):
        pieces = {p['nom']: p for p in self.pieces(self.facture, 'facturation.facture')}
        self.assertEqual(set(pieces), {'FAC-202701-0007.pdf'})
        self.assertIsNone(pieces['FAC-202701-0007.pdf']['origine'])  # la fiche ouverte elle-même
        self.assertEqual(set(self.trouver(q='FAC-202701-0007')), {'FAC-202701-0007.pdf'})

    def test_dt35_rien_d_une_autre_societe(self):
        resp = auth(self.voisin).get(f'{BASE}pieces/', {'model': 'crm.client', 'id': self.client_crm.pk})
        self.assertEqual(resp.status_code, 404)
        self.assertEqual([p['nom'] for p in self.pieces(self.etranger, 'crm.client', self.voisin)], ['secret.jpg'])

    def test_dt35_selon_les_droits(self):
        vendeuse = self.compte('Commercial responsable')
        noms = {p['nom'] for p in self.pieces(self.client_crm, 'crm.client', vendeuse)}
        self.assertIn('facade.jpg', noms)
        self.assertNotIn('toit.jpg', noms)  # chantier : module hors du rôle

    def trouver(self, user=None, **criteres):
        resp = auth(user or self.chef).get(f'{BASE}pieces/recherche/', criteres)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['total'], len(resp.data['pieces']))
        return {p['nom']: p for p in resp.data['pieces']}

    def test_dt39_le_nom_du_client_ramene_sa_facture_et_la_photo_du_lead(self):
        trouvees = self.trouver(q='benzorg')
        self.assertEqual(set(trouvees), {'toit.jpg', 'facade.jpg', 'FAC-202701-0007.pdf'})
        self.assertEqual({p['client_nom'] for p in trouvees.values()}, {'Benzorgati'})
        self.assertEqual(trouvees['facade.jpg']['origine']['model'], 'crm.lead')
        self.assertEqual(set(self.trouver(q='facad')), {'facade.jpg'})
        self.assertEqual(set(self.trouver(q='benzorgati toit')), {'toit.jpg'})
        self.assertEqual(set(self.trouver(q='benzorgati', user=self.voisin)), {'secret.jpg'})
        self.assertEqual(self.trouver(q='zzz'), {})

    def a_classer(self, user=None):
        resp = auth(user or self.chef).get(f'{BASE}pieces/a-classer/')
        self.assertEqual(resp.status_code, 200, resp.data)
        return {d['nom']: [(p['model'], p['id']) for p in d['propositions']] for d in resp.data['documents']}

    def test_dt54_un_document_sans_fiche_propose_trois_fiches_et_sort_une_fois_relie(self):
        cin = self.classer('CIN_Benzorgati.pdf', self.co)
        self.classer('Scan facture FAC-202701-0007.pdf', self.co)
        self.classer('IMG_1234.pdf', self.co)
        self.classer('Contrat-Benzorgati-2027-12.pdf', self.co)
        liste = self.a_classer()
        # Ce qu'un module a produit (la facture du décor) n'est pas à classer.
        self.assertEqual(set(liste), {
            'CIN_Benzorgati.pdf', 'Scan facture FAC-202701-0007.pdf', 'IMG_1234.pdf', 'Contrat-Benzorgati-2027-12.pdf'})
        # SEM-05 — un nom suivi d'une date n'est pas une référence.
        self.assertEqual(liste['Contrat-Benzorgati-2027-12.pdf'], liste['CIN_Benzorgati.pdf'])
        self.assertEqual(liste['CIN_Benzorgati.pdf'], [
            ('crm.client', self.client_crm.pk), ('crm.lead', self.lead.pk),
            ('installations.installation', self.chantier.pk)])
        self.assertEqual(
            liste['Scan facture FAC-202701-0007.pdf'], [('facturation.facture', self.facture.pk)])
        self.assertEqual(liste['IMG_1234.pdf'], [])
        resp = auth(self.chef).post(
            f'{BASE}liens/', {'document': cin.pk, 'model': 'crm.client', 'id': self.client_crm.pk}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertNotIn('CIN_Benzorgati.pdf', self.a_classer())
        self.assertNotIn('CIN_Benzorgati.pdf', self.a_classer(self.voisin))
        # Un dossier qui parle d'une fiche la propose ; un dossier de tout le monde, non.
        for nom, au_client, attendu in (('recto.pdf', 1, [('crm.client', self.client_crm.pk)]), ('notice.pdf', 5, [])):
            dossier = Folder.objects.create(company=self.co, cabinet=cin.folder.cabinet, nom=nom)
            Document.objects.filter(pk=cin.pk).update(folder=dossier)
            Document.objects.bulk_create(
                Document(company=self.co, folder=dossier, nom=nom) for _ in range(au_client))
            self.assertEqual(self.a_classer()[nom], attendu, nom)

    def test_dt55_un_fichier_identique_dit_ou_il_est_deja_selon_les_droits(self):
        from apps.ged.models import Coffre, DocumentLien
        empreinte = 'a' * 64

        def deja(user, **params):
            return auth(user).get(f'{BASE}pieces/deja-la/', params or {'empreinte': empreinte})
        self.assertIsNone(deja(self.chef).data['document'])
        doc = self.classer('CIN.pdf', self.co)
        DocumentVersion.objects.filter(document=doc).update(checksum=empreinte)
        self.assertEqual(
            {c: deja(self.chef).data['document'][c] for c in ('id', 'endroit')},
            {'id': doc.pk, 'endroit': 'dossier Factures'})
        DocumentLien.objects.create(company=self.co, document=doc, content_object=self.client_crm)
        self.assertEqual(deja(self.chef).data['document']['endroit'], 'client Benzorgati')
        # Ni l'autre société, ni un compte sans le droit de voir le document.
        self.assertIsNone(deja(self.voisin).data['document'])
        tech = self.compte('Technicien')
        self.assertIsNone(deja(tech).data['document'])  # une fiche qu'il n'ouvre pas
        Document.objects.filter(pk=doc.pk).update(created_by=tech)
        self.assertEqual(deja(tech).data['document']['endroit'], 'dossier Factures')  # la fiche, non
        Document.objects.filter(pk=doc.pk).update(created_by=None)
        doc.coffre = Coffre.objects.create(company=self.co, nom='Direction', proprietaire=self.chef)
        doc.save(update_fields=['coffre'])
        self.assertIsNone(deja(tech).data['document'])
        self.assertEqual(deja(self.chef, empreinte='zz').status_code, 400)

    def test_dt54_la_liste_est_a_ceux_qui_relient(self):
        resp = auth(self.compte('Viewer')).get(f'{BASE}pieces/a-classer/')
        self.assertEqual(resp.status_code, 403)
        self.assertEqual(self.a_classer(self.compte('Technicien')), {})

    def test_dt42_les_filtres_se_cumulent(self):
        from apps.ged.models import DocumentTag, DocumentTagAssignment
        from apps.records.models import Attachment
        hier = timezone.now() - timedelta(days=1)
        autre = type(self.client_crm).objects.create(company=self.co, nom='Fassi')
        self.joindre(autre, 'toit-fassi.jpg', 'image/jpeg')
        notice = self.classer('notice.pdf', self.co)
        Attachment.objects.filter(filename='facade.jpg').update(created_at=hier)
        jour, moi = timezone.localdate().isoformat(), self.client_crm.pk
        for criteres, attendus in (
                ({'client': moi}, {'toit.jpg', 'facade.jpg', 'FAC-202701-0007.pdf'}),
                ({'client': moi, 'type': 'photo'}, {'toit.jpg', 'facade.jpg'}),
                ({'client': moi, 'type': 'photo', 'depuis': jour}, {'toit.jpg'}),
                ({'client': moi, 'type': 'photo', 'q': 'facade'}, {'facade.jpg'}),
                ({'type': 'photo', 'q': 'toit'}, {'toit.jpg', 'toit-fassi.jpg'}),
                ({'type': 'pdf'}, {'FAC-202701-0007.pdf', 'notice.pdf'}),
                ({'type': 'autre'}, set()),
                ({'q': 'benzorgati', 'jusqua': timezone.localdate(hier).isoformat()}, {'facade.jpg'}),
                ({}, set())):
            self.assertEqual(set(self.trouver(**criteres)), attendus, criteres)
        tag = DocumentTag.objects.create(company=self.co, nom='Technique')
        DocumentTagAssignment.objects.create(company=self.co, document=notice, tag=tag)
        self.assertEqual(set(self.trouver(tag=tag.pk)), {'notice.pdf'})

    def test_dt42_filtre_illisible_ou_client_d_ailleurs(self):
        api = auth(self.chef)
        for criteres, code in (
                ({'type': 'video'}, 400), ({'depuis': 'hier'}, 400), ({'client': 'x'}, 400),
                ({'client': self.etranger.pk}, 404)):
            self.assertEqual(api.get(f'{BASE}pieces/recherche/', criteres).status_code, code, criteres)

    def test_dt39_le_cout_ne_suit_pas_le_nombre_de_pieces(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def cout():
            with CaptureQueriesContext(connection) as lues:
                self.trouver(q='benzorgati')
            return len(lues)
        self.trouver(q='benzorgati')
        avant = cout()
        for i in range(12):
            self.joindre(self.chantier, f'pose-{i}.jpg', 'image/jpeg')
            self.classer(f'Benzorgati {i}.pdf', self.co)
        self.assertEqual(cout(), avant)

    def test_dt39_la_recherche_suit_les_droits(self):
        trouvees = self.trouver(q='benzorgati', user=self.compte('Magasinier'))
        self.assertIn('toit.jpg', trouvees)
        self.assertNotIn('facade.jpg', trouvees)

    def compte(self, nom):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        role, _ = Role.objects.get_or_create(company=self.co, nom=nom, defaults={
            'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom]), 'est_systeme': True})
        return User.objects.create_user(
            username=f'dt40-{nom}', password='x', company=self.co, role_legacy='normal', role=role)

    def deposer(self, qui, fiche, modele):
        from django.core.files.uploadedfile import SimpleUploadedFile
        with mock.patch('apps.records.views.store_attachment', return_value=({
                'file_key': f'attachments/{qui.pk}.jpg', 'filename': 'terrain.jpg',
                'size': 3, 'mime': 'image/jpeg'}, None)):
            return auth(qui).post('/api/django/records/attachments/', {
                'model': modele, 'id': fiche.pk,
                'file': SimpleUploadedFile('terrain.jpg', b'abc', 'image/jpeg')}, format='multipart').status_code

    def test_dt40_qui_voit_la_fiche_y_ajoute_une_photo(self):
        self.lead.owner = tech = self.compte('Technicien')
        self.lead.save(update_fields=['owner'])
        self.chantier.technicien_responsable = tech
        self.chantier.save(update_fields=['technicien_responsable'])
        self.assertEqual(self.deposer(tech, self.chantier, 'installations.installation'), 201)
        self.assertIn('terrain.jpg', [p['nom'] for p in self.pieces(
            self.chantier, 'installations.installation', tech)])
        lecteur = self.compte('Viewer')
        self.assertEqual(self.deposer(lecteur, self.chantier, 'installations.installation'), 404)  # pas son chantier
        self.chantier.created_by = lecteur
        self.chantier.save(update_fields=['created_by'])
        self.assertEqual(self.deposer(lecteur, self.chantier, 'installations.installation'), 201)
        # Sans la fiche, rien : ni l'autre société, ni un module hors du rôle.
        self.assertEqual(self.deposer(self.voisin, self.chantier, 'installations.installation'), 404)
        self.assertEqual(self.deposer(self.compte('Magasinier'), self.lead, 'crm.lead'), 404)

    def test_dt40_seuls_les_responsables_envoient_un_lien(self):
        doc = self.classer('plan.pdf', self.co)
        for nom, attendu in (
                ('Technicien', 403), ('Commercial', 403), ('Viewer', 403), ('Technicien responsable', 201),
                ('Commercial responsable', 201), ('Directeur', 201)):
            api = auth(self.compte(nom))
            self.assertEqual(
                api.post(f'{BASE}partages/', {'document': doc.pk}, format='json').status_code, attendu, nom)
            self.assertEqual(api.post(
                f'{BASE}depots-publics/', {'folder': doc.folder_id}, format='json').status_code, attendu, nom)

    def test_dt40_couper_un_lien_son_auteur_ou_un_responsable(self):
        doc = self.classer('plan.pdf', self.co)
        directeur, tech = self.compte('Directeur'), self.compte('Technicien')
        for qui, auteur, attendu in (
                (tech, directeur, 403), (self.compte('Commercial'), directeur, 403), (tech, tech, 200),
                (self.compte('Technicien responsable'), directeur, 200), (directeur, tech, 200)):
            partage = PartageGed.objects.create(company=self.co, document=doc, created_by=auteur)
            depot = DepotPublic.objects.create(company=self.co, folder=doc.folder, created_by=auteur)
            for route, lien in (('partages', partage), ('depots-publics', depot)):
                adresse = f'{BASE}{route}/{lien.pk}/'
                self.assertEqual(
                    auth(qui).post(f'{adresse}revoquer/').status_code, attendu, f'{route} {qui.username}')
                lien.refresh_from_db()
                self.assertEqual(lien.actif, attendu == 403)
                self.assertEqual(
                    auth(qui).delete(adresse).status_code, 403 if attendu == 403 else 204)

    def test_dt51_le_lien_dit_quand_il_a_ete_ouvert_sans_prevenir_personne(self):
        from apps.notifications.models import Notification
        doc, chef = self.classer('plan.pdf', self.co), auth(self.chef)
        ouvert, jamais = (PartageGed.objects.create(company=self.co, document=doc, created_by=self.chef) for _ in '12')
        avant = Notification.objects.count()
        with mock.patch('apps.ged.views.fetch_attachment', return_value=(b'%PDF-', None)):
            self.assertEqual(APIClient().get(f'{BASE}public/{ouvert.token}/').status_code, 200)
        liste = chef.get(f'{BASE}partages/', {'document': doc.pk}).data['results']
        lus = {p['id']: p['derniere_ouverture'] for p in liste}
        self.assertEqual(lus[ouvert.pk][:10], timezone.localdate().isoformat())
        self.assertIsNone(lus[jamais.pk])
        self.assertEqual(Notification.objects.count(), avant)

    def envoyer_ensemble(self, noms, **champs):
        docs = [self.classer(nom, self.co) for nom in noms]
        return docs, auth(self.chef).post(f'{BASE}partages/', {
            'document': docs[0].pk, 'autres_documents': [d.pk for d in docs[1:]], **champs}, format='json')

    def test_dt52_quatre_pieces_dans_un_lien_et_tout_telecharger(self):
        import io
        import zipfile
        docs, cree = self.envoyer_ensemble(['plan.pdf', 'plan.pdf', 'devis.pdf', 'cin.pdf'])
        self.assertEqual(cree.status_code, 201, cree.data)
        adresse = f"{BASE}public/{cree.data['token']}/"
        annonces = APIClient().get(f'{adresse}infos/').data['documents']
        self.assertEqual([d['id'] for d in annonces], [d.pk for d in docs])
        self.assertEqual([d['nom'] for d in annonces], ['plan.pdf', 'plan.pdf', 'devis.pdf', 'cin.pdf'])
        with mock.patch('apps.ged.views.fetch_attachment', side_effect=lambda cle: (cle.encode(), None)):
            tout = APIClient().get(adresse, {'tout': '1'})
            seul = APIClient().get(adresse, {'document': docs[2].pk})
            self.assertEqual(APIClient().get(adresse, {'document': self.classer('x.pdf', self.co).pk}).status_code, 404)
        self.assertEqual(tout['Content-Type'], 'application/zip')
        recus = zipfile.ZipFile(io.BytesIO(tout.content))
        self.assertEqual(recus.namelist(), ['plan.pdf', 'plan-1.pdf', 'devis.pdf', 'cin.pdf'])
        self.assertIn('devis.pdf', seul['Content-Disposition'])
        # Chaque pièce sait qu'elle est partie, avec combien d'autres ; une pièce jetée n'est plus servie.
        du_dernier = auth(self.chef).get(f'{BASE}partages/', {'document': docs[3].pk}).data['results']
        self.assertEqual([len(p['autres_documents']) for p in du_dernier], [3])
        services.mettre_en_corbeille(docs[2], self.chef)
        self.assertEqual(len(APIClient().get(f'{adresse}infos/').data['documents']), 3)

    def test_dt52_jamais_une_piece_d_une_autre_societe_ni_un_nom_avant_le_mot_de_passe(self):
        ailleurs = self.classer('secret.pdf', self.autre)
        refus = auth(self.chef).post(f'{BASE}partages/', {
            'document': self.classer('a.pdf', self.co).pk, 'autres_documents': [ailleurs.pk]}, format='json')
        self.assertEqual(refus.status_code, 404)
        _docs, garde = self.envoyer_ensemble(['un.pdf', 'deux.pdf'], password='s3cret')
        lu = APIClient().get(f"{BASE}public/{garde.data['token']}/infos/")
        self.assertEqual((lu.data['documents'], lu.data['nombre']), ([], 2))
        self.assertNotIn('deux.pdf', lu.content.decode())
        self.assertEqual(APIClient().get(f"{BASE}public/{garde.data['token']}/", {'tout': '1'}).status_code, 403)
        adresse = f"{BASE}public/{garde.data['token']}/?liste=1"
        self.assertEqual(APIClient().post(adresse, {'password': 'faux'}, format='json').status_code, 403)
        lus = APIClient().post(adresse, {'password': 's3cret'}, format='json')
        self.assertEqual([d['nom'] for d in lus.data['documents']], ['un.pdf', 'deux.pdf'])
        self.assertEqual(PartageGed.objects.get(pk=garde.data['id']).telechargements, 0)

    def test_dt31_un_fichier_recu_par_lien_dit_d_ou_il_vient(self):
        dossier = self.classer('plan.pdf', self.co).folder
        depot = DepotPublic.objects.create(company=self.co, folder=dossier, created_by=self.chef)
        api = auth(self.chef)
        for nom, attendu in (('', 'Déposé par lien'), ('Karim', 'Déposé par lien (Karim)')):
            doc = services.deposer_via_lien_public(
                depot, file_key=f'ged/{nom or "x"}.pdf', filename=f'cin{nom}.pdf', size=3,
                mime='application/pdf', uploader_nom=nom)
            self.assertEqual(api.get(f'{BASE}documents/{doc.pk}/').data['created_by_nom'], attendu)
            api.post(f'{BASE}liens/', {
                'document': doc.pk, 'model': 'crm.client', 'id': self.client_crm.pk}, format='json')
            ligne = next(p for p in self.pieces(self.client_crm, 'crm.client') if p['nom'] == doc.nom)
            self.assertEqual(ligne['auteur'], attendu)

    def demander(self, api, **corps):
        return api.post(f'{BASE}pieces/demandes/', {
            'model': 'crm.client', 'id': self.client_crm.pk, 'libelle': 'CIN', **corps}, format='json')

    def demandes(self, api):
        return api.get(f'{BASE}pieces/demandes/', {'model': 'crm.client', 'id': self.client_crm.pk}).data

    def deposer_par_lien(self, adresse, nom):
        from django.core.files.uploadedfile import SimpleUploadedFile
        with mock.patch('apps.ged.views.store_attachment', return_value=({
                'file_key': f'attachments/{nom}', 'filename': nom, 'size': 3, 'mime': 'image/jpeg'}, None)):
            return APIClient().post(f"{BASE}depot/{adresse.rsplit('/', 1)[-1]}/", {
                'file': SimpleUploadedFile(nom, b'abc', 'image/jpeg')}, format='multipart').status_code

    def test_dt50_la_piece_demandee_arrive_par_le_lien_et_solde_la_ligne(self):
        api = auth(self.compte('Directeur'))
        dans_dix_jours = (timezone.localdate() + timedelta(days=10)).isoformat()
        cree = self.demander(api, echeance=dans_dix_jours)
        self.assertEqual(cree.status_code, 201, cree.data)
        self.demander(api, libelle='Facture')
        attendues = self.demandes(api)
        self.assertEqual([(d['libelle'], d['recue']) for d in attendues], [('CIN', False), ('Facture', False)])
        # Le nom du fichier importe peu : c'est le lien qui dit de quelle demande il s'agit.
        self.assertEqual(self.deposer_par_lien(attendues[0]['adresse'], 'IMG_1234.jpg'), 201)
        self.assertEqual({d['libelle']: d['recue'] for d in self.demandes(api)}, {'CIN': True, 'Facture': False})
        self.assertEqual([bool(d['document']) for d in self.demandes(api)], [False, True])
        self.assertIn('IMG_1234.jpg', [p['nom'] for p in self.pieces(self.client_crm, 'crm.client')])
        # Un fichier classé là par quelqu'un d'autre ne solde pas la demande d'un client.
        services.matcher_depot_demandes(Document.objects.create(
            company=self.co, folder=Document.objects.get(nom='IMG_1234.jpg').folder, nom='facture.pdf'))
        self.assertEqual([d['recue'] for d in self.demandes(api)], [False, True])

    def test_dt50_qui_demande_et_qui_annule(self):
        directeur = auth(self.compte('Directeur'))
        self.assertEqual(self.demander(auth(self.compte('Commercial'))).status_code, 403)
        self.assertEqual(self.demander(auth(self.voisin)).status_code, 404)
        passee = self.demander(directeur, echeance='2020-01-01')
        self.assertEqual((passee.status_code, passee.data['detail']),
                         (409, "Choisissez aujourd'hui ou un jour à venir."))
        ligne = self.demander(directeur).data
        chemin = f"{BASE}pieces/demandes/{ligne['id']}/annuler/"
        # Un autre responsable annule sans lire l'adresse ; un commercial, non.
        autre = auth(self.compte('Commercial responsable'))
        self.assertEqual([(d['adresse'], d['peut_annuler']) for d in self.demandes(autre)], [('', True)])
        self.assertEqual(auth(self.compte('Magasinier')).post(chemin).status_code, 403)
        self.assertEqual(auth(self.voisin).post(chemin).status_code, 404)
        self.assertEqual(autre.post(chemin).status_code, 200)
        self.assertEqual(self.demandes(directeur), [])
        self.assertEqual(self.deposer_par_lien(ligne['adresse'], 'cin.jpg'), 404)
        self.assertEqual(autre.post(chemin).status_code, 409)

    def attendues(self, fiche, modele='installations.installation'):
        rep = auth(self.chef).get(f'{BASE}pieces/attendues/', {'model': modele, 'id': fiche.pk})
        self.assertEqual(rep.status_code, 200, rep.data)
        return {p['libelle']: p['presente'] for p in rep.data}

    def exiger(self, co, *libelles, **champs):
        armoire, _ = Cabinet.objects.get_or_create(company=co, nom='Chantiers')
        for libelle in libelles:
            ExigenceDossier.objects.create(company=co, cabinet=armoire, libelle=libelle, **champs)

    def test_dt49_le_chantier_nomme_les_pieces_qui_manquent(self):
        self.assertEqual(self.attendues(self.chantier), {})  # aucune liste tenue : rien n'est dit
        self.exiger(self.co, 'Photos du toit', 'Toit', 'Schéma signé')
        self.exiger(self.co, 'Facultative', obligatoire=False)
        self.exiger(self.autre, 'Ailleurs')
        classement, _ = Cabinet.objects.get_or_create(company=self.co, nom='Documents clients')
        for nom, libelle in (('Chantiers', 'Plan de pose'), ('Contrats', 'Autre dossier')):
            ExigenceDossier.objects.create(company=self.co, libelle=libelle, folder=Folder.objects.create(
                company=self.co, cabinet=classement, nom=nom))
        self.assertEqual(self.attendues(self.chantier), {
            'Photos du toit': False, 'Plan de pose': False, 'Schéma signé': False, 'Toit': True})
        self.assertEqual(self.attendues(self.client_crm, 'crm.client'), {})
        document = self.classer('Schema signe v2.pdf', self.co)
        auth(self.chef).post(f'{BASE}liens/', {
            'document': document.pk, 'model': 'installations.installation', 'id': self.chantier.pk}, format='json')
        self.assertTrue(self.attendues(self.chantier)['Schéma signé'])
        Document.objects.filter(pk=document.pk).update(supprime_le=timezone.now())
        self.assertFalse(self.attendues(self.chantier)['Schéma signé'])

    def test_dt49_une_piece_recue_par_le_lien_compte_quel_que_soit_son_nom(self):
        self.exiger(self.co, 'Photos du toit')
        fiche = {'model': 'installations.installation', 'id': self.chantier.pk}
        demande = auth(self.chef).post(f'{BASE}pieces/demandes/', {**fiche, 'libelle': 'Photos du toit'}, format='json')
        self.assertEqual(self.attendues(self.chantier), {'Photos du toit': False})
        self.assertEqual(self.deposer_par_lien(demande.data['adresse'], 'IMG_1.jpg'), 201)
        self.assertEqual(self.attendues(self.chantier), {'Photos du toit': True})
        self.assertEqual(auth(self.voisin).get(f'{BASE}pieces/attendues/', fiche).status_code, 404)

    def test_dt37_retirer_de_la_fiche_garde_le_document(self):
        doc = self.classer('contrat.pdf', self.co)
        api = auth(self.chef)
        corps = {'document': doc.pk, 'model': 'crm.client', 'id': self.client_crm.pk}
        self.assertEqual(api.post(f'{BASE}liens/', corps, format='json').status_code, 201)
        ligne = next(p for p in self.pieces(self.client_crm, 'crm.client') if p['nom'] == 'contrat.pdf')
        self.assertIsNone(ligne['origine'])
        self.assertEqual(api.delete(f"{BASE}liens/{ligne['lien']}/").status_code, 204)
        self.assertNotIn('contrat.pdf', [p['nom'] for p in self.pieces(self.client_crm, 'crm.client')])
        self.assertEqual(api.get(f'{BASE}documents/{doc.pk}/').status_code, 200)

    def test_dt35_fiche_absente_ou_non_precisee(self):
        api = auth(self.chef)
        self.assertEqual(api.get(f'{BASE}pieces/', {'model': 'crm.client', 'id': 999999}).status_code, 404)
        self.assertEqual(api.get(f'{BASE}pieces/').status_code, 400)

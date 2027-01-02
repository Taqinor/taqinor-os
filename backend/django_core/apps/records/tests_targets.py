"""AUD416 — une cible à ``company_id IS NULL`` n'est pas partagée entre
sociétés (garde de diffusion sur ``resolve_target``/``notify_followers``).

SOLMVP20 — les tests ARC26 des 4 cibles ajoutées par la lane ARC (contrats,
flotte, gestion_projet, ao — toutes des apps PARQUÉES, Groupe SOLMVP) ont été
retirés avec les apps elles-mêmes ; ``ALLOWED_TARGETS`` continue de résoudre
dynamiquement depuis les manifestes des apps GARDÉES (``core.platform``,
ARC30 — voir ``apps/records/models.py``), rien à figer ici.
"""
from unittest import mock

from django.test import TestCase
from testkit.base import TenantAPITestCase

from apps.records.serializers import resolve_target


class Aud416CibleSansSocieteTests(TenantAPITestCase):
    """AUD416 — une cible à ``company_id IS NULL`` n'est PAS partagée.

    ``resolve_target`` la laissait passer pour n'importe quel appelant (le
    garde disait ``obj_company not in (None, company.id)``), et
    ``notify_followers`` ne filtrait que sur ``content_type``+``object_id``.
    Sur une telle cible — schéma-permis pour 13 des 39 cibles autorisées,
    ``crm.Client`` en tête — deux sociétés attachaient notes et pièces jointes
    sans le savoir, et chaque note d'une société notifiait les followers de
    l'autre. La LECTURE, elle, restait scopée : c'est une fuite de DIFFUSION,
    pas de lecture.
    """

    def _client_sans_societe(self):
        from apps.crm.models import Client
        # `company` est nullable au niveau du SCHÉMA sur ce modèle : on force
        # l'état que rien n'empêche en base.
        return Client.objects.create(nom='Orphelin', prenom='Sans société')

    def test_resolve_target_refuse_une_cible_sans_societe(self):
        cible = self._client_sans_societe()
        self.assertIsNone(cible.company_id)
        with self.assertRaises(ValueError):
            resolve_target('crm.client', cible.pk, self.company)

    def test_refusee_aussi_pour_lautre_societe(self):
        """Le refus vaut pour TOUT appelant — sinon la cible reste partagée."""
        cible = self._client_sans_societe()
        with self.assertRaises(ValueError):
            resolve_target('crm.client', cible.pk, self.other_company)

    def test_une_cible_normale_reste_acceptee(self):
        from apps.crm.models import Client
        normal = Client.objects.create(
            company=self.company, nom='Normal', prenom='Client')
        ct, resolved = resolve_target('crm.client', normal.pk, self.company)
        self.assertEqual(resolved.pk, normal.pk)
        self.assertEqual(f'{ct.app_label}.{ct.model}', 'crm.client')

    def test_la_diffusion_ne_traverse_plus_les_societes(self):
        """Un follower d'une AUTRE société ne reçoit plus le corps de la note."""
        from django.contrib.contenttypes.models import ContentType
        from apps.crm.models import Client
        from apps.records.models import Follower
        from apps.records.services import notify_followers
        from testkit.factories import UserFactory

        cible = Client.objects.create(
            company=self.company, nom='Cible', prenom='Suivie')
        ct = ContentType.objects.get_for_model(Client)
        mien = UserFactory(company=self.company)
        etranger = UserFactory(company=self.other_company)
        Follower.objects.create(
            company=self.company, content_type=ct, object_id=cible.pk,
            user=mien)
        Follower.objects.create(
            company=self.other_company, content_type=ct, object_id=cible.pk,
            user=etranger)

        envoyes = notify_followers(
            content_type=ct, object_id=cible.pk, title='Note',
            body='Contenu confidentiel')

        # Seul le follower de la société PROPRIÉTAIRE est notifié.
        self.assertEqual(envoyes, 1)

    def test_diffusion_normale_inchangee(self):
        from django.contrib.contenttypes.models import ContentType
        from apps.crm.models import Client
        from apps.records.models import Follower
        from apps.records.services import notify_followers
        from testkit.factories import UserFactory

        cible = Client.objects.create(
            company=self.company, nom='Cible2', prenom='Suivie')
        ct = ContentType.objects.get_for_model(Client)
        Follower.objects.create(
            company=self.company, content_type=ct, object_id=cible.pk,
            user=UserFactory(company=self.company))
        self.assertEqual(
            notify_followers(content_type=ct, object_id=cible.pk,
                             title='Note', body='ok'),
            1)


class Acvi6PorteeDesCiblesLeadTests(TestCase):
    """ACVI6 — pièces et commentaires d'un lead hors portée : absents."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.records.models import Attachment
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS)
        from authentication.models import Company

        User = get_user_model()
        self.company = Company.objects.create(nom='ACVI6', slug='acvi6')
        commercial = Role.objects.create(
            company=self.company, nom='Commercial soi',
            permissions=list(COMMERCIAL_PERMISSIONS))
        rh = Role.objects.create(
            company=self.company, nom='RH',
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Admin RH']))
        self.c1 = User.objects.create_user(
            username='acvi6-c1', password='x', company=self.company, role=commercial)
        self.c2 = User.objects.create_user(
            username='acvi6-c2', password='x', company=self.company, role=commercial)
        self.rh = User.objects.create_user(
            username='acvi6-rh', password='x', company=self.company, role=rh)
        self.lead = Lead.objects.create(
            company=self.company, nom='L1', owner=self.c1)
        self.piece = Attachment.objects.create(
            company=self.company, uploaded_by=self.c1,
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=self.lead.pk, filename='p.pdf', file_key='k/p.pdf',
            size=1, mime='application/pdf')

    def _api(self, user):
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(user)
        return api

    def test_collegue_ne_liste_ni_ne_telecharge(self):
        base = '/api/django/records/attachments/'
        api = self._api(self.c2)
        cible = api.get(base, {'model': 'crm.lead', 'id': self.lead.pk})
        self.assertEqual(cible.status_code, 200, cible.data)
        self.assertEqual(cible.data['results'] if isinstance(cible.data, dict) else cible.data, [])
        libre = api.get(base)
        lignes = libre.data['results'] if isinstance(libre.data, dict) else libre.data
        self.assertNotIn(self.piece.pk, [r['id'] for r in lignes])
        self.assertEqual(api.get(f'{base}{self.piece.pk}/download/').status_code, 404)

    def test_collegue_ne_lit_ni_commentaire_ni_activite(self):
        """ACVI105 — sans cible, c2 « soi » ne lit ni le commentaire ni
        l'activité du lead de c1 (détail 404) ; l'activité qui lui est
        assignée reste lisible ; c1 voit tout."""
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.records.models import Activity, Comment
        ct = ContentType.objects.get_for_model(Lead)
        com = Comment.objects.create(company=self.company, content_type=ct,
                                     object_id=self.lead.pk, body='note c1', author=self.c1)
        act = Activity.objects.create(company=self.company, content_type=ct,
                                      object_id=self.lead.pk, summary='a c1',
                                      assigned_to=self.c1, created_by=self.c1)
        a_moi = Activity.objects.create(company=self.company, content_type=ct,
                                        object_id=self.lead.pk, summary='a c2',
                                        assigned_to=self.c2, created_by=self.c1)

        def ids(api, base):
            rep = api.get(base)
            self.assertEqual(rep.status_code, 200, rep.data)
            return [r['id'] for r in (rep.data['results'] if isinstance(rep.data, dict) else rep.data)]

        c2, c1 = self._api(self.c2), self._api(self.c1)
        coms, acts = '/api/django/records/comments/', '/api/django/records/activities/'
        self.assertNotIn(com.pk, ids(c2, coms))
        self.assertEqual(c2.get(f'{coms}{com.pk}/').status_code, 404)
        self.assertNotIn(act.pk, ids(c2, acts))
        self.assertEqual(c2.get(f'{acts}{act.pk}/').status_code, 404)
        self.assertIn(a_moi.pk, ids(c2, acts))
        self.assertEqual(c2.get(f'{acts}{a_moi.pk}/').status_code, 200)
        self.assertIn(com.pk, ids(c1, coms))
        self.assertTrue({act.pk, a_moi.pk} <= set(ids(c1, acts)))

    def test_perimetre_entite_exclut_le_lead(self):
        """ACVI106 — un rôle limité à l'entité A ne lit ni ne dépose rien sur
        un lead de l'entité B (même règle que le CRM : ``portee_leads``)."""
        from django.contrib.auth import get_user_model
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Lead
        from apps.entites.models import Entite
        from apps.records.models import Attachment, Comment
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        ent_a = Entite.objects.create(company=self.company, nom='Agence A', code='A')
        ent_b = Entite.objects.create(company=self.company, nom='Agence B', code='B')
        role = Role.objects.create(company=self.company, nom='Commercial A',
                                   permissions=list(COMMERCIAL_PERMISSIONS))
        role.entites_visibles.set([ent_a])
        moi = get_user_model().objects.create_user(
            username='acvi106-a', password='x', company=self.company, role=role)
        ct = ContentType.objects.get_for_model(Lead)
        pieces = {}
        for ent in (ent_a, ent_b):
            lead = Lead.objects.create(company=self.company, nom=f'L{ent.code}', owner=moi, entite=ent)
            pieces[ent.code] = (lead, Attachment.objects.create(
                company=self.company, uploaded_by=moi, content_type=ct, object_id=lead.pk,
                filename='p.pdf', file_key=f'k/{ent.code}.pdf', size=1, mime='application/pdf'))
        (lead_a, piece_a), (lead_b, piece_b) = pieces['A'], pieces['B']
        api, base = self._api(moi), '/api/django/records/attachments/'

        def lignes(rep):
            self.assertEqual(rep.status_code, 200, rep.data)
            return [r['id'] for r in (rep.data['results'] if isinstance(rep.data, dict) else rep.data)]

        self.assertEqual(lignes(api.get(base, {'model': 'crm.lead', 'id': lead_b.pk})), [])
        libre = lignes(api.get(base))
        self.assertNotIn(piece_b.pk, libre)
        self.assertIn(piece_a.pk, libre)
        coms = '/api/django/records/comments/'
        rep = api.post(coms, {'model': 'crm.lead', 'id': lead_b.pk, 'body': 'x'}, format='json')
        self.assertEqual(rep.status_code, 404, rep.data)
        self.assertEqual(Comment.objects.filter(object_id=lead_b.pk).count(), 0)
        rep = api.post(coms, {'model': 'crm.lead', 'id': lead_a.pk, 'body': 'x'}, format='json')
        self.assertEqual(rep.status_code, 201, rep.data)

    def test_role_sans_droit_crm_ne_depose_rien(self):
        from apps.records.models import Comment
        reponse = self._api(self.rh).post(
            '/api/django/records/comments/',
            {'model': 'crm.lead', 'id': self.lead.pk, 'body': 'x'}, format='json')
        self.assertEqual(reponse.status_code, 404, reponse.data)
        self.assertEqual(Comment.objects.filter(object_id=self.lead.pk).count(), 0)


class DroitDuModuleDesCiblesTests(TestCase):
    """APFS20 (C-APFS-022) — toute cible exige le droit de SON module : Admin RH
    (aucun code ventes) ne lit, ne télécharge ni ne dépose rien sur une facture
    ou un devis ; Directeur et compte hérité inchangés."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.contrib.contenttypes.models import ContentType

        from apps.crm.models import Client
        from apps.facturation.models import Facture
        from apps.records.models import Attachment, Comment
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        from apps.ventes.models import Devis
        from authentication.models import Company

        User = get_user_model()
        self.company = Company.objects.create(nom='APFS20', slug='apfs20')
        roles = dict(CANONICAL_SYSTEM_ROLES)
        self.users = {
            nom: User.objects.create_user(
                username=f'apfs20-{i}', password='x', company=self.company,
                role=Role.objects.create(company=self.company, nom=nom,
                                         permissions=list(roles[nom])))
            for i, nom in enumerate(('Directeur', 'Admin RH'))}
        self.users['hérité'] = User.objects.create_user(
            username='apfs20-legacy', password='x', company=self.company,
            role_legacy='responsable')
        client = Client.objects.create(company=self.company, nom='Cli APFS20')
        self.facture = Facture.objects.create(
            company=self.company, reference='FAC-APFS20', client=client,
            statut='emise')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-APFS20', client=client)
        self.piece = Attachment.objects.create(
            company=self.company, uploaded_by=self.users['Directeur'],
            content_type=ContentType.objects.get_for_model(Facture),
            object_id=self.facture.pk, filename='p.pdf', file_key='k/p.pdf',
            size=1, mime='application/pdf')
        self.com = Comment.objects.create(
            company=self.company, author=self.users['Directeur'],
            content_type=ContentType.objects.get_for_model(Devis),
            object_id=self.devis.pk, body='Remise négociée A : 12 %')

    def _ids(self, api, url, params=None):
        rep = api.get(url, params or {})
        self.assertEqual(rep.status_code, 200, rep.data)
        lignes = rep.data['results'] if isinstance(rep.data, dict) else rep.data
        return [r['id'] for r in lignes]

    def test_admin_rh_ne_lit_ni_ne_depose_sur_facture_et_devis(self):
        from unittest import mock

        from rest_framework.test import APIClient

        from apps.records.models import Comment
        pieces, coms = '/api/django/records/attachments/', '/api/django/records/comments/'
        attendu = {'Directeur': True, 'hérité': True, 'Admin RH': False}
        for nom, voit in attendu.items():
            api = APIClient()
            api.force_authenticate(self.users[nom])
            cible_f = {'model': 'facturation.facture', 'id': self.facture.pk}
            self.assertEqual(self.piece.pk in self._ids(api, pieces, cible_f), voit, nom)
            self.assertEqual(self.piece.pk in self._ids(api, pieces), voit, nom)
            with mock.patch('apps.records.views.fetch_attachment',
                            return_value=(b'%PDF', None)):
                rep = api.get(f'{pieces}{self.piece.pk}/download/')
            self.assertEqual(rep.status_code, 200 if voit else 404, nom)
            cible_d = {'model': 'ventes.devis', 'id': self.devis.pk}
            self.assertEqual(self.com.pk in self._ids(api, coms, cible_d), voit, nom)
            avant = Comment.objects.filter(object_id=self.devis.pk).count()
            rep = api.post(coms, dict(cible_d, body=f'note {nom}'), format='json')
            self.assertEqual(rep.status_code, 201 if voit else 404, (nom, rep.data))
            if not voit:
                self.assertEqual(rep.data['detail'], 'Cible introuvable.')
                self.assertEqual(
                    Comment.objects.filter(object_id=self.devis.pk).count(), avant)

    def test_liste_sans_cible_exclut_une_cible_non_declaree(self):
        """ALEC4 (C-ALEC-003) — la note de révision d'un BCF (« prix_achat_unitaire :
        100 → 120 », cible ``achats.boncommandefournisseur`` déclarée par aucun
        ``platform.py``) n'est plus lue par ``records/comments/`` sans cible hors
        palier administrateur : le Commercial ne la liste pas (404 au détail) et
        garde le commentaire de son lead ; le Directeur la liste. Mutant :
        retirer l'exclusion ⇒ échec."""
        from django.contrib.auth import get_user_model
        from django.contrib.contenttypes.models import ContentType
        from rest_framework.test import APIClient

        from apps.crm.models import Lead
        from apps.records.models import ALLOWED_TARGETS, Comment
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES

        self.assertNotIn(('achats', 'boncommandefournisseur'), ALLOWED_TARGETS)
        commercial = get_user_model().objects.create_user(
            username='alec4-commercial', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Commercial',
                permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Commercial'])))
        lead = Lead.objects.create(company=self.company, nom='Lead ALEC4', owner=commercial)
        note_lead = Comment.objects.create(
            company=self.company, author=self.users['Directeur'],
            content_type=ContentType.objects.get_for_model(Lead),
            object_id=lead.pk, body='Rappeler mardi')
        note_bcf = Comment.objects.create(
            company=self.company, author=self.users['Directeur'],
            content_type=ContentType.objects.get_by_natural_key('achats', 'boncommandefournisseur'),
            object_id=1, body='Révision 2 :\nprix_achat_unitaire : 100 → 120')
        coms = '/api/django/records/comments/'
        for user, voit in ((commercial, False), (self.users['Directeur'], True)):
            api = APIClient()
            api.force_authenticate(user)
            ids = self._ids(api, coms)
            self.assertEqual(note_bcf.pk in ids, voit, user.username)
            self.assertIn(note_lead.pk, ids, user.username)
            rep = api.get(f'{coms}{note_bcf.pk}/')
            self.assertEqual(rep.status_code, 200 if voit else 404, user.username)


class CorbeilleDesPiecesTests(TestCase):
    """DT-08 — la pièce retirée d'un lead ou d'un client va à la corbeille."""

    @classmethod
    def setUpTestData(cls):
        from apps.crm.models import Lead
        from authentication.models import Company
        cls.company = Company.objects.create(nom='DT08', slug='dt08')
        cls.lead = Lead.objects.create(company=cls.company, nom='Doc Lead')
        cls.user = cls._compte(cls.company, 'dt08-resp', 'responsable')
        cls.admin = cls._compte(cls.company, 'dt08-admin', 'admin')

    @staticmethod
    def _compte(company, nom, role):
        from django.contrib.auth import get_user_model
        return get_user_model().objects.create_user(
            username=nom, password='x', company=company, role_legacy=role)

    @staticmethod
    def _api(user):
        from rest_framework.test import APIClient
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _piece_de(self, cible, nom='CIN Fassi.pdf'):
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        return Attachment.objects.create(
            company=self.company, object_id=cible.pk, file_key=f'attachments/{nom}',
            content_type=ContentType.objects.get_for_model(type(cible)),
            filename=nom, size=1, mime='application/pdf', uploaded_by=self.user)

    def test_dt29_chacun_retire_et_remet_sa_piece_jamais_celle_d_un_autre(self):
        """DT-29 — chantier et lead : qui a ajouté une pièce la retire et la
        remet ; un collègue est refusé, et la liste le dit d'avance."""
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.records.models import Attachment
        base = '/api/django/records/attachments/'
        chantier = Installation.objects.create(
            company=self.company, reference='CHT-DT29',
            client=Client.objects.create(company=self.company, nom='Fassi'))
        technicien = self._compte(self.company, 'dt29-tech', 'normal')
        for cible, cle in ((chantier, 'installations.installation'), (self.lead, 'crm.lead')):
            autre, sienne = self._piece_de(cible, 'autre.pdf'), self._piece_de(cible, 'sienne.pdf')
            Attachment.objects.filter(pk=sienne.pk).update(uploaded_by=technicien)
            api = self._api(technicien)
            lignes = api.get(f'{base}?model={cle}&id={cible.pk}').data['results']
            self.assertEqual({p['id']: p['peut_retirer'] for p in lignes}, {autre.pk: False, sienne.pk: True})
            self.assertEqual(api.delete(f'{base}{autre.pk}/').status_code, 403)
            self.assertEqual(api.delete(f'{base}{sienne.pk}/').status_code, 204)
            restantes = api.get(f'{base}?model={cle}&id={cible.pk}').data['results']
            self.assertEqual([p['id'] for p in restantes], [autre.pk])
            # « Annuler » dit vrai : la pièce est de nouveau sur la fiche.
            self.assertEqual(api.post(f'{base}{sienne.pk}/restaurer/').status_code, 200)
            revenues = api.get(f'{base}?model={cle}&id={cible.pk}').data['results']
            self.assertEqual({p['id'] for p in revenues}, {autre.pk, sienne.pk})
        self._api(self.admin).delete(f'{base}{autre.pk}/')
        self.assertEqual(api.post(f'{base}{autre.pk}/restaurer/').status_code, 403)

    def test_dt56_le_depot_dit_la_fiche_et_qui_a_depose_renomme(self):
        """DT-56 — la réponse du dépôt nomme le client ; le nouveau nom garde
        l'extension et le créneau d'une photo de terrain."""
        from django.core.files.uploadedfile import SimpleUploadedFile
        base = '/api/django/records/attachments/'
        auteur, collegue = (self._compte(self.company, nom, 'normal') for nom in ('dt56-a', 'dt56-b'))
        with mock.patch('apps.records.views.store_attachment', return_value=({
                'file_key': 'attachments/x.jpg', 'filename': 'IMG_1234.jpg', 'size': 3, 'mime': 'image/jpeg'}, None)):
            depot = self._api(auteur).post(base, {
                'model': 'crm.lead', 'id': self.lead.pk,
                'file': SimpleUploadedFile('IMG_1234.jpg', b'x')}, format='multipart')
        self.assertEqual((depot.status_code, depot.data.get('filename')), (201, 'IMG_1234.jpg'), depot.data)
        self.assertIn(self.lead.nom, depot.data['fiche_nom'])
        url = f"{base}{depot.data['id']}/renommer/"
        voulu = {'nom': 'Photo - Fassi - 2027-01-02 (IMG_1234).jpg'}
        self.assertEqual(self._api(collegue).post(url, voulu, format='json').status_code, 403)
        self.assertEqual(self._api(auteur).post(url, voulu, format='json').data['filename'], voulu['nom'])
        for nom in ('', '  ', '.jpg', 'a' * 201):
            self.assertEqual(self._api(auteur).post(url, {'nom': nom}, format='json').status_code, 400, nom)
        # Une autre extension ne change pas le type du fichier.
        self.assertEqual(
            self._api(auteur).post(url, {'nom': '../../toit.pdf'}, format='json').data['filename'], 'toit.pdf.jpg')
        slot = self._piece_de(self.lead, 'slot:toit|IMG_9.jpg')
        resp = self._api(self.admin).post(f'{base}{slot.pk}/renommer/', {'nom': 'Toit sud'}, format='json')
        self.assertEqual(resp.data['filename'], 'slot:toit|Toit sud.jpg')

    def test_dt08_retiree_puis_restauree_sur_sa_fiche(self):
        """DT-08 — lead et client : la pièce part à la corbeille, son fichier
        reste, et « restaurer » la rend à sa fiche."""
        from apps.crm.models import Client, LeadActivity
        from apps.trash.models import ElementSupprime
        client = Client.objects.create(company=self.company, nom='Fassi')
        base = '/api/django/records/attachments/'
        api = self._api(self.admin)
        collegue = self._compte(self.company, 'dt08-autre', 'responsable')
        for modele, cible in (('crm.lead', self.lead), ('crm.client', client)):
            piece = self._piece_de(cible)

            def lues():
                resp = api.get(f'{base}?model={modele}&id={cible.pk}')
                data = resp.data
                return [x['id'] for x in (
                    data['results'] if 'results' in data else data)]

            with self.subTest(modele), mock.patch(
                    'apps.records.views.delete_attachment') as effacer:
                self.assertEqual(
                    api.delete(f'{base}{piece.pk}/').status_code, 204)
                effacer.assert_not_called()
                self.assertEqual(lues(), [])
                self.assertEqual(
                    api.get(f'{base}{piece.pk}/download/').status_code, 404)
                entree = ElementSupprime.objects.get(
                    object_id=piece.pk, content_type__model='attachment')
                self.assertIn('CIN Fassi.pdf', entree.libelle_snapshot)
                url = f'{base}{piece.pk}/restaurer/'
                self.assertEqual(self._api(collegue).post(url).status_code, 403)
                self.assertEqual(api.post(url).status_code, 200)
                self.assertEqual(lues(), [piece.pk])
                entree.refresh_from_db()
                self.assertIsNotNone(entree.restaure_le)
        # Une note qui portait la pièce n'offre pas un lien mort.
        from apps.crm.serializers_journal import LeadActivitySerializer
        piece = self._piece_de(self.lead)
        note = LeadActivity.objects.create(
            company=self.company, lead=self.lead, kind='note', attachment=piece)
        api.delete(f'{base}{piece.pk}/')
        note = LeadActivity.objects.get(pk=note.pk)
        self.assertIsNone(LeadActivitySerializer(note).data['attachment_url'])

    def test_dt08_autre_societe_et_corbeille_videe(self):
        from datetime import timedelta
        from django.utils import timezone
        from apps.trash.services import purger_expires
        piece = self._piece_de(self.lead)
        api = self._api(self.admin)
        url = f'/api/django/records/attachments/{piece.pk}/'
        api.delete(url)
        intrus = self._compte(type(self.company).objects.create(
            nom='DT08 autre', slug='dt08-autre'), 'dt08-intrus', 'admin')
        self.assertEqual(self._api(intrus).post(f'{url}restaurer/').status_code, 404)
        # Au terme des 30 jours, le fichier part ; la pièce ne revient plus.
        with mock.patch('apps.records.storage.get_minio_client') as minio:
            purger_expires(now=timezone.now() + timedelta(days=60))
            cles = [c.kwargs['Key'] for c in
                    minio.return_value.delete_object.call_args_list]
        self.assertEqual(cles, [piece.file_key])
        self.assertEqual(api.post(f'{url}restaurer/').status_code, 409)

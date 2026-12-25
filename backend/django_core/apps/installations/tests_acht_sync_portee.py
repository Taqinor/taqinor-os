"""ACHT27 (C-ACHT-025) — la synchro hors-ligne terrain est bornée à la portée
du viewset : `field_sync._intervention` / `_chantier` résolvent leur cible
par le même sélecteur que `InterventionViewSet` / `InstallationViewSet`
(`selectors.scoper_interventions` / `scoper_chantiers`). Une op sur une
cible invisible revient « inconnue » sans rien écrire.

Rejoue CINT-1 : le technicien B (portée équipe, sans superviseur) obtient
404 en GET sur l'intervention de A, mais ses ops `terminer` / `signer_client`
étaient `applied` et `cocher_checklist` passait le filtre.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht_sync_portee"
"""
import uuid
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.installations.field_sync import FIELD_OP_HANDLERS
from apps.installations.models import (
    ChantierChecklistItem, Installation, Intervention,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_TEAM

User = get_user_model()
SYNC = '/api/django/installations/sync/'


class SyncPorteeTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-acht27', defaults={'nom': 'Co ACHT27'})
        # ADRG42 — le rôle porte les deux codes des gestes rejoués
        # (`installation_gerer` pour la checklist, comme le Technicien livré).
        role = Role.objects.create(
            company=self.company, nom='technicien-equipe-acht27',
            permissions=['installation_voir', 'installation_gerer',
                         'intervention_gerer', SCOPE_TEAM])
        self.chef = User.objects.create_user(
            username='acht27-chef', password='x', company=self.company,
            role_legacy='responsable')
        self.a = User.objects.create_user(
            username='acht27-a', password='x', company=self.company,
            role_legacy='normal', role=role)
        self.b = User.objects.create_user(
            username='acht27-b', password='x', company=self.company,
            role_legacy='normal', role=role)
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-ACHT27',
            technicien_responsable=self.a, created_by=self.chef)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien=self.a,
            created_by=self.chef, statut=Intervention.Statut.SUR_SITE)
        self.item = ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='acht27',
            libelle='Étape ACHT27')

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _op(self, op_type, **payload):
        return {'client_op_id': str(uuid.uuid4()), 'op_type': op_type,
                'payload': payload}

    def _sync(self, user, ops):
        r = self._api(user).post(SYNC, {'ops': ops}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results']

    def _payload_cible(self, op_type):
        _handler, cible, cle = FIELD_OP_HANDLERS[op_type]
        if cible == 'chantier':
            return {cle: self.inst.id, 'cle': 'acht27', 'fait': True}
        return {cle: self.iv.id, 'signature_client': 'data:image/png;base64,AA',
                'signataire_nom': 'Client'}

    def test_chaque_op_type_hors_portee_inconnu(self):
        for op_type in FIELD_OP_HANDLERS:
            with self.subTest(op_type=op_type):
                res = self._sync(
                    self.b, [self._op(op_type, **self._payload_cible(op_type))])
                self.assertEqual(res[0]['status'], 'error', res)
                self.assertRegex(res[0]['error'],
                                 r'(Intervention inconnue|Chantier inconnu)')
        self.iv.refresh_from_db()
        self.assertEqual(self.iv.statut, Intervention.Statut.SUR_SITE)
        self.assertFalse(self.iv.signature_client)
        self.item.refresh_from_db()
        self.assertFalse(self.item.fait)

    def test_le_titulaire_applique(self):
        res = self._sync(self.a, [
            self._op('intervention.signer_client',
                     intervention=self.iv.id,
                     signature_client='data:image/png;base64,AA',
                     signataire_nom='Client'),
            self._op('chantier.cocher_checklist', chantier=self.inst.id,
                     cle='acht27', fait=True),
            self._op('intervention.terminer', intervention=self.iv.id),
        ])
        self.assertEqual([r['status'] for r in res],
                         ['applied', 'applied', 'applied'], res)
        self.iv.refresh_from_db()
        self.assertEqual(self.iv.statut, Intervention.Statut.TERMINEE)

    def test_op_refusee_sans_code_du_geste(self):
        """ADRG42 (C-ADRG-031) — la synchro vérifie le code de CHAQUE geste
        rejoué : un Technicien dont la grille a perdu le seul
        ``intervention_gerer`` (copie de ``TECHNICIEN_PERMISSIONS`` moins ce
        code) voit ses deux ops d'intervention refusées une à une (aucun effet,
        aucun ``FieldOp`` : rejouables), la checklist appliquée ; le Technicien
        complet applique tout. Mutant : inverser préfixe → code ⇒ échec."""
        from apps.installations.models import FieldOp
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        amputee = [c for c in TECHNICIEN_PERMISSIONS if c != 'intervention_gerer']
        self.assertIn('installation_gerer', amputee)
        tech = User.objects.create_user(
            username='adrg42-tech', password='x', company=self.company,
            role_legacy='normal', role=Role.objects.create(
                company=self.company, nom='Technicien sans intervention_gerer',
                permissions=amputee))
        self.inst.technicien_responsable = tech
        self.inst.save(update_fields=['technicien_responsable'])
        self.iv.technicien = tech
        self.iv.save(update_fields=['technicien'])
        ops = [self._op('intervention.checkin', intervention=self.iv.id),
               self._op('intervention.terminer', intervention=self.iv.id),
               self._op('chantier.cocher_checklist', chantier=self.inst.id,
                        cle='acht27', fait=True)]
        res = self._sync(tech, ops)
        self.assertEqual([r['status'] for r in res],
                         ['error', 'error', 'applied'], res)
        for r in res[:2]:
            self.assertIn('intervention_gerer', r['error'])
        self.iv.refresh_from_db()
        self.assertEqual(self.iv.statut, Intervention.Statut.SUR_SITE)
        self.assertFalse(FieldOp.objects.filter(
            client_op_id__in=[o['client_op_id'] for o in ops[:2]]).exists())
        complet = User.objects.create_user(
            username='adrg42-complet', password='x', company=self.company,
            role_legacy='normal', role=Role.objects.create(
                company=self.company, nom='Technicien ADRG42',
                permissions=list(TECHNICIEN_PERMISSIONS)))
        self.iv.technicien = complet
        self.iv.save(update_fields=['technicien'])
        self.inst.technicien_responsable = complet
        self.inst.save(update_fields=['technicien_responsable'])
        res = self._sync(complet, [
            self._op('intervention.signer_client', intervention=self.iv.id,
                     signature_client='data:image/png;base64,AA',
                     signataire_nom='Client'),
            self._op('chantier.cocher_checklist', chantier=self.inst.id,
                     cle='acht27', fait=False),
            self._op('intervention.terminer', intervention=self.iv.id)])
        self.assertEqual([r['status'] for r in res],
                         ['applied', 'applied', 'applied'], res)


class LectureChantierTechnicienInterventionTests(TestCase):
    """ERR-CHT-TECH-CHANTIER-404 — le technicien d'une intervention LIT son
    chantier (panneau « Infos client ») sans en être le responsable ; rien
    d'autre ne s'élargit (écriture, synchro, autre société)."""

    URL = '/api/django/installations/chantiers/{}/'

    def _user(self, company, role, username):
        return User.objects.create_user(
            username=username, password='x', company=company,
            role_legacy='normal', role=role)

    def _role(self, company, nom):
        return Role.objects.create(
            company=company, nom=nom,
            permissions=['installation_voir', 'intervention_gerer',
                         SCOPE_TEAM])

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-cht404', defaults={'nom': 'Co CHT404'})
        role = self._role(self.company, 'technicien-cht404')
        chef = User.objects.create_user(
            username='cht404-chef', password='x', company=self.company,
            role_legacy='responsable')
        self.a = self._user(self.company, role, 'cht404-a')
        self.b = self._user(self.company, role, 'cht404-b')
        self.c = self._user(self.company, role, 'cht404-c')
        # Chantier de A (responsable) ; l'intervention est assignée à B.
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-CHT404',
            technicien_responsable=self.a, created_by=chef)
        for _ in range(2):  # deux interventions → aucune ligne dupliquée
            Intervention.objects.create(
                company=self.company, installation=self.inst,
                type_intervention='pose', technicien=self.b,
                created_by=chef)
        ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='cht404',
            libelle='Étape CHT404')
        autre = Company.objects.create(slug='co-cht404-autre', nom='Autre')
        self.x = self._user(
            autre, self._role(autre, 'technicien-cht404-autre'), 'cht404-x')

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_technicien_assigne_lit_le_chantier(self):
        r = self._api(self.b).get(self.URL.format(self.inst.id))
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertEqual(r.data['id'], self.inst.id)
        data = self._api(self.b).get(
            '/api/django/installations/chantiers/').data
        lignes = data['results'] if isinstance(data, dict) else data
        # Une source (``chantiers_du_compte``) : la LISTE montre le chantier que
        # la fiche ouvre, une seule fois malgré ses deux interventions.
        self.assertEqual([c['id'] for c in lignes], [self.inst.id])

    def test_mes_chantiers_ceux_ou_je_pose_aussi(self):
        """ACHT1916 (C10-1) — « Mes chantiers » d'un technicien : où il pose,
        une fois, et jamais ceux d'un collègue."""
        def miens(user):
            data = self._api(user).get('/api/django/installations/chantiers/?mine=only').data
            return [c['id'] for c in (data['results'] if isinstance(data, dict) else data)]
        self.assertEqual(miens(self.b), [self.inst.id])
        self.assertEqual(miens(self.c), [])
        Intervention.objects.filter(installation=self.inst).update(annulee=True)
        self.assertEqual(miens(self.b), [])

    def test_technicien_non_assigne_meme_societe_404(self):
        r = self._api(self.c).get(self.URL.format(self.inst.id))
        self.assertEqual(r.status_code, 404)

    def test_autre_societe_404(self):
        r = self._api(self.x).get(self.URL.format(self.inst.id))
        self.assertEqual(r.status_code, 404)

    def test_aucune_ecriture_elargie(self):
        r = self._api(self.b).patch(
            self.URL.format(self.inst.id), {'notes': 'b'}, format='json')
        # ASEC75 — sans ``installation_gerer`` : refusé avant la portée (403).
        self.assertEqual(r.status_code, 403)
        r = self._api(self.b).post(SYNC, {'ops': [{
            'client_op_id': str(uuid.uuid4()),
            'op_type': 'chantier.cocher_checklist',
            'payload': {'chantier': self.inst.id, 'cle': 'cht404',
                        'fait': True}}]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['results'][0]['status'], 'error', r.data)
        self.assertFalse(ChantierChecklistItem.objects.get(
            installation=self.inst).fait)


class CheckListDuTechnicienAffecteTests(TestCase):
    """Rejeu C7 — le Technicien (grille livrée) affecté à une intervention
    d'un chantier dont il n'est PAS le responsable : il lit la check-list (et
    les onglets sans prix ni achat de sa fiche) et la coche, en ligne comme
    par la synchro. Non affecté, intervention annulée, autre société : 404 /
    « Chantier inconnu ». ``approvisionnement`` (fournisseurs, BC, DA) reste
    fermé ; aucune écriture du chantier ne s'élargit (PATCH, annuler)."""

    BASE = '/api/django/installations/chantiers/{}/'

    def _tech(self, company, username):
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role, _ = Role.objects.get_or_create(
            company=company, nom='Technicien C7',
            defaults={'permissions': list(TECHNICIEN_PERMISSIONS)})
        return User.objects.create_user(
            username=username, password='x', company=company,
            role_legacy='normal', role=role)

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-c7', defaults={'nom': 'Co C7'})
        chef = User.objects.create_user(
            username='c7-chef', password='x', company=self.company,
            role_legacy='responsable')
        self.resp = self._tech(self.company, 'c7-resp')
        self.affecte = self._tech(self.company, 'c7-affecte')
        self.autre = self._tech(self.company, 'c7-autre')
        self.inst = Installation.objects.create(
            company=self.company, reference='CH-C7',
            technicien_responsable=self.resp, created_by=chef)
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', technicien=self.affecte, created_by=chef)
        ChantierChecklistItem.objects.create(
            company=self.company, installation=self.inst, cle='c7',
            libelle='Étape C7')
        societe_x = Company.objects.create(slug='co-c7-x', nom='Autre C7')
        self.x = self._tech(societe_x, 'c7-x')

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _get(self, user, suffixe):
        return self._api(user).get(self.BASE.format(self.inst.id) + suffixe)

    def _sync_cocher(self, user, fait=True):
        r = self._api(user).post(SYNC, {'ops': [{
            'client_op_id': str(uuid.uuid4()),
            'op_type': 'chantier.cocher_checklist',
            'payload': {'chantier': self.inst.id, 'cle': 'c7', 'fait': fait}}]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['results'][0]

    def test_affecte_lit_la_checklist_et_les_onglets_sans_prix(self):
        r = self._get(self.affecte, 'checklist/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        self.assertEqual([i['cle'] for i in r.data['items']], ['c7'])
        for suffixe in ('historique/', 'etapes/', 'recette/', 'pack-remise/'):
            with self.subTest(suffixe=suffixe):
                self.assertEqual(self._get(self.affecte, suffixe).status_code, 200)
        # Données d'achat (fournisseurs, BC, DA) : reste fermé.
        self.assertEqual(self._get(self.affecte, 'approvisionnement/').status_code, 404)

    def test_affecte_coche_en_ligne_et_par_la_synchro(self):
        r = self._api(self.affecte).post(
            self.BASE.format(self.inst.id) + 'cocher-checklist/',
            {'cle': 'c7', 'fait': True}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        item = ChantierChecklistItem.objects.get(installation=self.inst)
        self.assertTrue(item.fait)
        self.assertEqual(self._sync_cocher(self.affecte, fait=False)['status'], 'applied')
        item.refresh_from_db()
        self.assertFalse(item.fait)

    def test_non_affecte_et_autre_societe_restent_dehors(self):
        for user in (self.autre, self.x):
            with self.subTest(user=user.username):
                for suffixe in ('checklist/', 'historique/', 'etapes/',
                                'recette/', 'pack-remise/'):
                    self.assertEqual(self._get(user, suffixe).status_code, 404)
                r = self._api(user).post(
                    self.BASE.format(self.inst.id) + 'cocher-checklist/',
                    {'cle': 'c7', 'fait': True}, format='json')
                self.assertEqual(r.status_code, 404)
                res = self._sync_cocher(user)
                self.assertEqual(res['status'], 'error', res)
        self.assertFalse(ChantierChecklistItem.objects.get(installation=self.inst).fait)

    def test_intervention_annulee_ne_coche_plus(self):
        Intervention.objects.filter(pk=self.iv.pk).update(annulee=True)
        res = self._sync_cocher(self.affecte)
        self.assertEqual(res['status'], 'error', res)
        self.assertFalse(ChantierChecklistItem.objects.get(installation=self.inst).fait)

    def test_affecte_ne_modifie_ni_n_annule_le_chantier(self):
        """À vérifier du rejeu : « Annuler le chantier » / « Mettre à jour »
        visibles en technicien — le serveur refuse (404, hors portée
        d'écriture) et rien ne change."""
        api = self._api(self.affecte)
        r = api.patch(self.BASE.format(self.inst.id), {'notes': 'x'}, format='json')
        self.assertEqual(r.status_code, 404)
        r = api.post(self.BASE.format(self.inst.id) + 'annuler/',
                     {'motif': 'x'}, format='json')
        self.assertEqual(r.status_code, 404)
        self.inst.refresh_from_db()
        self.assertFalse(self.inst.annule)


class MesChantiersSansBaseTests(SimpleTestCase):
    """ACHT1916 (C10-1) — la requête de « Mes chantiers », sans base."""

    def test_responsable_ou_poseur_sans_jointure_et_dans_la_portee(self):
        from apps.installations.selectors_portee import mes_chantiers
        moi = User(pk=77, company_id=5)
        portee = Installation.objects.filter(company_id=5, reference='PORTEE')
        with mock.patch('apps.installations.permissions.lit_seulement_l_etat',
                        return_value=False):
            sql = str(mes_chantiers(portee, moi).query)
        self.assertIn("PORTEE", sql)   # la portée du compte reste posée
        self.assertIn('"technicien_responsable_id" = 77 OR EXISTS', sql)
        self.assertIn('NOT V0."annulee"', sql)
        self.assertIn('V0."technicien_id" = 77', sql)
        # Aucune jointure au premier niveau : pas de chantier en double.
        self.assertNotIn('JOIN', sql.split('EXISTS')[0])

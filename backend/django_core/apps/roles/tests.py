"""Tests RBAC : sérialisation des utilisateurs d'un rôle + audit des rôles.

Couvre :
- l'API /roles/ renvoie la liste légère des utilisateurs portant chaque rôle
  (tâche RBAC « afficher les utilisateurs assignés »),
- create/update/delete d'un rôle écrit une ligne SettingsAuditLog
  section='roles' (tâche RBAC « journaliser à l'audit »),
- la société reste forcée côté serveur (multi-tenant),
- les protections existantes (rôle système / rôle assigné) ne sont pas
  affaiblies,
- VX234 : le diff structuré (permissions ajoutées/retirées) est journalisé
  même pour un échange net-neutre (compte de permissions inchangé).
"""
import json

from django.test import SimpleTestCase, TestCase
from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.parametres.models import SettingsAuditLog
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_PERMISSIONS, ALL_PERMISSIONS, DIRECTEUR_PERMISSIONS,
)

User = get_user_model()


class ExportsSansPrixAchatTests(TestCase):
    """TR-61 — un droit caché à l'écran l'est aussi à l'export : sans
    « prix_achat_voir », aucun classeur du stock ne porte un coût d'achat,
    même pour un administrateur."""
    PRIX = '7373.73'
    EXPORTS = (
        ('post', 'produits/export-xlsx/'),
        ('get', 'produits/valorisation-xlsx/'),
        ('get', 'produits/analyse-achats/export-xlsx/'),
        ('post', 'mouvements/export-xlsx/'),
        ('get', 'prix-fournisseurs/export-xlsx/?fournisseur={fournisseur}'),
        ('get', 'inventaires-annuels/{inventaire}/export-xlsx/'),
    )

    def setUp(self):
        from apps.stock.models import Fournisseur, PrixFournisseur, Produit
        from apps.stock.services import figer_inventaire_annuel
        self.company = Company.objects.create(nom='TR61', slug='tr61')
        complet = self._compte('tr61_tout', ALL_PERMISSIONS)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur TR61', sku='TR61', quantite_stock=3,
            prix_achat=self.PRIX, prix_vente='9000')
        fournisseur = Fournisseur.objects.create(company=self.company, nom='Fournisseur TR61')
        PrixFournisseur.objects.create(
            company=self.company, produit=self.produit, fournisseur=fournisseur,
            prix_achat=self.PRIX)
        self.ids = {
            'fournisseur': fournisseur.pk,
            'inventaire': figer_inventaire_annuel(self.company, 2025, complet).pk}
        self.avec = self._api(complet)
        self.sans = self._api(self._compte(
            'tr61_sans', [c for c in ALL_PERMISSIONS if c != 'prix_achat_voir']))

    def _compte(self, nom, permissions):
        role = Role.objects.create(company=self.company, nom=nom, permissions=list(permissions))
        return User.objects.create_user(
            username=nom, password='x', company=self.company, role=role)

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _cellules(self, api, methode, adresse):
        """Les valeurs du classeur servi, ou ``None`` si l'export est refusé."""
        import io

        from openpyxl import load_workbook
        resp = getattr(api, methode)(
            '/api/django/stock/' + adresse.format(**self.ids),
            {'ids': [self.produit.pk]} if methode == 'post' else None, format='json')
        if resp.status_code == 403:
            return None
        self.assertEqual(resp.status_code, 200, adresse)
        contenu = resp.getvalue() if resp.streaming else resp.content
        return [str(v) for feuille in load_workbook(io.BytesIO(contenu))
                for ligne in feuille.iter_rows(values_only=True) for v in ligne if v is not None]

    def test_aucun_export_ne_sert_un_cout_sans_le_droit(self):
        vus = 0
        for methode, adresse in self.EXPORTS:
            with self.subTest(export=adresse):
                avec = self._cellules(self.avec, methode, adresse)
                self.assertIsNotNone(avec)
                vus += any(self.PRIX in v for v in avec)
                for valeur in self._cellules(self.sans, methode, adresse) or []:
                    self.assertNotIn(self.PRIX, valeur)
        self.assertGreaterEqual(vus, 2)  # le prix est bien servi à qui a le droit


class RolesRbacTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='RBAC Co', slug='rbac-co')
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True,
        )
        self.admin = User.objects.create_user(
            username='rbac_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company,
        )
        self.api = APIClient()
        token = str(AccessToken.for_user(self.admin))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def test_role_nom_numerique_refuse_400(self):
        """ENF11 — ``nom`` doit être une chaîne JSON (pas de coercition)."""
        resp = self.api.post(
            '/api/django/roles/', {'nom': 5, 'permissions': []}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('nom', resp.data)

    # ── Liste des utilisateurs assignés ──────────────────────────────────
    def test_role_serializer_lists_assigned_users(self):
        role = Role.objects.create(
            company=self.company, nom='Comptable', permissions=['stock_voir'])
        User.objects.create_user(
            username='clara', password='x', role=role, company=self.company)
        User.objects.create_user(
            username='omar', password='x', role=role, company=self.company)
        resp = self.api.get(f'/api/django/roles/{role.id}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['users_count'], 2)
        usernames = sorted(u['username'] for u in resp.data['users'])
        self.assertEqual(usernames, ['clara', 'omar'])
        for u in resp.data['users']:
            self.assertIn('id', u)
            self.assertEqual((u['nom'], u['actif']), (u['username'], True))

    def test_role_sans_aucun_droit_refuse(self):
        for corps in ({'nom': 'Vide'}, {'nom': 'Vide', 'permissions': []}):
            resp = self.api.post('/api/django/roles/', corps, format='json')
            self.assertEqual(resp.status_code, 400, corps)
            self.assertIn('au moins un droit', str(resp.data))
        role = Role.objects.create(company=self.company, nom='Ancien', permissions=[])
        url = f'/api/django/roles/{role.id}/'
        self.assertEqual(self.api.patch(url, {'permissions': []}, format='json').status_code, 400)
        self.assertEqual(self.api.patch(url, {'nom': 'Renommé'}, format='json').status_code, 200)

    # ── Audit create / update / delete ───────────────────────────────────
    def test_create_role_writes_audit_row(self):
        resp = self.api.post(
            '/api/django/roles/',
            {'nom': 'Magasinier', 'permissions': ['stock_voir', 'stock_creer']},
            format='json')
        self.assertEqual(resp.status_code, 201)
        rows = SettingsAuditLog.objects.filter(
            company=self.company, section='roles')
        self.assertEqual(rows.count(), 1)
        row = rows.first()
        self.assertEqual(row.field_label, 'Rôle créé')
        self.assertEqual(row.user, self.admin)
        self.assertIn('Magasinier', row.new_value)

    def test_update_role_permissions_writes_audit_row(self):
        role = Role.objects.create(
            company=self.company, nom='Vendeur', permissions=['ventes_voir'])
        resp = self.api.patch(
            f'/api/django/roles/{role.id}/',
            {'permissions': ['ventes_voir', 'ventes_creer']},
            format='json')
        self.assertEqual(resp.status_code, 200)
        rows = SettingsAuditLog.objects.filter(
            company=self.company, section='roles', field_label='Rôle modifié')
        self.assertEqual(rows.count(), 1)

    def test_update_without_change_writes_no_audit_row(self):
        role = Role.objects.create(
            company=self.company, nom='Vendeur', permissions=['ventes_voir'])
        resp = self.api.patch(
            f'/api/django/roles/{role.id}/',
            {'permissions': ['ventes_voir']}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(SettingsAuditLog.objects.filter(
            section='roles', field_label='Rôle modifié').exists())

    def test_delete_role_writes_audit_row(self):
        role = Role.objects.create(
            company=self.company, nom='Temp', permissions=['stock_voir'])
        resp = self.api.delete(f'/api/django/roles/{role.id}/')
        self.assertEqual(resp.status_code, 204)
        rows = SettingsAuditLog.objects.filter(
            company=self.company, section='roles', field_label='Rôle supprimé')
        self.assertEqual(rows.count(), 1)

    # ── Protections existantes préservées ────────────────────────────────
    def test_cannot_delete_system_role(self):
        resp = self.api.delete(f'/api/django/roles/{self.admin_role.id}/')
        self.assertEqual(resp.status_code, 403)
        self.assertTrue(Role.objects.filter(id=self.admin_role.id).exists())

    def test_cannot_delete_assigned_role(self):
        role = Role.objects.create(
            company=self.company, nom='Assigné', permissions=['stock_voir'])
        User.objects.create_user(
            username='ria', password='x', role=role, company=self.company)
        resp = self.api.delete(f'/api/django/roles/{role.id}/')
        self.assertEqual(resp.status_code, 403)
        self.assertIn('porté par : ria.', str(resp.data))
        self.assertTrue(Role.objects.filter(id=role.id).exists())

    # ── VX234 : diff structuré (échange net-neutre reste lisible) ────────
    def test_net_neutral_permission_swap_logs_added_and_removed(self):
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=['crm_voir', 'crm_supprimer'])
        resp = self.api.patch(
            f'/api/django/roles/{role.id}/',
            {'permissions': ['crm_voir', 'ventes_export']}, format='json')
        self.assertEqual(resp.status_code, 200)
        row = SettingsAuditLog.objects.get(
            company=self.company, section='roles', field_label='Rôle modifié')
        new_value = json.loads(row.new_value)
        self.assertEqual(new_value['ajoutees'], ['ventes_export'])
        self.assertEqual(new_value['retirees'], ['crm_supprimer'])
        # Le compte total est net-neutre (2 → 2) : la preuve du bug corrigé
        # est que le diff distingue quand même les deux codes échangés.
        self.assertEqual(new_value['total'], 2)

    def test_create_role_audit_new_value_is_json_with_ajoutees(self):
        resp = self.api.post(
            '/api/django/roles/',
            {'nom': 'Magasinier2', 'permissions': ['stock_voir', 'stock_creer']},
            format='json')
        self.assertEqual(resp.status_code, 201)
        row = SettingsAuditLog.objects.get(
            company=self.company, section='roles', field_label='Rôle créé',
            field='role:Magasinier2')
        new_value = json.loads(row.new_value)
        self.assertEqual(
            sorted(new_value['ajoutees']), ['stock_creer', 'stock_voir'])
        self.assertEqual(new_value['retirees'], [])

    def test_permissions_liste_de_textes_sinon_400(self):
        # ENF11 — `permissions` null / objet / texte / code non texte : 400
        # qui nomme le champ ; le rôle n'est pas modifié.
        role = Role.objects.create(
            company=self.company, nom='Strict', permissions=['stock_voir'])
        url = f'/api/django/roles/{role.id}/'
        for mauvais in (None, {}, 'stock_voir', [1], [None]):
            for methode in (self.api.patch, self.api.put):
                resp = methode(url, {'nom': 'Strict', 'permissions': mauvais},
                               format='json')
                self.assertEqual(resp.status_code, 400, (mauvais, resp.data))
                self.assertIn('permissions', resp.data)
        role.refresh_from_db()
        self.assertEqual(role.permissions, ['stock_voir'])

    def test_code_permission_schema_et_serveur_un_seul_predicat(self):
        # CI #1000 — le schéma publie le motif des codes (catalogue OU
        # « app visible ») que le serveur applique : « 00 » conforme à
        # « chaîne » ne l'est plus, et chaque code du catalogue passe.
        import re
        from apps.roles.serializers import (
            MOTIF_CODE_PERMISSION, RoleSerializer)
        motif = re.compile(MOTIF_CODE_PERMISSION)
        champ = RoleSerializer().fields['permissions'].child
        for code in ('0', '00', 'stock', 'app_crm', 'stock_voir\n'):
            self.assertIsNone(motif.fullmatch(code), code)
            with self.assertRaises(DRFValidationError):
                champ.run_validation(code)
        for code in (ALL_PERMISSIONS[0], 'app_crm_voir'):
            self.assertIsNotNone(motif.fullmatch(code), code)
            self.assertEqual(champ.run_validation(code), code)
        resp = self.api.post(
            '/api/django/roles/',
            {'nom': 'Zero', 'permissions': ['00']}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertIn('permissions', resp.data)

    def test_code_permission_reponse_chaine_libre_requete_motif(self):
        # CI #1000 (2) — un rôle stocké porte des codes hors motif (hérités,
        # semés : ``portail_client_acces``) : la RÉPONSE les lit sans les
        # refuser, donc le schéma de réponse est une chaîne libre ; seule la
        # REQUÊTE publie le motif des codes acceptés.
        from apps.roles.serializers import (
            MOTIF_CODE_PERMISSION, CodePermission, _CodePermission)
        ext = _CodePermission(CodePermission())
        self.assertEqual(ext.map_serializer_field(None, 'response'),
                         {'type': 'string'})
        self.assertEqual(
            ext.map_serializer_field(None, 'request'),
            {'type': 'string', 'pattern': MOTIF_CODE_PERMISSION})
        role = Role.objects.create(
            company=self.company, nom='Herite',
            permissions=['portail_client_acces'])
        resp = self.api.get(f'/api/django/roles/{role.id}/')
        self.assertEqual(resp.json()['permissions'], ['portail_client_acces'])

    def test_nom_de_99_signes_cree_sans_500_et_cle_audit_bornee(self):
        # CI #1000 (2) — ``role:<nom>`` (5 + 99 signes) débordait la colonne
        # ``SettingsAuditLog.field`` (100) : 500 APRÈS la création. La clé
        # d'audit est bornée ; le nom de 100 signes (max du modèle) passe aussi.
        for longueur in (99, 100):
            nom = '0' * longueur
            resp = self.api.post(
                '/api/django/roles/',
                {'nom': nom, 'permissions': ['crm_voir'], 'entites_visibles': [],
                 'perimetre': None}, format='json')
            self.assertEqual(resp.status_code, 201, resp.content)
            ligne = SettingsAuditLog.objects.filter(
                section='roles', field__startswith='role:00').last()
            self.assertEqual(len(ligne.field), 100)
        resp = self.api.post(
            '/api/django/roles/',
            {'nom': '0' * 101, 'permissions': []}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('nom', resp.data)

    def test_entites_visibles_liste_sinon_400(self):
        # ENF11 (api-fuzz) — `entites_visibles` est une liste d'identifiants :
        # `{}` / texte / nombre = 400 (DRF lisait `{}` comme « liste vide »).
        role = Role.objects.create(
            company=self.company, nom='Perimetre', permissions=['stock_voir'])
        url = f'/api/django/roles/{role.id}/'
        for mauvais in ({}, 'x', 3):
            resp = self.api.patch(
                url, {'entites_visibles': mauvais}, format='json')
            self.assertEqual(resp.status_code, 400, (mauvais, resp.data))
            self.assertIn('entites_visibles', resp.data)
        resp = self.api.patch(url, {'entites_visibles': []}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)

    def test_company_is_forced_server_side_on_create(self):
        other = Company.objects.create(nom='Autre', slug='autre-co')
        resp = self.api.post(
            '/api/django/roles/',
            {'nom': 'Pirate', 'permissions': ['stock_voir'],
             'company': other.id},
            format='json')
        self.assertEqual(resp.status_code, 201)
        role = Role.objects.get(nom='Pirate')
        self.assertEqual(role.company, self.company)


class RolesEscalationGuardTest(TestCase):
    """ERR5 : un Responsable (palier promu, non-admin) ne peut pas s'auto-
    octroyer de permissions élevées ni modifier un rôle système, ce qui le
    promouvrait Administrateur."""

    def setUp(self):
        from apps.roles.permissions_registre import (
            RESPONSABLE_PERMISSIONS,
            COMMERCIAL_PERMISSIONS,
        )
        self.company = Company.objects.create(nom='Esc Co', slug='esc-co')
        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        # Rôle (non système) porté par le Responsable, avec users_voir → palier
        # responsable mais SANS roles_gerer (donc non-admin).
        self.resp_role = Role.objects.create(
            company=self.company, nom='Resp perso',
            permissions=list(RESPONSABLE_PERMISSIONS), est_systeme=False)
        self.resp = User.objects.create_user(
            username='esc_resp', password='x', role=self.resp_role,
            role_legacy='responsable', company=self.company)
        self.admin = User.objects.create_user(
            username='esc_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company)
        self.com_perms = list(COMMERCIAL_PERMISSIONS)

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_responsable_cannot_self_grant_roles_gerer(self):
        # Tente d'ajouter roles_gerer à son propre rôle → auto-escalade admin.
        new_perms = list(self.resp_role.permissions) + ['roles_gerer']
        resp = self._api(self.resp).patch(
            f'/api/django/roles/{self.resp_role.id}/',
            {'permissions': new_perms}, format='json')
        self.assertIn(resp.status_code, (400, 403), resp.data)
        self.resp_role.refresh_from_db()
        self.assertNotIn('roles_gerer', self.resp_role.permissions)

    def test_responsable_cannot_grant_elevated_on_new_role(self):
        resp = self._api(self.resp).post(
            '/api/django/roles/',
            {'nom': 'Pirate', 'permissions': ['crm_voir', 'prix_achat_voir']},
            format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        self.assertFalse(Role.objects.filter(
            company=self.company, nom='Pirate').exists())

    def test_responsable_cannot_modify_system_role(self):
        # Modifier un rôle système (ici Administrateur) est réservé à l'admin.
        resp = self._api(self.resp).patch(
            f'/api/django/roles/{self.admin_role.id}/',
            {'permissions': ['crm_voir']}, format='json')
        self.assertIn(resp.status_code, (400, 403), resp.data)
        self.admin_role.refresh_from_db()
        self.assertIn('roles_gerer', self.admin_role.permissions)

    def test_responsable_can_create_non_elevated_role(self):
        resp = self._api(self.resp).post(
            '/api/django/roles/',
            {'nom': 'Magasinier', 'permissions': ['stock_voir']},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_admin_can_grant_elevated_permission(self):
        resp = self._api(self.admin).post(
            '/api/django/roles/',
            {'nom': 'Compta', 'permissions': ['reporting_voir',
                                              'prix_achat_voir']},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        role = Role.objects.get(nom='Compta')
        self.assertIn('prix_achat_voir', role.permissions)

    def test_responsable_cannot_edit_own_role_permissions(self):
        # Même sans permission élevée, modifier les permissions de SON PROPRE
        # rôle est bloqué (auto-escalade défensive).
        resp = self._api(self.resp).patch(
            f'/api/django/roles/{self.resp_role.id}/',
            {'permissions': self.com_perms}, format='json')
        self.assertIn(resp.status_code, (400, 403), resp.data)

    def test_non_admin_ne_definit_pas_un_role_plus_large(self):
        """ASEC55 — rejoue la sonde C-ASEC-VER-002 : un Commercial responsable
        ne crée ni n'élargit un rôle au-delà du sien (403 ``role_plus_large``,
        même fonction que l'attribution ASEC2) ; le Directeur garde la main."""
        from django.core.management import call_command
        call_command('init_roles', verbosity=0)
        sys_role = {r.nom: r for r in Role.objects.filter(company=self.company)}
        c_role = sys_role['Commercial responsable']
        self.assertFalse({'paie_gerer', 'compta_valider'} & set(c_role.permissions))
        self.assertIn('users_gerer', c_role.permissions)
        c = User.objects.create_user(
            username='asec55_c', password='x', role=c_role,
            company=self.company)
        self.assertFalse(c.is_admin_role)
        d = User.objects.create_user(
            username='asec55_d', password='x', role=sys_role['Directeur'],
            company=self.company)
        r = Role.objects.create(company=self.company, nom='R étroit',
                                permissions=['crm_voir'])
        porteur = User.objects.create_user(
            username='asec55_com', password='x', role=r, company=self.company)
        lrole = Role.objects.create(company=self.company, nom='L large',
                                    permissions=['crm_voir', 'compta_valider'])
        api_c = self._api(c)

        ok = api_c.post('/api/django/roles/',
                        {'nom': 'C étroit', 'permissions': ['crm_voir']},
                        format='json')
        self.assertEqual(ok.status_code, 201, ok.data)

        def etat():
            return sorted((x.pk, x.nom, sorted(x.permissions or []))
                          for x in Role.objects.filter(company=self.company))

        avant = etat()
        audits = SettingsAuditLog.objects.filter(section='roles').count()

        def refus(resp):
            self.assertEqual(resp.status_code, 403, resp.data)
            self.assertEqual(resp.data.get('code'), 'role_plus_large', resp.data)
            self.assertEqual(etat(), avant)
            self.assertEqual(
                SettingsAuditLog.objects.filter(section='roles').count(), audits)

        refus(api_c.post('/api/django/roles/',
                         {'nom': 'Large', 'permissions': ['crm_voir', 'paie_gerer']},
                         format='json'))
        refus(api_c.patch(f'/api/django/roles/{r.id}/',
                          {'permissions': ['crm_voir', 'paie_gerer']},
                          format='json'))
        refus(api_c.patch(f'/api/django/roles/{lrole.id}/',
                          {'nom': 'L renommé'}, format='json'))
        porteur.refresh_from_db()
        self.assertEqual(porteur.role.permissions, ['crm_voir'])

        resp = self._api(d).patch(f'/api/django/roles/{r.id}/',
                                  {'permissions': ['crm_voir', 'paie_gerer']},
                                  format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        r.refresh_from_db()
        self.assertIn('paie_gerer', r.permissions)

    def test_non_admin_ne_reduit_ni_ne_supprime_un_role_plus_large(self):
        """TR-10 — le rôle EXISTANT compte aussi : un Commercial responsable ne
        réduit ni ne supprime un rôle sans porteur plus large que le sien ; il
        garde la main sur un rôle plus étroit, et le Directeur sur tous."""
        from django.core.management import call_command
        call_command('init_roles', verbosity=0)

        def compte(nom, role):
            return self._api(User.objects.create_user(
                username=nom, password='x', company=self.company,
                role=Role.objects.get(company=self.company, nom=role)))
        responsable = compte('tr10_resp', 'Commercial responsable')
        directeur = compte('tr10_dir', 'Directeur')
        codes = ['crm_voir', 'compta_valider']
        large = Role.objects.create(
            company=self.company, nom='TR10 large', permissions=codes)
        etroit = Role.objects.create(
            company=self.company, nom='TR10 étroit', permissions=['crm_voir'])
        url = f'/api/django/roles/{large.id}/'
        # La raison est servie avec le rôle, avant tout geste.
        self.assertIn("des droits que vous n'avez pas",
                      responsable.get(url).data['refus_gestion'])
        self.assertIsNone(directeur.get(url).data['refus_gestion'])
        self.assertIsNone(responsable.get(
            f'/api/django/roles/{etroit.id}/').data['refus_gestion'])
        propre = Role.objects.get(company=self.company, nom='Commercial responsable')
        self.assertIn('rôle système', responsable.get(
            f'/api/django/roles/{propre.id}/').data['refus_gestion'])
        for geste, appel in (
                ('réduire', lambda: responsable.patch(
                    url, {'permissions': ['crm_voir']}, format='json')),
                ('supprimer', lambda: responsable.delete(url))):
            with self.subTest(geste=geste):
                resp = appel()
                self.assertEqual(resp.status_code, 403, resp.data)
                self.assertEqual(resp.data.get('code'), 'role_plus_large', resp.data)
                self.assertEqual(Role.objects.get(pk=large.pk).permissions, codes)
        resp = responsable.delete(f'/api/django/roles/{etroit.id}/')
        self.assertEqual(resp.status_code, 204, resp.data)
        resp = directeur.patch(url, {'permissions': ['crm_voir']}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(directeur.delete(url).status_code, 204)

    def test_non_admin_ne_change_pas_le_perimetre_de_donnees(self):
        """ADRG98 — le Commercial responsable (rôle système `init_roles`) ne
        vide pas les entités visibles ni ne pose un périmètre sur son propre
        rôle : 403, rien d'écrit ; le Directeur garde la main (200)."""
        from django.core.management import call_command
        from apps.entites.services import creer_entite
        call_command('init_roles', verbosity=0)
        sys_role = {r.nom: r for r in Role.objects.filter(company=self.company)}
        c_role = sys_role['Commercial responsable']
        e1 = creer_entite(self.company, nom='Agence 1', code='E1')
        c_role.entites_visibles.set([e1])
        c = User.objects.create_user(
            username='adrg98_c', password='x', role=c_role,
            company=self.company)
        d = User.objects.create_user(
            username='adrg98_d', password='x', role=sys_role['Directeur'],
            company=self.company)
        url = f'/api/django/roles/{c_role.id}/'
        for corps in ({'entites_visibles': []}, {'perimetre': 'ventes'}):
            with self.subTest(corps=corps):
                resp = self._api(c).patch(url, corps, format='json')
                self.assertEqual(resp.status_code, 403, resp.data)
                c_role.refresh_from_db()
                self.assertEqual(
                    list(c_role.entites_visibles.values_list('pk', flat=True)),
                    [e1.pk])
                self.assertIsNone(c_role.perimetre)
        resp = self._api(d).patch(url, {'entites_visibles': []}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(c_role.entites_visibles.exists())


class RevueAccesTest(TestCase):
    """XPLT12 — Rapport de revue d'accès & comptes dormants.

    Couvre : le rapport liste les dormants avec leurs permissions effectives,
    le 2FA et les sessions actives ; le seuil ``dormant_days`` est paramétrable ;
    l'export CSV fonctionne ; un non-admin est refusé (403) ; l'isolation tenant
    (aucun compte d'une autre société ne fuit)."""

    def setUp(self):
        from datetime import timedelta
        from django.utils import timezone
        from authentication.models import UserSession
        from apps.roles.permissions_registre import RESPONSABLE_PERMISSIONS

        self.company = Company.objects.create(nom='Revue Co', slug='revue-co')
        self.other = Company.objects.create(nom='Autre Co', slug='autre-revue')

        self.admin_role = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        # Rôle non-admin (aucun roles_gerer) pour tester le 403.
        self.resp_role = Role.objects.create(
            company=self.company, nom='Resp perso',
            permissions=list(RESPONSABLE_PERMISSIONS), est_systeme=False)

        now = timezone.now()
        self.admin = User.objects.create_user(
            username='revue_admin', password='x', role=self.admin_role,
            role_legacy='admin', company=self.company)
        self.admin.last_login = now
        self.admin.save(update_fields=['last_login'])

        # Compte actif récent (non dormant), 2FA activé.
        self.recent = User.objects.create_user(
            username='recent_user', password='x', role=self.resp_role,
            company=self.company, totp_enabled=True)
        self.recent.last_login = now - timedelta(days=3)
        self.recent.save(update_fields=['last_login'])

        # Compte dormant (dernière connexion il y a 200 jours).
        self.dormant = User.objects.create_user(
            username='dormant_user', password='x', role=self.resp_role,
            company=self.company)
        self.dormant.last_login = now - timedelta(days=200)
        self.dormant.save(update_fields=['last_login'])

        # Compte jamais connecté → dormant.
        self.never = User.objects.create_user(
            username='never_user', password='x', role=self.resp_role,
            company=self.company)
        self.never.last_login = None
        self.never.save(update_fields=['last_login'])

        # Compte d'une AUTRE société : ne doit jamais apparaître.
        User.objects.create_user(
            username='foreign_user', password='x', company=self.other)

        # Deux sessions actives + une révoquée pour ``recent`` (compte 2).
        UserSession.objects.create(
            company=self.company, user=self.recent, jti='a', revoked=False)
        UserSession.objects.create(
            company=self.company, user=self.recent, jti='b', revoked=False)
        UserSession.objects.create(
            company=self.company, user=self.recent, jti='c', revoked=True)

        self.api = APIClient()
        token = str(AccessToken.for_user(self.admin))
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    def _rows_by_username(self, data):
        return {r['username']: r for r in data['utilisateurs']}

    def test_report_lists_dormants_with_effective_permissions(self):
        resp = self.api.get('/api/django/roles/revue-acces/')
        self.assertEqual(resp.status_code, 200, resp.data)
        rows = self._rows_by_username(resp.data)
        # L'utilisateur d'une autre société ne fuit pas (isolation tenant).
        self.assertNotIn('foreign_user', rows)
        self.assertEqual(resp.data['total'], 4)
        # Dormants : dormant_user (200 j) + never_user (jamais connecté).
        self.assertTrue(rows['dormant_user']['dormant'])
        self.assertTrue(rows['never_user']['dormant'])
        self.assertIsNone(rows['never_user']['jours_depuis_connexion'])
        self.assertFalse(rows['recent_user']['dormant'])
        self.assertEqual(resp.data['dormants'], 2)
        # Permissions effectives du dormant = celles de son rôle.
        self.assertIn('ventes_voir', rows['dormant_user']['permissions'])
        # 2FA + sessions actives (2 non révoquées, la révoquée exclue).
        self.assertTrue(rows['recent_user']['deux_fa'])
        self.assertEqual(rows['recent_user']['sessions_actives'], 2)
        self.assertFalse(rows['dormant_user']['deux_fa'])

    def test_dormant_days_threshold_is_configurable(self):
        # Seuil très bas (1 jour) → recent_user (3 j) devient dormant aussi.
        resp = self.api.get('/api/django/roles/revue-acces/?dormant_days=1')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['dormant_days'], 1)
        rows = self._rows_by_username(resp.data)
        self.assertTrue(rows['recent_user']['dormant'])

    def test_erreur_revue_acces_reste_en_json(self):
        """ENF11 — ``dormant_days`` illisible ou négatif = 400, et une erreur
        n'est JAMAIS rendue en ``text/csv`` (même avec ``?format=csv``)."""
        # api-fuzz full 24/10 : au-delà du plafond publié (500 OverflowError),
        # vide ou répété = 400 aussi.
        for qs in ('dormant_days=abc', 'format=csv&dormant_days=-1',
                   'dormant_days=16777217', 'dormant_days=',
                   'dormant_days=1&dormant_days=2'):
            resp = self.api.get(f'/api/django/roles/revue-acces/?{qs}')
            self.assertEqual(resp.status_code, 400, qs)
            self.assertIn('application/json', resp['Content-Type'], qs)
            self.assertIn('dormant_days', resp.json(), qs)

    def test_csv_export(self):
        resp = self.api.get('/api/django/roles/revue-acces/?format=csv')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'text/csv')
        self.assertIn('attachment', resp['Content-Disposition'])
        body = resp.content.decode('utf-8')
        self.assertIn('username', body)
        self.assertIn('dormant_user', body)
        self.assertNotIn('foreign_user', body)

    def test_non_admin_forbidden(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.recent)}')
        resp = api.get('/api/django/roles/revue-acces/')
        self.assertEqual(resp.status_code, 403)


class AdsEnginePermissionsTest(TestCase):
    """ENG19 — Permissions adsengine_view/manage/approve et role mapping.

    Couvre:
    - Les trois permissions existent dans ALL_PERMISSIONS ;
    - init_roles mappe adsengine_view et adsengine_manage selon le pattern YRBAC3
      (toutes les roles canoniques sauf VIEWER pour manage; VIEWER inclus pour view) ;
    - adsengine_approve est réservé à DIRECTEUR, ADMIN, RESPONSABLE (ancien système)
      et COMMERCIAL_RESP/TECHNICIEN_RESP (responsable level), mais NOT à COMMERCIAL/
      TECHNICIEN/VIEWER.
    """

    def setUp(self):
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS,
            ADMIN_PERMISSIONS,
            COMMERCIAL_RESP_PERMISSIONS,
            COMMERCIAL_PERMISSIONS,
            TECHNICIEN_RESP_PERMISSIONS,
            TECHNICIEN_PERMISSIONS,
            VIEWER_PERMISSIONS,
            RESPONSABLE_PERMISSIONS,
            UTILISATEUR_PERMISSIONS,
        )
        self.company = Company.objects.create(nom='AdsEng Co', slug='adseng-co')

        # Créer les sept rôles canoniques avec leurs permissions par défaut.
        self.directeur = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS), est_systeme=True)
        self.admin = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(ADMIN_PERMISSIONS), est_systeme=True)
        self.commercial_resp = Role.objects.create(
            company=self.company, nom='Commercial responsable',
            permissions=list(COMMERCIAL_RESP_PERMISSIONS), est_systeme=True)
        self.commercial = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS), est_systeme=True)
        self.technicien_resp = Role.objects.create(
            company=self.company, nom='Technicien responsable',
            permissions=list(TECHNICIEN_RESP_PERMISSIONS), est_systeme=True)
        self.technicien = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS), est_systeme=True)
        self.viewer = Role.objects.create(
            company=self.company, nom='Viewer',
            permissions=list(VIEWER_PERMISSIONS), est_systeme=True)

        # Rôles légacy.
        self.responsable = Role.objects.create(
            company=self.company, nom='Responsable',
            permissions=list(RESPONSABLE_PERMISSIONS), est_systeme=True)
        self.utilisateur = Role.objects.create(
            company=self.company, nom='Utilisateur',
            permissions=list(UTILISATEUR_PERMISSIONS), est_systeme=True)

    def test_adsengine_permissions_in_all_permissions(self):
        """Les trois permissions existent dans ALL_PERMISSIONS."""
        self.assertIn('adsengine_view', ALL_PERMISSIONS)
        self.assertIn('adsengine_manage', ALL_PERMISSIONS)
        self.assertIn('adsengine_approve', ALL_PERMISSIONS)

    def test_adsengine_view_distribution(self):
        """adsengine_view est distribuée à tous les rôles."""
        roles_with_view = [
            self.directeur, self.admin, self.commercial_resp,
            self.commercial, self.technicien_resp, self.technicien,
            self.viewer, self.responsable, self.utilisateur,
        ]
        for role in roles_with_view:
            self.assertIn('adsengine_view', role.permissions,
                          f'{role.nom} doit avoir adsengine_view')

    def test_adsengine_manage_distribution(self):
        """adsengine_manage est distribuée à tous sauf VIEWER et UTILISATEUR."""
        roles_with_manage = [
            self.directeur, self.admin, self.commercial_resp,
            self.commercial, self.technicien_resp, self.technicien,
            self.responsable,
        ]
        for role in roles_with_manage:
            self.assertIn('adsengine_manage', role.permissions,
                          f'{role.nom} doit avoir adsengine_manage')

        roles_without_manage = [self.viewer, self.utilisateur]
        for role in roles_without_manage:
            self.assertNotIn('adsengine_manage', role.permissions,
                             f'{role.nom} ne doit NOT avoir adsengine_manage')

    def test_adsengine_approve_restricted(self):
        """adsengine_approve est réservé à DIRECTEUR, ADMIN, RESPONSABLE."""
        roles_with_approve = [
            self.directeur, self.admin, self.responsable,
        ]
        for role in roles_with_approve:
            self.assertIn('adsengine_approve', role.permissions,
                          f'{role.nom} doit avoir adsengine_approve')

        roles_without_approve = [
            self.commercial_resp, self.commercial,
            self.technicien_resp, self.technicien,
            self.viewer, self.utilisateur,
        ]
        for role in roles_without_approve:
            self.assertNotIn('adsengine_approve', role.permissions,
                             f'{role.nom} ne doit NOT avoir adsengine_approve')


class CodesGrilleAppliquesTests(TestCase):
    """ASEC50 / D-ASEC-4 (C-ASEC-015) — les codes d'export, de suppression et
    de réaffectation de la grille sont appliqués côté serveur
    (``apps.roles.permissions.DroitDeLaGrille``).

    Pour chaque code × endpoint : deux rôles personnalisés IDENTIQUES sauf la
    présence du code. Sans le code → 403 ``droit_manquant`` qui nomme le code,
    sans effet (CLAUSE PERSISTANCE : l'objet relu est présent / inchangé) ;
    avec → le comportement d'avant. Test-du-test : retirer la classe d'un
    endpoint (p. ex. l'export clients) fait échouer son cas « sans »."""

    @classmethod
    def setUpTestData(cls):
        from apps.crm.models import Client, Lead
        from apps.installations.models import Installation
        from apps.sav.models import EquipeMaintenance
        cls.company = Company.objects.create(
            nom='ASEC50 Codes', slug='asec50-codes-grille')
        cls.collegue = User.objects.create_user(
            username='asec50-collegue', password='x', company=cls.company,
            role_legacy='responsable')
        cls.client_obj = Client.objects.create(
            company=cls.company, nom='Client', prenom='ASEC50')
        cls.Lead = Lead
        cls.equipe_a = EquipeMaintenance.objects.create(
            company=cls.company, nom='Équipe A')
        cls.equipe_b = EquipeMaintenance.objects.create(
            company=cls.company, nom='Équipe B')
        cls.chantier = Installation.objects.create(
            company=cls.company, reference='CH-ASEC50', client=cls.client_obj)

    def setUp(self):
        self._n = 0

    def _api(self, base, code, avec):
        self._n += 1
        role = Role.objects.create(
            company=self.company, nom=f'ASEC50 {code} {self._n}',
            permissions=list(base) + ([code] if avec else []))
        user = User.objects.create_user(
            username=f'asec50-{code}-{self._n}', password='x',
            company=self.company, role=role)
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _paire(self, base, code):
        return self._api(base, code, False), self._api(base, code, True)

    def _refus(self, resp, code):
        self.assertEqual(resp.status_code, 403, resp.content)
        self.assertEqual(resp.data.get('code'), 'droit_manquant', resp.data)
        self.assertIn(code, str(resp.data.get('detail')))

    def _lead(self, owner=None):
        return self.Lead.objects.create(
            company=self.company, nom='Lead ASEC50', owner=owner)

    # ── exports ─────────────────────────────────────────────────────────
    def test_crm_export_leads_et_clients(self):
        lead = self._lead()
        for url, corps in (('/api/django/crm/leads/export-xlsx/',
                            {'ids': [lead.pk]}),
                           ('/api/django/crm/clients/export-xlsx/', {})):
            with self.subTest(url=url):
                sans, avec = self._paire(['crm_voir'], 'crm_export')
                self._refus(sans.post(url, corps, format='json'), 'crm_export')
                self.assertEqual(
                    avec.post(url, corps, format='json').status_code, 200)

    def test_crm_export_donnees_d_un_client(self):
        url = f'/api/django/crm/clients/{self.client_obj.pk}/data-export/'
        sans, avec = self._paire(['crm_voir', 'crm_modifier'], 'crm_export')
        self._refus(sans.get(url), 'crm_export')
        resp = avec.get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['identite']['id'], self.client_obj.pk)

    def test_ventes_export_dgi_et_reporting_export(self):
        # Le droit est tranché AVANT la lecture de l'objet : sans le code →
        # 403 ; avec → la vue s'exécute (objet absent → 404, comme avant).
        for base, code, url in (
                (['ventes_voir', 'ventes_modifier'], 'ventes_export',
                 '/api/django/ventes/factures/999999/dgi-export/'),
                (['reporting_voir'], 'reporting_export',
                 '/api/django/reporting/rapport-definitions/999999/export/')):
            with self.subTest(code=code):
                sans, avec = self._paire(base, code)
                self._refus(sans.get(url), code)
                self.assertEqual(avec.get(url).status_code, 404)

    # ── suppressions ────────────────────────────────────────────────────
    def test_crm_supprimer_lead_client_et_masse(self):
        from apps.crm.models import Client
        base = ['crm_voir', 'crm_modifier', 'roles_gerer']
        lead = self._lead()
        sans, avec = self._paire(base, 'crm_supprimer')
        self._refus(sans.delete(f'/api/django/crm/leads/{lead.pk}/'),
                    'crm_supprimer')
        self.assertTrue(self.Lead.objects.filter(pk=lead.pk).exists())
        corps = {'action': 'delete', 'ids': [lead.pk]}
        self._refus(sans.post('/api/django/crm/leads/bulk/', corps,
                              format='json'), 'crm_supprimer')
        self.assertTrue(self.Lead.objects.filter(pk=lead.pk).exists())
        self.assertEqual(
            avec.delete(f'/api/django/crm/leads/{lead.pk}/').status_code, 200)
        self.assertFalse(self.Lead.objects.filter(pk=lead.pk).exists())

        client = Client.objects.create(company=self.company, nom='À effacer')
        url = f'/api/django/crm/clients/{client.pk}/'
        self._refus(sans.delete(url), 'crm_supprimer')
        self.assertTrue(Client.objects.filter(pk=client.pk).exists())
        self.assertEqual(avec.delete(url).status_code, 204)

    def test_ventes_supprimer_devis(self):
        from decimal import Decimal
        from apps.ventes.models import Devis
        devis = Devis.objects.create(
            company=self.company, reference='DEV-ASEC50-1',
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            taux_tva=Decimal('20.00'), created_by=self.collegue)
        url = f'/api/django/ventes/devis/{devis.pk}/'
        sans, avec = self._paire(['ventes_voir', 'roles_gerer'],
                                 'ventes_supprimer')
        self._refus(sans.delete(url), 'ventes_supprimer')
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())
        self.assertEqual(avec.delete(url).status_code, 204)

    # ── réaffectations ──────────────────────────────────────────────────
    def test_crm_reassign_masse_et_patch_owner(self):
        lead = self._lead()
        sans, avec = self._paire(['crm_voir', 'crm_modifier'], 'crm_reassign')
        corps = {'action': 'reassign', 'ids': [lead.pk],
                 'owner': self.collegue.pk}
        self._refus(sans.post('/api/django/crm/leads/bulk/', corps,
                              format='json'), 'crm_reassign')
        url = f'/api/django/crm/leads/{lead.pk}/'
        self._refus(sans.patch(url, {'owner': self.collegue.pk},
                               format='json'), 'crm_reassign')
        lead.refresh_from_db()
        self.assertIsNone(lead.owner_id)
        # Renvoyer la valeur COURANTE n'est pas une réaffectation.
        self.assertEqual(sans.patch(url, {'owner': None, 'nom': 'Renommé'},
                                    format='json').status_code, 200)
        self.assertEqual(avec.patch(url, {'owner': self.collegue.pk},
                                    format='json').status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.collegue.pk)

    def test_sav_reassign_equipe(self):
        from apps.sav.models import Ticket
        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-ASEC50-1',
            client=self.client_obj, equipe=self.equipe_a,
            statut=Ticket.Statut.NOUVEAU)
        sans, avec = self._paire(['sav_voir', 'sav_gerer'], 'sav_reassign')
        url = f'/api/django/sav/tickets/{ticket.pk}/'
        self._refus(sans.post(f'{url}reaffecter-equipe/',
                              {'equipe': self.equipe_b.pk}, format='json'),
                    'sav_reassign')
        self._refus(sans.patch(url, {'equipe': self.equipe_b.pk},
                               format='json'), 'sav_reassign')
        ticket.refresh_from_db()
        self.assertEqual(ticket.equipe_id, self.equipe_a.pk)
        self.assertEqual(avec.post(f'{url}reaffecter-equipe/',
                                   {'equipe': self.equipe_b.pk},
                                   format='json').status_code, 200)
        ticket.refresh_from_db()
        self.assertEqual(ticket.equipe_id, self.equipe_b.pk)

    def test_technicien_assign_intervention(self):
        from apps.installations.models import Intervention
        interv = Intervention.objects.create(
            company=self.company, installation=self.chantier)
        # ASEC72 — toute écriture d'intervention exige aussi intervention_gerer.
        base = ['installation_voir', 'installation_gerer', 'intervention_gerer']
        sans, avec = self._paire(base, 'technicien_assign')
        url = f'/api/django/installations/interventions/{interv.pk}/'
        self._refus(sans.patch(url, {'technicien': self.collegue.pk},
                               format='json'), 'technicien_assign')
        interv.refresh_from_db()
        self.assertIsNone(interv.technicien_id)
        masse = '/api/django/installations/interventions/replanifier-en-masse/'
        corps = {'jour': '2026-10-15', 'technicien': self.collegue.pk,
                 'simuler': True}
        self._refus(sans.post(masse, corps, format='json'),
                    'technicien_assign')
        self.assertNotEqual(
            avec.post(masse, corps, format='json').status_code, 403)
        self.assertEqual(avec.patch(url, {'technicien': self.collegue.pk},
                                    format='json').status_code, 200)
        interv.refresh_from_db()
        self.assertEqual(interv.technicien_id, self.collegue.pk)

    # ── rôle système légacy « Responsable » (migration roles 0009) ──────
    def test_responsable_garde_exports_et_reaffectations(self):
        """Le palier Responsable exportait et réaffectait avant ASEC50 : le
        registre (et la migration 0009 pour les sociétés existantes) lui
        donne les codes — aucune régression pour ce rôle système."""
        from apps.roles.permissions_registre import RESPONSABLE_PERMISSIONS
        from apps.sav.models import Ticket
        role = Role.objects.create(
            company=self.company, nom='Responsable', est_systeme=True,
            permissions=list(RESPONSABLE_PERMISSIONS))
        user = User.objects.create_user(
            username='asec50-responsable', password='x',
            company=self.company, role=role)
        api = APIClient()
        api.force_authenticate(user)
        lead = self._lead()
        self.assertEqual(api.post(
            '/api/django/crm/leads/export-xlsx/', {'ids': [lead.pk]},
            format='json').status_code, 200)
        resp = api.get(
            f'/api/django/crm/clients/{self.client_obj.pk}/data-export/')
        self.assertEqual(resp.status_code, 200, resp.content)
        resp = api.post('/api/django/crm/leads/bulk/', {
            'action': 'reassign', 'ids': [lead.pk],
            'owner': self.collegue.pk}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.collegue.pk)
        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-ASEC50-RESP',
            client=self.client_obj, equipe=self.equipe_a)
        resp = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/reaffecter-equipe/',
            {'equipe': self.equipe_b.pk}, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)

    # ── inventaire complété le 15/10/2026 ───────────────────────────────
    def test_ventes_export_exports_comptables(self):
        """Journal des ventes, export comptable (+ statut de l'export
        asynchrone) et analyse de facturation ``?export=csv``."""
        base = ['ventes_voir', 'ventes_modifier']
        sans, avec = self._paire(base, 'ventes_export')
        for url in ('/api/django/ventes/journal-ventes/?month=2026-10',
                    '/api/django/ventes/export-comptable/?month=2026-10',
                    '/api/django/ventes/export/status/inconnu/',
                    '/api/django/ventes/etats/analyse-facturation/'
                    '?month=2026-10&export=csv'):
            with self.subTest(url=url):
                self._refus(sans.get(url), 'ventes_export')
                self.assertNotEqual(avec.get(url).status_code, 403)
        # La lecture JSON du même écran reste ouverte sans le code.
        self.assertEqual(sans.get(
            '/api/django/ventes/etats/analyse-facturation/?month=2026-10'
        ).status_code, 200)

    def test_ventes_supprimer_bon_commande(self):
        from apps.ventes.models import BonCommande
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-ASEC50-1',
            client=self.client_obj, statut=BonCommande.Statut.EN_ATTENTE)
        url = f'/api/django/ventes/bons-commande/{bc.pk}/'
        sans, avec = self._paire(['ventes_voir', 'roles_gerer'],
                                 'ventes_supprimer')
        self._refus(sans.delete(url), 'ventes_supprimer')
        self.assertTrue(BonCommande.objects.filter(pk=bc.pk).exists())
        self.assertNotEqual(avec.delete(url).status_code, 403)

    def test_reporting_export_telechargements_des_rapports(self):
        """Chaque écran du module reporting qui sert un téléchargement
        (``?export=xlsx|pdf``, export de la balance âgée) exige
        ``reporting_export`` ; la lecture JSON reste ouverte."""
        r = '/api/django/reporting/'
        # ADRG68 — chaque chemin porte la lecture de son module SOURCE (et
        # `journal_activite_voir` pour le journal) : le test reste vert avant
        # ET après la garde de lecture des rapports (ADRG69-ADRG71).
        b = ['reporting_voir', 'crm_modifier']
        ventes = (b + ['ventes_voir'], (
            'reports/sales/?export=xlsx', 'reports/sales/?export=pdf',
            'insights/analytics/?export=xlsx',
            'insights/sales-leaderboard/?export=xlsx',
            f'archive/client/{self.client_obj.pk}/?export=xlsx',
            'balance-agee/export/'))
        chantiers = (b + ['installation_voir'], (
            'reports/service/?export=xlsx', 'reports/field/?export=xlsx',
            f'archive/chantier/{self.chantier.pk}/?export=xlsx'))
        # ALEC27 — la fiche technicien exige en plus le palier responsable
        # (``users_voir`` le donne) : sans lui, le refus n'est pas celui du code.
        scorecard = (b + ['installation_voir', 'users_voir'], (
            'insights/technicien-scorecard/?export=xlsx',))
        sav = (b + ['sav_voir'], (
            'insights/sav-sla/?export=xlsx',
            'insights/recurring-revenue/?export=xlsx',
            # APFS4 — le pivot lit le jeu ``sav_tickets``.
            'insights/sav-tickets-pivot/?export=xlsx'))
        # ADRG158 / D-ADRG-15 — le rapport stock exige aussi ``stock_export``.
        stock = (b + ['stock_voir', 'stock_export'], ('reports/stock/?export=xlsx',))
        journal = (b + ['journal_activite_voir'], (
            'insights/audit-log/?export=xlsx',))
        reporting = (b, ('insights/cf-group-by/?export=xlsx',
                         'insights/cohorts/?export=xlsx'))
        admin = (['reporting_voir', 'roles_gerer'], (
            'insights/job-costing/?export=xlsx',
            'insights/commissions/?export=xlsx',
            'insights/profitability/?export=xlsx'))
        for base, chemins in (ventes, chantiers, scorecard, sav, stock,
                              journal, reporting, admin):
            sans, avec = self._paire(base, 'reporting_export')
            for chemin in chemins:
                with self.subTest(url=chemin):
                    self._refus(sans.get(r + chemin), 'reporting_export')
                    if not chemin.endswith('export=pdf'):
                        self.assertNotEqual(
                            avec.get(r + chemin).status_code, 403)
        sans, _avec = self._paire(ventes[0], 'reporting_export')
        self.assertEqual(sans.get(r + 'reports/sales/').status_code, 200)

    def test_sav_reassign_technicien_actions_groupees_et_patch(self):
        from apps.sav.models import Ticket
        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-ASEC50-TECH',
            client=self.client_obj, statut=Ticket.Statut.NOUVEAU)
        sans, avec = self._paire(['sav_voir', 'sav_gerer'], 'sav_reassign')
        masse = '/api/django/sav/tickets/actions-groupees/'
        corps = {'ids': [ticket.pk], 'operation': 'technicien',
                 'technicien': self.collegue.pk}
        self._refus(sans.post(masse, corps, format='json'), 'sav_reassign')
        url = f'/api/django/sav/tickets/{ticket.pk}/'
        self._refus(sans.patch(url, {'technicien_responsable': self.collegue.pk},
                               format='json'), 'sav_reassign')
        ticket.refresh_from_db()
        self.assertIsNone(ticket.technicien_responsable_id)
        # Une autre opération groupée n'est pas une réaffectation.
        self.assertEqual(sans.post(masse, {
            'ids': [ticket.pk], 'operation': 'priorite',
            'priorite': 'urgente'}, format='json').status_code, 200)
        resp = avec.post(masse, corps, format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        ticket.refresh_from_db()
        self.assertEqual(ticket.technicien_responsable_id, self.collegue.pk)

    def test_technicien_assign_creation_intervention(self):
        from apps.installations.models import Intervention
        sans, avec = self._paire(['installation_voir', 'installation_gerer',
                                  'intervention_gerer'], 'technicien_assign')
        url = '/api/django/installations/interventions/'
        corps = {'installation': self.chantier.pk, 'type_intervention': 'pose'}
        avant = Intervention.objects.filter(company=self.company).count()
        self._refus(sans.post(url, dict(corps, technicien=self.collegue.pk),
                              format='json'), 'technicien_assign')
        self.assertEqual(
            Intervention.objects.filter(company=self.company).count(), avant)
        # Créer SANS technicien n'est pas une affectation.
        resp = sans.post(url, corps, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        resp = avec.post(url, dict(corps, technicien=self.collegue.pk),
                         format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(resp.data['technicien'], self.collegue.pk)

    def test_roles_systeme_suivent_la_grille(self):
        """Rôles SYSTÈME réels (``CANONICAL_SYSTEM_ROLES``) : le refus ne
        tombe que sur un rôle qui ne porte pas le code dans la grille."""
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        from apps.sav.models import Ticket
        grille = dict(CANONICAL_SYSTEM_ROLES)

        def api(nom):
            role = Role.objects.create(
                company=self.company, nom=nom, est_systeme=True,
                permissions=list(grille[nom]))
            user = User.objects.create_user(
                username=f'asec50-sys-{nom}', password='x',
                company=self.company, role=role)
            client = APIClient()
            client.force_authenticate(user)
            return client

        rapport = '/api/django/reporting/reports/sales/?export=xlsx'
        self.assertNotIn('reporting_export', grille['Commercial'])
        self._refus(api('Commercial').get(rapport), 'reporting_export')
        self.assertNotEqual(api('Directeur').get(rapport).status_code, 403)

        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-ASEC50-SYS',
            client=self.client_obj, statut=Ticket.Statut.NOUVEAU)
        masse = {'ids': [ticket.pk], 'operation': 'technicien',
                 'technicien': self.collegue.pk}
        interv = {'installation': self.chantier.pk, 'type_intervention': 'pose',
                  'technicien': self.collegue.pk}
        technicien = api('Technicien')
        self.assertNotIn('sav_reassign', grille['Technicien'])
        self.assertNotIn('technicien_assign', grille['Technicien'])
        self._refus(technicien.post('/api/django/sav/tickets/actions-groupees/',
                                    masse, format='json'), 'sav_reassign')
        self._refus(technicien.post('/api/django/installations/interventions/',
                                    interv, format='json'), 'technicien_assign')
        chef = api('Technicien responsable')
        self.assertEqual(chef.post('/api/django/sav/tickets/actions-groupees/',
                                   masse, format='json').status_code, 200)
        self.assertEqual(chef.post('/api/django/installations/interventions/',
                                   interv, format='json').status_code, 201)

    # ── D-ASEC-50 (24/10/2026) : sav_export, installation_export,
    # ventes_supprimer — Responsable aligné (migration roles 0010) ─────────
    _SAV_EXPORTS = ('/api/django/sav/insights/sav-fcr/',
                    '/api/django/sav/insights/sav-performance-agent/')
    _INTERVENTIONS = '/api/django/installations/interventions/'

    def _api_role(self, nom, permissions, est_systeme=False):
        """Compte à rôle fin ; ``role_legacy`` suit le palier du rôle comme à
        la création par l'API des comptes (l'export des interventions relit
        encore ce palier, garde existante conservée)."""
        role = Role.objects.create(
            company=self.company, nom=nom, est_systeme=est_systeme,
            permissions=list(permissions))
        user = User.objects.create_user(
            username=f'asec50-d50-{role.pk}', password='x',
            company=self.company, role=role,
            role_legacy=User.tier_for_role(role))
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _facture_brouillon(self):
        from decimal import Decimal
        from apps.ventes.models import Facture
        # Référence vide → « BROUILLON-<id> » (supprimable, VNT14).
        return Facture.objects.create(
            company=self.company, reference='', client=self.client_obj,
            statut=Facture.Statut.BROUILLON, taux_tva=Decimal('20'))

    def test_d_asec_50_role_sans_le_code_refuse(self):
        """Pour chaque code, un rôle IDENTIQUE au Responsable canonique sauf
        ce code reçoit le 403 nommé ; la lecture JSON du même écran reste
        ouverte. CLAUSE PERSISTANCE : la facture refusée est toujours là."""
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        from apps.ventes.models import Facture
        responsable = dict(CANONICAL_SYSTEM_ROLES)['Responsable']

        def sans(code):
            self.assertIn(code, responsable)
            return self._api_role(f'Responsable sans {code}',
                                  [c for c in responsable if c != code])

        api = sans('sav_export')
        for url in self._SAV_EXPORTS:
            self._refus(api.get(url + '?export=xlsx'), 'sav_export')
            self.assertEqual(api.get(url).status_code, 200)
        api = sans('installation_export')
        self._refus(api.get(self._INTERVENTIONS + '?export=xlsx'),
                    'installation_export')
        self.assertEqual(api.get(self._INTERVENTIONS).status_code, 200)
        api = sans('ventes_supprimer')
        facture = self._facture_brouillon()
        self._refus(api.delete(f'/api/django/ventes/factures/{facture.pk}/'),
                    'ventes_supprimer')
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())

    def test_d_asec_50_responsable_et_directeur_gardent_les_gestes(self):
        """Rôles SYSTÈME réels (``CANONICAL_SYSTEM_ROLES``) : le Responsable
        aligné et le Directeur exportent et suppriment toujours."""
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        from apps.ventes.models import Facture
        grille = dict(CANONICAL_SYSTEM_ROLES)
        for nom in ('Responsable', 'Directeur'):
            api = self._api_role(nom, grille[nom], est_systeme=True)
            for url in self._SAV_EXPORTS + (self._INTERVENTIONS,):
                resp = api.get(url + '?export=xlsx')
                self.assertEqual(resp.status_code, 200, (nom, url))
                self.assertIn('spreadsheetml', resp['Content-Type'])
            facture = self._facture_brouillon()
            resp = api.delete(f'/api/django/ventes/factures/{facture.pk}/')
            self.assertEqual(resp.status_code, 204,
                             (nom, getattr(resp, 'data', resp)))
            self.assertFalse(Facture.objects.filter(pk=facture.pk).exists())

    def test_migration_0010_aligne_le_seul_responsable_systeme(self):
        """Aller : le rôle SYSTÈME « Responsable » reçoit les trois codes en
        fin de liste (idempotente) ; un rôle personnalisé — même nommé
        « Responsable » dans une autre société — et le Directeur ne changent
        pas. Retour : retrait des trois codes de ce seul rôle système."""
        import importlib
        from django.apps import apps as django_apps
        migration = importlib.import_module(
            'apps.roles.migrations.0010_asec50_responsable_exports')
        autre = Company.objects.create(nom='ASEC50 0010', slug='asec50-0010')
        systeme = Role.objects.create(
            company=self.company, nom='Responsable', est_systeme=True,
            permissions=['crm_voir', 'sav_export'])
        perso = Role.objects.create(
            company=autre, nom='Responsable', permissions=['crm_voir'])
        directeur = Role.objects.create(
            company=self.company, nom='Directeur', est_systeme=True,
            permissions=['crm_voir', 'ventes_supprimer'])

        migration.aligner(django_apps, None)
        migration.aligner(django_apps, None)
        self.assertEqual(Role.objects.get(pk=systeme.pk).permissions, [
            'crm_voir', 'sav_export', 'installation_export',
            'ventes_supprimer'])
        self.assertEqual(Role.objects.get(pk=perso.pk).permissions,
                         ['crm_voir'])
        self.assertEqual(Role.objects.get(pk=directeur.pk).permissions,
                         ['crm_voir', 'ventes_supprimer'])

        migration.desaligner(django_apps, None)
        self.assertEqual(Role.objects.get(pk=systeme.pk).permissions,
                         ['crm_voir'])
        self.assertEqual(Role.objects.get(pk=perso.pk).permissions,
                         ['crm_voir'])
        self.assertEqual(Role.objects.get(pk=directeur.pk).permissions,
                         ['crm_voir', 'ventes_supprimer'])


# ── Organigramme (fondateur, 27/10/2026) ────────────────────────────────────


def _cles_conformes(test, attendu, recu, chemin='racine'):
    """Compare récursivement les CLÉS de ``recu`` à l'échantillon de contrat :
    mêmes clés à chaque objet ; listes comparées sur leur premier élément."""
    if isinstance(attendu, dict) and isinstance(recu, dict):
        test.assertEqual(set(recu), set(attendu), chemin)
        for cle in attendu:
            _cles_conformes(test, attendu[cle], recu[cle], f'{chemin}.{cle}')
    elif isinstance(attendu, list) and isinstance(recu, list) \
            and attendu and recu:
        _cles_conformes(test, attendu[0], recu[0], f'{chemin}[0]')


class OrganigrammeTest(TestCase):
    """Départements, fonctions, équipes génériques ; rôle par fonction ;
    fonction obligatoire ; hiérarchie déduite ; boucle refusée ; une seule
    équipe active (3 types) ; isolation multi-tenant ; contrat organisation."""

    MDP = 'Nouveau-mdp-456!'

    def setUp(self):
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
        self.company = Company.objects.create(nom='Org Co', slug='org-co')
        self.autre = Company.objects.create(nom='Org Autre', slug='org-autre')
        self.r_admin = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=ALL_PERMISSIONS, est_systeme=True)
        self.r_com = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        self.r_tech = Role.objects.create(
            company=self.company, nom='Technicien', permissions=['crm_voir'])
        self.admin = User.objects.create_user(
            username='org_admin', password='x', role=self.r_admin,
            role_legacy='admin', company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.admin)

    def _user(self, nom, **kw):
        return User.objects.create_user(
            username=nom, password='x', company=self.company, **kw)

    def _dep(self, nom, responsable=None, **kw):
        from apps.roles.models import Departement
        return Departement.objects.create(
            company=self.company, nom=nom, responsable=responsable, **kw)

    def _sup(self, user):
        user.refresh_from_db()
        return user.supervisor_id

    def test_organisation_conforme_au_contrat(self):
        import pathlib
        from django.apps import apps as django_apps
        from apps.roles.models import Poste
        chemin = (pathlib.Path(__file__).parent / 'contract_samples'
                  / 'organisation.json')
        exemple = json.loads(chemin.read_text(encoding='utf-8'))['exemple']
        dg = self._user('org_dg')
        resp = self._user('org_resp')
        chef = self._user('org_chef', role=self.r_com)
        membre = self._user('org_membre')
        self._user('org_libre', role=self.r_tech)
        self._dep('Direction', dg, est_direction=True)
        com = self._dep('Commercial', resp, ordre=1)
        poste = Poste.objects.create(
            company=self.company, intitule='Chargée', departement=com,
            role=self.r_com)
        membre.fonction = poste
        membre.role = self.r_com
        membre.save()
        EquipeCommerciale = django_apps.get_model('crm', 'EquipeCommerciale')
        e = EquipeCommerciale.objects.create(
            company=self.company, nom='Casa', responsable=chef,
            departement=com, recoit_leads=True)
        e.membres.set([membre])
        Equipe = django_apps.get_model('installations', 'Equipe')
        Equipe.objects.create(company=self.company, nom='Nord')
        r = self.api.get('/api/django/roles/organisation/')
        self.assertEqual(r.status_code, 200, r.content)
        _cles_conformes(self, exemple, r.json())
        data = r.json()
        self.assertEqual(data['direction']['responsable']['id'], dg.pk)
        equipe = data['departements'][0]['equipes'][0]
        self.assertEqual((equipe['type'], equipe['recoit_leads']),
                         ('commerciale', True))
        self.assertEqual(equipe['membres'][0]['fonction'], 'Chargée')
        self.assertEqual(data['equipes_sans_departement'][0]['type'],
                         'terrain')
        manques = {p['nom']: p['manque'] for p in data['a_completer']}
        self.assertEqual(manques['org_libre'], ['fonction'])
        self.assertEqual(manques['org_dg'], ['fonction', 'role'])
        self.assertNotIn('org_membre', manques)

    def test_lecture_tout_role_ecriture_admin_et_isolation(self):
        from apps.roles.models import Departement
        etranger = Departement.objects.create(company=self.autre, nom='X')
        com = self._user('org_com', role=self.r_com)
        api = APIClient()
        api.force_authenticate(com)
        self.assertEqual(
            api.get('/api/django/roles/organisation/').status_code, 200)
        self.assertEqual(
            api.get('/api/django/roles/departements/').status_code, 200)
        self.assertEqual(api.post('/api/django/roles/departements/',
                                  {'nom': 'Pirate'}, format='json')
                         .status_code, 403)
        r = self.api.get(f'/api/django/roles/departements/{etranger.pk}/')
        self.assertEqual(r.status_code, 404)
        r = self.api.post('/api/django/roles/departements/',
                          {'nom': 'Commercial', 'company': self.autre.pk},
                          format='json')
        self.assertIn(r.status_code, (201, 400), r.content)
        self.assertFalse(Departement.objects.filter(
            company=self.autre, nom='Commercial').exists())
        r = self.api.post('/api/django/roles/postes/', {
            'intitule': 'Espion', 'departement': etranger.pk},
            format='json')
        self.assertIn(r.status_code, (400, 404), r.content)
        r = self.api.get('/api/django/roles/organisation/')
        self.assertNotIn('X', [d['nom'] for d in r.json()['departements']])

    def test_une_seule_direction(self):
        self._dep('Direction', est_direction=True)
        r = self.api.post('/api/django/roles/departements/', {
            'nom': 'Direction bis', 'est_direction': True}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('est_direction', r.data)

    def test_role_par_fonction_surcharge_et_propagation(self):
        from apps.roles.models import Poste
        poste = Poste.objects.create(
            company=self.company, intitule='Commerciale', role=self.r_com)
        r = self.api.post('/api/django/users/', {
            'username': 'org_n1', 'password': self.MDP,
            'fonction': poste.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        n1 = User.objects.get(username='org_n1')
        self.assertEqual((n1.role_id, n1.poste), (self.r_com.pk, 'Commerciale'))
        self.assertEqual(r.data['fonction_intitule'], 'Commerciale')
        r = self.api.post('/api/django/users/', {
            'username': 'org_n2', 'password': self.MDP,
            'fonction': poste.pk, 'role': self.r_tech.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        n2 = User.objects.get(username='org_n2')
        self.assertEqual(n2.role_id, self.r_tech.pk)  # le choix explicite gagne
        nouveau = Role.objects.create(
            company=self.company, nom='Vendeur', permissions=['crm_voir'])
        r = self.api.patch(f'/api/django/roles/postes/{poste.pk}/',
                           {'role': nouveau.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        n1.refresh_from_db()
        n2.refresh_from_db()
        self.assertEqual(n1.role_id, nouveau.pk)  # portait l'ancien rôle
        self.assertEqual(n2.role_id, self.r_tech.pk)  # rôle choisi : gardé

    def test_fonction_obligatoire_seulement_si_postes(self):
        from apps.roles.models import Poste
        r = self.api.post('/api/django/users/', {
            'username': 'org_sans', 'password': self.MDP}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        poste = Poste.objects.create(company=self.company, intitule='Aide')
        r = self.api.post('/api/django/users/', {
            'username': 'org_sans2', 'password': self.MDP}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('fonction', r.data)
        r = self.api.post('/api/django/users/', {
            'username': 'org_sans3', 'password': self.MDP,
            'fonction': poste.pk}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('role', r.data)
        self.assertFalse(User.objects.filter(
            username__in=['org_sans2', 'org_sans3']).exists())

    def test_hierarchie_regles_a_a_f(self):
        from authentication.equipes_structure import recalculer_hierarchie
        from apps.roles.models import EquipeOrg, Poste
        dg, rc, chef, m, uf, ud, libre = (
            self._user(f'org_h{i}') for i in range(7))
        dg.supervisor = rc
        dg.save()
        libre.supervisor = rc
        libre.save()
        direction = self._dep('Direction', dg, est_direction=True)
        com = self._dep('Commercial', rc)
        equipe = EquipeOrg.objects.create(
            company=self.company, nom='Casa', departement=com, chef=chef)
        equipe.membres.set([m])
        for user, dep, nom in ((uf, com, 'Vendeur'), (ud, direction, 'DAF')):
            user.fonction = Poste.objects.create(
                company=self.company, intitule=nom, departement=dep)
            user.save()
        recalculer_hierarchie(self.company.pk)
        self.assertIsNone(self._sup(dg))                 # (a)
        self.assertEqual(self._sup(m), chef.pk)          # (b)
        self.assertEqual(self._sup(chef), rc.pk)         # (c)
        self.assertEqual(self._sup(rc), dg.pk)           # (d)
        self.assertEqual(self._sup(uf), rc.pk)           # (e)
        self.assertEqual(self._sup(ud), dg.pk)           # (e) Direction
        self.assertEqual(self._sup(libre), rc.pk)        # (f) inchangé

    def test_boucle_refusee_et_annulee(self):
        # Deux chefs d'équipe qui s'encadreraient mutuellement : c1 dirige T1
        # (membre m) ; T2 dirigée par m avec c1 pour membre ferait c1 → m → c1.
        from apps.roles.models import EquipeOrg
        c1, m = self._user('org_c1'), self._user('org_m')
        r = self.api.post('/api/django/roles/equipes/', {
            'nom': 'T1', 'chef': c1.pk, 'membres': [m.pk]}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self._sup(m), c1.pk)
        r = self.api.post('/api/django/roles/equipes/', {
            'nom': 'T2', 'chef': m.pk, 'membres': [c1.pk]}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertTrue({'membres', 'hierarchie'} & set(r.data), r.data)
        self.assertFalse(EquipeOrg.objects.filter(nom='T2').exists())
        self.assertEqual(self._sup(m), c1.pk)
        self.assertIsNone(self._sup(c1))

    def test_une_seule_equipe_active_trois_types(self):
        from django.apps import apps as django_apps
        m = self._user('org_m')
        EquipeCommerciale = django_apps.get_model('crm', 'EquipeCommerciale')
        e = EquipeCommerciale.objects.create(company=self.company, nom='Casa')
        e.membres.set([m])
        r = self.api.post('/api/django/roles/equipes/', {
            'nom': 'Marketing', 'membres': [m.pk]}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('membres', r.data)
        e.actif = False
        e.save()
        r = self.api.post('/api/django/roles/equipes/', {
            'nom': 'Marketing', 'membres': [m.pk], 'chef': self.admin.pk},
            format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self._sup(m), self.admin.pk)

    def test_tete_de_departement_jamais_sous_un_chef_d_equipe(self):
        # Revue Fable 27/10 : membre d'une équipe, une tête de département
        # reste sous la Direction — le chef ne voit pas tout le département.
        from authentication.equipes_structure import recalculer_hierarchie
        from apps.roles.models import EquipeOrg
        dg, rc, chef = (self._user(f'org_t{i}') for i in range(3))
        self._dep('Direction', dg, est_direction=True)
        com = self._dep('Commercial', rc)
        equipe = EquipeOrg.objects.create(
            company=self.company, nom='Terrain', departement=com, chef=chef)
        equipe.membres.set([rc])
        recalculer_hierarchie(self.company.pk)
        self.assertEqual(self._sup(rc), dg.pk)

    def test_sans_direction_tete_de_departement_jamais_sous_un_chef(self):
        # Revue Fable 27/10 : sans département Direction, la tête d'un
        # département membre d'une équipe ne passe pas sous son chef.
        h, r = self._user('org_sd_h'), self._user('org_sd_r')
        self._dep('Ventes', h)
        resp = self.api.post('/api/django/roles/equipes/', {
            'nom': 'Casablanca', 'chef': r.pk, 'membres': [h.pk]},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertNotEqual(self._sup(h), r.pk)

    def test_fonction_sans_role_puis_role_propage_et_journalise(self):
        from apps.parametres.models import SettingsAuditLog
        from apps.roles.models import Poste
        poste = Poste.objects.create(company=self.company, intitule='Stagiaire')
        u = self._user('org_sans_role', fonction=poste)
        r = self.api.patch(f'/api/django/roles/postes/{poste.pk}/',
                           {'role': self.r_com.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        u.refresh_from_db()
        self.assertEqual(u.role_id, self.r_com.pk)
        self.assertTrue(SettingsAuditLog.objects.filter(
            company=self.company, field='user:org_sans_role:role').exists())


# ── TCH130 / TCH168 — activation de `taches` : Directeur et Administrateur ──


class ActivationTachesAdministrateurTests(TestCase):
    """TCH130 puis TCH168 (donnees.md inv. 28) — `taches_voir` est porté par les
    DEUX rôles système « Directeur » et « Administrateur », aucun autre (jamais
    un rôle portail) ; `init_roles` l'applique aux sociétés existantes au
    déploiement ; un compte hérité sans rôle fin n'entre pas. TCH168
    (18/11/2026) : `init_roles` range tout propriétaire ou superuser sur
    « Directeur » — exclu, ce rôle privait le fondateur de son propre module."""

    DROIT = 'taches_voir'

    def test_liste_exacte_des_roles_systeme_qui_le_portent(self):
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        noms = [nom for nom, _permissions in CANONICAL_SYSTEM_ROLES]
        # Tous les rôles système sont énumérés (internes, légacy, délégués,
        # portail) : aucune dérivation ne le donne à un autre rôle.
        for attendu in ('Directeur', 'Administrateur', 'Commercial responsable',
                        'Commercial', 'Commercial terrain',
                        'Technicien responsable', 'Technicien', 'Magasinier',
                        'Viewer', 'Responsable', 'Utilisateur', 'Admin RH',
                        'Admin Ventes', 'Portail client', 'Portail fournisseur',
                        'Portail partenaire'):
            self.assertIn(attendu, noms)
        porteurs = [nom for nom, permissions in CANONICAL_SYSTEM_ROLES
                    if self.DROIT in permissions]
        self.assertEqual(porteurs, ['Directeur', 'Administrateur'])

    def test_accorde_une_seule_fois_a_chacun(self):
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        self.assertEqual(DIRECTEUR_PERMISSIONS.count(self.DROIT), 1)
        # Hérité du Directeur : jamais ajouté une seconde fois.
        self.assertEqual(ADMIN_PERMISSIONS.count(self.DROIT), 1)

    def test_init_roles_atteint_les_societes_existantes(self):
        from io import StringIO
        from django.core.management import call_command
        from apps.roles.permissions_registre import ADMIN_PERMISSIONS
        deja = Company.objects.create(nom='TCH130 déjà semée', slug='tch130-deja')
        neuve = Company.objects.create(nom='TCH130 sans rôle', slug='tch130-neuve')
        # État d'AVANT l'activation : Administrateur semé sans le droit.
        role = Role.objects.create(
            company=deja, nom='Administrateur', est_systeme=True,
            permissions=[p for p in ADMIN_PERMISSIONS if p != self.DROIT])
        admin = User.objects.create_user(
            username='tch130_admin', password=None, company=deja, role=role)
        call_command('init_roles', verbosity=0, stdout=StringIO())
        for societe in (deja, neuve):
            roles = list(Role.objects.filter(company=societe))
            self.assertTrue(roles, societe.slug)
            self.assertEqual(
                sorted(r.nom for r in roles if self.DROIT in (r.permissions or [])),
                ['Administrateur', 'Directeur'], societe.slug)
        admin = User.objects.select_related('role').get(pk=admin.pk)
        self.assertTrue(admin.has_erp_permission(self.DROIT))

    def test_proprietaire_range_sur_directeur_garde_le_droit(self):
        """TCH168 — le cas du 18/11/2026 : `init_roles` range le propriétaire
        (`is_protected`) et le superuser d'une société sur « Directeur », à
        CHAQUE déploiement. Ils doivent voir « Tâches » après ce geste, y
        compris quand le rôle « Directeur » de la société a été semé AVANT
        l'ouverture (sans le droit)."""
        from io import StringIO
        from django.core.management import call_command
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        societe = Company.objects.create(nom='TCH168 propriétaire', slug='tch168-proprio')
        Role.objects.create(
            company=societe, nom='Directeur', est_systeme=True,
            permissions=[p for p in DIRECTEUR_PERMISSIONS if p != self.DROIT])
        administrateur = Role.objects.create(
            company=societe, nom='Administrateur', est_systeme=True,
            permissions=list(ADMIN_PERMISSIONS))
        proprietaire = User.objects.create_user(
            username='tch168_proprio', password=None, company=societe,
            role=administrateur, is_protected=True)
        superuser = User.objects.create_user(
            username='tch168_super', password=None, company=societe,
            role=administrateur, is_superuser=True)
        call_command('init_roles', verbosity=0, stdout=StringIO())
        for compte in (proprietaire, superuser):
            compte = User.objects.select_related('role').get(pk=compte.pk)
            self.assertEqual(compte.role.nom, 'Directeur', compte.username)
            self.assertTrue(compte.has_erp_permission(self.DROIT), compte.username)

    def test_aucun_role_portail_ne_le_porte(self):
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        for nom, permissions in CANONICAL_SYSTEM_ROLES:
            if nom.startswith('Portail'):
                self.assertNotIn(self.DROIT, permissions, nom)

    def test_compte_herite_sans_role_fin_n_entre_pas(self):
        societe = Company.objects.create(nom='TCH130 hérités', slug='tch130-herites')
        for palier in ('admin', 'responsable', 'normal'):
            compte = User.objects.create_user(
                username=f'tch130_{palier}', password=None, company=societe,
                role_legacy=palier)
            self.assertIsNone(compte.role_id)
            self.assertFalse(compte.has_erp_permission(self.DROIT), palier)


class DAcal106TechnicienReleveMigrationTests(TestCase):
    """D-ACAL-106 — ``0014_dacal106_technicien_releve`` porte les droits du
    relevé et des visites assignées aux rôles SYSTÈME Technicien / Technicien
    responsable déjà en base : ajout en fin de liste, idempotent, rôle
    personnalisé intouché ; le retour retire exactement ces codes."""

    def _migration(self):
        import importlib
        return importlib.import_module(
            'apps.roles.migrations.0014_dacal106_technicien_releve')

    def test_aller_retour(self):
        from django.apps import apps as django_apps

        societe = Company.objects.create(nom='DACAL106', slug='dacal106-migr')
        tech = Role.objects.create(company=societe, nom='Technicien',
                                   est_systeme=True,
                                   permissions=['sav_voir', 'visites_voir'])
        chef = Role.objects.create(company=societe, nom='Technicien responsable',
                                   est_systeme=True, permissions=['sav_voir'])
        perso = Role.objects.create(company=societe, nom='Poseur',
                                    est_systeme=False, permissions=['sav_voir'])
        mig = self._migration()
        for _ in range(2):  # idempotent
            mig.ajouter(django_apps, None)
            for role in (tech, chef, perso):
                role.refresh_from_db()
            # Un code déjà porté n'est pas répété ; l'ordre est préservé.
            self.assertEqual(tech.permissions, [
                'sav_voir', 'visites_voir', 'visites_modifier',
                'calepinage_voir', 'calepinage_releve'])
            self.assertEqual(chef.permissions, [
                'sav_voir', 'calepinage_voir', 'calepinage_releve'])
            self.assertEqual(perso.permissions, ['sav_voir'])
        mig.retirer(django_apps, None)
        for role in (tech, chef, perso):
            role.refresh_from_db()
        self.assertEqual(tech.permissions, ['sav_voir'])
        self.assertEqual(chef.permissions, ['sav_voir'])
        self.assertEqual(perso.permissions, ['sav_voir'])

    def test_init_roles_converge_sur_le_registre(self):
        """Le déploiement relance ``init_roles`` : les rôles système finissent
        EXACTEMENT sur le registre, qui porte les codes."""
        from django.core.management import call_command
        from apps.roles.permissions_registre import (
            TECHNICIEN_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS,
        )

        societe = Company.objects.create(nom='DACAL106 b', slug='dacal106-init')
        call_command('init_roles', verbosity=0)
        for nom, attendu in (('Technicien', TECHNICIEN_PERMISSIONS),
                             ('Technicien responsable', TECHNICIEN_RESP_PERMISSIONS)):
            role = Role.objects.get(company=societe, nom=nom)
            self.assertEqual(role.permissions, list(attendu))
            for code in ('calepinage_voir', 'calepinage_releve'):
                self.assertIn(code, role.permissions, nom)


class DAcal117CommercialResponsableApprouverTests(TestCase):
    """D-ACAL-117 (fondateur, 25/11/2026, « Also Commercial responsable ») — le
    rôle SYSTÈME « Commercial responsable » gagne ``calepinage_approuver`` ;
    personne d'autre ne gagne ni ne perd rien. ``0015_dacal117_commercial_resp_approuver``
    l'ajoute aux rôles déjà en base (en fin de liste, idempotent, réversible)."""

    CODE = 'calepinage_approuver'

    def _migration(self):
        import importlib
        return importlib.import_module(
            'apps.roles.migrations.0015_dacal117_commercial_resp_approuver')

    def test_le_registre_donne_le_code_au_seul_commercial_responsable_en_plus(self):
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES

        porteurs = sorted(nom for nom, codes in CANONICAL_SYSTEM_ROLES if self.CODE in codes)
        self.assertEqual(porteurs, ['Administrateur', 'Commercial responsable', 'Directeur'])

    def test_aller_retour_de_la_migration(self):
        from django.apps import apps as django_apps

        societe = Company.objects.create(nom='DACAL117', slug='dacal117-migr')
        chef = Role.objects.create(company=societe, nom='Commercial responsable',
                                   est_systeme=True, permissions=['crm_voir', 'calepinage_gerer'])
        deja = Role.objects.create(company=societe, nom='Commercial responsable ',
                                   est_systeme=False, permissions=['crm_voir'])
        commercial = Role.objects.create(company=societe, nom='Commercial',
                                         est_systeme=True, permissions=['crm_voir'])
        mig = self._migration()
        for _ in range(2):  # idempotent
            mig.ajouter(django_apps, None)
            for role in (chef, deja, commercial):
                role.refresh_from_db()
            self.assertEqual(chef.permissions, ['crm_voir', 'calepinage_gerer', self.CODE])
            self.assertEqual(deja.permissions, ['crm_voir'])  # rôle personnalisé intouché
            self.assertEqual(commercial.permissions, ['crm_voir'])  # personne d'autre
        mig.retirer(django_apps, None)
        for role in (chef, deja, commercial):
            role.refresh_from_db()
        self.assertEqual(chef.permissions, ['crm_voir', 'calepinage_gerer'])
        self.assertEqual(commercial.permissions, ['crm_voir'])

    def test_init_roles_converge_sur_le_registre(self):
        from django.core.management import call_command
        from apps.roles.permissions_registre import COMMERCIAL_RESP_PERMISSIONS

        societe = Company.objects.create(nom='DACAL117 b', slug='dacal117-init')
        call_command('init_roles', verbosity=0)
        role = Role.objects.get(company=societe, nom='Commercial responsable')
        self.assertEqual(role.permissions, list(COMMERCIAL_RESP_PERMISSIONS))
        self.assertIn(self.CODE, role.permissions)
        self.assertNotIn(self.CODE, Role.objects.get(company=societe, nom='Commercial').permissions)


class DAcal152PrixVenteVoirTests(TestCase):
    """D-ACAL-152 (fondateur, 26/11/2026) — « voir les prix de vente » : porté
    par tous les rôles système internes sauf Technicien et Technicien
    responsable ; ``0016_dacal152_prix_vente_voir`` le donne à tout rôle déjà
    en base (personnalisé compris) sauf ces deux rôles système, les rôles
    portail et les rôles à liste vide ; le retour le retire partout."""

    CODE = 'prix_vente_voir'

    def _migration(self):
        import importlib
        return importlib.import_module(
            'apps.roles.migrations.0016_dacal152_prix_vente_voir')

    def test_le_registre_le_donne_a_tous_sauf_techniciens_et_portail(self):
        from apps.roles.permissions_registre import (
            CANONICAL_PORTAIL_ROLES, CANONICAL_SYSTEM_ROLES,
        )

        sans = sorted(nom for nom, codes in CANONICAL_SYSTEM_ROLES if self.CODE not in codes)
        portail = [nom for nom, _ in CANONICAL_PORTAIL_ROLES]
        self.assertEqual(sans, sorted(['Magasinier', 'Technicien', 'Technicien responsable', *portail]))
        self.assertIn(self.CODE, ALL_PERMISSIONS)

    def test_aller_retour_de_la_migration(self):
        from django.apps import apps as django_apps

        societe = Company.objects.create(nom='DACAL152', slug='dacal152-migr')
        tech = Role.objects.create(company=societe, nom='Technicien', est_systeme=True,
                                   permissions=['stock_voir'])
        chef = Role.objects.create(company=societe, nom='Technicien responsable',
                                   est_systeme=True, permissions=['stock_voir'])
        commercial = Role.objects.create(company=societe, nom='Commercial', est_systeme=True,
                                         permissions=['crm_voir'])
        autre = Company.objects.create(nom='DACAL152 perso', slug='dacal152-perso')
        perso = Role.objects.create(company=autre, nom='Technicien', est_systeme=False,
                                    permissions=['stock_voir'])
        portail = Role.objects.create(company=societe, nom='Portail client', est_systeme=True,
                                      permissions=['portail_client_acces'])
        vide = Role.objects.create(company=societe, nom='Vide', est_systeme=False, permissions=[])
        roles = (tech, chef, commercial, perso, portail, vide)
        mig = self._migration()
        for _ in range(2):  # idempotent
            mig.ajouter(django_apps, None)
            for role in roles:
                role.refresh_from_db()
            self.assertEqual(tech.permissions, ['stock_voir'])
            self.assertEqual(chef.permissions, ['stock_voir'])
            self.assertEqual(commercial.permissions, ['crm_voir', self.CODE])
            # Rôle PERSONNALISÉ : il garde les prix de vente, même nommé « Technicien ».
            self.assertEqual(perso.permissions, ['stock_voir', self.CODE])
            self.assertEqual(portail.permissions, ['portail_client_acces'])
            self.assertEqual(vide.permissions, [])
        mig.retirer(django_apps, None)
        for role in roles:
            role.refresh_from_db()
        self.assertEqual(commercial.permissions, ['crm_voir'])
        self.assertEqual(perso.permissions, ['stock_voir'])

    def test_init_roles_converge_sur_le_registre(self):
        from django.core.management import call_command

        societe = Company.objects.create(nom='DACAL152 b', slug='dacal152-init')
        call_command('init_roles', verbosity=0)
        portes = {r.nom: self.CODE in (r.permissions or [])
                  for r in Role.objects.filter(company=societe, est_systeme=True)}
        self.assertFalse(portes['Technicien'])
        self.assertFalse(portes['Technicien responsable'])
        for nom in ('Directeur', 'Administrateur', 'Commercial responsable', 'Commercial',
                    'Commercial terrain', 'Viewer', 'Admin Ventes'):
            self.assertTrue(portes[nom], nom)

    def test_propriete_can_view_sale_prices(self):
        societe = Company.objects.create(nom='DACAL152 c', slug='dacal152-prop')
        avec = Role.objects.create(company=societe, nom='Avec', permissions=['stock_voir', self.CODE])
        sans = Role.objects.create(company=societe, nom='Sans', permissions=['stock_voir'])
        u_avec = User.objects.create_user(username='d152_avec', password=None,
                                          company=societe, role=avec)
        u_sans = User.objects.create_user(username='d152_sans', password=None,
                                          company=societe, role=sans)
        u_legacy = User.objects.create_user(username='d152_legacy', password=None, company=societe)
        self.assertTrue(u_avec.can_view_sale_prices)
        self.assertFalse(u_sans.can_view_sale_prices)
        self.assertTrue(u_legacy.can_view_sale_prices)  # repli historique (aucun rôle fin)


class Apod1PasseOutreDirecteurTests(TestCase):
    """APOD1 / D-APOD-1 — ``passe_outre_directeur`` : le Directeur seul le
    porte, l'octroie et le retire ; ``0017_apod1_passe_outre_directeur`` le
    donne au Directeur de chaque société déjà en base."""

    CODE = 'passe_outre_directeur'
    REFUS = 'Seul le Directeur octroie le passe-outre.'

    def setUp(self):
        self.societe = Company.objects.create(nom='APOD1', slug='apod1')
        call_command('init_roles', verbosity=0)
        self.perso = Role.objects.create(
            company=self.societe, nom='Chef', permissions=['crm_voir'])
        self.apis = {nom: self._api(nom) for nom in ('Directeur', 'Administrateur')}

    def _api(self, nom):
        user = User.objects.create_user(
            username=f'apod1-{nom.lower()}', password='x', company=self.societe,
            role=Role.objects.get(company=self.societe, nom=nom))
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _patch(self, nom, permissions):
        return self.apis[nom].patch(
            f'/api/django/roles/{self.perso.pk}/', {'permissions': permissions}, format='json')

    def test_seul_le_directeur_octroie_et_retire(self):
        avec = ['crm_voir', self.CODE]
        r = self._patch('Administrateur', avec)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn(self.REFUS, r.content.decode())
        r = self.apis['Administrateur'].post(
            '/api/django/roles/', {'nom': 'Neuf', 'permissions': avec}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertFalse(Role.objects.filter(company=self.societe, nom='Neuf').exists())
        self.assertEqual(self._patch('Directeur', avec).status_code, 200)
        r = self._patch('Administrateur', ['crm_voir'])
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn(self.REFUS, r.content.decode())
        # Changer autre chose en gardant le code reste permis.
        self.assertEqual(self._patch('Administrateur', ['crm_voir', 'stock_voir', self.CODE])
                         .status_code, 200)
        self.assertEqual(self._patch('Directeur', ['crm_voir']).status_code, 200)

    def _migration(self):
        import importlib
        return importlib.import_module(
            'apps.roles.migrations.0017_apod1_passe_outre_directeur')

    def test_migration_aucun_directeur_bloque(self):
        from core import passe_outre
        from django.apps import apps as django_apps

        # L'état d'avant : aucun rôle ne porte le code ; une seconde société
        # dont la ligne « Directeur » n'est pas marquée système.
        ancien = [c for c in DIRECTEUR_PERMISSIONS if c != self.CODE]
        Role.objects.filter(nom='Directeur').update(permissions=ancien)
        autre = Company.objects.create(nom='APOD1 b', slug='apod1-b')
        derive = Role.objects.create(
            company=autre, nom='Directeur', est_systeme=False, permissions=ancien)
        Role.objects.filter(pk=self.perso.pk).update(permissions=['journal_activite_voir'])
        directeurs = [
            User.objects.get(username='apod1-directeur'),
            User.objects.create_user(username='apod1-b', password='x', company=autre, role=derive)]
        for user in directeurs:
            self.assertFalse(passe_outre.est_directeur(user))
        mig = self._migration()
        for _ in range(2):  # idempotente
            mig.ajouter(django_apps, None)
        self.assertEqual(
            sorted(Role.objects.filter(nom='Directeur', permissions__contains=[self.CODE])
                   .values_list('company_id', flat=True)),
            sorted([self.societe.pk, autre.pk]))
        for role in Role.objects.exclude(nom='Directeur'):
            self.assertNotIn(self.CODE, role.permissions or [], role.nom)
        for user in directeurs:
            user = User.objects.get(pk=user.pk)
            self.assertTrue(passe_outre.est_directeur(user), user.username)
            self.assertEqual(user.role.permissions, [*ancien, self.CODE])
        mig.retirer(django_apps, None)
        self.assertFalse(any(self.CODE in (r.permissions or []) for r in Role.objects.all()))


class Apod1RegistreTests(SimpleTestCase):
    CODE = 'passe_outre_directeur'

    def test_le_directeur_seul_le_porte(self):
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, CODES_NON_OCTROYABLES,
        )
        self.assertEqual(
            [nom for nom, codes in CANONICAL_SYSTEM_ROLES if self.CODE in codes], ['Directeur'])
        self.assertNotIn('Directeur', CODES_NON_OCTROYABLES[self.CODE])
        self.assertIn('Administrateur', CODES_NON_OCTROYABLES[self.CODE])

    def test_octroi_refuse(self):
        from core import passe_outre

        def compte(nom, codes):
            role = Role(pk=1, nom=nom, permissions=list(codes))
            return User(username=nom, role=role)
        admin = compte('Administrateur', [*ADMIN_PERMISSIONS, 'journal_activite_voir'])
        directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        for avant, apres, refuse in (
                ([], [self.CODE], True), ([self.CODE], [], True), ([self.CODE], None, True),
                ([self.CODE], [self.CODE, 'crm_voir'], False), (None, ['crm_voir'], False)):
            with self.subTest(avant=avant, apres=apres):
                self.assertIs(passe_outre.octroi_refuse(admin, avant, apres), refuse)
                self.assertFalse(passe_outre.octroi_refuse(directeur, avant, apres))
                self.assertFalse(passe_outre.octroi_refuse(None, avant, apres))

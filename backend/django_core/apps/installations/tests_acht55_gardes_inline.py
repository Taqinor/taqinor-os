"""ACHT55 (C-ACHT-054) — fini les gardes inline `request.user.is_responsable`
(vrai dès qu'UN code d'écriture existe dans n'importe quel module) : les POST
`recette-pompage`, `recette`, `reserves`, `pack-remise` passent par
`get_permissions` (lecture IsAnyRole, écriture IsResponsableOrAdmin résolu au
module installations) et le palier « responsable » de l'approbation BCF exige
`achats_commander`.

Rejoue CTEN-6 : Admin RH -> RESERVES 201, RECETTE 201, PACK 201, APPROUVER BCF
200.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht55_gardes_inline"
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.installations.models import (
    ApprobationBCF, HandoverPack, Installation, Reserve, SeuilApprobationBCF,
)
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_RH_PERMISSIONS, COMMERCIAL_TERRAIN_PERMISSIONS,
    RESPONSABLE_PERMISSIONS, TECHNICIEN_PERMISSIONS,
)
from apps.stock.models import BonCommandeFournisseur, Fournisseur

User = get_user_model()
BASE = '/api/django/installations'


class GardesInlineTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='ACHT55', slug='acht55-co')

        def _user(nom, perms):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=list(perms))
            return User.objects.create_user(
                username=f'{nom.lower().replace(" ", "-")}-acht55',
                password='x', company=self.company, role=role)

        self.rh = _user('Admin RH', ADMIN_RH_PERMISSIONS)
        self.terrain = _user('Commercial terrain',
                             COMMERCIAL_TERRAIN_PERMISSIONS)
        self.resp = _user('Responsable', RESPONSABLE_PERMISSIONS)
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-ACHT55')
        self.agricole = Installation.objects.create(
            company=self.company, reference='CH-ACHT55-AGR',
            type_installation=Installation.TypeInstallation.AGRICOLE)
        SeuilApprobationBCF.objects.create(
            company=self.company, seuil_responsable=Decimal('1000000000'),
            actif=True)
        four = Fournisseur.objects.create(company=self.company, nom='Four')
        self.bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-ACHT55', fournisseur=four)

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_roles_sans_droit_installations_refuses(self):
        for user in (self.rh, self.terrain):
            api = self._api(user)
            for url, corps in (
                    (f'{BASE}/chantiers/{self.chantier.id}/reserves/',
                     {'description': 'Fissure', 'bloquante': True}),
                    (f'{BASE}/chantiers/{self.chantier.id}/recette/', {}),
                    (f'{BASE}/chantiers/{self.chantier.id}/pack-remise/', {}),
                    (f'{BASE}/chantiers/{self.agricole.id}/recette-pompage/',
                     {})):
                r = api.post(url, corps, format='json')
                self.assertEqual(r.status_code, 403, (user.username, url))
        self.assertEqual(Reserve.objects.filter(
            company=self.company).count(), 0)
        self.assertEqual(HandoverPack.objects.filter(
            company=self.company).count(), 0)

    def test_approbation_bcf_palier_responsable_refuse(self):
        r = self._api(self.rh).post(
            f'{BASE}/approbations-bcf/approuver/', {'bcf': self.bcf.id},
            format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertEqual(ApprobationBCF.objects.filter(
            company=self.company).count(), 0)

    def test_responsable_chantier_inchange(self):
        api = self._api(self.resp)
        r = api.post(f'{BASE}/chantiers/{self.chantier.id}/reserves/',
                     {'description': 'Fissure', 'bloquante': True},
                     format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = api.get(f'{BASE}/chantiers/{self.chantier.id}/reserves/')
        self.assertEqual(r.status_code, 200)
        r = api.get(f'{BASE}/chantiers/{self.chantier.id}/pack-remise/')
        self.assertEqual(r.status_code, 200)

    def _sans(self, nom, code):
        role = Role.objects.create(
            company=self.company, nom=nom,
            permissions=[c for c in TECHNICIEN_PERMISSIONS if c != code])
        return User.objects.create_user(
            username=f'{code}-acht55', password='x', company=self.company,
            role=role)

    def test_ecritures_intervention_exigent_intervention_gerer(self):
        """ASEC72 (C-ASEC-VER4-040, D-ASEC-4) — un rôle = Technicien du
        registre SANS ``intervention_gerer`` : 403 ``droit_manquant`` à la
        création et au PATCH, rien d'écrit ; le Technicien du registre : 403 à
        la création (réservée au bureau), et au PATCH le seul statut de terrain (ACHT1529 : tout
        autre champ, 403 « réservé au bureau »). Mutant : retirer la garde ⇒ échec."""
        from apps.installations.models import Intervention
        prive = self._sans('Technicien sans intervention', 'intervention_gerer')
        tech = User.objects.create_user(
            username='tech-asec72', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=list(TECHNICIEN_PERMISSIONS)))
        corps = {'installation': self.chantier.id, 'type_intervention': 'pose',
                 'date_prevue': '2026-12-18'}
        iv = Intervention.objects.create(
            company=self.company, installation=self.chantier,
            type_intervention='pose', technicien=prive, compte_rendu='Origine')
        api = self._api(prive)
        for r in (api.post(f'{BASE}/interventions/', corps, format='json'),
                  api.patch(f'{BASE}/interventions/{iv.id}/',
                            {'compte_rendu': 'Pirate'}, format='json')):
            self.assertEqual(r.status_code, 403, r.data)
            self.assertEqual(r.data.get('code'), 'droit_manquant', r.data)
        iv.refresh_from_db()
        self.assertEqual(iv.compte_rendu, 'Origine')
        self.assertEqual(Intervention.objects.filter(
            company=self.company).count(), 1)
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=tech)
        api = self._api(tech)
        # Critique du serveur, tour 2 (ACHT1529, « planifier est un geste du
        # bureau ») : créer une intervention est réservé au bureau, même avec
        # le droit et même avec un motif de levée d'acompte.
        r = api.post(f'{BASE}/interventions/',
                     dict(corps, motif_override_acompte='VIP'), format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertIn('réservé au bureau', str(r.data))
        self.assertEqual(Intervention.objects.filter(
            company=self.company).count(), 1)
        Intervention.objects.filter(pk=iv.pk).update(technicien=tech)
        # ACHT1529 (D-CHL5-19, décision du 24/12) — avec le droit, le rôle
        # Technicien ne modifie par cette route que le statut de terrain ;
        # tout autre champ est réservé au bureau (403 en clair). Aucun écran
        # du technicien n'écrit ``compte_rendu`` par cette route.
        r = api.patch(f'{BASE}/interventions/{iv.id}/',
                      {'compte_rendu': 'Revue'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertIn('réservé au bureau', str(r.data))
        iv.refresh_from_db()
        self.assertEqual(iv.compte_rendu, 'Origine')
        r = api.patch(f'{BASE}/interventions/{iv.id}/', {'statut': 'prete'}, format='json')
        self.assertNotEqual(r.status_code, 403, r.data)

    def test_ecritures_chantier_exigent_installation_gerer(self):
        """ASEC75 (C-ASEC-VER4-040) — un rôle = Technicien du registre SANS
        ``installation_gerer`` : 403 ``droit_manquant`` au PATCH du chantier
        et à ``noter``, instructions d'accès inchangées ; le Technicien du registre :
        PATCH 403 nommé (ACHT1426), ``noter`` 201.
        Mutant : retirer la garde ⇒ échec."""
        prive = self._sans('Technicien sans chantier', 'installation_gerer')
        tech = User.objects.create_user(
            username='tech-asec75', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=list(TECHNICIEN_PERMISSIONS)))
        Installation.objects.filter(pk=self.chantier.pk).update(
            acces_instructions='Origine', technicien_responsable=prive)
        url = f'{BASE}/chantiers/{self.chantier.id}/'
        api = self._api(prive)
        for r in (api.patch(url, {'acces_instructions': 'Pirate'}, format='json'),
                  api.post(url + 'noter/', {'body': 'Pirate'},
                           format='json')):
            self.assertEqual(r.status_code, 403, r.data)
            self.assertEqual(r.data.get('code'), 'droit_manquant', r.data)
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.acces_instructions, 'Origine')
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=tech)
        # ACHT1426 (D-CHL5-19, décision fondateur 19/12/2026 : « pas annuler ni
        # modifier, juste remplir les cases ») : le Technicien du registre ne
        # modifie plus la fiche (403 nommé) mais garde la note de terrain (201).
        r = self._api(tech).patch(url, {'acces_instructions': 'Revue'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertEqual(str(r.data['detail']), 'Seul le bureau modifie la fiche du chantier.')
        r = self._api(tech).post(url + 'noter/', {'body': 'Revue'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_recette_reserves_pack_exigent_installation_gerer(self):
        """ASEC89 (C-ASEC-VER5-075, D-ASEC-4) — un rôle = Technicien du
        registre SANS ``installation_gerer`` (garde ``intervention_gerer``) :
        403 ``droit_manquant`` aux POST ``reserves``, ``recette``,
        ``pack-remise``, ``recette-pompage``, rien d'écrit ; GET ``reserves``
        200 ; le Technicien du registre : POST ``reserves`` 201. Mutant : ôter
        ``DroitDeLaGrille`` de la première branche ⇒ échec."""
        from apps.installations.models import CommissioningRecord, RecettePompage
        prive = self._sans('Technicien sans gerer', 'installation_gerer')
        tech = User.objects.create_user(
            username='tech-asec89', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='Technicien',
                                     permissions=list(TECHNICIEN_PERMISSIONS)))
        Installation.objects.filter(pk__in=[self.chantier.pk, self.agricole.pk]).update(
            technicien_responsable=prive)
        reserves = f'{BASE}/chantiers/{self.chantier.id}/reserves/'
        api = self._api(prive)
        for url, corps in (
                (reserves, {'description': 'Fissure', 'bloquante': True}),
                (f'{BASE}/chantiers/{self.chantier.id}/recette/', {}),
                (f'{BASE}/chantiers/{self.chantier.id}/pack-remise/', {}),
                (f'{BASE}/chantiers/{self.agricole.id}/recette-pompage/', {})):
            r = api.post(url, corps, format='json')
            self.assertEqual(r.status_code, 403, (url, r.data))
            self.assertEqual(r.data.get('code'), 'droit_manquant', (url, r.data))
        self.assertEqual(api.get(reserves).status_code, 200)
        # CLAUSE PERSISTANCE — relu en base : rien d'écrit.
        for modele in (Reserve, HandoverPack, CommissioningRecord, RecettePompage):
            self.assertEqual(modele.objects.filter(company=self.company).count(), 0,
                             modele.__name__)
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=tech)
        r = self._api(tech).post(reserves, {'description': 'Fissure', 'bloquante': True},
                                 format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_reaffectation_chantier_exige_technicien_assign(self):
        """ADRG99 (C-ADRG-055) — le Technicien du registre (sans
        ``technicien_assign``) ne réaffecte pas le chantier : 403
        ``droit_manquant``, titulaire inchangé ; ses autres modifications
        passent ; le Technicien responsable du registre réaffecte. Mutant :
        retirer la garde par champ ⇒ échec."""
        from apps.roles.permissions_registre import TECHNICIEN_RESP_PERMISSIONS

        def _compte(nom, perms):
            return User.objects.create_user(
                username=f'adrg99-{nom}', password='x', company=self.company,
                role=Role.objects.create(company=self.company, nom=f'{nom} ADRG99',
                                         permissions=list(perms)))
        tech = _compte('tech', TECHNICIEN_PERMISSIONS)
        chef = _compte('chef', TECHNICIEN_RESP_PERMISSIONS)
        collegue = _compte('collegue', TECHNICIEN_PERMISSIONS)
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=tech)
        url = f'{BASE}/chantiers/{self.chantier.id}/'
        api = self._api(tech)
        r = api.patch(url, {'technicien_responsable': collegue.pk}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertEqual(r.data.get('code'), 'droit_manquant', r.data)
        self.assertIn('technicien_assign', r.data.get('detail', ''))
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.technicien_responsable_id, tech.pk)
        r = api.patch(url, {'acces_instructions': 'Portail bleu'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=chef)
        r = self._api(chef).patch(
            url, {'technicien_responsable': collegue.pk}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.chantier.refresh_from_db()
        self.assertEqual(self.chantier.technicien_responsable_id, collegue.pk)

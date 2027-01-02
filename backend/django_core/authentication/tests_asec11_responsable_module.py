"""ASEC11 — ``IsResponsableOrAdmin`` dépend du MODULE de la vue.

Pour un rôle fin non administrateur : écriture = un code d'écriture du module
de la vue ; lecture = au moins un code de ce module. Commercial terrain et
Admin RH ne passent plus CRM / Ventes (factures) ; Commercial responsable
inchangé sur CRM. La MATRICE DORÉE rôle système × module ci-dessous est
littérale : elle ne change que par un geste volontaire et doit égaler le
registre des droits.
"""
from types import SimpleNamespace

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import get_resolver
from rest_framework.test import APIClient

from apps.roles.models import Role
from apps.roles.permissions_registre import PERMISSION_MODULE
from authentication.models import Company
from authentication.permissions import (
    APPS_SANS_MODULE, IsResponsableOrAdmin, module_de_la_vue)

User = get_user_model()

MODULES = ('crm', 'ventes', 'stock', 'installations', 'sav', 'reporting',
           'calepinage', 'ged')

# W = lecture + écriture ; R = lecture seule ; - = refusé.
MATRICE_DOREE = {
    'Directeur':              'WWWWWWWW',
    'Administrateur':         'WWWWWWWW',
    'Commercial responsable': 'WWW-WWWW',
    'Commercial':             'WWR-RRWW',
    'Commercial terrain':     '--------',
    # D-ACAL-106 (fondateur, 25/11/2026) : les deux rôles techniques portent
    # ``calepinage_voir`` + ``calepinage_releve`` — le relevé au téléphone est
    # un code d'ÉCRITURE du module calepinage, d'où W (et non R) dans sa colonne.
    'Technicien responsable': '--WWWWWW',
    'Technicien':             '--WWWRWW',
    'Viewer':                 '--------',
    # ASEC50 (roles 0009) : « Responsable » reçoit ``reporting_export`` pour
    # garder l'export de rapport qu'il faisait déjà ; c'est l'unique code
    # d'écriture du module reporting, d'où W (rapports sauvegardés, config du
    # tableau de bord, alertes KPI : « restent administrateur/responsable »,
    # décision fondateur ASEC11) — comme Commercial/Technicien responsable.
    'Responsable':            'WWWWWWWW',
    'Utilisateur':            '--------',
    'Admin RH':               '-----R-W',
    'Admin Ventes':           'WWW--WWW',
}

# AARG52 — la liste des apps de fondation vit dans ``authentication.permissions``
# (``APPS_SANS_MODULE``, seule liste). Une app non résolue HORS liste a ses
# écritures fermées aux rôles fins ; ``portail`` l'est jusqu'à AARG8 (modules
# posés sur ses vues). Toute autre app non résolue fait échouer le test.
# APFS43 — ``semantic`` (métriques) n'est plus une app de fondation.
FERMEES_EN_ECRITURE_ATTENDUES = frozenset({'portail', 'semantic'})


def _gardes_declarees(cls):
    """APFS43 — TOUTES les gardes déclarées d'une vue : ``permission_classes``
    de la classe, celles des ``@action``, et celles rendues par
    ``get_permissions()`` pour chaque action routée (vue instanciée sans
    requête ; une vue qui exige une requête pour répondre est ignorée)."""
    gardes = list(getattr(cls, 'permission_classes', []) or [])
    actions = ['list', 'retrieve', 'create', 'update', 'partial_update',
               'destroy']
    for extra in (getattr(cls, 'get_extra_actions', lambda: [])() or []):
        gardes.extend(extra.kwargs.get('permission_classes') or [])
        actions.append(extra.__name__)
    for action in actions:
        vue = cls.__new__(cls)
        vue.action, vue.request, vue.kwargs = action, None, {}
        vue.format_kwarg = None
        try:
            gardes.extend(type(g) for g in vue.get_permissions())
        except Exception:  # noqa: BLE001 — vue qui exige une vraie requête
            continue
    return gardes


def _iter_vues(motifs):
    for motif in motifs:
        if hasattr(motif, 'url_patterns'):
            yield from _iter_vues(motif.url_patterns)
            continue
        cls = getattr(getattr(motif, 'callback', None), 'cls', None)
        if cls is not None:
            yield cls


class ResponsableParModuleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ASEC11', slug='asec11-co')
        call_command('init_roles', verbosity=0)
        cls.roles = {r.nom: r for r in Role.objects.filter(company=cls.company)}

    def _user(self, nom_role):
        return User.objects.create_user(
            username=f'asec11_{nom_role.replace(" ", "_").lower()}',
            password='x', company=self.company, role=self.roles[nom_role])

    def _api(self, nom_role):
        api = APIClient()
        api.force_authenticate(self._user(nom_role))
        return api

    def test_commercial_terrain_refuse_crm(self):
        # ClientViewSet : create/update gardés par IsResponsableOrAdmin.
        api = self._api('Commercial terrain')
        self.assertEqual(
            api.post('/api/django/crm/clients/', {'nom': 'X'}, format='json')
            .status_code, 403)

    def test_admin_rh_refuse_facturation(self):
        # FactureViewSet : create (et abandon de solde, paiements…) gardés par
        # IsResponsableOrAdmin ; le refus précède toute validation du corps.
        api = self._api('Admin RH')
        self.assertEqual(
            api.post('/api/django/ventes/factures/', {}, format='json')
            .status_code, 403)

    def _facture(self, auteur):
        from decimal import Decimal
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        cli = Client.objects.create(company=self.company, nom='Lecture',
                                    prenom='ASEC11',
                                    email='lecture-asec11@test.invalid')
        return Facture.objects.create(
            company=self.company, reference='ASEC11-LECT-1', client=cli,
            statut=Facture.Statut.EMISE, taux_tva=Decimal('20.00'),
            created_by=auteur)

    def test_lecture_factures_refusee_sans_ventes_voir(self):
        # ERR-ASEC11-LECTURE-FACTURES (D-ASEC11-LECTURE-FACTURES) — liste ET
        # fiche : 403 pour Commercial terrain et Admin RH (aucun code ventes).
        facture = self._facture(None)
        for nom_role in ('Commercial terrain', 'Admin RH'):
            api = self._api(nom_role)
            with self.subTest(role=nom_role):
                self.assertEqual(
                    api.get('/api/django/ventes/factures/').status_code, 403)
                self.assertEqual(
                    api.get(f'/api/django/ventes/factures/{facture.id}/')
                    .status_code, 403)

    def test_lecture_factures_ok_avec_ventes_voir(self):
        user = self._user('Commercial')
        facture = self._facture(user)
        api = APIClient()
        api.force_authenticate(user)
        self.assertEqual(
            api.get('/api/django/ventes/factures/').status_code, 200)
        self.assertEqual(
            api.get(f'/api/django/ventes/factures/{facture.id}/').status_code,
            200)
        directeur = self._api('Directeur')
        self.assertEqual(
            directeur.get('/api/django/ventes/factures/').status_code, 200)

    def test_commercial_resp_crm_ok(self):
        api = self._api('Commercial responsable')
        resp = api.post('/api/django/crm/clients/', {'nom': 'Client ASEC11'},
                        format='json')
        self.assertNotEqual(resp.status_code, 403,
                            getattr(resp, 'data', None))

    def test_matrice_role_module_egale_registre(self):
        perm = IsResponsableOrAdmin()
        for nom_role, ligne in MATRICE_DOREE.items():
            user = self._user(nom_role)
            for module, attendu in zip(MODULES, ligne):
                vue = SimpleNamespace(permission_module=module)
                lecture = perm.has_permission(
                    SimpleNamespace(user=user, method='GET'), vue)
                ecriture = perm.has_permission(
                    SimpleNamespace(user=user, method='POST'), vue)
                obtenu = 'W' if ecriture else ('R' if lecture else '-')
                with self.subTest(role=nom_role, module=module):
                    self.assertEqual(obtenu, attendu)
                    self.assertFalse(ecriture and not lecture)

    def test_code_hors_registre_n_accorde_aucun_palier(self):
        """ATST13 (D-ATST-1) — un code absent du registre n'accorde aucun
        palier d'écriture ; les 15 rôles livrés gardent exactement le leur."""
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES

        def responsable(permissions):
            compte = _compte_en_memoire(
                permissions, role_legacy=None,
                _role_grants_write=User._role_grants_write)
            return User.is_responsable.fget(compte)

        for codes in (['tickets_gerer'], ['stock_gerer', 'reporting_voir'],
                      ['custom_object.x.gerer']):
            with self.subTest(codes=codes):
                self.assertFalse(User._role_grants_write(codes))
                self.assertFalse(responsable(codes))
        for codes in (['fiabilite_administration'], ['stock_modifier']):
            with self.subTest(codes=codes):
                self.assertTrue(User._role_grants_write(codes))
                self.assertTrue(responsable(codes))
        sans_ecriture = {'Viewer', 'Utilisateur', 'Portail client',
                         'Portail fournisseur', 'Portail partenaire'}
        self.assertEqual(len(CANONICAL_SYSTEM_ROLES), 16)
        for nom, permissions in CANONICAL_SYSTEM_ROLES:
            with self.subTest(role=nom):
                self.assertEqual(responsable(list(permissions)),
                                 nom not in sans_ecriture)

    def test_vues_sans_module_figees(self):
        modules_registre = set(PERMISSION_MODULE.values())
        non_resolues = set()
        for cls in _iter_vues(get_resolver().url_patterns):
            perms = _gardes_declarees(cls)  # APFS43 — get_permissions compris
            if not any(p is IsResponsableOrAdmin for p in perms):
                continue
            vue = cls.__new__(cls)
            if module_de_la_vue(vue) in modules_registre:
                continue
            parties = cls.__module__.split('.')
            non_resolues.add(parties[1] if parties[0] == 'apps' else parties[0])
        nouvelles = non_resolues - APPS_SANS_MODULE - FERMEES_EN_ECRITURE_ATTENDUES
        self.assertEqual(
            nouvelles, set(),
            'Vue IsResponsableOrAdmin sans module résolu : poser '
            '`permission_module` ou un code au registre.')

    def test_vues_facturation_relevent_du_module_ventes(self):
        """ODX18 — les vues déménagées sous ``apps.facturation`` gardent la
        garde du module ``ventes`` (sinon « module non résolu » : écritures
        refusées à tout rôle fin, Commercial à ``ventes_creer`` compris)."""
        vue = type('VueFacture', (),
                   {'__module__': 'apps.facturation.views.facture'})()
        self.assertEqual(module_de_la_vue(vue), 'ventes')

    def test_ecriture_sans_module_hors_fondation_refusee(self):
        """AARG52 — vue sans module d'une app hors ``APPS_SANS_MODULE``
        (portail) : écriture refusée à un rôle fin non administrateur
        (Technicien, rôle « RH seul »), lecture inchangée ; app de fondation
        listée et administrateur : inchangés."""
        perm = IsResponsableOrAdmin()
        rh_seul = User.objects.create_user(
            username='aarg52_rh', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='RH seul',
                                     permissions=['rh_voir', 'rh_gerer']))
        portail = type('VuePortail', (), {'__module__': 'apps.portail.views'})()
        fondation = type('VueCore', (), {'__module__': 'apps.core.views'})()
        self.assertNotIn('portail', APPS_SANS_MODULE)
        for user in (rh_seul, self._user('Technicien')):
            with self.subTest(user=user.username):
                self.assertIsNone(module_de_la_vue(portail))
                self.assertFalse(perm.has_permission(
                    SimpleNamespace(user=user, method='POST'), portail))
                self.assertTrue(perm.has_permission(
                    SimpleNamespace(user=user, method='GET'), portail))
                self.assertTrue(perm.has_permission(
                    SimpleNamespace(user=user, method='POST'), fondation))
        admin = self._user('Administrateur')
        self.assertTrue(perm.has_permission(
            SimpleNamespace(user=admin, method='POST'), portail))

    def test_semantic_ferme_en_ecriture_sans_module(self):
        """APFS43 — ``semantic`` n'est plus une app de fondation : écriture
        des métriques refusée au rôle « RH seul » et au Technicien (lecture
        admise) ; l'Administrateur reste admis."""
        perm = IsResponsableOrAdmin()
        rh_seul = User.objects.create_user(
            username='apfs43_rh', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='RH seul 43',
                                     permissions=['rh_voir', 'rh_gerer']))
        vue = type('MetricDefinitionViewSet', (), {
            '__module__': 'apps.semantic.views'})()
        self.assertNotIn('semantic', APPS_SANS_MODULE)
        for user in (rh_seul, self._user('Technicien')):
            with self.subTest(user=user.username):
                self.assertFalse(perm.has_permission(
                    SimpleNamespace(user=user, method='POST'), vue))
                self.assertTrue(perm.has_permission(
                    SimpleNamespace(user=user, method='GET'), vue))
        self.assertTrue(perm.has_permission(SimpleNamespace(
            user=self._user('Administrateur'), method='POST'), vue))

    def test_monitoring_hors_liste_de_fondation(self):
        """AMON92 — ``monitoring`` n'est plus une app de fondation : une vue
        sans module de l'app refuse l'écriture au rôle « RH seul » et au
        Technicien (lecture admise) ; l'Administrateur reste admis."""
        perm = IsResponsableOrAdmin()
        rh_seul = User.objects.create_user(
            username='amon92_rh', password='x', company=self.company,
            role=Role.objects.create(company=self.company, nom='RH seul 92',
                                     permissions=['rh_voir', 'rh_gerer']))
        vue = type('VueMonitoring', (), {
            '__module__': 'apps.monitoring.views'})()
        self.assertNotIn('monitoring', APPS_SANS_MODULE)
        for user in (rh_seul, self._user('Technicien')):
            with self.subTest(user=user.username):
                self.assertFalse(perm.has_permission(
                    SimpleNamespace(user=user, method='POST'), vue))
                self.assertTrue(perm.has_permission(
                    SimpleNamespace(user=user, method='GET'), vue))
        self.assertTrue(perm.has_permission(SimpleNamespace(
            user=self._user('Administrateur'), method='POST'), vue))


def _compte_en_memoire(permissions, **champs):
    """APFS28 — un compte INTERNE à rôle fin, en mémoire (patron ACHT79)."""
    valeurs = dict(is_authenticated=True, portee='interne', est_externe=False, is_superuser=False,
                   is_admin_role=False, role_id=1,
                   role=SimpleNamespace(permissions=list(permissions)))
    valeurs.update(champs)
    return SimpleNamespace(**valeurs)


def lectures_acceptees(viewsets, utilisateurs):
    """APFS28 — le BALAI réutilisable : ``{(vue, nom du compte): bool}`` —
    la lecture (``list``, GET) de chaque viewset est-elle acceptée par TOUTES
    les gardes de son ``get_permissions`` pour ce compte ?"""
    resultat = {}
    for classe in viewsets:
        for nom, user in utilisateurs.items():
            vue = classe()
            vue.action = 'list'
            vue.format_kwarg = None
            requete = SimpleNamespace(method='GET', user=user)
            vue.request = requete
            resultat[(classe.__name__, nom)] = all(
                garde.has_permission(requete, vue)
                for garde in vue.get_permissions())
    return resultat


class LectureDuModuleTests(TestCase):
    def test_lecture_exige_un_code_du_module_ou_un_octroi(self):
        from apps.roles.permissions_registre import (
            ADMIN_RH_PERMISSIONS, COMMERCIAL_PERMISSIONS,
            COMMERCIAL_TERRAIN_PERMISSIONS, TECHNICIEN_PERMISSIONS,
        )
        from authentication.permissions import LectureDuModule

        garde = LectureDuModule()

        def vue(nom):
            return type(nom, (), {'__module__': 'apps.installations.views'})()

        def lit(user, nom='VueInstallations'):
            return garde.has_permission(
                SimpleNamespace(method='GET', user=user), vue(nom))

        self.assertFalse(lit(_compte_en_memoire(ADMIN_RH_PERMISSIONS)))
        self.assertFalse(lit(_compte_en_memoire(COMMERCIAL_TERRAIN_PERMISSIONS)))
        self.assertTrue(lit(_compte_en_memoire(TECHNICIEN_PERMISSIONS)))
        commercial = _compte_en_memoire(COMMERCIAL_PERMISSIONS)
        self.assertFalse(lit(commercial))
        self.assertTrue(lit(commercial, 'InstallationViewSet'))  # octroi
        # Inchangés : superuser, palier administrateur, compte hérité,
        # module non résolu ; portail refusé.
        self.assertTrue(lit(_compte_en_memoire([], is_superuser=True)))
        self.assertTrue(lit(_compte_en_memoire([], is_admin_role=True)))
        self.assertTrue(lit(_compte_en_memoire([], role_id=None)))
        self.assertTrue(garde.has_permission(
            SimpleNamespace(method='GET',
                            user=_compte_en_memoire(ADMIN_RH_PERMISSIONS)),
            type('VueFondation', (), {'__module__': 'core.views'})()))
        self.assertFalse(lit(_compte_en_memoire(
            TECHNICIEN_PERMISSIONS, portee='portail_client')))

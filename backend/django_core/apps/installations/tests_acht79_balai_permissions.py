"""ACHT79 (C-ACHT-049/054/055) — garde de CLASSE des permissions
d'`apps/installations` et `apps/outillage`.

Le balai énumère TOUS les viewsets des deux routeurs et, pour chaque action
d'ÉCRITURE (méthode non sûre : actions standard create/update/partial_update/
destroy + chaque `@action` POST/PUT/PATCH/DELETE), vérifie que la chaîne de
permissions (`get_permissions`) REFUSE un Viewer et un Admin RH (rôle sans code
d'écriture du module). Une nouvelle action mal rangée dans la liste des
lectures fait échouer la CI en NOMMANT l'action.

Le passif GELÉ ci-dessous ne peut que décroître : une entrée qui n'est plus
acceptée doit être retirée (le test échoue sinon).

Complément DONNÉES : un Technicien de portée équipe ne voit, dans les vues
agrégées `calendrier` et `gantt`, aucun id absent de sa liste.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.installations.tests_acht79_balai_permissions"
"""
import datetime

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.exceptions import APIException
from rest_framework.request import Request
from rest_framework.test import (
    APIClient, APIRequestFactory, force_authenticate,
)
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.installations.models import Installation, Intervention
from apps.installations.urls import router as router_installations
from apps.outillage.urls import router as router_outillage
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    ADMIN_RH_PERMISSIONS, CANONICAL_SYSTEM_ROLES, RESPONSABLE_PERMISSIONS,
    TECHNICIEN_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS, VIEWER_PERMISSIONS,
)

User = get_user_model()
SAFE = ('GET', 'HEAD', 'OPTIONS')
STD = {'create': 'POST', 'update': 'PUT', 'partial_update': 'PATCH',
       'destroy': 'DELETE'}

#: PASSIF GELÉ (cliquet décroissant) : (viewset, action, méthode) → raison.
#: Écritures acceptées à un Viewer / Admin RH, assumées et documentées.
PASSIF_ECRITURES = {
    ('InterventionViewSet', 'suggerer_creneau', 'POST'):
        "calcul en LECTURE SEULE (XFSM2) : POST uniquement pour porter les "
        "paramètres, ne mute rien",
    ('PositionTechnicienViewSet', 'ping', 'POST'):
        "chaque utilisateur interne pose SA PROPRE position (XFSM23, "
        "consentement GPS vérifié côté service), jamais celle d'un autre",
    # Revue chantier 26/10/2026 — même nature que `ping` : le lot de
    # rattrapage hors-ligne de SES positions, et l'accusé de réception de SA
    # notice de géolocalisation (loi 09-08 art. 5) — chaque employé n'écrit
    # que sa propre ligne, jamais celle d'un autre.
    ('PositionTechnicienViewSet', 'ping_lot', 'POST'):
        "lot hors-ligne de SES propres positions (mêmes gardes que ping : "
        "consentement accepté, membre de l'intervention, en route/sur site)",
    ('GpsConsentRecordViewSet', 'mon_consentement_accepter', 'POST'):
        "accusé de réception par l'employé de SA notice GPS (loi 09-08), "
        "404 sans consentement posé par un responsable",
}

#: Agrégats nominatifs NON balayés côté données (passif nommé, ACHT50 → suite) :
#: ils lisent toujours `Intervention.objects` brut et restent à ranger sur
#: `get_queryset()` ; la garde (2) ci-dessus ne les concerne pas (GET).
AGREGATS_NON_BALAYES = (
    'plan-de-charge', 'conflits-affectation', 'nivellement-charge',
    'planning-camionnettes', 'taux-ponctualite',
)


def _utilisateur(nom, permissions):
    """Utilisateur EN MÉMOIRE (aucune base) porteur d'un rôle fin."""
    role = Role(nom=nom, permissions=list(permissions))
    role.pk = 9000
    user = User(username=nom.lower().replace(' ', '-'), company_id=1)
    user.role = role
    user.role_id = 9000
    return user


class ConsentementsGpsParProfilTests(SimpleTestCase):
    """D-CHL5-68 (fondateur, 25/12/2026) — les accords de localisation GPS se
    lisent chez les responsables, les administrateurs et le Directeur ; un
    technicien ne lit et ne donne que le sien."""
    LECTEURS = {'Directeur', 'Administrateur', 'Responsable', 'Technicien responsable'}

    def test_par_role_systeme(self):
        from apps.installations.views.gps_tracking import GpsConsentRecordViewSet as V
        for nom, codes in CANONICAL_SYSTEM_ROLES:
            if nom.startswith('Portail'):
                continue
            for action, methode in (('list', 'GET'), ('retrieve', 'GET'), ('create', 'POST')):
                with self.subTest(profil=nom, action=action):
                    self.assertIs(
                        _autorise(V, action, methode, _utilisateur(nom, codes)),
                        nom in self.LECTEURS)
        technicien = _utilisateur('Technicien', TECHNICIEN_PERMISSIONS)
        self.assertTrue(_autorise(V, 'mon_consentement', 'GET', technicien))
        self.assertTrue(_autorise(V, 'mon_consentement_accepter', 'POST', technicien))


def _actions_ecriture(viewset):
    sorties = [(nom, methode) for nom, methode in STD.items()
               if hasattr(viewset, nom)]
    for extra in viewset.get_extra_actions():
        for methode in extra.mapping:
            if methode.upper() not in SAFE:
                sorties.append((extra.__name__, methode.upper()))
    return sorties


def _autorise(viewset, action, methode, user):
    django_request = APIRequestFactory().generic(methode, '/')
    force_authenticate(django_request, user=user)
    request = Request(django_request)
    view = viewset()
    view.action = action
    view.request = request
    view.kwargs = {}
    view.args = ()
    view.format_kwarg = None
    # Le chemin RÉEL de DRF (check_permissions), pas la seule liste de
    # get_permissions() : une garde posée dans check_permissions compte aussi.
    try:
        view.check_permissions(request)
    except APIException:
        return False
    return True


class BalaiPermissionsTests(SimpleTestCase):
    def test_ecritures_refusees_au_viewer_et_a_admin_rh(self):
        viewer = _utilisateur('Viewer', VIEWER_PERMISSIONS)
        rh = _utilisateur('Admin RH', ADMIN_RH_PERMISSIONS)
        acceptees = set()
        vues = 0
        for router in (router_installations, router_outillage):
            for _prefix, viewset, _basename in router.registry:
                vues += 1
                for action, methode in _actions_ecriture(viewset):
                    for user in (viewer, rh):
                        if _autorise(viewset, action, methode, user):
                            acceptees.add(
                                (viewset.__name__, action, methode))
        self.assertGreater(vues, 50)    # le balai voit bien tous les routeurs
        nouvelles = sorted(acceptees - set(PASSIF_ECRITURES))
        self.assertEqual(
            nouvelles, [],
            "Écriture acceptée à un Viewer / Admin RH — rangez l'action dans "
            "la branche ÉCRITURE de get_permissions (IsResponsableOrAdmin ou "
            f"code fin) : {nouvelles}")
        perimees = sorted(set(PASSIF_ECRITURES) - acceptees)
        self.assertEqual(
            perimees, [],
            f"Passif gelé périmé (cliquet) : retirez-le : {perimees}")

    def test_lectures_refusees_a_admin_rh_et_commercial_terrain(self):
        """APFS105 (D-APFS-4) — la LECTURE (`list`) de chaque viewset du routeur
        est refusée à Admin RH et Commercial terrain ; le Commercial n'entre que
        par l'octroi `ventes_voir` (chantiers) ; Directeur et Technicien lisent
        (le Technicien hors GR/IR, gardé par `prix_achat_voir`)."""
        perms = dict(CANONICAL_SYSTEM_ROLES)
        comptes = {nom: _utilisateur(nom, perms[nom]) for nom in (
            'Commercial terrain', 'Commercial', 'Technicien', 'Directeur')}
        comptes['Admin RH'] = _utilisateur('Admin RH', ADMIN_RH_PERMISSIONS)
        vues = [viewset for _p, viewset, _b in router_installations.registry]
        lues = {nom: {v.__name__ for v in vues if _autorise(v, 'list', 'GET', user)}
                for nom, user in comptes.items()}
        self.assertEqual(sorted(lues['Admin RH']), [])
        self.assertEqual(sorted(lues['Commercial terrain']), [])
        self.assertEqual(sorted(lues['Commercial']), ['InstallationViewSet'])
        self.assertEqual(sorted({v.__name__ for v in vues} - lues['Directeur']), [])
        self.assertLessEqual({v.__name__ for v in vues} - lues['Technicien'],
                             # D-CHL5-68 : les accords GPS des collègues.
                             {'ReceptionNonFactureeViewSet', 'GpsConsentRecordViewSet'})


class FuiteListesTechnicienTests(TestCase):
    """(1) — un Technicien de portée équipe ne reçoit, des vues agrégées
    `calendrier` et `gantt`, aucun id absent de sa liste."""

    def setUp(self):
        self.company = Company.objects.create(nom='ACHT79', slug='acht79-co')
        role_tech = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        role_admin = Role.objects.create(
            company=self.company, nom='Administrateur',
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Administrateur']))
        self.t1 = User.objects.create_user(
            username='t1-acht79', password='x', company=self.company,
            role=role_tech)
        self.t2 = User.objects.create_user(
            username='t2-acht79', password='x', company=self.company,
            role=role_tech)
        admin = User.objects.create_user(
            username='admin-acht79', password='x', company=self.company,
            role=role_admin)
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-ACHT79',
            technicien_responsable=admin, created_by=admin)
        jour = datetime.date.today() + datetime.timedelta(days=2)
        self.i1 = Intervention.objects.create(
            company=self.company, installation=self.chantier,
            type_intervention='pose', technicien=self.t1, date_prevue=jour)
        self.i2 = Intervention.objects.create(
            company=self.company, installation=self.chantier,
            type_intervention='pose', technicien=self.t2, date_prevue=jour)
        self.fenetre = {
            'date_from': str(jour - datetime.timedelta(days=1)),
            'date_to': str(jour + datetime.timedelta(days=1))}

    def test_calendrier_et_gantt_sans_fuite(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.t1)}')
        r = api.get('/api/django/installations/interventions/calendrier/',
                    self.fenetre)
        self.assertEqual(r.status_code, 200, r.data)
        ids = {iv['id'] for groupe in r.data
               for iv in groupe['interventions']}
        self.assertEqual(ids, {self.i1.id})
        r = api.get('/api/django/installations/chantiers/gantt/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn(self.chantier.id, [row['id'] for row in r.data])

    def test_referentiels_entrepot_exigent_stock_modifier(self):
        """ADRG41 (D-ADRG-10) — les 11 référentiels d'entrepôt logés au
        module chantiers exigent `stock_modifier` à l'écriture : Technicien du
        registre refusé, Technicien responsable / Responsable / compte hérité
        responsable acceptés ; lectures inchangées ; aucun Fournisseur créé."""
        from django.apps import apps as django_apps
        heritage = User(username='legacy-adrg41', company_id=1,
                        role_legacy=User.ROLE_RESPONSABLE)
        acceptes = (_utilisateur('Technicien responsable', TECHNICIEN_RESP_PERMISSIONS),
                    _utilisateur('Responsable', RESPONSABLE_PERMISSIONS), heritage)
        technicien = _utilisateur('Technicien', TECHNICIEN_PERMISSIONS)
        classes = {v.__name__: v for _p, v, _b in router_installations.registry}
        for nom in ('BinLocationViewSet', 'BinAffectationViewSet', 'CategorieStockageViewSet',
                    'RegleRangementViewSet', 'KitViewSet', 'KitComposantViewSet',
                    'ControleQualiteModeleViewSet', 'EtapeAssemblageViewSet',
                    'RegleReapproViewSet', 'TransporteurViewSet', 'SousTraitantViewSet'):
            with self.subTest(viewset=nom):
                vs = classes[nom]
                ecritures = _actions_ecriture(vs)
                self.assertTrue(ecritures)
                for action, methode in ecritures:
                    self.assertFalse(_autorise(vs, action, methode, technicien), (action, methode))
                    for user in acceptes:
                        self.assertTrue(_autorise(vs, action, methode, user), (action, user))
                self.assertTrue(_autorise(vs, 'list', 'GET', technicien))
        Fournisseur = django_apps.get_model('stock', 'Fournisseur')
        avant = Fournisseur.objects.filter(company=self.company).count()
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.t1)}')
        r = api.post('/api/django/installations/sous-traitants/',
                     {'nom': 'ST ADRG41', 'metier': 'electricite'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.assertIn('stock_modifier', str(r.data))
        self.assertEqual(Fournisseur.objects.filter(company=self.company).count(), avant)

    def test_commercial_ne_lit_que_les_chantiers_de_ses_devis(self):
        """APFS105 — Commercial C1 (octroi `ventes_voir`) : `chantiers/` = le
        chantier de SON devis, celui d'un collègue 404, les autres vues 403 ;
        le Technicien lit toujours."""
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        role = Role.objects.create(company=self.company, nom='Commercial',
                                   permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Commercial']))
        c1, c2 = (User.objects.create_user(username=f'{n}-apfs105', password='x', company=self.company,
                                           role=role) for n in ('c1', 'c2'))
        client = Client.objects.create(company=self.company, nom='Site', prenom='Client',
                                       email='apfs105@example.invalid')

        def chantier_du_devis_de(auteur):
            devis = Devis.objects.create(
                company=self.company, reference=f'DEV-APFS105-{auteur.username}', client=client,
                created_by=auteur, mode_installation='residentiel')
            return Installation.objects.create(
                company=self.company, reference=f'CH-APFS105-{auteur.username}', devis=devis)
        k1, k2 = chantier_du_devis_de(c1), chantier_du_devis_de(c2)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(c1)}')
        r = api.get('/api/django/installations/chantiers/')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertEqual([row['id'] for row in lignes], [k1.id])
        self.assertEqual(api.get(f'/api/django/installations/chantiers/{k2.id}/').status_code, 404)
        self.assertEqual(api.get('/api/django/installations/interventions/').status_code, 403)
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.t1)}')
        self.assertEqual(api.get('/api/django/installations/chantiers/').status_code, 200)


class FicheReserveeAuBureauTests(TestCase):
    """ACHT1426 / ACHT1432 — décision fondateur 19/12/2026 : « pas annuler ni
    modifier, juste remplir les cases ». Le Technicien, même responsable du
    chantier, ne modifie, n'annule ni n'avance la fiche (403 nommé) ; il garde
    les cases de terrain. Responsable et Directeur inchangés."""

    BASE = '/api/django/installations/chantiers/'
    REFUS = 'Seul le bureau modifie la fiche du chantier.'

    def setUp(self):
        from apps.installations.permissions import ACTIONS_FICHE_DU_BUREAU
        self.actions = ACTIONS_FICHE_DU_BUREAU
        self.company = Company.objects.create(nom='ACHT1426', slug='acht1426-co')
        perms = dict(CANONICAL_SYSTEM_ROLES)
        role_tech = Role.objects.create(
            company=self.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        role_dir = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(perms['Directeur']))
        self.tech = User.objects.create_user(
            username='t-acht1426', password='x', company=self.company,
            role=role_tech)
        self.resp = User.objects.create_user(
            username='r-acht1426', password='x', company=self.company,
            role_legacy=User.ROLE_RESPONSABLE)
        self.dir = User.objects.create_user(
            username='d-acht1426', password='x', company=self.company,
            role=role_dir)
        self.chantier = Installation.objects.create(
            company=self.company, reference='CH-ACHT1426',
            technicien_responsable=self.tech, created_by=self.resp)

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _url(self, suffixe=''):
        return f'{self.BASE}{self.chantier.id}/{suffixe}'

    def test_chaine_ferme_chaque_action_de_fiche_au_technicien(self):
        """Chaque action fermée : chaîne refusée au Technicien du registre,
        acceptée au Responsable et au Directeur."""
        from apps.installations.views.installation import InstallationViewSet
        perms = dict(CANONICAL_SYSTEM_ROLES)
        technicien = _utilisateur('Technicien', TECHNICIEN_PERMISSIONS)
        heritage = User(username='legacy-acht1426', company_id=1,
                        role_legacy=User.ROLE_RESPONSABLE)
        directeur = _utilisateur('Directeur', perms['Directeur'])
        for action in sorted(self.actions):
            methode = STD.get(action, 'POST')
            with self.subTest(action=action):
                self.assertFalse(_autorise(InstallationViewSet, action, methode, technicien))
                self.assertTrue(_autorise(InstallationViewSet, action, methode, heritage))
                self.assertTrue(_autorise(InstallationViewSet, action, methode, directeur))

    def test_technicien_responsable_recoit_403_nomme(self):
        api = self._api(self.tech)
        self.assertEqual(api.get(self._url()).status_code, 200)
        appels = [
            ('patch', self._url(), {'notes': 'x'}),
            ('put', self._url(), {'notes': 'x'}),
            ('post', self._url('annuler/'), {'motif': 'x'}),
            ('post', self._url('reactiver/'), {}),
            ('post', self._url('avancer-etape/'), {}),
            ('post', self._url('mise-en-service/'), {}),
            ('post', self._url('reception-definitive/'), {}),
            ('post', self._url('planifier-pose/'), {}),
            ('post', self._url('deplacer-pose/'), {}),
            ('post', f'{self.BASE}', {'reference': 'CH-X'}),
            ('post', f'{self.BASE}creer-depuis-devis/', {}),
        ]
        for methode, url, corps in appels:
            with self.subTest(url=url, methode=methode):
                r = getattr(api, methode)(url, corps, format='json')
                self.assertEqual(r.status_code, 403, r.data)
                self.assertEqual(str(r.data['detail']), self.REFUS)
        self.chantier.refresh_from_db()
        self.assertNotEqual(self.chantier.notes, 'x')
        detail = api.get(self._url()).data
        self.assertIs(detail['peut_modifier'], False)
        self.assertIs(detail['peut_remplir'], True)

    def test_responsable_et_directeur_modifient_et_annulent(self):
        for user in (self.resp, self.dir):
            with self.subTest(user=user.username):
                api = self._api(user)
                r = api.patch(self._url(), {'notes': f'n-{user.username}'}, format='json')
                self.assertEqual(r.status_code, 200, r.data)
                self.assertIs(r.data['peut_modifier'], True)
                r = api.post(self._url('annuler/'), {'motif': 'test'}, format='json')
                self.assertEqual(r.status_code, 200, r.data)
                r = api.post(self._url('reactiver/'), {}, format='json')
                self.assertEqual(r.status_code, 200, r.data)

    def test_technicien_remplit_les_cases_de_terrain(self):
        api = self._api(self.tech)
        r = api.get(self._url('checklist/'))
        self.assertEqual(r.status_code, 200, r.data)
        cle = next(i['cle'] for i in r.data['items'] if not i.get('photo_obligatoire'))
        r = api.post(self._url('cocher-checklist/'), {'cle': cle, 'fait': True}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = api.post(self._url('noter/'), {'body': 'Fin de journée : RAS'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)


def _actions_toutes(viewset):
    """(action, méthode) de TOUTES les routes d'un viewset (lectures comprises)."""
    sorties = [(nom, 'GET') for nom in ('list', 'retrieve') if hasattr(viewset, nom)]
    sorties += [(nom, methode) for nom, methode in STD.items() if hasattr(viewset, nom)]
    for extra in viewset.get_extra_actions():
        sorties += [(extra.__name__, methode.upper()) for methode in extra.mapping]
    return sorties


class LectureDeLEtatBalaiTests(SimpleTestCase):
    """ACHT1427 — décision fondateur 19/12/2026 : le Commercial et le
    Commercial responsable ne passent, de TOUT le module, que `list` /
    `retrieve` de `InstallationViewSet` (les écritures « propres » du passif
    gelé — sa position GPS, son accusé GPS — ne lisent aucun chantier)."""

    #: Routes du COMPTE lui-même (sa position GPS, son consentement GPS — loi
    #: 09-08), ouvertes à tout employé interne : aucune donnée de chantier.
    PROPRES_AU_COMPTE = set(PASSIF_ECRITURES) | {
        ('GpsConsentRecordViewSet', 'mon_consentement', 'GET'),
        ('PositionTechnicienViewSet', 'mes_positions', 'GET'),
    }

    def test_seules_liste_et_detail_des_chantiers_passent(self):
        perms = dict(CANONICAL_SYSTEM_ROLES)
        ouvertes = {('InstallationViewSet', 'list', 'GET'),
                    ('InstallationViewSet', 'retrieve', 'GET'),
                    # Outil de facturation des ventes, servi avant ACHT1427.
                    ('InstallationViewSet', 'a_facturer', 'GET'),
                    # D-CHL5-10 (23/12/2026) : « à charger » seulement, sur SES ventes.
                    ('InstallationViewSet', 'materiel', 'GET'),
                    # ASEC11 gardée : lancer le chantier depuis SON devis accepté.
                    ('InstallationViewSet', 'creer_depuis_devis', 'POST')}
        for nom in ('Commercial', 'Commercial responsable'):
            user = _utilisateur(nom, perms[nom])
            passees = {(viewset.__name__, action, methode)
                       for _p, viewset, _b in router_installations.registry
                       for action, methode in _actions_toutes(viewset)
                       if _autorise(viewset, action, methode, user)}
            with self.subTest(role=nom):
                self.assertEqual(sorted(passees - self.PROPRES_AU_COMPTE), sorted(ouvertes))

    def test_technicien_et_directeur_ne_sont_pas_lecteurs_de_l_etat(self):
        from apps.installations.permissions import lit_seulement_l_etat
        perms = dict(CANONICAL_SYSTEM_ROLES)
        self.assertTrue(lit_seulement_l_etat(_utilisateur('Commercial', perms['Commercial'])))
        self.assertTrue(lit_seulement_l_etat(
            _utilisateur('Commercial responsable', perms['Commercial responsable'])))
        for nom in ('Technicien', 'Directeur', 'Administrateur'):
            self.assertFalse(lit_seulement_l_etat(_utilisateur(nom, perms[nom])), nom)
        self.assertFalse(lit_seulement_l_etat(_utilisateur('Admin RH', ADMIN_RH_PERMISSIONS)))
        self.assertFalse(lit_seulement_l_etat(_utilisateur('Technicien resp', TECHNICIEN_RESP_PERMISSIONS)))


class LectureDeLEtatCommercialTests(TestCase):
    """ACHT1427 — le Commercial lit l'ÉTAT de SES chantiers (devis créé par
    lui, ou devis / lead dont il est responsable), forme réduite dédiée
    (`contract_samples/chantier_vue_etat.json`) ; rien d'autre."""

    BASE = '/api/django/installations/'

    def setUp(self):
        import json
        from pathlib import Path
        from apps.crm.models import Client, Lead
        from apps.ventes.models import Devis
        echantillon = Path(__file__).parent / 'contract_samples' / 'chantier_vue_etat.json'
        self.cles = set(json.loads(echantillon.read_text(encoding='utf-8'))['exemple'])
        perms = dict(CANONICAL_SYSTEM_ROLES)
        self.company = Company.objects.create(nom='ACHT1427', slug='acht1427-co')
        autre = Company.objects.create(nom='ACHT1427 B', slug='acht1427-b')

        def compte(nom_role, username, societe=None):
            societe = societe or self.company
            role = Role.objects.create(company=societe, nom=nom_role,
                                       permissions=list(perms[nom_role]))
            return User.objects.create_user(username=username, password='x',
                                            company=societe, role=role)
        self.c1 = compte('Commercial', 'c1-acht1427')
        self.c2 = User.objects.create_user(username='c2-acht1427', password='x',
                                           company=self.company, role=self.c1.role)
        self.cr = compte('Commercial responsable', 'cr-acht1427')
        self.dir = compte('Directeur', 'd-acht1427')
        self.tech = compte('Technicien', 't-acht1427')
        cb = compte('Commercial', 'cb-acht1427', autre)

        def chantier(societe, auteur, ref, lead=None, ville='Rabat'):
            client = Client.objects.create(company=societe, nom='Idrissi', prenom='Samira',
                                           email=f'{ref.lower()}@example.invalid')
            devis = Devis.objects.create(company=societe, reference=f'DEV-{ref}', client=client,
                                         created_by=auteur, lead=lead, mode_installation='residentiel')
            return Installation.objects.create(
                company=societe, reference=f'CH-{ref}', devis=devis, client=client,
                site_ville=ville, date_pose_prevue=datetime.date(2026, 1, 5))
        lead_c1 = Lead.objects.create(company=self.company, nom='Site', prenom='Client',
                                      stage='SIGNED', type_installation='residentiel', owner=self.c1)
        self.k1 = chantier(self.company, self.c1, 'ACHT1427-1')
        self.k2 = chantier(self.company, self.c2, 'ACHT1427-2')
        self.k3 = chantier(self.company, self.c2, 'ACHT1427-3', lead=lead_c1)
        self.kb = chantier(autre, cb, 'ACHT1427-B')

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _lignes(self, r):
        return r.data['results'] if isinstance(r.data, dict) else r.data

    def test_commercial_lit_l_etat_de_ses_chantiers(self):
        api = self._api(self.c1)
        r = api.get(self.BASE + 'chantiers/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['vue'], 'etat')  # servie aussi en tête de liste
        lignes = self._lignes(r)
        self.assertEqual(sorted(row['id'] for row in lignes), sorted([self.k1.id, self.k3.id]))
        for row in lignes:
            self.assertEqual(set(row), self.cles)
            self.assertEqual(row['vue'], 'etat')
            self.assertIsNone(row['frise'])
        ligne = next(row for row in lignes if row['id'] == self.k1.id)
        self.assertEqual(ligne['client_nom'], 'Samira Idrissi')
        self.assertEqual(ligne['ville'], 'Rabat')
        self.assertEqual(str(ligne['date_pose']), '2026-01-05')
        self.assertIs(ligne['retard']['en_retard'], True)
        self.assertEqual(ligne['devis_reference'], 'DEV-ACHT1427-1')
        r = api.get(f'{self.BASE}chantiers/{self.k1.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), self.cles)
        self.assertEqual(len(r.data['frise']), r.data['etape_total'])
        self.assertEqual(r.data['etape_rang'], 1)
        for interdite in ('interventions', 'checklist', 'telephone_site', 'site_gps_lat',
                          'equipe_noms', 'materiel_resume', 'peut_modifier', 'entete', 'notes'):
            self.assertNotIn(interdite, r.data)

    def test_chantier_d_un_collegue_ou_d_une_autre_societe_404(self):
        api = self._api(self.c1)
        for k in (self.k2, self.kb):
            self.assertEqual(api.get(f'{self.BASE}chantiers/{k.id}/').status_code, 404)

    def test_toute_autre_route_et_toute_ecriture_403(self):
        api = self._api(self.c1)
        k = f'{self.BASE}chantiers/{self.k1.id}/'
        lectures = [k + s for s in ('argent/', 'fil/', 'suivi-client/', 'historique/', 'checklist/',
                                    'etapes/', 'reserves/', 'lien-whatsapp/', 'etat-assistant/')]
        lectures += [self.BASE + s for s in (
            'chantiers/synthese/', 'chantiers/aujourdhui/',
            'chantiers/planning-semaine/', 'chantiers/gantt/', 'interventions/',
            'tournee-livraison/?jour=2026-12-19', 'meteo/?lat=33.5&lon=-7.6')]
        for url in lectures:
            with self.subTest(url=url):
                self.assertEqual(api.get(url).status_code, 403)
        ecritures = [('post', self.BASE + 'chantiers/'), ('patch', k), ('put', k), ('delete', k),
                     ('post', k + 'annuler/'), ('post', k + 'noter/'), ('post', k + 'avancer-etape/')]
        for methode, url in ecritures:
            with self.subTest(methode=methode, url=url):
                self.assertEqual(getattr(api, methode)(url, {}, format='json').status_code, 403)
        self.k1.refresh_from_db()
        self.assertFalse(self.k1.annule)

    def test_creer_depuis_devis_garde_et_repond_dans_la_forme_de_l_etat(self):
        from apps.ventes.models import Devis
        devis = Devis.objects.create(
            company=self.k1.company, reference='DEV-ACHT1427-ACC', client=self.k1.client,
            created_by=self.c1, statut=Devis.Statut.ACCEPTE, mode_installation='residentiel')
        r = self._api(self.c1).post(self.BASE + 'chantiers/creer-depuis-devis/',
                                    {'devis': devis.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(set(r.data), self.cles | {'created'})
        self.assertEqual(r.data['vue'], 'etat')

    def test_commercial_responsable_voit_tous_les_chantiers_de_la_societe(self):
        r = self._api(self.cr).get(self.BASE + 'chantiers/')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = self._lignes(r)
        self.assertEqual(sorted(row['id'] for row in lignes),
                         sorted([self.k1.id, self.k2.id, self.k3.id]))
        for row in lignes:
            self.assertEqual(set(row), self.cles)

    def test_directeur_et_technicien_gardent_la_forme_complete(self):
        self.k1.technicien_responsable = self.tech
        self.k1.save(update_fields=['technicien_responsable'])
        for user in (self.dir, self.tech):
            with self.subTest(user=user.username):
                r = self._api(user).get(f'{self.BASE}chantiers/{self.k1.id}/')
                self.assertEqual(r.status_code, 200, r.data)
                self.assertNotIn('vue', r.data)
                self.assertIn('interventions', r.data)
                self.assertIn('peut_modifier', r.data)


class AdminVentesGardeTousSesAccesTests(TestCase):
    """Décision fondateur 19/12/2026 : « Admin Ventes garde tous ses accès ».
    Distingué du Commercial par le périmètre de son rôle (``ventes``)."""

    BASE = '/api/django/installations/'

    def setUp(self):
        from apps.roles.permissions_registre import ROLE_ADMIN_VENTES, PERIMETRE_VENTES
        perms = dict(CANONICAL_SYSTEM_ROLES)
        self.company = Company.objects.create(nom='ADV', slug='adv-acht1427')

        def compte(nom_role, username, perimetre=None):
            role = Role.objects.create(company=self.company, nom=nom_role,
                                       permissions=list(perms[nom_role]),
                                       perimetre=perimetre)
            return User.objects.create_user(username=username, password='x',
                                            company=self.company, role=role)
        self.adv = compte(ROLE_ADMIN_VENTES, 'adv-acht1427', PERIMETRE_VENTES)
        self.com = compte('Commercial', 'com-adv-acht1427')
        from apps.crm.models import Client
        client = Client.objects.create(company=self.company, nom='Idrissi', prenom='Samira',
                                       email='adv@example.invalid')
        self.k = Installation.objects.create(company=self.company, reference='CH-ADV',
                                             client=client, site_ville='Rabat')

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_admin_ventes_n_est_pas_lecteur_de_l_etat(self):
        from apps.installations.permissions import lit_seulement_l_etat
        self.assertFalse(lit_seulement_l_etat(self.adv))
        self.assertTrue(lit_seulement_l_etat(self.com))

    def test_admin_ventes_lit_liste_complete_argent_et_fil(self):
        api = self._api(self.adv)
        r = api.get(self.BASE + 'chantiers/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotEqual(r.data.get('vue') if isinstance(r.data, dict) else None, 'etat')
        lignes = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertNotIn('vue', lignes[0])
        for suffixe in ('argent/', 'fil/', 'historique/'):
            with self.subTest(route=suffixe):
                r = api.get(f'{self.BASE}chantiers/{self.k.id}/{suffixe}')
                self.assertEqual(r.status_code, 200, (suffixe, getattr(r, 'data', None)))
        self.assertEqual(api.get(self.BASE + 'chantiers/a-facturer/').status_code, 200)

    def test_commercial_reste_etat_seulement(self):
        api = self._api(self.com)
        for suffixe in ('argent/', 'fil/'):
            with self.subTest(route=suffixe):
                r = api.get(f'{self.BASE}chantiers/{self.k.id}/{suffixe}')
                self.assertEqual(r.status_code, 403)

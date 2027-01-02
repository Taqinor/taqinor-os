"""XPLT22 — classeur léger embarqué avec données live (mini-spreadsheet BI)."""
from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.reporting.classeur import evaluate_formula, resolve_range
from apps.reporting.models import Classeur, ClasseurPartageInterne
from authentication.models import Company
from core import data_explorer
from core.models import SavedQuery

User = get_user_model()


def _stock_dataset_provider(company, user):
    return User.objects.filter(company=company)


class ClasseurBase(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='xplt22-co', defaults={'nom': 'XPLT22 Co'})[0]
        self.other_company = Company.objects.get_or_create(
            slug='xplt22-other', defaults={'nom': 'XPLT22 Other'})[0]
        self.owner = User.objects.create_user(
            username='xplt22_owner', password='x', company=self.company)
        self.viewer = User.objects.create_user(
            username='xplt22_viewer', password='x', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.owner)}')
        data_explorer.register_dataset(
            'xplt22_utilisateurs', 'Utilisateurs XPLT22',
            ['id', 'is_active'], _stock_dataset_provider)


class TestFormulaEvaluation(ClasseurBase):
    def test_somme_on_raw_cells(self):
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            cellules={
                'A1': {'valeur': 10}, 'A2': {'valeur': 20},
                'A3': {'valeur': 5},
            })
        valeur = evaluate_formula(classeur, '=SOMME(A1:A3)', user=self.owner)
        self.assertEqual(valeur, 35)

    def test_cell_reference_formula(self):
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            cellules={
                'A1': {'valeur': 4}, 'B1': {'valeur': 6},
                'C1': {'formule': '=A1+B1'},
            })
        valeur = evaluate_formula(classeur, '=A1+B1', user=self.owner)
        self.assertEqual(valeur, 10)
        # La cellule dérivée se résout aussi via rafraîchissement complet.
        resolved = {}
        from apps.reporting.classeur import _cell_value
        resolved['C1'] = _cell_value(classeur, 'C1', user=self.owner)
        self.assertEqual(resolved['C1'], 10)

    def test_illegal_formula_raises(self):
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, cellules={})
        with self.assertRaises(Exception):
            evaluate_formula(
                classeur, '=__import__("os")', user=self.owner)


class TestLiveLinkedRange(ClasseurBase):
    def test_insert_pivot_range_reads_live_data(self):
        sq = SavedQuery.objects.create(
            company=self.company, owner=self.owner, titre='Actifs',
            dataset='xplt22_utilisateurs',
            spec={'aggregates': [{'alias': 'n', 'fn': 'count', 'field': 'id'}]})
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            liens={'A1:A1': {'saved_query_id': sq.id}})
        vals = resolve_range(classeur, 'A1:A1', user=self.owner)
        self.assertEqual(vals, [2])  # owner + viewer, même société

    def test_reopen_refreshes_live_data(self):
        """XPLT22 — rouvrir (rafraîchir) reflète l'état ACTUEL du dataset."""
        sq = SavedQuery.objects.create(
            company=self.company, owner=self.owner, titre='Actifs',
            dataset='xplt22_utilisateurs',
            spec={'aggregates': [{'alias': 'n', 'fn': 'count', 'field': 'id'}]})
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            liens={'A1:A1': {'saved_query_id': sq.id}})
        self.assertEqual(
            resolve_range(classeur, 'A1:A1', user=self.owner), [2])
        User.objects.create_user(
            username='xplt22_new', password='x', company=self.company)
        # Ré-ouverture -> re-exécution -> reflète le nouvel utilisateur.
        self.assertEqual(
            resolve_range(classeur, 'A1:A1', user=self.owner), [3])

    def test_user_without_dataset_access_sees_empty_range(self):
        """Un utilisateur SANS droit sur le dataset (SavedQuery personnelle
        d'autrui, non partagée) voit la plage VIDE — jamais une fuite."""
        sq = SavedQuery.objects.create(
            company=self.company, owner=self.owner, titre='Privée',
            dataset='xplt22_utilisateurs', partage=False,
            spec={'aggregates': [{'alias': 'n', 'fn': 'count', 'field': 'id'}]})
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            liens={'A1:A1': {'saved_query_id': sq.id}})
        vals = resolve_range(classeur, 'A1:A1', user=self.viewer)
        self.assertEqual(vals, [])

    def test_shared_query_visible_to_other_users(self):
        sq = SavedQuery.objects.create(
            company=self.company, owner=self.owner, titre='Partagée',
            dataset='xplt22_utilisateurs', partage=True,
            spec={'aggregates': [{'alias': 'n', 'fn': 'count', 'field': 'id'}]})
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner,
            liens={'A1:A1': {'saved_query_id': sq.id}})
        vals = resolve_range(classeur, 'A1:A1', user=self.viewer)
        self.assertEqual(vals, [2])


class TestClasseurApi(ClasseurBase):
    def test_insert_write_formula_reopen_refreshes(self):
        sq = SavedQuery.objects.create(
            company=self.company, owner=self.owner, titre='Actifs',
            dataset='xplt22_utilisateurs',
            spec={'aggregates': [{'alias': 'n', 'fn': 'count', 'field': 'id'}]})
        resp = self.api.post('/api/django/reporting/classeurs/', {
            'titre': 'Mon classeur',
            'cellules': {'A1': {'valeur': 100}},
            'liens': {'B1:B1': {'saved_query_id': sq.id}},
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        classeur_id = resp.data['id']

        resp2 = self.api.post(
            f'/api/django/reporting/classeurs/{classeur_id}/evaluer/',
            {'formule': '=SOMME(A1:A1)'}, format='json')
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(resp2.data['valeur'], 100)

        resp3 = self.api.get(
            f'/api/django/reporting/classeurs/{classeur_id}/rafraichir/')
        self.assertEqual(resp3.status_code, 200)

    def test_compte_portail_refuse_sur_toutes_les_routes(self):
        """APFS100 (C-APFS-001) — un compte portail client reçoit 403 sur
        la liste, la création et l'évaluation ; aucun classeur créé."""
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='Interne')
        portail = User.objects.create_user(
            username='apfs100_portail', password='x', company=self.company,
            portee=User.PORTEE_PORTAIL_CLIENT, portail_client_id=1)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(portail)}')
        avant = Classeur.objects.count()
        base = '/api/django/reporting/classeurs/'
        reponses = [
            api.get(base),
            api.post(base, {'titre': 'Fuite'}, format='json'),
            api.post(f'{base}{classeur.pk}/evaluer/',
                     {'formule': '=1+1'}, format='json'),
        ]
        for resp in reponses:
            self.assertEqual(resp.status_code, 403)
            self.assertEqual(str(resp.data['detail']),
                             'Accès réservé aux comptes internes.')
        self.assertEqual(Classeur.objects.count(), avant)
        # L'interne garde l'accès.
        self.assertEqual(self.api.get(base).status_code, 200)

    def test_rafraichir_cellules_non_objets_sans_500(self):
        """ENF11 fuzz — ``cellules`` est un objet libre : une cellule scalaire
        ou liste ne doit pas faire lever TypeError/AttributeError (500)."""
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='G',
            cellules={'A1': 5, 'A2': [1], 'A3': 'x', 'A4': {'valeur': 2}})
        resp = self.api.get(
            f'/api/django/reporting/classeurs/{classeur.pk}/rafraichir/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['cellules'],
                         {'A1': 5, 'A2': 0, 'A3': 'x', 'A4': 2})

    def test_formule_non_evaluable_409_et_non_texte_400(self):
        """ERR-ENF11-FUZZ-REPORTING — une chaîne que la grammaire refuse est
        conforme au schéma (409) ; un non-texte est une faute de forme (400)."""
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='F')
        url = f'/api/django/reporting/classeurs/{classeur.pk}/evaluer/'
        resp = self.api.post(url, {'formule': '=7-7k1'}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('detail', resp.data)
        resp = self.api.post(url, {'formule': 5}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)
        resp = self.api.post(url, {'formule': '=1+1'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['valeur'], 2)

    def test_cellules_liens_objets_non_nuls_et_schema_publie(self):
        """ERR-ENF11-FUZZ-REPORTING — ``cellules``/``liens`` nuls ou listes =
        400 ; le schéma les publie en objets (plus ``{}`` qui admettait null)."""
        from drf_spectacular.drainage import get_override

        from apps.reporting.classeur import ClasseurSerializer
        url = '/api/django/reporting/classeurs/'
        for corps in ({'titre': 'T', 'cellules': None},
                      {'titre': 'T', 'liens': []},
                      {'titre': 'T', 'cellules': 'x'}):
            with self.subTest(corps=corps):
                self.assertEqual(
                    self.api.post(url, corps, format='json').status_code, 400)
        ok = self.api.post(url, {'titre': 'T', 'cellules': {}}, format='json')
        self.assertEqual(ok.status_code, 201)
        champs = ClasseurSerializer().fields
        for nom in ('cellules', 'liens'):
            self.assertEqual(get_override(champs[nom], 'field')['type'],
                             'object')

    def test_partage_booleen_strict(self):
        """CI #993 (api-fuzz-pr) — ``partage: 0`` ou ``"true"`` = 400 (le
        schéma publie un booléen) sur POST comme sur PATCH ; ``true`` passe."""
        url = '/api/django/reporting/classeurs/'
        for valeur in (0, 1, 'true'):
            with self.subTest(valeur=valeur):
                self.assertEqual(self.api.post(
                    url, {'titre': 'T', 'partage': valeur},
                    format='json').status_code, 400)
        ok = self.api.post(url, {'titre': 'T', 'partage': True}, format='json')
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertIs(ok.data['partage'], True)
        patch = self.api.patch(url + str(ok.data['id']) + '/',
                               {'partage': 0}, format='json')
        self.assertEqual(patch.status_code, 400)

    def test_other_company_classeurs_not_visible(self):
        Classeur.objects.create(
            company=self.other_company, titre='Autre société', cellules={})
        resp = self.api.get('/api/django/reporting/classeurs/')
        self.assertEqual(resp.status_code, 200)
        titres = [c['titre'] for c in resp.data.get('results', resp.data)]
        self.assertNotIn('Autre société', titres)

    def test_personal_classeur_hidden_from_non_shared_user(self):
        Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='Privé',
            cellules={})
        viewer_api = APIClient()
        viewer_api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.viewer)}')
        resp = viewer_api.get('/api/django/reporting/classeurs/')
        titres = [c['titre'] for c in resp.data.get('results', resp.data)]
        self.assertNotIn('Privé', titres)

    def test_internal_share_grants_visibility(self):
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='Partagé fin',
            cellules={})
        ClasseurPartageInterne.objects.create(
            company=self.company, classeur=classeur, utilisateur=self.viewer)
        viewer_api = APIClient()
        viewer_api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.viewer)}')
        resp = viewer_api.get('/api/django/reporting/classeurs/')
        titres = [c['titre'] for c in resp.data.get('results', resp.data)]
        self.assertIn('Partagé fin', titres)

    URL = '/api/django/reporting/classeurs/'

    def _api_de(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def test_seul_le_proprietaire_ou_l_edition_modifie(self):
        """L5 A1 — voir un classeur ne donne pas le droit de le changer :
        partagé société ou partagé en lecture = 403 et rien d'écrit ; partagé
        en édition = modifier, pas supprimer ; classeur société = palier
        administrateur. La lecture et l'aperçu restent ouverts."""
        Niveau = ClasseurPartageInterne.Niveau

        def classeur(titre, **kw):
            kw.setdefault('proprietaire', self.owner)
            return Classeur.objects.create(
                company=self.company, titre=titre, cellules={'A1': {'valeur': 1}}, **kw)

        def partager(c, niveau, **cible):
            ClasseurPartageInterne.objects.create(
                company=self.company, classeur=c, niveau=niveau, **cible)
        tiers = User.objects.create_user(
            username='xplt22_tiers', password='x', company=self.company)
        admin = User.objects.create_user(
            username='xplt22_admin', password='x', role_legacy='admin', company=self.company)
        societe = classeur('Partagé société', partage=True)
        lecture, edition = classeur('Lecture'), classeur('Édition')
        sans_maitre = classeur('Société', proprietaire=None)
        partager(lecture, Niveau.LECTURE, utilisateur=self.viewer)
        partager(edition, Niveau.EDITION, utilisateur=self.viewer)
        # Visible de tous, en édition pour ``viewer`` seul.
        nominatif = classeur('Nominatif', partage=True)
        partager(nominatif, Niveau.EDITION, utilisateur=self.viewer)

        def codes(user, c):
            api, url = self._api_de(user), f'/api/django/reporting/classeurs/{c.pk}/'
            return [api.get(url).status_code,
                    api.post(f'{url}evaluer/', {'formule': '=1+1'}, format='json').status_code,
                    api.patch(url, {'titre': 'Changé'}, format='json').status_code,
                    api.delete(url).status_code]
        for user, c in ((self.viewer, societe), (self.viewer, lecture),
                        (self.viewer, sans_maitre), (tiers, nominatif), (admin, societe)):
            with self.subTest(user=user.username, classeur=c.titre):
                titre = c.titre
                self.assertEqual(codes(user, c), [200, 200, 403, 403])
                c.refresh_from_db()
                self.assertEqual(c.titre, titre)
        self.assertEqual(codes(self.viewer, edition), [200, 200, 200, 403])
        self.assertEqual(codes(self.owner, societe), [200, 200, 200, 204])
        self.assertEqual(codes(admin, sans_maitre), [200, 200, 200, 204])

    def test_modifiable_et_supprimable_disent_ce_que_le_serveur_accepte(self):
        """L5 A1 — l'écran masque ses actions d'après ces deux booléens : ils
        doivent valoir exactement ce que PATCH et DELETE répondent."""
        Niveau = ClasseurPartageInterne.Niveau
        admin = User.objects.create_user(
            username='xplt22_admin2', password='x', role_legacy='admin', company=self.company)

        def classeur(titre, proprietaire, niveau=None, **cible):
            c = Classeur.objects.create(
                company=self.company, titre=titre, proprietaire=proprietaire, partage=True)
            if niveau:
                ClasseurPartageInterne.objects.create(
                    company=self.company, classeur=c, niveau=niveau, **cible)
            return c
        classeur('À soi', self.viewer)
        classeur('Partagé société', self.owner)
        classeur('Lecture', self.owner, Niveau.LECTURE, utilisateur=self.viewer)
        classeur('Édition', self.owner, Niveau.EDITION, utilisateur=self.viewer)
        classeur('Édition par rôle', self.owner, Niveau.EDITION, role='admin')
        classeur('Société', None)
        attendus = {
            self.viewer: {'À soi': (True, True), 'Partagé société': (False, False),
                          'Lecture': (False, False), 'Édition': (True, False),
                          'Édition par rôle': (False, False), 'Société': (False, False)},
            admin: {'À soi': (False, False), 'Partagé société': (False, False),
                    'Lecture': (False, False), 'Édition': (False, False),
                    'Édition par rôle': (True, False), 'Société': (True, True)},
        }
        for user, attendu in attendus.items():
            api = self._api_de(user)
            resp = api.get(self.URL)
            lignes = resp.data.get('results', resp.data) if hasattr(resp.data, 'get') else resp.data
            self.assertEqual(
                {li['titre']: (li['modifiable'], li['supprimable']) for li in lignes}, attendu)
            for ligne in lignes:
                with self.subTest(user=user.username, classeur=ligne['titre']):
                    url = f"{self.URL}{ligne['id']}/"
                    detail = api.get(url).data
                    self.assertEqual(
                        (detail['modifiable'], detail['supprimable']), attendu[ligne['titre']])
                    with transaction.atomic():
                        modifie = api.patch(url, {'liens': {}}, format='json').status_code
                        supprime = api.delete(url).status_code
                        transaction.set_rollback(True)
                    self.assertEqual((modifie == 200, supprime == 204), attendu[ligne['titre']])

    def test_la_liste_ne_fait_pas_une_requete_par_classeur(self):
        def creer(n):
            for i in range(n):
                c = Classeur.objects.create(
                    company=self.company, titre=f'C{i}', proprietaire=self.owner)
                ClasseurPartageInterne.objects.create(
                    company=self.company, classeur=c, utilisateur=self.viewer,
                    niveau=ClasseurPartageInterne.Niveau.EDITION)
        api = self._api_de(self.viewer)

        def requetes():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(api.get(self.URL).status_code, 200)
            return len(ctx)
        creer(1)
        requetes()  # caches de session
        une = requetes()
        creer(6)
        self.assertEqual(requetes(), une)


class TestPartageNominatif(ClasseurBase):
    def test_compte_sans_role_herite_ne_voit_pas_le_partage_d_un_autre(self):
        """Un partage nominatif porte ``role=''`` : un compte dont le rôle
        hérité est vide ne doit pas le prendre pour un partage à son rôle."""
        vise, autre = [User.objects.create_user(
            username=f'partage-{n}', password='x', company=self.company,
            role_legacy='admin') for n in ('vise', 'autre')]
        classeur = Classeur.objects.create(
            company=self.company, proprietaire=self.owner, titre='Privé')
        ClasseurPartageInterne.objects.create(
            company=self.company, classeur=classeur, utilisateur=vise,
            niveau=ClasseurPartageInterne.Niveau.LECTURE)
        User.objects.filter(pk=autre.pk).update(role_legacy='')
        self.assertEqual(_ids_visibles(vise), [classeur.pk])
        self.assertEqual(_ids_visibles(User.objects.get(pk=autre.pk)), [])


def _ids_visibles(user):
    from types import SimpleNamespace

    from apps.reporting.classeur import ClasseurViewSet
    vue = ClasseurViewSet()
    vue.request = SimpleNamespace(user=user, query_params={})
    vue.action, vue.kwargs = 'list', {}
    return list(vue.get_queryset().values_list('pk', flat=True))


class TestClasseurTypesStricts(ClasseurBase):
    """CI #997 fuzz — ``titre`` est un texte : un nombre JSON n'est plus
    converti en silence (« accepted schema-violating request »)."""

    def test_titre_non_texte_refuse_400(self):
        for valeur in (0, 12.5, True, [], {}):
            with self.subTest(titre=valeur):
                resp = self.api.post('/api/django/reporting/classeurs/', {
                    'titre': valeur, 'cellules': {}, 'liens': {},
                }, format='json')
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertIn('titre', resp.data)
        self.assertFalse(Classeur.objects.exists())

    def test_titre_texte_accepte(self):
        resp = self.api.post('/api/django/reporting/classeurs/', {
            'titre': '0', 'cellules': {}, 'liens': {}, 'partage': False,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)

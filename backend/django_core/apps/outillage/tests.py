"""Tests du module Outillage (F1 / F2).

Couvre : isolation par société (A ne voit/touche pas B), société posée côté
serveur (jamais du corps), filtres statut/emplacement + recherche, séparation
stricte d'avec le stock vendable, et les kits — semés par défaut, items dont la
société suit le kit parent, écriture réservée à l'admin.
"""
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from django.contrib.auth import get_user_model

from authentication.models import Company
from apps.stock.models import EmplacementStock
from apps.installations.models import TypeIntervention
from apps.outillage.models import Outillage, KitOutillage, KitOutillageItem

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    # role_legacy pilote is_admin_role / is_responsable (écriture outillage/kits).
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def rows(resp):
    data = resp.data
    return data['results'] if isinstance(data, dict) and 'results' in data else data


class OutillageTests(TestCase):
    def setUp(self):
        self.co_a = make_company('out-a', 'Out A')
        self.co_b = make_company('out-b', 'Out B')
        self.admin_a = make_user(self.co_a, 'out-admin-a', 'admin')
        self.admin_b = make_user(self.co_b, 'out-admin-b', 'admin')
        self.depot_a = EmplacementStock.objects.create(
            company=self.co_a, nom='Dépôt', is_principal=True)
        self.camion_a = EmplacementStock.objects.create(
            company=self.co_a, nom='Camionnette')
        self.depot_b = EmplacementStock.objects.create(
            company=self.co_b, nom='Dépôt B', is_principal=True)

    # ── F1 : catalogue d'outillage ──
    def test_create_force_company_server_side(self):
        api = auth(self.admin_a)
        resp = api.post('/api/django/outillage/outils/', {
            'nom': 'Perceuse Bosch', 'categorie': 'Électroportatif',
            'asset_tag': 'AT-001', 'statut': 'disponible',
            'emplacement': self.depot_a.id,
            # Tentative d'injection d'une autre société — doit être ignorée.
            'company': self.co_b.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        tool = Outillage.objects.get(id=resp.data['id'])
        self.assertEqual(tool.company_id, self.co_a.id)

    def test_tenant_isolation_list(self):
        Outillage.objects.create(company=self.co_a, nom='Échelle A')
        Outillage.objects.create(company=self.co_b, nom='Échelle B')
        api = auth(self.admin_a)
        resp = api.get('/api/django/outillage/outils/')
        noms = [r['nom'] for r in rows(resp)]
        self.assertIn('Échelle A', noms)
        self.assertNotIn('Échelle B', noms)

    def test_cannot_retrieve_other_company_tool(self):
        b_tool = Outillage.objects.create(company=self.co_b, nom='Multimètre B')
        api = auth(self.admin_a)
        resp = api.get(f'/api/django/outillage/outils/{b_tool.id}/')
        self.assertEqual(resp.status_code, 404)

    def test_reject_foreign_emplacement(self):
        api = auth(self.admin_a)
        resp = api.post('/api/django/outillage/outils/', {
            'nom': 'Visseuse', 'emplacement': self.depot_b.id,
        }, format='json')
        self.assertEqual(resp.status_code, 404)

    def test_filter_by_statut_and_emplacement(self):
        Outillage.objects.create(
            company=self.co_a, nom='Dispo', statut='disponible',
            emplacement=self.depot_a)
        Outillage.objects.create(
            company=self.co_a, nom='HS', statut='en_reparation',
            emplacement=self.camion_a)
        api = auth(self.admin_a)
        r1 = api.get('/api/django/outillage/outils/?statut=en_reparation')
        self.assertEqual([x['nom'] for x in rows(r1)], ['HS'])
        r2 = api.get(f'/api/django/outillage/outils/?emplacement={self.depot_a.id}')
        self.assertEqual([x['nom'] for x in rows(r2)], ['Dispo'])

    def test_search_by_asset_tag(self):
        Outillage.objects.create(
            company=self.co_a, nom='Échelle', asset_tag='ECH-42')
        Outillage.objects.create(company=self.co_a, nom='Perceuse')
        api = auth(self.admin_a)
        resp = api.get('/api/django/outillage/outils/?search=ECH-42')
        self.assertEqual([x['nom'] for x in rows(resp)], ['Échelle'])

    def test_statut_display_and_emplacement_nom(self):
        Outillage.objects.create(
            company=self.co_a, nom='Niveau', statut='en_intervention',
            emplacement=self.depot_a)
        api = auth(self.admin_a)
        resp = api.get('/api/django/outillage/outils/')
        row = rows(resp)[0]
        self.assertEqual(row['statut_display'], 'En intervention')
        self.assertEqual(row['emplacement_nom'], 'Dépôt')

    # ── F2 : kits d'outillage ──
    def test_default_kits_seeded_on_list(self):
        api = auth(self.admin_a)
        resp = api.get('/api/django/outillage/kits/')
        noms = [r['nom'] for r in rows(resp)]
        self.assertEqual(
            noms,
            ['Kit pose structure', 'Kit raccordement électrique',
             'Kit mise en service'])
        # Idempotent : un 2e appel ne duplique pas.
        api.get('/api/django/outillage/kits/')
        self.assertEqual(
            KitOutillage.objects.filter(company=self.co_a).count(), 3)

    def test_kits_tenant_isolated(self):
        auth(self.admin_a).get('/api/django/outillage/kits/')
        resp = auth(self.admin_b).get('/api/django/outillage/kits/')
        # B ne voit pas les kits de A (et a les siens semés).
        self.assertEqual(len(rows(resp)), 3)
        self.assertFalse(
            KitOutillage.objects.filter(company=self.co_b)
            .exclude(company=self.co_b).exists())

    def test_kit_item_company_follows_kit(self):
        kit = KitOutillage.objects.create(company=self.co_a, nom='Kit X')
        tool = Outillage.objects.create(company=self.co_a, nom='Clé')
        api = auth(self.admin_a)
        resp = api.post('/api/django/outillage/kit-items/', {
            'kit': kit.id, 'outil': tool.id, 'ordre': 0,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        item = KitOutillageItem.objects.get(id=resp.data['id'])
        self.assertEqual(item.company_id, self.co_a.id)

    def test_kit_actif_strictement_booleen(self):
        # ENF11 — `actif` non booléen (0, "oui") refusé en 400 au lieu d'être
        # coercé ; un vrai booléen reste accepté en création et en PUT.
        api = auth(self.admin_a)
        for mauvais in (0, 1, 'oui'):
            resp = api.post('/api/django/outillage/kits/', {
                'nom': 'Kit strict', 'actif': mauvais}, format='json')
            self.assertEqual(resp.status_code, 400, (mauvais, resp.data))
            self.assertIn('actif', resp.data)
        resp = api.post('/api/django/outillage/kits/', {
            'nom': 'Kit strict', 'actif': False}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertFalse(resp.data['actif'])
        resp = api.put(f"/api/django/outillage/kits/{resp.data['id']}/", {
            'nom': 'Kit strict', 'actif': 'non'}, format='json')
        self.assertEqual(resp.status_code, 400, resp.data)

    def test_kit_item_rejects_foreign_outil(self):
        kit = KitOutillage.objects.create(company=self.co_a, nom='Kit Y')
        foreign = Outillage.objects.create(company=self.co_b, nom='Clé B')
        api = auth(self.admin_a)
        resp = api.post('/api/django/outillage/kit-items/', {
            'kit': kit.id, 'outil': foreign.id,
        }, format='json')
        self.assertEqual(resp.status_code, 404)

    def test_enf17_kit_item_fk_etrangere_comme_id_absent(self):
        """ENF17 — kit / outil d'une autre société : 404 nommant le champ (ERR-ENF11-FUZZ : id bien formé inconnu),
        réponse identique à celle d'un id absent (aucun oracle d'existence)."""
        kit = KitOutillage.objects.create(company=self.co_a, nom='Kit Z')
        tool = Outillage.objects.create(company=self.co_a, nom='Clé Z')
        etrangers = {
            'kit': KitOutillage.objects.create(company=self.co_b, nom='Kit B'),
            'outil': Outillage.objects.create(company=self.co_b, nom='Clé ZB'),
        }
        api = auth(self.admin_a)
        for champ, etranger in etrangers.items():
            with self.subTest(champ=champ):
                corps = {'kit': kit.id, 'outil': tool.id}
                resp = api.post('/api/django/outillage/kit-items/',
                                {**corps, champ: etranger.id}, format='json')
                self.assertEqual(resp.status_code, 404, resp.data)
                self.assertEqual(resp.data[champ][0].code, 'does_not_exist')
                absent = api.post('/api/django/outillage/kit-items/',
                                  {**corps, champ: 99999999}, format='json')
                self.assertEqual(
                    str(resp.data[champ][0]).replace(str(etranger.id), '<ID>'),
                    str(absent.data[champ][0]).replace('99999999', '<ID>'))
        self.assertFalse(KitOutillageItem.objects.filter(kit=kit).exists())

    def test_kit_type_intervention_label(self):
        TypeIntervention.objects.create(
            company=self.co_a, cle='pose', libelle='Pose')
        kit = KitOutillage.objects.create(
            company=self.co_a, nom='Kit pose', type_intervention='pose')
        api = auth(self.admin_a)
        resp = api.get('/api/django/outillage/kits/')
        match = next(r for r in rows(resp) if r['id'] == kit.id)
        self.assertEqual(match['type_intervention_label'], 'Pose')

    # ── CI #1000 fuzz — champs stricts (texte/entier/date), filtres de liste à
    # énumération publiée et débordement de calendrier ──

    def test_kit_type_intervention_non_texte_400(self):
        api = auth(self.admin_a)
        for corps in ({'nom': 'K', 'type_intervention': 0},
                      {'nom': 'K', 'ordre': '1'}, {'nom': 5}):
            resp = api.post('/api/django/outillage/kits/', corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))
        ok = api.post('/api/django/outillage/kits/',
                      {'nom': 'K', 'type_intervention': 'pose'}, format='json')
        self.assertEqual(ok.status_code, 201, ok.content)

    def test_outil_entier_et_date_stricts_400(self):
        api = auth(self.admin_a)
        for corps in ({'nom': 'O', 'intervalle_calibration_mois': '5'},
                      {'nom': 'O', 'date_achat': '20000101'},
                      {'nom': 'O', 'categorie': 0}):
            resp = api.post('/api/django/outillage/outils/', corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))

    def test_outil_calibration_hors_calendrier_409(self):
        api = auth(self.admin_a)
        resp = api.post('/api/django/outillage/outils/', {
            'nom': 'O', 'date_derniere_calibration': '9999-12-31',
            'intervalle_calibration_mois': 12}, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertFalse(Outillage.objects.filter(nom='O').exists())

    def test_filtres_liste_invalides_400(self):
        api = auth(self.admin_a)
        for url in ('/api/django/outillage/outils/?a_calibrer=AAA',
                    '/api/django/outillage/outils/?a_calibrer=',
                    '/api/django/outillage/outils/?emplacement=abc',
                    '/api/django/outillage/kit-items/?kit=abc'):
            resp = api.get(url)
            self.assertEqual(resp.status_code, 400, (url, resp.content))
        self.assertEqual(
            api.get('/api/django/outillage/outils/?a_calibrer=true').status_code,
            200)


class GestesDesChantiersTests(SimpleTestCase):
    """Ce que le module Chantiers lit et écrit du parc, sans ouvrir ses modèles."""

    def _outil(self, statut, **champs):
        outil = Outillage(pk=4, nom='Megger', statut=statut, **champs)
        outil.save = mock.Mock()
        return outil

    def test_seul_un_outil_disponible_peut_sortir(self):
        from apps.outillage.selectors import est_sorti, raison_sortie_impossible
        statuts = Outillage.Statut
        dits = {s: raison_sortie_impossible(self._outil(s)) for s in statuts}
        self.assertEqual(dits, {
            statuts.DISPONIBLE: None, statuts.PERDU: 'Outil perdu.',
            statuts.EN_REPARATION: 'Outil en réparation.',
            statuts.EN_INTERVENTION: 'Outil déjà sorti.'})
        self.assertEqual([s for s in statuts if est_sorti(self._outil(s))],
                         [statuts.EN_INTERVENTION])

    def test_sortir_remettre_garder(self):
        from apps.outillage.services import garder_sorti, remettre_outil, sortir_outil
        depot = EmplacementStock(pk=9, nom='Dépôt')
        outil = self._outil('disponible', emplacement=depot)
        sortir_outil(outil)
        self.assertEqual((outil.statut, outil.emplacement), ('en_intervention', None))
        outil.save.assert_called_once_with(update_fields=['statut', 'emplacement'])
        remettre_outil(outil, depot)
        self.assertEqual((outil.statut, outil.emplacement), ('disponible', depot))
        perdu = self._outil('en_intervention', emplacement=depot)
        garder_sorti(perdu)
        self.assertEqual((perdu.statut, perdu.emplacement), ('en_intervention', depot))
        perdu.save.assert_called_once_with(update_fields=['statut'])

    def test_cocher_un_outil_passe_par_ces_gestes(self):
        from apps.installations.field_services import OutilIndisponible, cocher_outil_ligne
        perdu = SimpleNamespace(outil=self._outil('perdu'), coche=False)
        with self.assertRaisesMessage(OutilIndisponible, 'Outil perdu.'):
            cocher_outil_ligne(perdu, True)
        perdu.outil.save.assert_not_called()
        retours = mock.Mock()
        retours.get_or_create.return_value = (SimpleNamespace(), True)
        ligne = SimpleNamespace(
            outil=self._outil('disponible'), coche=False, save=mock.Mock(),
            preparation=SimpleNamespace(intervention=SimpleNamespace(
                company=None, tool_returns=retours)))
        with mock.patch('apps.outillage.services.sortir_outil') as sortie:
            cocher_outil_ligne(ligne, True)
        sortie.assert_called_once_with(ligne.outil)


class LectureReserveeAuModuleTests(TestCase):
    """TR-11 — un rôle sans aucun droit des chantiers ne lit pas l'outillage.

    Mesuré avant la correction : les trois listes répondaient 200, non vides,
    à un rôle qui ne porte que deux droits des documents."""

    LISTES = ('outils', 'kits', 'kit-items')

    def _lecture(self, *droits):
        from apps.roles.models import Role
        co = Company.objects.create(slug='tr11', nom='TR11')
        outil = Outillage.objects.create(company=co, nom='Perceuse')
        kit = KitOutillage.objects.create(company=co, nom='Kit')
        KitOutillageItem.objects.create(company=co, kit=kit, outil=outil)
        role = Role.objects.create(
            company=co, nom='Deux droits', permissions=list(droits))
        api = auth(User.objects.create_user(
            username='tr11', password='x', company=co, role=role))
        return [api.get(f'/api/django/outillage/{liste}/')
                for liste in self.LISTES]

    def test_un_role_hors_chantiers_est_refuse(self):
        self.assertEqual(
            [r.status_code
             for r in self._lecture('ged_voir', 'ged_televerser')], [403] * 3)

    def test_un_role_des_chantiers_lit_toujours(self):
        for resp in self._lecture('installation_voir'):
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(len(rows(resp)), 1)

"""VTA1 — l'app « visites » existe, est déclarée et est CÂBLÉE.

Ce module ne teste pas du métier : il teste le CÂBLAGE, c'est-à-dire les points
que le scaffolder ``startapp_erp`` imprime et qu'on oublie un par un (patron
repris de ``apps/veille_ao/tests/test_smoke.py``) :

  1. le manifeste de module est bien collecté (clé unique, libellé FR,
     catégorie, dépendances) ;
  2. le 2ᵉ segment d'URL est IDENTIQUE à la clé de manifeste — sans quoi le
     gatage 404 des modules désactivés viserait le mauvais module (ou
     exigerait une entrée ``core/permissions.PREFIX_TO_MODULE``) ;
  3. ``/api/django/visites/`` répond réellement ;
  4. un module désactivé par ``ModuleToggle`` rend bien 404, pour CETTE
     société seulement.

Plus la garde de conception du groupe VTA : ``apps.visites`` n'est NI
``apps.crm`` (d'où elle sort) NI ``apps.installations`` (le post-vente).
"""
from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.http import HttpResponse
from django.test import RequestFactory, TestCase
from django.urls import resolve
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core import permissions
from core.models import ModuleToggle

User = get_user_model()

SEGMENT_URL = 'visites'
CLE_MODULE = 'visites'


class ManifesteModuleTests(TestCase):
    """1. Le manifeste est déclaré et collecté génériquement."""

    def test_app_chargee(self):
        config = django_apps.get_app_config('visites')
        self.assertEqual(config.name, 'apps.visites')

    def test_manifeste_declare(self):
        manifeste = django_apps.get_app_config('visites').module_manifest
        self.assertEqual(manifeste['key'], CLE_MODULE)
        self.assertEqual(manifeste['label'], 'Visites terrain')
        self.assertEqual(manifeste['categorie'], 'Commercial')
        # La visite documente un LEAD : dépendance de graphe, jamais un import
        # Python (la FK reste une référence string 'crm.Lead').
        self.assertEqual(manifeste['depends'], ['crm'])

    def test_manifeste_dans_le_registre(self):
        from core.modules import collect_manifests

        manifestes = collect_manifests()
        self.assertIn(CLE_MODULE, manifestes)
        self.assertEqual(manifestes[CLE_MODULE]['app_label'], 'visites')

    def test_graphe_de_modules_reste_valide(self):
        """``depends: ['crm']`` doit pointer vers un module qui EXISTE (et le
        graphe complet rester sans cycle)."""
        from core.modules import collect_manifests, valider_graphe

        manifestes = collect_manifests()
        self.assertIn('crm', manifestes)
        valider_graphe(manifestes)

    def test_visites_n_est_ni_crm_ni_installations(self):
        """Garde de conception VTA : trois apps DISTINCTES.

        ``apps.crm`` est l'app d'où la visite SORT ; ``apps.installations`` est
        le post-vente (possédé par le contrat PLAN_SERVICE) — la visite
        technique est de la pré-vente, rattachée au ``Lead``.
        """
        nom = django_apps.get_app_config('visites').name
        self.assertNotEqual(nom, django_apps.get_app_config('crm').name)
        self.assertNotEqual(
            nom, django_apps.get_app_config('installations').name)

    def test_manifeste_plateforme_collecte(self):
        """ARC28 — le manifeste plateforme est vu par le collecteur générique."""
        from core.platform import collect_platform_manifests

        manifestes = collect_platform_manifests()
        self.assertIn(CLE_MODULE, manifestes)


class CablageUrlTests(TestCase):
    """2. + 3. Le segment colle à la clé, et la route répond."""

    def test_segment_url_identique_a_la_cle_de_manifeste(self):
        manifeste = django_apps.get_app_config('visites').module_manifest
        self.assertEqual(SEGMENT_URL, manifeste['key'])

    def test_prefixe_url_mappe_sur_le_module(self):
        """Sans cette égalité, un module désactivé ne serait PAS bloqué."""
        self.assertEqual(
            permissions._module_key_for_path(
                f'/api/django/{SEGMENT_URL}/visites/'),
            CLE_MODULE)

    def test_racine_du_module_est_routee(self):
        match = resolve(f'/api/django/{SEGMENT_URL}/')
        self.assertIsNotNone(match)

    def test_racine_repond_a_un_utilisateur_authentifie(self):
        company = Company.objects.create(nom='ACME VTA')
        user = User.objects.create_user(
            username='vta_smoke', password='x', role_legacy='normal',
            company=company)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        reponse = api.get(f'/api/django/{SEGMENT_URL}/')
        self.assertLess(reponse.status_code, 400, reponse.status_code)

    def test_racine_refusee_a_un_anonyme(self):
        anonyme = APIClient()
        self.assertIn(
            anonyme.get(f'/api/django/{SEGMENT_URL}/').status_code,
            (401, 403))


class ModuleDesactiveTests(TestCase):
    """4. ``ModuleToggle`` OFF → 404, pour cette société seulement."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ACME VTA toggle')
        cls.autre = Company.objects.create(nom='Autre société VTA')
        cls.user = User.objects.create_user(
            username='vta_toggle', password='x', role_legacy='normal',
            company=cls.company)
        cls.autre_user = User.objects.create_user(
            username='vta_toggle_autre', password='x', role_legacy='normal',
            company=cls.autre)

    def _middleware(self):
        sentinelle = HttpResponse('ok')
        middleware = permissions.DisabledModuleMiddleware(
            lambda requete: sentinelle)
        return middleware, sentinelle

    def _requete(self, user):
        requete = RequestFactory().get(f'/api/django/{SEGMENT_URL}/visites/')
        requete.user = user
        return requete

    def test_module_desactive_rend_404(self):
        ModuleToggle.objects.create(
            company=self.company, module=CLE_MODULE, actif=False)
        middleware, sentinelle = self._middleware()
        reponse = middleware(self._requete(self.user))
        self.assertEqual(reponse.status_code, 404)
        self.assertIsNot(reponse, sentinelle)

    def test_module_actif_par_defaut_passe(self):
        middleware, sentinelle = self._middleware()
        reponse = middleware(self._requete(self.user))
        self.assertIs(reponse, sentinelle)

    def test_desactivation_isolee_par_societe(self):
        ModuleToggle.objects.create(
            company=self.company, module=CLE_MODULE, actif=False)
        middleware, sentinelle = self._middleware()
        reponse = middleware(self._requete(self.autre_user))
        self.assertIs(reponse, sentinelle)


class SurfacesPlateformeAvis8Tests(TestCase):
    """AVIS8 — la visite est cherchable (bornée à la portée du compte) et sert
    trois tuiles au hub KPI fédéré."""

    URL = '/api/django/reporting/search/'

    @classmethod
    def setUpTestData(cls):
        from apps.crm.models import Lead
        from apps.roles.models import Role
        from apps.visites.models import VisiteTerrain

        cls.company = Company.objects.create(nom='AVIS8 Solaire', slug='avis8-a')
        cls.autre = Company.objects.create(nom='AVIS8 Autre', slug='avis8-b')
        terrain = ['visites_voir', 'visites_creer', 'visites_modifier']

        def compte(company, nom, droits):
            role = Role.objects.create(company=company, nom=f'role-{nom}',
                                       permissions=list(droits))
            return User.objects.create_user(
                username=nom, password='x', company=company,
                role_legacy='normal', role=role)

        cls.moi = compte(cls.company, 'avis8-moi', terrain)
        cls.collegue = compte(cls.company, 'avis8-collegue', terrain)
        cls.etranger = compte(cls.autre, 'avis8-etranger', terrain)
        lead = Lead.objects.create(company=cls.company, nom='Zerhouni',
                                   prenom='Amal', ville='Bouskoura')
        lead_autre = Lead.objects.create(company=cls.autre, nom='Zerhouni',
                                         ville='Rabat')
        cls.mienne = VisiteTerrain.objects.create(
            company=cls.company, lead=lead, commercial=cls.moi)
        cls.sienne = VisiteTerrain.objects.create(
            company=cls.company, lead=lead, commercial=cls.collegue)
        cls.etrangere = VisiteTerrain.objects.create(
            company=cls.autre, lead=lead_autre, commercial=cls.etranger)

    def _visites_trouvees(self, user, q='Zerhouni'):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        reponse = api.get(self.URL, {'q': q})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return [r['id'] for g in reponse.data['groups'] if g['type'] == 'visite'
                for r in g['results']]

    def test_manifeste_declare_recherche_et_kpi(self):
        from apps.visites.platform import PLATFORM

        self.assertEqual(PLATFORM['searchable_models'], ['visites.visiteterrain'])
        self.assertEqual(PLATFORM['kpi_providers'],
                         ['apps.visites.selectors.kpi_visites'])

    def test_recherche_bornee_a_mes_visites(self):
        """Sans ``visites_valider`` : SES visites seulement, jamais celles du
        collègue ni celles d'une autre société."""
        self.assertEqual(self._visites_trouvees(self.moi), [self.mienne.id])
        self.assertEqual(self._visites_trouvees(self.etranger),
                         [self.etrangere.id])

    def test_recherche_par_commercial_et_date(self):
        """VIS-PLAT1 — le nom du commercial terrain et la date prévue saisie
        en clair retrouvent la visite, toujours bornée à la portée."""
        from datetime import date

        from apps.visites.models import VisiteTerrain

        VisiteTerrain.objects.filter(pk=self.mienne.pk).update(
            date_prevue=date(2026, 12, 5))
        VisiteTerrain.objects.filter(pk=self.sienne.pk).update(
            date_prevue=date(2026, 12, 5))
        self.assertEqual(self._visites_trouvees(self.moi, 'avis8-moi'),
                         [self.mienne.id])
        # Le nom du collègue ne lui ouvre pas les visites du collègue.
        self.assertEqual(self._visites_trouvees(self.moi, 'avis8-collegue'), [])
        for saisie in ('05/12/2026', '5.12.2026', '2026-12-05'):
            self.assertEqual(self._visites_trouvees(self.moi, saisie),
                             [self.mienne.id], saisie)
        self.assertEqual(self._visites_trouvees(self.moi, '06/12/2026'), [])
        self.assertEqual(self._visites_trouvees(self.etranger, '05/12/2026'), [])

    def test_adresse_reservee_a_client_pii_voir(self):
        """VIS-PLAT1 — l'adresse du lead est une donnée personnelle : sans
        ``client_pii_voir`` elle ne sert pas de critère."""
        from apps.crm.models import Lead

        Lead.objects.filter(pk=self.mienne.lead_id).update(
            adresse='12 rue des Orangers')
        self.assertEqual(self._visites_trouvees(self.moi, 'Orangers'), [])
        self.moi.role.permissions = [*self.moi.role.permissions,
                                     'client_pii_voir']
        self.moi.role.save(update_fields=['permissions'])
        self.assertEqual(self._visites_trouvees(self.moi, 'Orangers'),
                         [self.mienne.id])

    def test_surfaces_refusees_restent_vides(self):
        """Pas de chatter propre (le journal d'une visite est celui du LEAD)
        ni de champs personnalisés (aucun ``custom_data`` sur le modèle)."""
        from apps.visites.platform import PLATFORM

        self.assertEqual(PLATFORM['record_targets'], [])
        self.assertEqual(PLATFORM['customfield_models'], [])

    def test_tuiles_kpi(self):
        from datetime import timedelta

        from django.utils import timezone

        from apps.visites.models import VisiteTerrain
        from apps.visites.selectors import kpi_visites

        VisiteTerrain.objects.filter(pk=self.mienne.pk).update(
            date_prevue=timezone.localdate() + timedelta(days=2))
        VisiteTerrain.objects.filter(pk=self.sienne.pk).update(
            statut=VisiteTerrain.Statut.VALIDEE, validee_le=timezone.now())
        tuiles = {t['id']: t for t in kpi_visites(self.company)}
        self.assertEqual(set(tuiles), {
            'visites_a_venir', 'visites_attente_feu_vert', 'visites_validees_30j'})
        self.assertEqual(tuiles['visites_a_venir']['valeur'], 1)
        self.assertEqual(tuiles['visites_attente_feu_vert']['valeur'], 0)
        self.assertEqual(tuiles['visites_validees_30j']['valeur'], 1)
        for tuile in tuiles.values():
            self.assertEqual(set(tuile), {'id', 'label', 'valeur', 'unite'})

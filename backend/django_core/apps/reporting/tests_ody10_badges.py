"""ODY10 — badges vivants du Menu d'accueil, dérivés du KPI fédéré ARC40.

Le contrat : au plus UN badge par app, DÉRIVÉ des tuiles que
``reports/kpi-federes/`` collecte déjà (aucune requête supplémentaire, aucune
ré-agrégation à la main, aucun nouveau modèle ni migration), ``?vue=badges``
pour une charge utile légère, et un cloisonnement société ABSOLU : la société A
ne voit jamais les compteurs de B.
"""
import datetime
from collections import Counter
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.dates import aujourd_hui_local
from core import workflow as core_workflow
from core.models import ModuleToggle, WorkflowDefinition, WorkflowStepDefinition, WorkflowStepInstance

from apps.automation.models import ApprovalDelegation, ApprovalRequest, ApprovalRequestType, AutomationApproval
from apps.crm.models import Lead, RelanceEtape
from apps.ged.models import Cabinet, Document, Folder
from apps.installations.models_demande_achat import (
    DemandeAchat, DemandeAchatLigne)
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.taches.models.taches import Tache
from apps.visites.models import VisiteTerrain
from apps.reporting.reports import (
    _badges_depuis_tuiles, _cle_app_depuis_provider, _valeur_de_badge,
)
from apps.reporting.tests_approbations import ApprobationsBase

User = get_user_model()

URL = '/api/django/reporting/reports/kpi-federes/'


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class BadgeDerivationTests(TestCase):
    """Fonctions pures de dérivation — aucune base, aucun réseau."""

    def test_cle_app_depuis_provider(self):
        self.assertEqual(
            _cle_app_depuis_provider('apps.stock.selectors.kpi_x'), 'stock')
        self.assertEqual(
            _cle_app_depuis_provider('apps.installations.selectors.kpi_y'),
            'installations')
        # Les KPI calepinage vivent côté reporting : tuile « calepinage ».
        self.assertEqual(
            _cle_app_depuis_provider(
                'apps.reporting.calepinage_kpis.kpi_calepinage'),
            'calepinage')
        # Formes hors convention : pas de badge, jamais une clé inventée.
        self.assertIsNone(_cle_app_depuis_provider('crm_sales_report'))
        self.assertIsNone(_cle_app_depuis_provider('core.platform.x'))
        self.assertIsNone(_cle_app_depuis_provider(''))

    def test_valeur_de_badge_ne_garde_que_les_compteurs_positifs(self):
        self.assertEqual(_valeur_de_badge(3), 3)
        self.assertEqual(_valeur_de_badge(2.5), 2.5)
        # Un « 0 » n'est pas une information sur une grille d'accueil.
        self.assertIsNone(_valeur_de_badge(0))
        self.assertIsNone(_valeur_de_badge(-1))
        # Une valeur textuelle n'est pas un compteur.
        self.assertIsNone(_valeur_de_badge('Idée A'))
        self.assertIsNone(_valeur_de_badge(None))
        # bool est un int en Python : True ne doit PAS devenir un badge « 1 ».
        self.assertIsNone(_valeur_de_badge(True))

    def test_un_seul_badge_par_app_le_premier_compteur_positif(self):
        tuiles = [
            {'id': 'stock_a', 'label': 'A', 'valeur': 0,
             'provider': 'apps.stock.selectors.k'},
            {'id': 'stock_b', 'label': 'B', 'valeur': 4, 'unite': 'produits',
             'provider': 'apps.stock.selectors.k'},
            {'id': 'stock_c', 'label': 'C', 'valeur': 9,
             'provider': 'apps.stock.selectors.k'},
            {'id': 'sav_a', 'label': 'D', 'valeur': 2,
             'provider': 'apps.sav.selectors.k'},
        ]
        badges = _badges_depuis_tuiles(tuiles)
        self.assertEqual([b['app'] for b in badges], ['stock', 'sav'])
        # La tuile à 0 est sautée, la SUIVANTE positive devient le badge.
        self.assertEqual(badges[0]['valeur'], 4)
        self.assertEqual(badges[0]['tuile'], 'stock_b')
        self.assertEqual(badges[0]['unite'], 'produits')

    def test_app_sans_compteur_positif_na_pas_de_badge(self):
        tuiles = [
            {'id': 'x', 'label': 'X', 'valeur': 0,
             'provider': 'apps.qhse.selectors.k'},
            {'id': 'y', 'label': 'Y', 'valeur': 'texte',
             'provider': 'apps.qhse.selectors.k'},
        ]
        self.assertEqual(_badges_depuis_tuiles(tuiles), [])


class BadgeEndpointTests(TestCase):
    def setUp(self):
        self.company = Company.objects.get_or_create(
            slug='ody10-a', defaults={'nom': 'ODY10 A'})[0]
        self.other = Company.objects.create(slug='ody10-b', nom='ODY10 B')
        self.user = User.objects.create_user(
            username='ody10_user', password='x', role_legacy='responsable',
            company=self.company)
        self.autre_user = User.objects.create_user(
            username='ody10_autre', password='x', role_legacy='responsable',
            company=self.other)
        self.api = auth(self.user)

    def _seed_leads(self, company, actifs):
        for i in range(actifs):
            Lead.objects.create(
                company=company, nom=f'ODY10-{company.slug}-{i}')

    def _seed_calepinage(self, company):
        from django.apps import apps as django_apps
        django_apps.get_model('calepinage', 'Calepinage').objects.create(
            company=company, lead_id=1, titre='ODY10 calepinage')

    def _badges(self, resp):
        return {b['app']: b for b in resp.data['badges']}

    def test_la_reponse_complete_porte_tuiles_ET_badges(self):
        self._seed_leads(self.company, 2)
        resp = self.api.get(URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        # Forme historique préservée (aucune régression ARC40).
        self.assertIn('tuiles', resp.data)
        self.assertEqual(resp.data['count'], len(resp.data['tuiles']))
        badges = self._badges(resp)
        self.assertIn('crm', badges)
        self.assertEqual(badges['crm']['valeur'], 2)

    def test_vue_badges_renvoie_les_badges_SEULS(self):
        self._seed_leads(self.company, 3)
        resp = self.api.get(URL, {'vue': 'badges'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertNotIn('tuiles', resp.data)
        self.assertEqual(resp.data['count'], len(resp.data['badges']))
        self.assertEqual(self._badges(resp)['crm']['valeur'], 3)

    def test_cloisonnement_societe_les_compteurs_de_A_sont_invisibles_de_B(self):
        """Multi-tenant strict : le badge de A ne fuit jamais chez B."""
        self._seed_leads(self.company, 5)
        # B n'a AUCUN lead : elle ne doit voir aucun badge crm.
        resp_b = auth(self.autre_user).get(URL, {'vue': 'badges'})
        self.assertNotIn('crm', self._badges(resp_b))
        # Et A voit bien les siens, à leur valeur exacte.
        resp_a = self.api.get(URL, {'vue': 'badges'})
        self.assertEqual(self._badges(resp_a)['crm']['valeur'], 5)
        # Une donnée de B n'augmente pas le badge de A.
        self._seed_leads(self.other, 4)
        resp_a2 = self.api.get(URL, {'vue': 'badges'})
        self.assertEqual(self._badges(resp_a2)['crm']['valeur'], 5)

    def test_module_desactive_na_pas_de_badge(self):
        self._seed_leads(self.company, 2)
        self._seed_calepinage(self.company)
        ModuleToggle.objects.create(
            company=self.company, module='crm', actif=False)
        badges = self._badges(self.api.get(URL, {'vue': 'badges'}))
        self.assertNotIn('crm', badges)
        # calepinage, resté actif, garde son badge sous SA clé (déclaré côté
        # reporting, cf. apps/reporting/calepinage_kpis.py).
        self.assertIn('calepinage', badges)
        self.assertNotIn('reporting', badges)

    def test_un_provider_en_erreur_ne_fait_pas_tomber_les_autres(self):
        self._seed_leads(self.company, 2)
        with mock.patch(
                'apps.reporting.calepinage_kpis.kpi_calepinage',
                side_effect=RuntimeError('panne')):
            with self.assertLogs('apps.reporting.reports', 'ERROR') as logs:
                resp = self.api.get(URL, {'vue': 'badges'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(self._badges(resp)['crm']['valeur'], 2)
        self.assertIn('kpi_calepinage', logs.output[0])

    def test_superuser_sans_societe_recoit_une_liste_vide(self):
        su = User.objects.create_superuser(
            username='ody10_su', password='x', email='ody10su@example.com')
        resp = auth(su).get(URL, {'vue': 'badges'})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['badges'], [])


# ── L5 accueil — la bande « À traiter » : ``GET reporting/a-traiter/`` ──────
# Chaque famille : ``n`` égale la longueur de la liste que ``lien`` ouvre pour
# ce compte, relue par la route de l'écran. La file d'approbations est simulée
# ici, et lue pour de vrai par ``TestBandeApprobations``.

URL_A_TRAITER = '/api/django/reporting/a-traiter/'
RESUME_APPROBATIONS = 'apps.reporting.approbations.resume_a_decider'
DROITS = ['crm_voir', 'visites_voir', 'taches_voir']


class ATraiterBase(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='l5b-co', nom='L5B')
        self.autre = Company.objects.create(slug='l5b-autre', nom='Autre')
        self.moi = self._compte('l5b_moi', DROITS + [SCOPE_SELF])
        self.collegue = self._compte('l5b_collegue', DROITS + [SCOPE_SELF])
        self.directeur = self._compte('l5b_directeur', DROITS)
        self.sans_droit = self._compte('l5b_sans', [])
        self.jour = aujourd_hui_local()
        self.a_decider = 0
        patch = mock.patch(RESUME_APPROBATIONS,
                           lambda user: (self.a_decider, 0, None))
        patch.start()
        self.addCleanup(patch.stop)
        self.n_lead = 0

    # ── Fabriques ─────────────────────────────────────────────────────────
    def _compte(self, nom, droits):
        role = Role.objects.create(
            company=self.company, nom=nom, permissions=droits)
        return User.objects.create_user(
            username=nom, password='x', company=self.company, role=role)

    def _lead(self, owner, **champs):
        self.n_lead += 1
        champs.setdefault('nom', f'Prospect{self.n_lead}')
        return Lead.objects.create(
            company=owner.company, owner=owner, **champs)

    def _etape(self, owner, il_y_a, **champs):
        echeance = timezone.now() - datetime.timedelta(days=il_y_a)
        champs.setdefault('statut', RelanceEtape.Statut.A_FAIRE)
        lead = champs.pop('lead', None) or self._lead(owner)
        return RelanceEtape.objects.create(
            company=owner.company, lead=lead, cadence='contact', ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle='Appel', due_at=echeance,
            due_date=self.jour - datetime.timedelta(days=il_y_a), **champs)

    def _visite(self, commercial, il_y_a=0, **champs):
        return VisiteTerrain.objects.create(
            company=commercial.company, lead=self._lead(commercial),
            commercial=commercial,
            date_prevue=self.jour - datetime.timedelta(days=il_y_a), **champs)

    def _tache(self, compte, **champs):
        champs.setdefault('titre', 'Rappeler le transporteur')
        champs.setdefault('jour_prevu', self.jour)
        champs.setdefault('triee_le', timezone.now())
        champs.setdefault('rang_projet', 1024 + Tache.objects.count())
        return Tache.objects.create(
            company=compte.company, proprietaire=compte, **champs)

    def _remplir(self):
        """De quoi servir les cinq familles à ``moi``."""
        self.a_decider = 2
        self._etape(self.moi, 5)
        self._lead(self.moi, relance_date=self.jour)
        self._visite(self.moi)
        self._tache(self.moi)

    # ── Lectures ──────────────────────────────────────────────────────────
    def _lire(self, user):
        reponse = auth(user).get(URL_A_TRAITER)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def _lignes(self, user):
        return {ligne['cle']: ligne for ligne in self._lire(user)['lignes']}


class TestEgaliteAvecLaListe(ATraiterBase):
    def _liste_suivi_en_retard(self, user):
        """``/crm/relances?statut=en_retard`` : fenêtre de 62 jours de
        l'écran, lignes « à faire » marquées en retard."""
        debut = self.jour - datetime.timedelta(days=62)
        reponse = auth(user).get(
            '/api/django/crm/relance-etapes/suivi/',
            {'date_debut': debut.isoformat(),
             'date_fin': self.jour.isoformat()})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return [e for e in reponse.json()['results']
                if e['statut'] == 'a_faire' and e['overdue']]

    def _liste_leads_du_jour(self, user):
        """``/crm/leads?relance=aujourdhui`` : la liste des leads filtrée
        comme l'écran (perdus et opposés masqués)."""
        reponse = auth(user).get(
            '/api/django/crm/leads/', {'page_size': 500})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return [
            lead for lead in reponse.json()['results']
            if lead['relance_date'] == self.jour.isoformat()
            and not lead['perdu'] and not lead['ne_plus_contacter']]

    def test_relances_en_retard(self):
        self._etape(self.moi, 12, lead=self._lead(
            self.moi, nom='Alaoui', prenom='Salma'))
        self._etape(self.moi, 5)
        self._etape(self.moi, 0)
        self._etape(self.moi, 5, statut=RelanceEtape.Statut.FAIT)
        self._etape(self.moi, 90)  # hors de la fenêtre de l'écran
        self._etape(self.collegue, 7)
        for user, attendu in ((self.moi, 2), (self.directeur, 3)):
            ligne = self._lignes(user)['relances_retard']
            self.assertEqual(ligne['n'], attendu)
            self.assertEqual(
                ligne['n'], len(self._liste_suivi_en_retard(user)))
            self.assertEqual(ligne['en_retard'], ligne['n'])
            self.assertEqual(ligne['lien'], '/crm/relances?statut=en_retard')
        quand = self.jour - datetime.timedelta(days=12)
        self.assertEqual(
            self._lignes(self.moi)['relances_retard']['precision'],
            f'La plus ancienne : Salma Alaoui, prévue le {quand:%d/%m}.')

    def test_relances_du_jour(self):
        self._lead(self.moi, nom='Tazi', relance_date=self.jour)
        self._lead(self.moi, relance_date=self.jour, perdu=True)
        self._lead(self.moi, relance_date=self.jour, ne_plus_contacter=True)
        self._lead(self.moi, relance_date=self.jour, is_archived=True)
        self._lead(self.moi,
                   relance_date=self.jour - datetime.timedelta(days=3))
        self._lead(self.collegue, nom='Bennis', relance_date=self.jour)
        for user, attendu in ((self.moi, 1), (self.directeur, 2)):
            ligne = self._lignes(user)['relances_jour']
            self.assertEqual(ligne['n'], attendu)
            self.assertEqual(ligne['n'], len(self._liste_leads_du_jour(user)))
            self.assertEqual(ligne['en_retard'], 0)
            self.assertEqual(ligne['lien'], '/crm/leads?relance=aujourdhui')
        self.assertEqual(
            self._lignes(self.moi)['relances_jour']['precision'],
            'Dont Tazi.')

    def test_visites(self):
        self._visite(self.moi, heure_debut=datetime.time(15, 0))
        ancienne = self._visite(self.moi, il_y_a=4)
        for statut in ('terminee', 'annulee'):
            self._visite(self.moi, statut=statut)
        self._visite(self.moi, il_y_a=-1)
        self._visite(self.collegue)
        ligne = self._lignes(self.moi)['visites']
        liste = auth(self.moi).get('/api/django/visites/ma-journee/')
        self.assertEqual(liste.status_code, 200, liste.content)
        ouvertes = [
            v for v in liste.json()['visites']
            if v['statut'] not in ('terminee', 'validee', 'annulee')]
        self.assertEqual(ligne['n'], 2)
        self.assertEqual(ligne['n'], len(ouvertes))
        self.assertEqual(ligne['en_retard'], 1)
        self.assertEqual(ligne['lien'], '/visites')
        quand = self.jour - datetime.timedelta(days=4)
        self.assertEqual(
            ligne['precision'],
            f'La plus ancienne : {ancienne.lead.nom}, prévue le '
            f'{quand:%d/%m}.')
        # Sans ``?tous``, l'écran du directeur ne montre que SES visites.
        self.assertNotIn('visites', self._lignes(self.directeur))

    def test_visite_a_venir_dans_la_journee(self):
        visite = self._visite(self.moi, heure_debut=datetime.time(15, 0))
        ligne = self._lignes(self.moi)['visites']
        self.assertEqual(ligne['en_retard'], 0)
        self.assertEqual(ligne['precision'],
                         f'La prochaine : 15:00, {visite.lead.nom}.')

    def test_taches(self):
        self._tache(self.moi, titre='Commander les câbles')
        self._tache(self.moi, statut='fait', fait_le=timezone.now())
        self._tache(self.moi, jour_prevu=self.jour
                    + datetime.timedelta(days=3))
        self._tache(self.collegue)
        ligne = self._lignes(self.moi)['taches']
        pastille = auth(self.moi).get('/api/django/taches/badge/')
        self.assertEqual(pastille.status_code, 200, pastille.content)
        self.assertEqual(ligne['n'], 1)
        self.assertEqual(ligne['n'], pastille.json()['n'])
        self.assertEqual(ligne['en_retard'], 0)
        self.assertEqual(ligne['lien'], '/taches/aujourdhui')
        self.assertEqual(ligne['precision'],
                         'La prochaine : Commander les câbles.')
        self.assertNotIn('taches', self._lignes(self.directeur))

    def test_approbations(self):
        self.a_decider = 3
        self.assertEqual(self._lire(self.moi)['lignes'], [{
            'cle': 'approbations', 'n': 3, 'en_retard': 0,
            'precision': None, 'lien': '/approbations'}])

    def test_rien_n_attend(self):
        self.assertEqual(self._lire(self.moi),
                         {'lignes': [], 'non_charge': []})


class TestDroits(ATraiterBase):
    def test_sans_droit_aucune_famille(self):
        user = self.sans_droit
        self._etape(user, 5)
        self._lead(user, relance_date=self.jour)
        self._visite(user)
        self._tache(user)
        self.assertEqual(self._lire(user), {'lignes': [], 'non_charge': []})

    def test_module_eteint_famille_absente(self):
        self._remplir()
        for module in ('crm', 'visites', 'taches'):
            ModuleToggle.objects.create(
                company=self.company, module=module, actif=False)
        self.assertEqual(list(self._lignes(self.moi)), ['approbations'])

    def test_societe_jamais_lue_dans_la_requete(self):
        etranger = User.objects.create_user(
            username='l5b_etranger', password='x', company=self.autre,
            role_legacy='admin')
        self._etape(etranger, 5)
        reponse = auth(self.directeur).get(
            URL_A_TRAITER, {'company': self.autre.pk})
        self.assertEqual(reponse.json()['lignes'], [])

    def test_anonyme_refuse(self):
        self.assertIn(APIClient().get(URL_A_TRAITER).status_code, (401, 403))


class TestPanneDUneSource(ATraiterBase):
    #: Le sélecteur que chaque famille appelle, mis en erreur à son tour.
    SOURCES = {
        'approbations': RESUME_APPROBATIONS,
        'relances_retard': 'apps.crm.selectors.relance_etapes_periode',
        'relances_jour': 'apps.crm.selectors.relances_du_jour',
        'visites': 'apps.visites.selectors.ma_journee_du_commercial',
        'taches': 'apps.taches.selectors.journee.lire_journee',
    }

    def _casser(self, cle):
        def en_panne(*args, **kwargs):
            # Une vraie erreur SQL : la transaction des autres doit survivre.
            with connection.cursor() as curseur:
                curseur.execute('SELECT * FROM table_absente_l5b')

        return mock.patch(self.SOURCES[cle], en_panne)

    def test_chaque_source_en_panne_laisse_les_autres(self):
        self._remplir()
        toutes = list(self._lignes(self.moi))
        self.assertEqual(toutes, list(self.SOURCES))
        for cle in self.SOURCES:
            with self.subTest(cle), self._casser(cle), \
                    self.assertLogs('apps.reporting.a_traiter', 'WARNING'):
                corps = self._lire(self.moi)
                self.assertEqual(corps['non_charge'], [cle])
                self.assertEqual([x['cle'] for x in corps['lignes']],
                                 [c for c in toutes if c != cle])


class TestRequetesBornees(ATraiterBase):
    def _compter(self, user):
        self._lire(user)  # caches de droits et de réglages posés
        with CaptureQueriesContext(connection) as requetes:
            corps = self._lire(user)
        return len(requetes), {x['cle']: x['n'] for x in corps['lignes']}

    def test_nombre_de_requetes_constant(self):
        self._remplir()
        # Un retard dès le départ : les deux lectures de visites sont servies.
        self._visite(self.moi, il_y_a=2)
        self._etape(self.collegue, 5)
        avant, petit = self._compter(self.moi)
        equipe_avant, _ = self._compter(self.directeur)
        for _ in range(5):
            self._etape(self.moi, 5)
            self._etape(self.collegue, 5)
            self._lead(self.moi, relance_date=self.jour)
            self._visite(self.moi)
            self._visite(self.moi, il_y_a=2, gabarit='ci')
            self._tache(self.moi)
        apres, grand = self._compter(self.moi)
        equipe_apres, _ = self._compter(self.directeur)
        self.assertEqual(petit, {
            'approbations': 2, 'relances_retard': 1, 'relances_jour': 1,
            'visites': 2, 'taches': 1})
        self.assertEqual(grand, {
            'approbations': 2, 'relances_retard': 6, 'relances_jour': 6,
            'visites': 12, 'taches': 6})
        self.assertEqual(apres, avant)
        self.assertEqual(equipe_apres, equipe_avant)


class RolesBase(ApprobationsBase):
    """Un compte par rôle, et une demande de chaque source."""

    def setUp(self):
        super().setUp()
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        self.tiers = User.objects.create_user(
            username='l5_tiers', password='x', company=self.company)
        self.comptes = {
            nom: User.objects.create_user(
                username=f'l5_{i}', password='x', company=self.company,
                role=Role.objects.create(
                    company=self.company, nom=nom, est_systeme=True,
                    permissions=list(codes)))
            for i, (nom, codes) in enumerate(CANONICAL_SYSTEM_ROLES)}
        for palier in ('normal', 'responsable', 'admin'):
            self.comptes[f'sans rôle fin, {palier}'] = User.objects.create_user(
                username=f'l5_legacy_{palier}', password='x',
                company=self.company, role_legacy=palier)
        self.comptes['superutilisateur'] = User.objects.create_superuser(
            username='l5_super', password='x', company=self.company)
        cab = Cabinet.objects.create(company=self.company, nom='L5')
        self.dossier = Folder.objects.create(
            company=self.company, cabinet=cab, nom='L5')
        self.circuit = WorkflowDefinition.objects.create(
            company=self.company, code='l5', nom='L5')
        WorkflowStepDefinition.objects.create(
            definition=self.circuit, ordre=1, nom='Accord')

    def _api(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def _demandes(self, demandeur, approbateur):
        """Une demande de ``demandeur`` par source ; un second document a un
        approbateur désigné, une seconde demande libre est réservée aux
        administrateurs."""
        from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
        for palier in ApprovalRequestType.ApproverTier.values:
            ApprovalRequest.objects.create(
                company=self.company, demandeur=demandeur,
                request_type=ApprovalRequestType.objects.get_or_create(
                    company=self.company, nom=f'L5 {palier}',
                    defaults={'palier_approbateur': palier})[0])
        AutomationApproval.objects.create(
            company=self.company, requested_by=demandeur,
            status=AutomationApproval.Status.PENDING)
        for nom, designe in (('libre', None), ('désigné', approbateur)):
            DemandeApprobation.objects.create(
                company=self.company, demandeur=demandeur,
                approbateur=designe, statut=APPROBATION_EN_ATTENTE,
                document=Document.objects.create(
                    company=self.company, folder=self.dossier, nom=nom))
        DemandeAchat.objects.create(
            company=self.company, objet='L5', created_by=demandeur,
            reference=f'L5-{DemandeAchat.objects.count()}',
            statut=DemandeAchat.Statut.SOUMISE)
        core_workflow.demarrer_workflow(
            self.circuit, demandeur or self.company, self.company,
            user=demandeur)

    def _decider_seule(self, compte, source, pk, decision='approuver',
                       entete=True, **corps):
        """``decider/`` ; l'en-tête part avec un ``motif_passe_outre``."""
        entetes = ({'X-Taqinor-Passe-Outre': 'directeur'}
                   if entete and 'motif_passe_outre' in corps else {})
        return self._api(compte).post(self._url() + 'decider/', {
            'source': source, 'id': pk, 'decision': decision,
            'motif': 'Essai', **corps}, format='json', headers=entetes)

    def _deleguer(self, delegant, suppleant, debut=-1, fin=1, societe=None):
        maintenant = timezone.now()
        return ApprovalDelegation.objects.create(
            company=societe or self.company, delegant=delegant,
            suppleant=suppleant,
            date_debut=maintenant + datetime.timedelta(days=debut),
            date_fin=maintenant + datetime.timedelta(days=fin))

    def _confiees(self, compte):
        """Ce que la file confie à ``compte`` au nom d'un absent."""
        return [it for it in self._api(compte).get(self._url()).data['items']
                if it['au_nom_de']]


class TestDroitEgalDecision(RolesBase):
    """L5 (H4, A2) — ce que la file dit décidable est exactement ce que
    ``decider/`` accepte, rôle par rôle et source par source."""

    def _decidees_pour_de_vrai(self, compte, decision='approuver'):
        """Les demandes que ``decider/`` accepte de ``compte``, chacune
        rejouée puis annulée."""
        from apps.reporting import approbations
        acceptees = set()
        for source in approbations.SOURCES:
            for it in approbations._lignes_en_attente(source, self.company):
                with transaction.atomic():
                    resp = self._decider_seule(
                        compte, source, it['id'], decision)
                    if resp.status_code == 409:
                        # H7 — sa propre demande : l'accord écrit du Directeur.
                        self.assertEqual(it['demandeur'], compte.username)
                        resp = self._decider_seule(
                            compte, source, it['id'], decision,
                            motif_passe_outre='Urgence')
                    transaction.set_rollback(True)
                if resp.status_code == 200:
                    acceptees.add((source, it['id']))
        return acceptees

    def test_chaque_role_chaque_source(self):
        from apps.stock.models import AchatsParametres
        self._demandes(self.tiers, self.comptes['Commercial'])
        self._demandes(None, None)
        for strict in (False, True):
            AchatsParametres.objects.update_or_create(
                company=self.company, defaults={'sod_stricte': strict})
            for nom, compte in self.comptes.items():
                with self.subTest(role=nom, separation_stricte=strict), \
                        transaction.atomic():
                    self._demandes(compte, self.tiers)
                    self._file_egale_decision(compte)
                    transaction.set_rollback(True)

    def _file_egale_decision(self, compte):
        resp = self._api(compte).get(self._url())
        self.assertEqual(resp.status_code, 200, resp.data)
        lignes = resp.data['items']
        dites = {(it['source'], it['id']) for it in lignes
                 if it['peut_decider']}
        self.assertEqual(dites, self._decidees_pour_de_vrai(compte))
        for it in lignes:
            self.assertEqual(
                it['motif_blocage'] is None, it['peut_decider'], it)
            self.assertEqual(
                it['ma_demande'], it['demandeur'] == compte.username, it)
        if not resp.data['voit_tout']:
            self.assertEqual(len(dites), len(lignes))
        compteur = self._api(compte).get(
            '/api/django/notifications/attention-summary/')
        self.assertEqual(compteur.data, {'approbations': len(dites)})

    def test_refuser_suit_la_meme_regle(self):
        self._demandes(self.comptes['Responsable'], self.tiers)
        self._demandes(self.tiers, None)
        for nom in ('Directeur', 'Responsable', 'Commercial'):
            with self.subTest(role=nom):
                compte = self.comptes[nom]
                resp = self._api(compte).get(self._url())
                self.assertEqual(
                    {(it['source'], it['id']) for it in resp.data['items']
                     if it['peut_decider']},
                    self._decidees_pour_de_vrai(compte, 'refuser'))

    def test_directeur_voit_tout_et_lui_seul(self):
        self._demandes(self.tiers, self.comptes['Commercial'])
        from apps.reporting import approbations
        attendu = {
            (source, it['id'])
            for source in approbations.SOURCES
            for it in approbations._lignes_en_attente(source, self.company)}
        voient_tout = set()
        for nom, compte in self.comptes.items():
            resp = self._api(compte).get(self._url())
            self.assertEqual(resp.data['vue'], 'a_decider')
            if resp.data['voit_tout']:
                voient_tout.add(nom)
                self.assertEqual({(it['source'], it['id'])
                                  for it in resp.data['items']}, attendu)
        self.assertEqual(voient_tout, {
            'Directeur', 'sans rôle fin, admin', 'superutilisateur'})

    def test_lire_la_file_n_ecrit_rien_au_journal(self):
        from apps.audit.models import AuditLog
        self._demandes(self.comptes['Responsable'], None)
        self._demandes(self.comptes['Administrateur'], None)
        avant = AuditLog.objects.count()
        for nom in ('Responsable', 'Administrateur', 'Commercial'):
            self._api(self.comptes[nom]).get(self._url())
        self.assertEqual(AuditLog.objects.count(), avant)

    def test_compteur_en_nombre_constant_de_requetes(self):
        from apps.reporting.approbations_droits import compter_a_decider

        def mesurer():
            compte = User.objects.get(pk=self.comptes['Responsable'].pk)
            with CaptureQueriesContext(connection) as requetes:
                nombre = compter_a_decider(compte)
            return nombre, len(requetes)
        self._demandes(self.tiers, None)
        nombre, requetes = mesurer()
        for _ in range(4):
            self._demandes(self.tiers, None)
        self.assertEqual(mesurer(), (nombre * 5, requetes))

    def test_vue_inconnue_refusee(self):
        resp = self.resp_api.get(self._url() + '?vue=autre')
        self.assertEqual(resp.status_code, 400)

    def test_suppleant_de_chaque_role(self):
        suppleant = self.comptes['Commercial']
        for demandeur in (self.tiers, suppleant, None):
            self._demandes(demandeur, self.tiers)
        for nom, delegant in self.comptes.items():
            if delegant == suppleant:
                continue
            with self.subTest(delegant=nom), transaction.atomic():
                self._demandes(delegant, self.tiers)
                self._deleguer(delegant, suppleant)
                self._file_egale_decision(suppleant)
                confiees = self._confiees(suppleant)
                # Deux demandes étrangères (tiers, système) par source.
                attendu = {'automation': 2, 'workflow': 2, 'demande_libre': (
                    4 if delegant.is_admin_role else 2)}
                if delegant.menu_tier not in ('admin', 'responsable'):
                    attendu = {}
                self.assertEqual(
                    Counter(it['source'] for it in confiees), attendu)
                for it in confiees:
                    self.assertEqual(it['au_nom_de'], {
                        'id': delegant.pk, 'nom': delegant.username})
                    self.assertFalse(it['ma_demande'])
                    self.assertNotEqual(it['demandeur'], delegant.username)
                transaction.set_rollback(True)

    def test_suppleant_seulement_pendant_la_periode_et_dans_la_societe(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._demandes(self.tiers, self.tiers)
        ailleurs = User.objects.create_user(
            username='l5_ailleurs', password='x', company=self.other_company,
            role_legacy='admin')
        for nom, delegation in {
                'terminée': {'debut': -9, 'fin': -1},
                'à venir': {'debut': 1, 'fin': 9},
                'ligne d’une autre société': {'societe': self.other_company},
                'délégant d’une autre société': {'delegant': ailleurs},
                }.items():
            with self.subTest(nom), transaction.atomic():
                self._deleguer(**{
                    'delegant': absent, 'suppleant': suppleant, **delegation})
                self.assertEqual(self._confiees(suppleant), [])
                self._file_egale_decision(suppleant)
                transaction.set_rollback(True)
        self._deleguer(absent, suppleant)
        self.assertTrue(self._confiees(suppleant))
        absent.is_active = False
        absent.save()
        self.assertEqual(self._confiees(suppleant), [])
        self._file_egale_decision(suppleant)

    def test_delegation_ne_se_transmet_pas(self):
        self._demandes(self.tiers, self.tiers)
        relais, dernier = self.comptes['Commercial'], self.comptes['Technicien']
        self._deleguer(self.comptes['Responsable'], relais)
        self._deleguer(relais, dernier)
        self.assertTrue(self._confiees(relais))
        self.assertEqual(self._confiees(dernier), [])

    def test_decision_notee_au_nom_de(self):
        from apps.audit.models import AuditLog
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Directeur']
        self._demandes(self.tiers, self.tiers)
        self._deleguer(absent, suppleant)
        for it in self._confiees(suppleant):
            resp = self._api(suppleant).post(self._url() + 'decider/', {
                'source': it['source'], 'id': it['id'],
                'decision': 'approuver'}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        for req in ApprovalRequest.objects.all():
            self.assertEqual((req.status, req.decided_by,
                              req.decided_on_behalf_of),
                             ('approved', suppleant, absent))
        etape = WorkflowStepInstance.objects.get()
        mention = f'{suppleant} au nom de {absent}'
        self.assertIn(mention, etape.commentaire)
        approval = AutomationApproval.objects.get()
        self.assertEqual(approval.decided_by, suppleant)
        ligne = AuditLog.objects.get(
            detail__contains=mention, object_id=str(approval.pk))
        self.assertEqual((ligne.user, ligne.company),
                         (suppleant, self.company))

    def test_une_seule_voix_par_personne(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._deleguer(absent, suppleant)
        self._demandes(self.tiers, self.tiers)
        ApprovalRequestType.objects.update(min_approbations=2)
        req = ApprovalRequest.objects.get(
            request_type__palier_approbateur='responsable')

        def decider(compte):
            return self._api(compte).post(self._url() + 'decider/', {
                'source': 'demande_libre', 'id': req.pk,
                'decision': 'approuver'}, format='json').status_code
        self.assertEqual(decider(suppleant), 200)
        self.assertNotEqual(decider(suppleant), 200)
        # La voix de l'absent a servi : ni lui ni un autre suppléant.
        self.assertEqual(decider(absent), 400)
        self._deleguer(absent, self.comptes['Technicien'])
        self.assertNotEqual(decider(self.comptes['Technicien']), 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'pending')
        self.assertEqual(decider(self.comptes['Directeur']), 200)

    def test_suppleant_en_lot(self):
        suppleant = self.comptes['Commercial']
        absent = self.comptes['Responsable']
        self._deleguer(absent, suppleant)
        for demandeur in (self.tiers, self.tiers, suppleant, absent):
            self._demandes(demandeur, self.tiers)
        confiees = {(it['source'], it['id'])
                    for it in self._confiees(suppleant)}
        from apps.reporting import approbations
        items = [{'source': source, 'id': it['id']}
                 for source in ('automation', 'demande_libre', 'workflow')
                 for it in approbations._lignes_en_attente(source, self.company)]
        resp = self._api(suppleant).post(
            self._url() + 'decider-en-masse/',
            {'items': items, 'decision': 'approuver'}, format='json')
        self.assertEqual(
            {(r['source'], r['id']) for r in resp.data['resultats']
             if r['ok']}, confiees)
        self.assertEqual(len(resp.data['resultats']), len(items))
        self.assertEqual(WorkflowStepInstance.objects.filter(
            commentaire__contains=f'au nom de {absent}').count(), 2)

    def test_lot_du_suppleant_garde_ses_bornes(self):
        """Comme pour un responsable : jamais deux natures dans un même geste,
        jamais une étape à formulaire décidée sans la lire."""
        from core.models import FormulaireDefinition
        suppleant = self.comptes['Commercial']
        self._deleguer(self.comptes['Responsable'], suppleant)
        for cible in (self.company, self.dossier):
            core_workflow.demarrer_workflow(
                self.circuit, cible, self.company, user=self.tiers)

        def lot():
            return self._api(suppleant).post(
                self._url() + 'decider-en-masse/', {
                    'items': [{'source': 'workflow', 'id': s.pk} for s in
                              WorkflowStepInstance.objects.order_by('pk')],
                    'decision': 'approuver'}, format='json').data['resultats']
        self.assertEqual([r['ok'] for r in lot()], [False, False])
        WorkflowStepInstance.objects.order_by('pk').last().delete()
        formulaire = FormulaireDefinition.objects.create(
            company=self.company, nom='L5', schema=[])
        WorkflowStepDefinition.objects.update(formulaire=formulaire)
        (refus,) = lot()
        self.assertFalse(refus['ok'])
        self.assertIn('seule', refus['detail'])

    SOURCES_PASSE_OUTRE = ('automation', 'demande_libre', 'workflow')

    def _siennes(self, compte, sources=SOURCES_PASSE_OUTRE):
        """Les demandes de ``compte`` en attente, lues dans sa file."""
        return [it for it in self._api(compte).get(self._url()).data['items']
                if it['ma_demande'] and it['source'] in sources]

    def _passe_outre_au_journal(self):
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def test_directeur_sur_sa_propre_demande(self):
        """H7 — 409 sans accord, puis l'en-tête ET un motif, et le journal."""
        directeur = self.comptes['Directeur']
        for decision in ('approuver', 'refuser'):
            self._demandes(directeur, self.tiers)
            siennes = self._siennes(directeur)
            self.assertEqual(len(siennes), 4)
            for it in siennes:
                with self.subTest(source=it['source'], decision=decision):
                    self.assertTrue(it['peut_decider'])
                    cible = (directeur, it['source'], it['id'], decision)
                    avant = self._passe_outre_au_journal().count()
                    resp = self._decider_seule(*cible)
                    self.assertEqual(resp.status_code, 409, resp.data)
                    self.assertEqual(resp.data['passe_outre'], 'directeur')
                    self.assertIn('votre', resp.data['detail'].lower())
                    # Un motif sans l'en-tête n'est pas un accord.
                    self.assertEqual(self._decider_seule(
                        *cible, entete=False,
                        motif_passe_outre='Urgence').status_code, 409)
                    # Ni l'en-tête sans motif.
                    for vide in ('', '   ', None, 3):
                        resp = self._decider_seule(
                            *cible, motif_passe_outre=vide)
                        self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertIn(it['id'], [
                        x['id'] for x in self._siennes(
                            directeur, (it['source'],))])
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant)
                    resp = self._decider_seule(
                        *cible, motif_passe_outre='Chantier à l’arrêt')
                    self.assertEqual(resp.status_code, 200, resp.data)
                    ligne = self._passe_outre_au_journal().latest('pk')
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant + 1)
                    self.assertIn('Chantier à l’arrêt', ligne.detail)
                    self.assertEqual(
                        (ligne.user, ligne.company, ligne.object_id),
                        (directeur, self.company, str(it['id'])))

    def test_directeur_par_les_routes_directes(self):
        """H7, H11 — Paramètres appelle les routes des automatisations : même
        garde que la boîte, même ligne au journal, motif gardé."""
        directeur = self.comptes['Directeur']
        api = self._api(directeur)
        routes = {'automation': 'approvals',
                  'demande_libre': 'approval-requests'}
        for geste in ('approve', 'reject'):
            self._demandes(directeur, self.tiers)
            for it in self._siennes(directeur, tuple(routes)):
                with self.subTest(source=it['source'], geste=geste):
                    url = (f"/api/django/automation/{routes[it['source']]}/"
                           f"{it['id']}/{geste}/")
                    entetes = {'X-Taqinor-Passe-Outre': 'directeur'}
                    avant = self._passe_outre_au_journal().count()
                    resp = api.post(url, {}, format='json')
                    self.assertEqual(resp.status_code, 409, resp.data)
                    self.assertEqual(resp.data['passe_outre'], 'directeur')
                    resp = api.post(url, {}, format='json', headers=entetes)
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant)
                    resp = api.post(
                        url, {'motif_passe_outre': 'Urgence'}, format='json',
                        headers=entetes)
                    self.assertEqual(resp.status_code, 200, resp.data)
                    self.assertEqual(
                        self._passe_outre_au_journal().count(), avant + 1)
                    modele = (AutomationApproval
                              if it['source'] == 'automation'
                              else ApprovalRequest)
                    self.assertEqual(modele.objects.get(
                        pk=it['id']).decision_note, 'Urgence')

    def test_le_motif_de_la_route_directe_est_garde(self):
        """H11 — et l'administrateur y décide comme avant, sans accord."""
        admin = self.comptes['Administrateur']
        for demandeur in (self.tiers, admin):
            attente = AutomationApproval.objects.create(
                company=self.company, requested_by=demandeur,
                status=AutomationApproval.Status.PENDING)
            resp = self._api(admin).post(
                f'/api/django/automation/approvals/{attente.pk}/reject/',
                {'motif': 'Trop cher'}, format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
            attente.refresh_from_db()
            self.assertEqual(attente.decision_note, 'Trop cher')

    def test_nombre_du_directeur_et_passe_outre_servis(self):
        """Le nombre de l'onglet est celui de la pastille, pas la longueur de
        la liste ; « Mes demandes » et la fiche disent aussi le passe-outre."""
        from apps.reporting.approbations_droits import compter_a_decider
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        api = self._api(directeur)
        data = api.get(self._url()).data
        self.assertEqual(data['a_decider'], compter_a_decider(directeur))
        self.assertLess(data['a_decider'], data['total'])
        (sienne,) = self._siennes(directeur, ('automation',))
        self.assertTrue(sienne['passe_outre'])
        suivies = api.get(self._url(), {'vue': 'mes_demandes'}).data
        self.assertIsNone(suivies['a_decider'])
        self.assertTrue(next(
            it for it in suivies['items'] if it['source'] == 'automation')[
                'passe_outre'])

    def test_noms_et_detail_d_une_demande(self):
        """Un nom, pas un identifiant ; deux demandes du même type se
        distinguent par ce que leur auteur a écrit."""
        self.tiers.first_name, self.tiers.last_name = 'Salma', 'Chraibi'
        self.tiers.save()
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais',
                champs_requis=['montant', 'motif'],
                palier_approbateur='responsable'),
            payload={'montant': '1 250,50', 'tiers': 'Hôtel Atlas',
                     'reference': 'F-12', 'motif': 'Salon de Rabat',
                     'hors_formulaire': 'x'})
        (it,) = [it for it in self._api(self.comptes['Responsable']).get(
            self._url()).data['items'] if it['source'] == 'demande_libre']
        self.assertEqual(it['demandeur'], 'Salma Chraibi')
        self.assertEqual(str(it['montant']), '1250.50')
        self.assertEqual(it['detail'], 'Hôtel Atlas · Référence : F-12 · Motif : Salon de Rabat')

    def test_formulaire_incomplet_se_dit_sans_cacher_l_etape(self):
        from core.models import FormulaireDefinition
        WorkflowStepDefinition.objects.update(
            formulaire=FormulaireDefinition.objects.create(
                company=self.company, nom='L5', schema=[
                    {'nom': 'km', 'type': 'nombre', 'requis': True}]))
        core_workflow.demarrer_workflow(
            self.circuit, self.company, self.company, user=self.tiers)
        responsable = self.comptes['Responsable']
        (it,) = self._api(responsable).get(self._url()).data['items']
        self.assertTrue(it['peut_decider'])
        self.assertIn('formulaire', it['detail'])
        self.assertEqual(self._decider_seule(
            responsable, 'workflow', it['id']).status_code, 400)
        self.assertEqual(self._decider_seule(
            responsable, 'workflow', it['id'], 'refuser').status_code, 200)

    def test_document_meme_droit_que_la_route_de_la_ged(self):
        """Rôle par rôle : un document sans approbateur désigné se décide dans
        la boîte exactement quand la route de la GED l'accepte."""
        from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
        demande = DemandeApprobation.objects.create(
            company=self.company, demandeur=self.tiers,
            statut=APPROBATION_EN_ATTENTE,
            document=Document.objects.create(
                company=self.company, folder=self.dossier, nom='Libre'))
        permis = set()
        for nom, compte in self.comptes.items():
            with self.subTest(role=nom), transaction.atomic():
                lignes = self._api(compte).get(self._url()).data['items']
                boite = self._decider_seule(compte, 'ged', demande.pk).status_code
                transaction.set_rollback(True)
            with transaction.atomic():
                ged = self._api(compte).post(
                    f'/api/django/ged/demandes-approbation/{demande.pk}/approuver/',
                    {}, format='json').status_code
                transaction.set_rollback(True)
            with self.subTest(role=nom):
                self.assertEqual(boite == 200, ged == 200, (boite, ged))
                self.assertEqual(
                    any(it['peut_decider'] for it in lignes), ged == 200)
            if ged == 200:
                permis.add(nom)
        self.assertIn('Directeur', permis)
        # Le rôle Technicien écrit dans les documents (``ged_gerer``).
        self.assertIn('Technicien', permis)
        for lecteur in ('Utilisateur', 'sans rôle fin, normal'):
            self.assertIn(lecteur, self.comptes)
            self.assertNotIn(lecteur, permis)

    def test_document_d_un_dossier_ferme(self):
        from unittest.mock import patch

        from apps.ged.models import Document as Doc
        self._demandes(self.tiers, None)
        with patch('apps.ged.selectors.documents_visible_to_user',
                   return_value=Doc.objects.none()):
            compte = self.comptes['sans rôle fin, responsable']
            lignes = self._api(compte).get(self._url()).data['items']
            self.assertNotIn('ged', {it['source'] for it in lignes})
            from apps.ged.models import DemandeApprobation
            self.assertEqual(self._decider_seule(
                compte, 'ged', DemandeApprobation.objects.first().pk
            ).status_code, 403)

    def test_ma_file_ne_montre_pas_les_demandes_libres_de_tous(self):
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais'))
        for nom in ('Technicien', 'sans rôle fin, normal'):
            resp = self._api(self.comptes[nom]).get(
                '/api/django/records/activities/ma-file/')
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertNotIn('Note de frais', str(resp.data))

    def test_montant_ambigu_reste_un_texte(self):
        from apps.reporting.approbations import _montant_demande
        for ecrit, lu in (
                ('1 250,50', '1250.50'), ('1250.5', '1250.5'), (1250, '1250'),
                ('1 250 DH', '1250'), ('1250 mad', '1250'),
                ('1\u202f250\u00a0Dhs', '1250'),
                ('1.250', None), ('1,250', None), ('1.250,50', None),
                ('12 50', None), ('-5', None), ('NaN', None), ('1e3', None),
                ('environ 300', None), ('', None), (None, None)):
            with self.subTest(ecrit=ecrit):
                montant = _montant_demande({'montant': ecrit})
                self.assertEqual(montant, None if lu is None else Decimal(lu))
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais'),
            payload={'montant': '1.250'})
        (it,) = self._api(self.comptes['Directeur']).get(
            self._url()).data['items']
        self.assertIsNone(it['montant'])
        self.assertIn('1.250', it['detail'])

    def test_piece_jointe_ouverte_par_qui_voit_la_demande(self):
        from unittest.mock import patch

        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        type_ = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais',
            palier_approbateur='responsable')
        demande, autre = (ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers, request_type=type_)
            for _ in range(2))
        piece = Attachment.objects.create(
            company=self.company, object_id=demande.pk, file_key='l5/x',
            content_type=ContentType.objects.get_for_model(ApprovalRequest),
            filename='recu.png', mime='image/png', size=3,
            uploaded_by=self.tiers)
        url = self._url() + 'demande_libre/{}/pieces/{}/'
        ailleurs = User.objects.create_user(
            username='l5_ailleurs', password='x', role_legacy='admin',
            company=Company.objects.create(nom='Ailleurs', slug='l5-ailleurs'))
        with patch('apps.records.storage.fetch_attachment',
                   return_value=(b'abc', None)):
            for compte in (self.comptes['sans rôle fin, responsable'],
                           self.comptes['Directeur'], self.tiers):
                fiche = self._api(compte).get(
                    self._url() + f'demande_libre/{demande.pk}/').data
                self.assertEqual(
                    [p['url'] for p in fiche['pieces']],
                    [url.format(demande.pk, piece.pk)])
                resp = self._api(compte).get(fiche['pieces'][0]['url'])
                self.assertEqual(resp.content, b'abc')
            for compte in (self.comptes['Technicien'], ailleurs):
                self.assertEqual(self._api(compte).get(
                    url.format(demande.pk, piece.pk)).status_code, 404)
            self.assertEqual(self._api(self.comptes['Directeur']).get(
                url.format(autre.pk, piece.pk)).status_code, 404)

    def test_fichier_et_champs_ensemble(self):
        """L5 (H6) — l'écran envoie les champs en texte JSON à côté du
        fichier ; un fichier refusé ne laisse aucune demande derrière lui."""
        from unittest.mock import patch

        from django.core.files.uploadedfile import SimpleUploadedFile
        req_type = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais', enabled=True,
            champs_requis=['montant'], piece_jointe_obligatoire=True)

        def envoyer(payload, rendu):
            with patch('apps.records.storage.store_attachment',
                       return_value=rendu):
                return self._api(self.tiers).post(
                    '/api/django/automation/approval-requests/', {
                        'request_type': req_type.pk, 'payload': payload,
                        'file': SimpleUploadedFile('r.pdf', b'%PDF-1.4')},
                    format='multipart')

        refuse = envoyer('{"montant": "250"}', (None, 'Fichier refusé.'))
        self.assertEqual(refuse.status_code, 400, refuse.data)
        self.assertEqual(ApprovalRequest.objects.count(), 0)
        for illisible in ('[1]', 'x'):
            self.assertEqual(envoyer(illisible, ({}, None)).status_code, 400)
        envoye = envoyer('{"montant": "250"}', ({
            'file_key': 'l5/r', 'filename': 'r.pdf', 'size': 8,
            'mime': 'application/pdf'}, None))
        self.assertEqual(envoye.status_code, 201, envoye.data)
        self.assertEqual(
            ApprovalRequest.objects.get().payload, {'montant': '250'})

    def test_passe_outre_du_seul_directeur(self):
        """L'en-tête n'ouvre rien aux autres ; l'Administrateur garde sa
        décision directe, sans la ligne du Directeur."""
        for nom, compte in self.comptes.items():
            with self.subTest(role=nom), transaction.atomic():
                self._demandes(compte, self.tiers)
                from apps.reporting import approbations
                attendu = {'Administrateur': {200}}.get(nom, {403})
                if nom in ('Directeur', 'sans rôle fin, admin',
                           'superutilisateur'):
                    attendu = {409}
                codes = {
                    self._decider_seule(
                        compte, source, it['id'], entete=attendu != {409},
                        motif_passe_outre='Moi').status_code
                    for source in self.SOURCES_PASSE_OUTRE
                    for it in approbations._lignes_en_attente(
                        source, self.company)}
                self.assertEqual(codes, attendu)
                self.assertFalse(self._passe_outre_au_journal().exists())
                transaction.set_rollback(True)

    def test_directeur_sur_son_propre_achat(self):
        """Un motif écrit et sa ligne au journal, comme les autres sources ;
        la demande d'achat d'un autre se décide sans rien de plus."""
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        (sienne,) = self._siennes(directeur, ('installations',))
        self.assertTrue(sienne['passe_outre'])
        seule = self._decider_seule(directeur, 'installations', sienne['id'])
        self.assertEqual(seule.status_code, 409, seule.data)
        lot = self._api(directeur).post(self._url() + 'decider-en-masse/', {
            'items': [{'source': 'installations', 'id': sienne['id']}],
            'decision': 'approuver'}, format='json')
        self.assertFalse(lot.data['resultats'][0]['ok'])
        self.assertFalse(self._passe_outre_au_journal().exists())
        self.assertEqual(self._decider_seule(
            directeur, 'installations', sienne['id'],
            motif_passe_outre='Urgence').status_code, 200)
        self.assertEqual(self._passe_outre_au_journal().count(), 1)

    def test_directeur_sur_la_demande_d_un_autre_sans_passe_outre(self):
        directeur = self.comptes['Directeur']
        self._demandes(self.tiers, self.tiers)
        for source in self.SOURCES_PASSE_OUTRE:
            for it in self._api(directeur).get(
                    self._url() + f'?source={source}').data['items']:
                if it['source'] == source:
                    self.assertEqual(self._decider_seule(
                        directeur, source, it['id'],
                        motif_passe_outre='Inutile').status_code, 200)
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_directeur_en_lot_sa_demande_a_part(self):
        directeur = self.comptes['Directeur']
        for decision in ('approuver', 'refuser'):
            with self.subTest(decision):
                self._demandes(directeur, self.tiers)
                self._demandes(self.tiers, self.tiers)
                siennes = {(it['source'], it['id'])
                           for it in self._siennes(directeur)}
                items = [
                    {'source': it['source'], 'id': it['id']}
                    for it in self._api(directeur).get(
                        self._url()).data['items']
                    if it['source'] in self.SOURCES_PASSE_OUTRE]
                resp = self._api(directeur).post(
                    self._url() + 'decider-en-masse/', {
                        'items': items, 'decision': decision,
                        'motif': 'Essai', 'motif_passe_outre': 'Urgence'},
                    format='json',
                    headers={'X-Taqinor-Passe-Outre': 'directeur'})
                refusees = {(r['source'], r['id']): r['detail']
                            for r in resp.data['resultats'] if not r['ok']}
                self.assertEqual(set(refusees), siennes)
                self.assertEqual(set(refusees.values()), {
                    'À décider seule, avec un motif.'})
                self.assertEqual(len(resp.data['resultats']), len(items))
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_push_ne_passe_jamais_outre(self):
        from apps.notifications.approval_tokens import make_approval_token
        directeur = self.comptes['Directeur']
        self._demandes(directeur, self.tiers)
        for it in self._siennes(directeur):
            with self.subTest(source=it['source']):
                jeton = make_approval_token(
                    user_id=directeur.pk, source=it['source'],
                    obj_id=it['id'], decision='approuver')
                resp = self._api(directeur).post(
                    self._url() + 'decider-push/',
                    {'token': jeton, 'motif_passe_outre': 'Urgence'},
                    format='json',
                    headers={'X-Taqinor-Passe-Outre': 'directeur'})
                self.assertEqual(resp.status_code, 403, resp.data)
        self.assertEqual(len(self._siennes(directeur)), 4)
        self.assertFalse(self._passe_outre_au_journal().exists())

    def test_suppleant_du_directeur_ne_passe_pas_outre(self):
        """Le passe-outre est à la personne : il ne se délègue pas."""
        directeur = self.comptes['Directeur']
        suppleant = self.comptes['Responsable']
        self._deleguer(directeur, suppleant)
        self._demandes(suppleant, self.tiers)
        self.assertEqual(self._siennes(suppleant), [])
        for it in self._siennes(directeur) or self._api(directeur).get(
                self._url()).data['items']:
            if it['source'] in self.SOURCES_PASSE_OUTRE:
                self.assertEqual(self._decider_seule(
                    suppleant, it['source'], it['id'],
                    motif_passe_outre='Urgence').status_code, 403)

    def test_suppleant_en_nombre_constant_de_requetes(self):
        from apps.reporting.approbations_droits import compter_a_decider
        self._deleguer(self.comptes['Responsable'], self.comptes['Commercial'])

        def mesurer():
            compte = User.objects.get(pk=self.comptes['Commercial'].pk)
            with CaptureQueriesContext(connection) as requetes:
                nombre = compter_a_decider(compte)
            return nombre, len(requetes)
        self._demandes(self.tiers, self.tiers)
        nombre, requetes = mesurer()
        for _ in range(4):
            self._demandes(self.tiers, self.tiers)
        self.assertEqual(mesurer(), (nombre * 5, requetes))


class VuesBase(RolesBase):
    def _vue(self, compte, vue='mes_demandes', **filtres):
        resp = self._api(compte).get(self._url(), {'vue': vue, **filtres})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['vue'], vue)
        self.assertEqual(resp.data['total'], len(resp.data['items']))
        return resp.data['items']


class TestMesDemandes(VuesBase):
    """L5 (H4) — « Mes demandes » : ce que le compte a demandé, dans tous ses
    états, avec les noms de ceux qui doivent décider."""

    def test_les_siennes_de_toutes_les_sources(self):
        moi = self.comptes['Commercial']
        self._demandes(moi, self.tiers)
        self._demandes(self.tiers, moi)
        lignes = self._vue(moi)
        self.assertEqual(Counter(it['source'] for it in lignes), {
            'automation': 1, 'demande_libre': 2, 'ged': 2,
            'installations': 1, 'workflow': 1})
        for it in lignes:
            self.assertTrue(it['ma_demande'], it)
            self.assertEqual(it['etat'], 'en_attente')
            self.assertFalse(it['peut_decider'], it)
            self.assertFalse(it['complement_possible'], it)
            self.assertEqual(
                [it['decide_par'], it['decide_le'], it['motif']], [None] * 3)
        self.assertEqual(self._vue(self.comptes['Technicien']), [])
        # La file « À décider » ne change pas de contenu.
        self.assertEqual(
            {it['demandeur'] for it in self._vue(moi, 'a_decider')},
            {self.tiers.username})

    def test_attend_nomme_ceux_qui_doivent_decider(self):
        directeur = self.comptes['Directeur']
        directeur.first_name, directeur.last_name = 'Dina', 'Alami'
        directeur.save()
        self._demandes(self.tiers, self.comptes['Commercial'])
        attendus = {}
        for source in ('automation', 'demande_libre', 'installations',
                       'workflow'):
            for it in self._vue(self.tiers, source=source):
                attendus[it['libelle']] = it['attend']
                # Ceux qui sont nommés sont ceux que la file sert.
                confiees = {
                    c.get_full_name() or c.username
                    for c in self.comptes.values()
                    if any(a['peut_decider'] and a['id'] == it['id']
                           for a in self._vue(c, 'a_decider', source=source))}
                self.assertEqual(
                    set(it['attend']) - {self.resp_user.username},
                    confiees, it)
        self.assertIn('Dina Alami', attendus['L5 admin'])
        self.assertNotIn(
            self.comptes['Responsable'].username, attendus['L5 admin'])
        par_document = {it['libelle']: it['attend']
                        for it in self._vue(self.tiers, source='ged')}
        self.assertEqual(par_document, {
            'Document libre': [],
            'Document désigné': [self.comptes['Commercial'].username]})

    def test_etats_du_contrat(self):
        from apps.automation.services import decide_request, request_more_info
        from apps.ged.models import DemandeApprobation
        directeur = self.comptes['Directeur']
        for _ in range(2):
            self._demandes(self.tiers, None)
        accordee, renvoyee, *_ = ApprovalRequest.objects.order_by('id')
        decide_request(accordee, decider=directeur, approve=True, note='Vu')
        request_more_info(renvoyee, user=directeur, motif='Quel chantier ?')
        refusee = AutomationApproval.objects.order_by('id').first()
        for source, objet, decision in (
                ('automation', refusee, 'refuser'),
                ('ged', DemandeApprobation.objects.order_by('id').first(),
                 'approuver')):
            self.assertEqual(self._decider_seule(
                directeur, source, objet.pk, decision).status_code, 200)
        decidees = {
            it['etat']: it for it in self._vue(self.tiers)
            if it['etat'] != 'en_attente' and it['source'] != 'ged'}
        self.assertEqual(
            {etat: (it['source'], it['id'], it['motif'])
             for etat, it in decidees.items()},
            {'approuvee': ('demande_libre', accordee.pk, 'Vu'),
             'complement': ('demande_libre', renvoyee.pk, 'Quel chantier ?'),
             'refusee': ('automation', refusee.pk, 'Essai')})
        documents = Counter(
            it['etat'] for it in self._vue(self.tiers, source='ged'))
        self.assertEqual(documents, {'approuvee': 1, 'en_attente': 3})
        for it in decidees.values():
            self.assertEqual(it['decide_par'], directeur.username)
            self.assertIsNotNone(it['decide_le'])
            self.assertEqual((it['attend'], it['en_retard']), ([], False))

    def test_montant_d_achat_masque_et_circuit_par_etapes(self):
        from apps.installations.models import EtapeApprobationAchat
        directeur = self.comptes['Directeur']
        sans_prix = self.comptes['Technicien']
        for compte in (sans_prix, directeur):
            self._demandes(compte, None)
            DemandeAchatLigne.objects.create(
                demande=DemandeAchat.objects.order_by('-id').first(),
                designation='Câble', quantite=2, prix_estime=50)
        self.assertEqual(
            self._vue(sans_prix, source='installations')[0]['montant'], None)
        ligne = self._vue(directeur, source='installations')[0]
        self.assertEqual(float(ligne['montant']), 100)
        EtapeApprobationAchat.objects.create(
            company=self.company, demande_id=ligne['id'], niveau=1)
        ligne = self._vue(directeur, source='installations')[0]
        self.assertEqual((ligne['peut_decider'], ligne['attend']), (False, []))
        self.assertIn('par étapes', ligne['motif_blocage'])

    def test_jamais_celles_d_une_autre_societe(self):
        ApprovalRequest.objects.create(
            company=self.other_company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.other_company, nom='Ailleurs'))
        AutomationApproval.objects.create(
            company=self.other_company, requested_by=self.tiers)
        self.assertEqual(self._vue(self.tiers), [])

    def test_nombre_constant_de_requetes(self):
        def mesurer():
            with CaptureQueriesContext(connection) as ctx:
                self._vue(self.tiers, source='demande_libre')
            return len(ctx)
        self._demandes(self.tiers, None)
        mesurer()
        avant = mesurer()
        self._demandes(self.tiers, None)
        self.assertEqual(mesurer(), avant)


class TestDecidees(VuesBase):
    """L5 (H4) — « Décidées » : 60 jours de décisions, les siennes et celles
    prises en son nom ; toutes pour le Directeur."""

    SOURCES = ('automation', 'demande_libre', 'ged')

    def _decider_tout(self, compte, decision='approuver'):
        """``compte`` décide une demande neuve de chaque source suivie."""
        self._demandes(self.tiers, None)
        faites = set()
        for it in self._vue(compte, 'a_decider'):
            if it['source'] in self.SOURCES and it['peut_decider']:
                self.assertEqual(self._decider_seule(
                    compte, it['source'], it['id'], decision).status_code, 200)
                faites.add((it['source'], it['id']))
        return faites

    def _decidees(self, compte):
        return {(it['source'], it['id']): it
                for it in self._vue(compte, 'decidees')}

    def test_les_siennes_et_tout_pour_le_directeur(self):
        directeur = self.comptes['Directeur']
        refusees = self._decider_tout(directeur, 'refuser')
        siennes = self._decider_tout(self.resp_user)
        self.assertEqual({source for source, _ in siennes}, set(self.SOURCES))
        lignes = self._decidees(self.resp_user)
        self.assertEqual(set(lignes), siennes)
        for it in lignes.values():
            self.assertEqual(
                (it['etat'], it['decide_par'], it['motif'], it['au_nom_de'],
                 it['peut_decider'], it['en_retard'], it['attend']),
                ('approuvee', self.resp_user.username, 'Essai', None,
                 False, False, []), it)
        toutes = self._decidees(directeur)
        self.assertEqual(set(toutes), refusees | siennes)
        self.assertEqual({toutes[cle]['etat'] for cle in refusees},
                         {'refusee'})
        # La plus récente d'abord.
        dates = [it['decide_le'] for it in toutes.values()]
        self.assertEqual(dates, sorted(dates, reverse=True))
        for nom in ('Commercial', 'Technicien'):
            self.assertEqual(self._decidees(self.comptes[nom]), {})

    def test_soixante_jours(self):
        from apps.automation.models import ApprovalDecision
        from apps.ged.models import DemandeApprobation
        self._decider_tout(self.resp_user)

        def dater(jours):
            le = timezone.now() - datetime.timedelta(days=jours)
            for modele, champ in (
                    (ApprovalRequest, 'decided_at'),
                    (ApprovalDecision, 'date_creation'),
                    (AutomationApproval, 'decided_at'),
                    (DemandeApprobation, 'decision_le')):
                modele.objects.exclude(**{champ: None}).update(**{champ: le})
            return {source for source, _ in self._decidees(self.resp_user)}
        self.assertEqual(dater(59), set(self.SOURCES))
        self.assertEqual(dater(61), set())
        self.assertEqual(self._decidees(self.comptes['Directeur']), {})

    def test_decidees_en_son_nom(self):
        absent, suppleant = self.resp_user, self.comptes['Commercial']
        self._deleguer(absent, suppleant)
        self._demandes(self.tiers, self.comptes['Technicien'])
        confiees = set()
        for it in self._confiees(suppleant):
            if it['source'] == 'workflow':
                continue
            self.assertEqual(self._decider_seule(
                suppleant, it['source'], it['id']).status_code, 200)
            confiees.add((it['source'], it['id']))
        self.assertEqual({s for s, _ in confiees},
                         {'automation', 'demande_libre'})
        for compte in (absent, suppleant, self.comptes['Directeur']):
            lignes = self._decidees(compte)
            self.assertEqual(set(lignes), confiees)
            for it in lignes.values():
                self.assertEqual(it['decide_par'], suppleant.username)
                self.assertEqual(it['au_nom_de'], {
                    'id': absent.pk, 'nom': absent.username}, it)

    def test_une_voix_sur_deux_reste_en_attente(self):
        from apps.automation.services import decide_request
        demande = ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Deux voix', min_approbations=2,
                palier_approbateur='responsable'))
        decide_request(demande, decider=self.resp_user, approve=True,
                       note='Pour moi oui')
        it = self._decidees(self.resp_user)[('demande_libre', demande.pk)]
        self.assertEqual(
            (it['etat'], it['decide_par'], it['motif'], it['peut_decider']),
            ('en_attente', self.resp_user.username, 'Pour moi oui', False))
        self.assertNotIn(self.resp_user.username, it['attend'])
        self.assertIn(self.comptes['Directeur'].username, it['attend'])

    def test_jamais_celles_d_une_autre_societe(self):
        AutomationApproval.objects.create(
            company=self.other_company, status='approved',
            decided_by=self.resp_user, decided_at=timezone.now())
        for compte in (self.resp_user, self.comptes['Directeur']):
            self.assertEqual(self._decidees(compte), {})


class TestDemandesLibres(ApprobationsBase):
    """L5 (H6, A1) — les demandes libres (note de frais, achat, congé) dans la
    même file que le reste."""

    def setUp(self):
        super().setUp()
        self.demandeur = User.objects.create_user(
            username='l5_dl', password='x', company=self.company)
        self.type = ApprovalRequestType.objects.create(
            company=self.company, nom='Note de frais',
            palier_approbateur=ApprovalRequestType.ApproverTier.RESPONSABLE)

    def _demande(self, **champs):
        return ApprovalRequest.objects.create(**{
            'company': self.company, 'request_type': self.type,
            'demandeur': self.demandeur, **champs})

    def _file(self, api=None):
        resp = (api or self.resp_api).get(self._url() + '?source=demande_libre')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['items']

    def _decider(self, req, decision='approuver', motif='', api=None):
        return (api or self.resp_api).post(self._url() + 'decider/', {
            'source': 'demande_libre', 'id': req.pk, 'decision': decision,
            'motif': motif}, format='json')

    def _second_responsable(self):
        compte = User.objects.create_user(
            username='l5_resp2', password='x', company=self.company,
            role_legacy='responsable')
        api = APIClient()
        api.force_authenticate(compte)
        return api

    def test_ligne_de_la_file(self):
        req = self._demande(payload={'montant': '450.50'})
        sans_montant = self._demande(payload={'montant': 'à voir'})
        ligne, autre = self._file()
        self.assertEqual(ligne['id'], req.pk)
        self.assertEqual(ligne['libelle'], 'Note de frais')
        self.assertEqual(ligne['demandeur'], 'l5_dl')
        self.assertEqual(float(ligne['montant']), 450.5)
        self.assertTrue(ligne['complement_possible'])
        self.assertFalse(ligne['irreversible'])
        self.assertEqual((autre['id'], autre['montant']),
                         (sans_montant.pk, None))

    def test_approuver_puis_refuser(self):
        accordee, refusee = self._demande(), self._demande()
        self.assertEqual(self._decider(accordee).status_code, 200)
        self.assertEqual(
            self._decider(refusee, 'refuser', 'Hors budget').status_code, 200)
        accordee.refresh_from_db()
        refusee.refresh_from_db()
        self.assertEqual(accordee.status, 'approved')
        self.assertEqual(accordee.decided_by, self.resp_user)
        self.assertEqual((refusee.status, refusee.decision_note),
                         ('rejected', 'Hors budget'))
        self.assertEqual(self._file(), [])

    def test_deja_decidee_par_moi_attend_le_rang_suivant(self):
        self.type.min_approbations = 2
        self.type.sequence_approbateurs = (
            ApprovalRequestType.SequenceApprobateurs.SEQUENTIEL)
        self.type.save()
        req = self._demande()
        second = self._second_responsable()
        self.assertEqual(self._decider(req).status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'pending')
        self.assertEqual(self._file(), [])
        rejouee = self._decider(req)
        self.assertEqual(rejouee.status_code, 400)
        self.assertEqual(rejouee.data['detail'],
                         'Vous avez déjà décidé pour cette demande.')
        self.assertEqual([it['id'] for it in self._file(second)], [req.pk])
        self.assertEqual(self._decider(req, api=second).status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, 'approved')

    def test_demande_au_complement_quitte_la_file(self):
        from apps.automation.services import request_more_info
        req = self._demande()
        request_more_info(req, user=self.resp_user, motif='Joindre le reçu')
        self.assertEqual(self._file(), [])
        self.assertEqual(self._decider(req).status_code, 404)

    def test_en_lot(self):
        self.type.pk = None
        self.type.nom = 'Achat réservé'
        self.type.palier_approbateur = ApprovalRequestType.ApproverTier.ADMIN
        self.type.save()
        reservee = self._demande()
        self.type = ApprovalRequestType.objects.get(nom='Note de frais')
        bonne, mienne = self._demande(), self._demande(demandeur=self.resp_user)
        resp = self.resp_api.post(self._url() + 'decider-en-masse/', {
            'items': [{'source': 'demande_libre', 'id': r.pk}
                      for r in (reservee, mienne, bonne)],
            'decision': 'approuver'}, format='json')
        self.assertEqual(
            {r['id']: r['ok'] for r in resp.data['resultats']},
            {reservee.pk: False, mienne.pk: False, bonne.pk: True})

    def test_sa_propre_demande_et_palier_du_type_403(self):
        mienne = self._demande(demandeur=self.resp_user)
        self.assertEqual(self._decider(mienne).status_code, 403)
        simple = User.objects.create_user(
            username='l5_simple', password='x', company=self.company)
        api = APIClient()
        api.force_authenticate(simple)
        self.assertEqual(self._decider(self._demande(), api=api).status_code, 403)

    def test_autre_societe_invisible(self):
        autre = self._demande(
            company=self.other_company, demandeur=None,
            request_type=ApprovalRequestType.objects.create(
                company=self.other_company, nom='Ailleurs'))
        self.assertEqual(self._file(), [])
        self.assertEqual(self._decider(autre).status_code, 404)

    def test_motif_trop_long_dit_pourquoi(self):
        resp = self._decider(self._demande(), 'refuser', 'x' * 256)
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.data['detail'],
                         'Le motif dépasse 255 caractères.')


class TestBandeApprobations(VuesBase):
    """L5 (A3) — la bande dit la même chose que la boîte : combien attendent,
    combien sont en retard, laquelle est la plus ancienne."""

    def _bande(self, compte):
        corps = self._api(compte).get(URL_A_TRAITER).json()
        self.assertEqual(corps['non_charge'], [])
        return next((ligne for ligne in corps['lignes']
                     if ligne['cle'] == 'approbations'), None)

    def _vieillir(self, objets, jours):
        objets.update(
            date_creation=timezone.now() - datetime.timedelta(days=jours))

    def test_meme_regle_que_la_boite(self):
        self._demandes(self.tiers, self.comptes['Commercial'])
        self._vieillir(DemandeAchat.objects.all(), 20)
        self._vieillir(ApprovalRequest.objects.filter(
            request_type__nom='L5 admin'), 30)
        vus = set()
        for nom, compte in self.comptes.items():
            with self.subTest(nom):
                boite = [it for it in self._vue(compte, 'a_decider')
                         if it['peut_decider']]
                ligne = self._bande(compte)
                if not boite:
                    self.assertIsNone(ligne)
                    continue
                self.assertEqual(ligne['n'], len(boite))
                self.assertEqual(ligne['en_retard'],
                                 sum(it['en_retard'] for it in boite))
                ancienne = min(boite, key=lambda it: it['cree_le'])
                quand = timezone.localtime(ancienne['cree_le'])
                self.assertEqual(
                    ligne['precision'],
                    f"La plus ancienne : {ancienne['libelle']}, "
                    f'demandée le {quand:%d/%m}.')
                vus.add(ligne['en_retard'])
        self.assertTrue({1, 2} <= vus, vus)

    def test_aucune_requete_par_demande(self):
        directeur = self.comptes['Directeur']
        self._demandes(self.tiers, None)
        self._vieillir(DemandeAchat.objects.all(), 30)

        def compter():
            self._bande(directeur)
            with CaptureQueriesContext(connection) as requetes:
                ligne = self._bande(directeur)
            return len(requetes), ligne['n']

        avant, petit = compter()
        for _ in range(4):
            self._demandes(self.tiers, None)
        apres, grand = compter()
        self.assertEqual(grand, petit * 5)
        self.assertEqual(apres, avant)


class TestFiche(VuesBase):
    """L5 (H2) — la fiche : servie si la ligne l'est dans une vue, sinon 404."""

    def _fiche(self, compte, source, pk):
        return self._api(compte).get(f'{self._url()}{source}/{pk}/')

    def _version(self, folder=None, nom='Plan'):
        from apps.ged.models import DocumentVersion
        return DocumentVersion.objects.create(
            company=self.company, filename='plan.pdf', file_key=f'l5/{nom}',
            document=Document.objects.create(
                company=self.company, folder=folder or self.dossier, nom=nom))

    def _demande_ged(self, **champs):
        from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
        version = self._version()
        return DemandeApprobation.objects.create(**{
            'company': self.company, 'demandeur': self.tiers,
            'document': version.document, 'version': version,
            'statut': APPROBATION_EN_ATTENTE, **champs})

    def test_visible_seulement_si_la_ligne_l_est(self):
        from apps.reporting.approbations_droits import objets_en_attente
        self._demandes(self.tiers, self.resp_user)
        ailleurs = User.objects.create_user(
            username='l5_ailleurs', password='x', company=self.other_company,
            role_legacy='admin')
        for source in ('automation', 'demande_libre', 'ged', 'installations',
                       'workflow'):
            for objet in objets_en_attente(source, self.company):
                self.assertEqual(
                    self._fiche(ailleurs, source, objet.pk).status_code, 404)
                for nom, compte in {**self.comptes,
                                    'demandeur': self.tiers}.items():
                    with self.subTest(source=source, compte=nom):
                        vues = [it for vue in ('a_decider', 'mes_demandes')
                                for it in self._vue(compte, vue)
                                if (it['source'], it['id'])
                                == (source, objet.pk)]
                        rep = self._fiche(compte, source, objet.pk)
                        self.assertEqual(
                            rep.status_code, 200 if vues else 404)
                        for cle in ('peut_decider', 'motif_blocage',
                                    'ma_demande', 'montant', 'au_nom_de',
                                    'libelle', 'demandeur'):
                            if vues:
                                self.assertEqual(
                                    rep.data[cle], vues[0][cle], cle)

    def test_introuvable(self):
        directeur = self.comptes['Directeur']
        for source, pk in (('inconnue', 1), ('ged', 999999),
                           ('workflow', 999999), ('automation', 10 ** 30)):
            self.assertEqual(
                self._fiche(directeur, source, pk).status_code, 404)
        sans_societe = User.objects.create_superuser(
            username='l5_sans', password='x')
        self.assertEqual(
            self._fiche(sans_societe, 'ged', 1).status_code, 404)

    def test_demande_libre_decidee(self):
        demande = ApprovalRequest.objects.create(
            company=self.company, demandeur=self.tiers,
            payload={'montant': '1500', 'date_debut': '2026-12-24',
                     'tiers': 'Atlas', 'cle_inconnue': 'x'},
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Location',
                palier_approbateur='responsable'))
        self._decider_seule(self.resp_user, 'demande_libre', demande.pk,
                            'refuser', motif='Trop cher')
        fiche = self._fiche(self.tiers, 'demande_libre', demande.pk).data
        self.assertEqual(
            (fiche['etat'], fiche['motif'], fiche['message'],
             fiche['pieces']), ('refusee', 'Trop cher', None, []))
        self.assertEqual(float(fiche['montant']), 1500)
        self.assertEqual(
            [(c['libelle'], c['valeur']) for c in fiche['champs']],
            [('Tiers', 'Atlas'), ('Date de début', '24/12/2026')])
        self.assertEqual(
            [h['texte'] for h in fiche['historique']],
            ['Demandée par l5_tiers', 'Refusée par xkb1_resp : Trop cher'])
        self.assertEqual(self._fiche(
            self.comptes['Commercial'], 'demande_libre', demande.pk
        ).status_code, 404)

    def test_piece_jointe_par_la_route_gardee(self):
        """Une demande libre : sa pièce s'ouvre pour qui voit la demande, par
        la route de la boîte ; celle des pièces reste à l'administrateur."""
        from django.contrib.contenttypes.models import ContentType

        from apps.records.models import Attachment
        self._demandes(self.tiers, None)
        demande = ApprovalRequest.objects.get(
            request_type__palier_approbateur='responsable')
        piece = Attachment.objects.create(
            company=self.company, object_id=demande.pk, filename='plan.pdf',
            content_type=ContentType.objects.get_for_model(ApprovalRequest),
            file_key='l5/plan', mime='application/pdf')
        commune = f'/api/django/records/attachments/{piece.pk}/download/'
        url = ('/api/django/reporting/approbations-en-attente/demande_libre/'
               f'{demande.pk}/pieces/{piece.pk}/')
        for compte, ouvre in ((self.comptes['Directeur'], True),
                              (self.resp_user, False), (self.tiers, False)):
            with self.subTest(compte=compte.username):
                with mock.patch('apps.records.views.fetch_attachment',
                                return_value=(b'%PDF', None)):
                    self.assertEqual(
                        self._api(compte).get(commune).status_code == 200, ouvre)
                fiche = self._fiche(
                    compte, 'demande_libre', demande.pk).data
                self.assertEqual(
                    fiche['pieces'],
                    [{'nom': 'plan.pdf', 'url': url}])
                with mock.patch('apps.records.storage.fetch_attachment',
                                return_value=(b'%PDF', None)):
                    self.assertEqual(
                        self._api(compte).get(url).status_code, 200)

    def test_montant_d_achat_cache(self):
        da = DemandeAchat.objects.create(
            company=self.company, objet='Câbles', reference='L5-DA',
            created_by=self.comptes['Technicien'],
            note='Devis à 4 200 DH, à voir avec Karim',
            date_besoin=datetime.date(2020, 1, 6),
            statut=DemandeAchat.Statut.SOUMISE)
        DemandeAchatLigne.objects.create(
            demande=da, designation='Câble 6 mm²', quantite=3,
            prix_estime=777)
        cachee = self._fiche(
            self.comptes['Technicien'], 'installations', da.pk).data
        self.assertIsNone(cachee['montant'])
        for prix in ('777', '2331', '2 331', '4 200'):
            self.assertNotIn(prix, str(cachee))
        self.assertIn('à voir avec Karim', cachee['message'])
        self.assertIn('3 × Câble 6 mm²', str(cachee['champs']))
        self.assertEqual(
            cachee['alertes'],
            ['La date de besoin (06/01/2020) est dépassée.'])
        vue = self._fiche(
            self.comptes['Directeur'], 'installations', da.pk).data
        self.assertEqual(vue['montant'], 2331)
        self.assertIn('4 200 DH', vue['message'])

    def test_document_par_la_route_gardee(self):
        """Le lien est servi seulement si la route de la GED l'ouvre."""
        demande = self._demande_ged(commentaire='À signer')
        for nom, compte in self.comptes.items():
            rep = self._fiche(compte, 'ged', demande.pk)
            if rep.status_code == 404:
                continue
            with self.subTest(compte=nom):
                with mock.patch('apps.ged.views._lire_version',
                                return_value=(b'%PDF', None)):
                    route = self._api(compte).get(
                        f'/api/django/ged/versions/{demande.version_id}'
                        '/apercu/')
                self.assertEqual(
                    rep.data['pieces'],
                    [{'nom': 'plan.pdf', 'url':
                      f'/api/django/ged/versions/{demande.version_id}'
                      '/apercu/'}] if route.status_code == 200 else [])
                self.assertEqual(rep.data['message'], 'À signer')
        self.assertTrue(self._fiche(
            self.comptes['Directeur'], 'ged', demande.pk).data['pieces'])

    def test_au_nom_de_et_circuit(self):
        absent, suppleant = self.resp_user, self.comptes['Commercial']
        self._deleguer(absent, suppleant)
        self._demandes(self.tiers, None)
        etape = WorkflowStepInstance.objects.get()
        fiche = self._fiche(suppleant, 'workflow', etape.pk).data
        self.assertEqual(fiche['au_nom_de']['id'], absent.pk)
        self.assertEqual(
            (fiche['peut_decider'], fiche['message'], fiche['pieces'],
             fiche['lien']), (True, None, [], None))
        self.assertIn({'libelle': 'Circuit', 'valeur': 'L5'}, fiche['champs'])


class TestComplement(VuesBase):
    """L5 (H2) — renvoyer une demande libre à son demandeur avec une
    question : par qui peut la décider, avec un motif."""

    def setUp(self):
        super().setUp()
        self.genre = ApprovalRequestType.objects.create(
            company=self.company, nom='Location',
            palier_approbateur='responsable')

    def _demande(self, **champs):
        return ApprovalRequest.objects.create(**{
            'company': self.company, 'demandeur': self.tiers,
            'request_type': self.genre, **champs})

    def _renvoyer(self, compte, pk, **corps):
        return self._api(compte).post(self._url() + 'complement/', {
            'id': pk, 'motif': 'Quel chantier ?', **corps}, format='json')

    def _intacte(self, demande):
        demande.refresh_from_db()
        self.assertEqual((demande.status, demande.decided_by_id),
                         ('pending', None))

    def test_le_meme_droit_que_la_decision(self):
        for nom, compte in self.comptes.items():
            with self.subTest(compte=nom):
                demande = self._demande()
                peut = any(
                    it['id'] == demande.pk and it['complement_possible']
                    for it in self._vue(compte, 'a_decider')
                    if it['source'] == 'demande_libre')
                rep = self._renvoyer(compte, demande.pk)
                self.assertEqual(rep.status_code, 200 if peut else 403)
                if not peut:
                    self.assertTrue(rep.data['detail'])
                    self._intacte(demande)
                    continue
                fiche = self._api(self.tiers).get(
                    f'{self._url()}demande_libre/{demande.pk}/').data
                self.assertEqual(
                    (fiche['etat'], fiche['motif'], fiche['decide_par']),
                    ('complement', 'Quel chantier ?', compte.username))
                # Renvoyée : elle n'attend plus.
                self.assertEqual(
                    self._renvoyer(compte, demande.pk).status_code, 404)

    def test_motif_obligatoire_et_borne(self):
        demande = self._demande()
        for motif in ('', '   ', None, 'x' * 256):
            self.assertEqual(self._renvoyer(
                self.resp_user, demande.pk, motif=motif).status_code, 400)
        self._intacte(demande)

    def test_ni_la_sienne_ni_celle_d_une_autre_societe(self):
        directeur = self.comptes['Directeur']
        for demandeur in (self.resp_user, directeur):
            sienne = self._demande(demandeur=demandeur)
            self.assertEqual(
                self._renvoyer(demandeur, sienne.pk).status_code, 403)
            self._intacte(sienne)
            for it in self._vue(demandeur, 'a_decider'):
                if it['id'] == sienne.pk:
                    self.assertFalse(it['complement_possible'])
        ailleurs = self._demande(
            company=self.other_company,
            request_type=ApprovalRequestType.objects.create(
                company=self.other_company, nom='Ailleurs'))
        self.assertEqual(self._renvoyer(
            directeur, ailleurs.pk, company=self.other_company.pk
        ).status_code, 404)
        self._intacte(ailleurs)

    def test_au_nom_de_l_absent(self):
        suppleant = self.comptes['Commercial']
        self._deleguer(self.resp_user, suppleant)
        demande = self._demande()
        self.assertEqual(
            self._renvoyer(suppleant, demande.pk).status_code, 200)
        demande.refresh_from_db()
        self.assertEqual(
            (demande.decided_by_id, demande.decided_on_behalf_of_id),
            (suppleant.pk, self.resp_user.pk))

    def test_l_ancienne_route_suit_la_meme_regle(self):
        """Un type réservé aux administrateurs ne se renvoie pas par un
        responsable, par aucune des deux routes."""
        demande = self._demande(
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Réservé',
                palier_approbateur='admin'))
        for rep in (
                self._renvoyer(self.resp_user, demande.pk),
                self._api(self.resp_user).post(
                    '/api/django/automation/approval-requests/'
                    f'{demande.pk}/demande-info/', {'motif': 'Quoi ?'},
                    format='json')):
            self.assertEqual(rep.status_code, 403)
            self.assertIn('palier administrateur', str(rep.data['detail']))
        self._intacte(demande)

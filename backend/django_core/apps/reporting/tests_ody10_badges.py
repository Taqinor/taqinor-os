"""ODY10 — badges vivants du Menu d'accueil, dérivés du KPI fédéré ARC40.

Le contrat : au plus UN badge par app, DÉRIVÉ des tuiles que
``reports/kpi-federes/`` collecte déjà (aucune requête supplémentaire, aucune
ré-agrégation à la main, aucun nouveau modèle ni migration), ``?vue=badges``
pour une charge utile légère, et un cloisonnement société ABSOLU : la société A
ne voit jamais les compteurs de B.
"""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.dates import aujourd_hui_local
from core.models import ModuleToggle, WorkflowStepInstance

from apps.automation.models import ApprovalRequest, ApprovalRequestType
from apps.crm.models import Lead, RelanceEtape
from apps.ged.models import Document
from apps.installations.models_demande_achat import (
    DemandeAchat, DemandeAchatLigne)
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.taches.models.taches import Tache
from apps.visites.models import VisiteTerrain
from apps.reporting.reports import (
    _badges_depuis_tuiles, _cle_app_depuis_provider, _valeur_de_badge,
)
from apps.reporting.tests_approbations_l5 import VuesBase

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

"""L5 accueil, bande « À traiter » : ``GET reporting/a-traiter/``.

Chaque famille : ``n`` égale la longueur de la liste que ``lien`` ouvre pour ce
compte, relue par la route de l'écran. ``approbations_droits`` (lane 5A) est
SIMULÉ.
"""
import datetime
import sys
import types
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead, RelanceEtape
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.taches.models.taches import Tache
from apps.visites.models import VisiteTerrain
from authentication.models import Company
from core.dates import aujourd_hui_local
from core.models import ModuleToggle

User = get_user_model()

URL = '/api/django/reporting/a-traiter/'
MODULE_5A = 'apps.reporting.approbations_droits'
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
        self.faux_5a = types.SimpleNamespace(
            compter_a_decider=lambda user: self.a_decider)
        patch = mock.patch.dict(sys.modules, {MODULE_5A: self.faux_5a})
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
    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _lire(self, user):
        reponse = self._api(user).get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def _lignes(self, user):
        return {ligne['cle']: ligne for ligne in self._lire(user)['lignes']}


class TestEgaliteAvecLaListe(ATraiterBase):
    def _liste_suivi_en_retard(self, user):
        """``/crm/relances?statut=en_retard`` : fenêtre de 62 jours de
        l'écran, lignes « à faire » marquées en retard."""
        debut = self.jour - datetime.timedelta(days=62)
        reponse = self._api(user).get(
            '/api/django/crm/relance-etapes/suivi/',
            {'date_debut': debut.isoformat(),
             'date_fin': self.jour.isoformat()})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return [e for e in reponse.json()['results']
                if e['statut'] == 'a_faire' and e['overdue']]

    def _liste_leads_du_jour(self, user):
        """``/crm/leads?relance=aujourdhui`` : la liste des leads filtrée
        comme l'écran (perdus et opposés masqués)."""
        reponse = self._api(user).get(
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
            self.assertIs(ligne['en_retard'], True)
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
            self.assertIs(ligne['en_retard'], False)
            self.assertEqual(ligne['lien'], '/crm/leads?relance=aujourdhui')
        self.assertEqual(
            self._lignes(self.moi)['relances_jour']['precision'],
            'Dont : Tazi.')

    def test_visites(self):
        self._visite(self.moi, heure_debut=datetime.time(15, 0))
        ancienne = self._visite(self.moi, il_y_a=4)
        for statut in ('terminee', 'annulee'):
            self._visite(self.moi, statut=statut)
        self._visite(self.moi, il_y_a=-1)
        self._visite(self.collegue)
        ligne = self._lignes(self.moi)['visites']
        liste = self._api(self.moi).get('/api/django/visites/ma-journee/')
        self.assertEqual(liste.status_code, 200, liste.content)
        ouvertes = [
            v for v in liste.json()['visites']
            if v['statut'] not in ('terminee', 'validee', 'annulee')]
        self.assertEqual(ligne['n'], 2)
        self.assertEqual(ligne['n'], len(ouvertes))
        self.assertIs(ligne['en_retard'], True)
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
        self.assertIs(ligne['en_retard'], False)
        self.assertEqual(ligne['precision'],
                         f'La prochaine : 15:00, {visite.lead.nom}.')

    def test_taches(self):
        self._tache(self.moi, titre='Commander les câbles')
        self._tache(self.moi, statut='fait', fait_le=timezone.now())
        self._tache(self.moi, jour_prevu=self.jour
                    + datetime.timedelta(days=3))
        self._tache(self.collegue)
        ligne = self._lignes(self.moi)['taches']
        pastille = self._api(self.moi).get('/api/django/taches/badge/')
        self.assertEqual(pastille.status_code, 200, pastille.content)
        self.assertEqual(ligne['n'], 1)
        self.assertEqual(ligne['n'], pastille.json()['n'])
        self.assertIs(ligne['en_retard'], False)
        self.assertEqual(ligne['lien'], '/taches/aujourdhui')
        self.assertEqual(ligne['precision'],
                         'La prochaine : Commander les câbles.')
        self.assertNotIn('taches', self._lignes(self.directeur))

    def test_approbations(self):
        self.a_decider = 3
        self.assertEqual(self._lire(self.moi)['lignes'], [{
            'cle': 'approbations', 'n': 3, 'en_retard': None,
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
        reponse = self._api(self.directeur).get(
            URL, {'company': self.autre.pk})
        self.assertEqual(reponse.json()['lignes'], [])

    def test_anonyme_refuse(self):
        self.assertIn(APIClient().get(URL).status_code, (401, 403))


class TestPanneDUneSource(ATraiterBase):
    #: Le sélecteur que chaque famille appelle, mis en erreur à son tour.
    SOURCES = {
        'approbations': f'{MODULE_5A}.compter_a_decider',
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

        if cle == 'approbations':
            return mock.patch.object(
                self.faux_5a, 'compter_a_decider', en_panne)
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

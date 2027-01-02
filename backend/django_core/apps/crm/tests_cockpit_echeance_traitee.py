"""COCKPIT-CONTRÔLE B8 — une étape close garde l'échéance de son traitement.

Relevé du 30/09/2026 : une touche répondue « Visite acceptée » par
``POST crm/leads/<id>/visites/planifier/`` (avec ``etape``) finissait close
mais DATÉE APRÈS la visite. La planification décale d'abord le suivi pendant
— cette touche comprise — jusqu'après la visite
(``suspendre_plan_jusqu_apres_visite``, un déplacement du moteur), PUIS
``clore_etape_apres_planification`` la clôt : le contrôle du suivi la jugeait
sur un jour à venir, et le journal la disait « traitée en avance ».

Règle : UNE ÉTAPE CLOSE GARDE L'ÉCHÉANCE QU'ELLE AVAIT QUAND ON L'A TRAITÉE.
La vue lit ``(due_at, due_date, due_initial_at)`` AVANT la planification, et
la clôture les rétablit (ces trois colonnes seulement). Le reste du plan, lui,
reprend APRÈS la visite — exactement comme sans ``etape``.

Horloge FIXE : mercredi 30/09/2026, 10 h à Casablanca ; visite le lundi 05/10.

Accueille aussi des tests du « Contrôle du suivi » (schéma publié, listes :
rôle, isolation, budget) — leurs aides viennent de ``tests_cockpit_controle``,
qui est au-delà de 2 000 lignes.
"""
import datetime
import itertools

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import controle_listes as cl
from apps.crm import controle_suivi as cs
from apps.crm import horaires, stages, cadence_reperes
from apps.crm import suite_touche as st
from apps.crm.cadence_reperes import (
    RAISON_FROID_REVEILS, journaliser_mise_au_froid)
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import CADENCES_DEFAUT, CadenceRelanceEtape
from apps.roles.models import Role
from apps.crm.tests_cockpit_controle import URL, _JeuDesListes, _jour
from apps.crm.tests_cockpit_controle import _Base as _BaseControle
from apps.crm.tests_cockpit_controle import _a as _instant

User = get_user_model()

CASA = horaires.CASABLANCA
GEL = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=CASA)
AUJOURDHUI = GEL.date()
VISITE_LE = datetime.date(2026, 10, 5)
A_FAIRE = RelanceEtape.Statut.A_FAIRE
FAIT = RelanceEtape.Statut.FAIT

_seq = itertools.count(1)


def _a(decalage, heure, minute=0):
    jour = AUJOURDHUI + datetime.timedelta(days=decalage)
    return datetime.datetime.combine(jour, datetime.time(heure, minute),
                                     tzinfo=CASA)


class _Base(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.n = n
        self.company = Company.objects.create(
            nom=f'Cockpit echeance {n}', slug=f'cockpit-echeance-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        for cadence in CADENCES_DEFAUT:
            CadenceRelanceEtape.cadence_pour(self.company, cadence)
        self.acteur = User.objects.create_user(
            username=f'cockpit-echeance-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self._k = itertools.count(1)

    def _dossier(self, *, due_suivi):
        """Un lead « devis envoyé » dont le suivi de proposition est pendant :
        la touche d'appel ``due_suivi`` et, derrière elle, le message
        suivant du plan deux jours plus tard."""
        k = next(self._k)
        lead = Lead.objects.create(
            company=self.company, nom=f'Prospect echeance {self.n}-{k}',
            stage=stages.QUOTE_SENT, owner=self.acteur,
            telephone=f'+212661{self.n:03d}{k:03d}')
        depart = GEL - datetime.timedelta(days=3)
        suivi = RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='apres_devis', ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle='Appel de suivi',
            due_at=due_suivi, due_date=due_suivi.astimezone(CASA).date(),
            cadence_depart=depart)
        suite = RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='apres_devis', ordre=2,
            canal=RelanceEtape.Canal.WHATSAPP, libelle='Message de suivi',
            due_at=_a(2, 11), due_date=_a(2, 11).date(),
            cadence_depart=depart)
        return lead, suivi, suite

    def _planifier(self, lead, **corps):
        corps.setdefault('date_prevue', VISITE_LE.isoformat())
        return self.api.post(
            f'/api/django/crm/leads/{lead.pk}/visites/planifier/', corps,
            format='json')


class LEcheanceDuTraitementTests(_Base):

    def test_une_touche_due_aujourdhui_reste_due_aujourdhui(self):
        lead, suivi, _suite = self._dossier(due_suivi=_a(0, 9))
        origine = (suivi.due_at, suivi.due_date, suivi.due_initial_at)
        resp = self._planifier(lead, etape=suivi.pk,
                               note_etape='RDV pris pour lundi')
        self.assertEqual(resp.status_code, 201, resp.data)

        suivi.refresh_from_db()
        self.assertEqual(suivi.statut, FAIT)
        self.assertEqual(suivi.outcome, cadence_reperes.OUTCOME_VISITE_ACCEPTEE)
        self.assertEqual(suivi.note, 'RDV pris pour lundi')
        self.assertEqual(
            (suivi.due_at, suivi.due_date, suivi.due_initial_at), origine)
        self.assertEqual(suivi.due_date, AUJOURDHUI)
        self.assertEqual(suivi.traite_le.astimezone(CASA).date(), AUJOURDHUI)
        self.assertEqual(suivi.nb_reports, 0)
        # Le journal dit la vraie échéance : rien n'a été fait « en avance ».
        self.assertFalse(LeadActivity.objects.filter(
            lead=lead, body__contains='Traitée en avance').exists())

    def test_une_touche_en_retard_garde_son_echeance_passee(self):
        lead, suivi, _suite = self._dossier(due_suivi=_a(-1, 10))
        resp = self._planifier(lead, etape=suivi.pk)
        self.assertEqual(resp.status_code, 201, resp.data)
        suivi.refresh_from_db()
        self.assertEqual(suivi.statut, FAIT)
        self.assertEqual(suivi.due_date, AUJOURDHUI
                         - datetime.timedelta(days=1))
        self.assertEqual(suivi.due_initial_at, _a(-1, 10))

    def test_le_controle_la_juge_sur_le_jour_de_son_traitement(self):
        lead, suivi, _suite = self._dossier(due_suivi=_a(0, 9))
        self.assertEqual(
            self._planifier(lead, etape=suivi.pk).status_code, 201)
        controle = cs.controle_suivi(self.company, self.acteur)
        verdict = controle['verdict']
        self.assertEqual((verdict['du'], verdict['a_temps']), (1, 1))
        [ligne] = [ligne for ligne in controle['par_type']
                   if ligne['type_etape'] == st.TYPE_SUIVI_APPEL]
        self.assertEqual(ligne['reponses'],
                         [{'cle': cadence_reperes.OUTCOME_VISITE_ACCEPTEE, 'n': 1}])
        [case] = [case for case in controle['jours']
                  if case['date'] == AUJOURDHUI.isoformat()]
        self.assertEqual((case['du'], case['a_temps'], case['etat']),
                         (1, 1, cs.ETAT_VERT))


class LeSuiviRepartApresLaVisiteTests(_Base):

    def test_la_suite_du_plan_reprend_apres_la_visite(self):
        lead, suivi, suite = self._dossier(due_suivi=_a(0, 9))
        self.assertEqual(
            self._planifier(lead, etape=suivi.pk).status_code, 201)
        suite.refresh_from_db()
        self.assertEqual(suite.statut, A_FAIRE)
        self.assertGreater(suite.due_date, VISITE_LE)
        # Un décalage du MOTEUR, jamais un report compté à la commerciale.
        self.assertEqual(suite.nb_reports, 0)
        suivis = [etape for etape in lead.relance_etapes.filter(
            statut=A_FAIRE) if st.type_etape(etape) in st.TYPES_BARREAU]
        self.assertEqual([etape.pk for etape in suivis], [suite.pk])

    def test_la_suite_est_decalee_exactement_comme_sans_etape(self):
        """B8 ne rétablit QUE la touche close : planifier avec ``etape`` ou
        sans elle laisse la suite du plan au même instant."""
        avec, suivi, suite_avec = self._dossier(due_suivi=_a(0, 9))
        sans, _touche, suite_sans = self._dossier(due_suivi=_a(0, 9))
        self.assertEqual(
            self._planifier(avec, etape=suivi.pk).status_code, 201)
        self.assertEqual(self._planifier(sans).status_code, 201)
        suite_avec.refresh_from_db()
        suite_sans.refresh_from_db()
        self.assertEqual(suite_avec.due_at, suite_sans.due_at)
        self.assertEqual(suite_avec.cadence_depart, suite_sans.cadence_depart)


class SchemaDuControleTests(_BaseControle):
    """Le schéma servi dit exactement ce que la route accepte (api-fuzz)."""

    def _parametres(self):
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        from apps.crm import urls as crm_urls

        schema = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)
        operation = schema['paths'][URL]['get']
        return {p['name']: p['schema'] for p in operation['parameters']}

    def _statut(self, **requete):
        return self.api.get(URL, requete).status_code

    def test_les_bornes_de_page_publiees_sont_celles_de_la_route(self):
        entier = self._parametres()['page']['anyOf'][0]
        self.assertEqual(entier['type'], 'integer')
        mini, maxi = entier['minimum'], entier['maximum']
        for page, statut in ((mini - 1, 400), (mini, 200), (maxi, 200),
                             (maxi + 1, 400), ('', 200)):
            resp = self.api.get(URL, {'liste': 'en_retard', 'page': page})
            self.assertEqual(resp.status_code, statut, page)
            if statut == 400:
                self.assertIn('page', resp.data['erreurs'], page)

    def test_les_periodes_publiees_sont_celles_que_la_route_sert(self):
        publies = self._parametres()['jours']['enum']
        self.assertEqual(sorted(publies), sorted(cs.JOURS_AUTORISES))
        servies = [n for n in range(-1, max(publies) + 5)
                   if self._statut(jours=n) == 200]
        self.assertEqual(servies, sorted(publies))

    def test_le_responsable_publie_commence_ou_la_route_accepte(self):
        mini = self._parametres()['owner']['minimum']
        self.assertEqual(self._statut(owner=mini - 1), 404)
        self.assertEqual(self._statut(owner=mini - 2), 400)
        self.assertEqual(self._statut(owner=self.acteur.pk), 200)
        self.assertGreaterEqual(self.acteur.pk, mini)
        # La borne haute : tout entier publié est 200 ou 404, jamais un 400.
        maxi = self._parametres()['owner'].get('maximum', 10 ** 19)
        self.assertEqual(self._statut(owner=maxi), 404)
        self.assertEqual(self._statut(owner=maxi + 1), 400)

    def test_les_listes_publiees_sont_celles_que_la_route_ouvre(self):
        """Les candidates viennent des NOMBRES servis, pas du schéma seul."""
        publies = self._parametres()['liste']['enum']
        controle = self.api.get(URL).data
        nombres = (set(controle['exceptions'])
                   | set(controle['verdict']['comptes']))
        candidates = nombres | set(publies) | {'inventee', ''}
        ouvertes = {cle for cle in candidates
                    if self._statut(liste=cle) == 200}
        self.assertEqual(ouvertes, set(publies))
        self.assertEqual(nombres - ouvertes, {'total'})

    def test_les_segments_publies_sont_ceux_que_la_route_accepte(self):
        publies = self._parametres()['segment']['enum']
        self.assertEqual(sorted(publies), sorted(cs.SEGMENTS_ADMIS))
        candidates = (set(publies) | set(Lead.TypeInstallation.values)
                      | {'inventee', publies[0].upper()})
        acceptes = set()
        for segment in candidates:
            resp = self.api.get(URL, {'segment': segment})
            if resp.status_code == 200:
                self.assertEqual(resp.data['segment'], segment)
                acceptes.add(segment)
            else:
                self.assertIn('segment', resp.data['erreurs'], segment)
        self.assertEqual(acceptes, set(publies))


class HorsRoleDesListesTests(_JeuDesListes):
    """L5S-277 — les refus de ``?liste=`` ne disent rien du rôle."""

    def test_hors_role_recoit_le_meme_400_de_liste_et_de_page(self):
        """L5S-277 — une clé ou une page hors contrat est refusée du même
        corps quel que soit le rôle ; les autres paramètres restent non lus
        hors rôle (aucun responsable devinable)."""
        api = self._api_de(self._utilisateur('dehors', role_legacy='normal'))
        temoin = api.get(URL, {'liste': 'faites', 'owner': '999999'})
        self.assertEqual(temoin.status_code, 200, temoin.data)
        self.assertEqual(temoin.data['raison'], 'hors_role')
        for requete, erreurs in (
                ({'liste': 'inventee'}, {'liste': cl.MESSAGE_LISTE}),
                ({'liste': ''}, {'liste': cl.MESSAGE_LISTE}),
                ({'liste': 'faites', 'page': '0'}, {'page': cl.MESSAGE_PAGE}),
                ({'liste': 'inventee', 'page': '0'},
                 {'liste': cl.MESSAGE_LISTE, 'page': cl.MESSAGE_PAGE})):
            for role, client in (('dedans', self.api), ('hors_role', api)):
                with self.subTest(requete=requete, role=role):
                    resp = client.get(URL, requete)
                    self.assertEqual(resp.status_code, 400, resp.data)
                    self.assertEqual(resp.data['erreurs'], erreurs)


class IsolationDesListesTests(_JeuDesListes):
    """L5S-278 — deux sociétés, deux portées : aucune liste, à aucune page, ne
    montre une fiche de l'autre société ni hors de la portée du lecteur."""

    def _restreint(self, nom):
        role = Role.objects.create(
            company=self.company, nom=f'Soi {nom} {self.n}',
            permissions=['crm_voir', 'records_scope_soi'], est_systeme=False)
        return self._utilisateur(nom, role=role, role_legacy='responsable')

    def _peupler(self, proprietaire):
        """Toutes les listes, plus une deuxième page de ``faites`` ; rend les
        fiches de ``proprietaire``."""
        self._dossiers(proprietaire)
        lead = self._lead(owner=proprietaire)
        for _ in range(cl.PAR_PAGE + 5):
            self._fait(lead, _jour(-4))
        return set(Lead.objects.filter(owner=proprietaire)
                   .values_list('pk', flat=True))

    def _autre_societe(self):
        """Le même jeu dans une seconde société : ``(responsable, fiches)``."""
        company, acteur = self.company, self.acteur
        self.company = Company.objects.create(
            nom=f'Cockpit controle voisine {self.n}',
            slug=f'cockpit-controle-voisine-{self.n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = etranger = self._utilisateur(
            'voisine', role_legacy='responsable')
        fiches = self._peupler(etranger)
        self.company, self.acteur = company, acteur
        return etranger, fiches

    def test_aucune_liste_ne_sort_de_la_societe_ni_de_la_portee(self):
        moi, collegue = self._restreint('soi'), self._restreint('pair')
        miennes, siennes = self._peupler(moi), self._peupler(collegue)
        etranger, etrangeres = self._autre_societe()
        lecteurs = (
            ('soi', moi, miennes, 'mes_dossiers'),
            ('collegue', collegue, siennes, 'mes_dossiers'),
            ('voisine', etranger, etrangeres, 'toute_la_societe'),
            ('societe', self.acteur, miennes | siennes, 'toute_la_societe'))
        for nom, user, permises, portee in lecteurs:
            api = self._api_de(user)
            controle = api.get(URL).data
            self.assertEqual(controle['portee'], portee, nom)
            nombres = self._nombres(controle)
            for cle in cl.LISTES:
                with self.subTest(lecteur=nom, liste=cle):
                    total, lignes = self._toutes_les_lignes({}, cle, api)
                    vues = {ligne['lead'] for ligne in lignes}
                    self.assertTrue(vues)
                    self.assertEqual(vues - permises, set())
                    self.assertEqual((total, len(lignes)),
                                     (nombres[cle], nombres[cle]))
        for cle in cl.LISTES:
            with self.subTest(owner_hors_portee=cle):
                resp = self._api_de(moi).get(
                    URL, {'liste': cle, 'owner': collegue.pk})
                self.assertEqual(resp.status_code, 404, resp.data)


class BudgetDesListesTests(_JeuDesListes):
    """L5S-278 — le nombre de requêtes d'une page ne suit pas la base."""

    def _requetes(self):
        comptes = {}
        for cle in cl.LISTES:
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get(URL, {'liste': cle})
            self.assertEqual(resp.status_code, 200, resp.data)
            comptes[cle] = (len(ctx.captured_queries),
                            len(resp.data['liste']['lignes']),
                            resp.data['liste']['total'])
        return comptes

    def test_budget_d_une_page_de_chaque_liste(self):
        for _ in range(cl.PAR_PAGE):
            self._dossiers(self.acteur)
        self._requetes()  # échauffement
        pleine = self._requetes()
        for _ in range(30):
            self._dossiers(self.acteur)
        grosse = self._requetes()
        for cle in cl.LISTES:
            with self.subTest(liste=cle):
                self.assertEqual(pleine[cle][1], cl.PAR_PAGE)
                self.assertEqual(grosse[cle][1], cl.PAR_PAGE)
                self.assertGreater(grosse[cle][2], pleine[cle][2])
                # Mesuré : une page d'étapes lit ses lignes en une requête de
                # plus que les listes d'exceptions, déjà lues pour le nombre.
                attendu = 38 if cle in cl.SORTS else 37
                self.assertEqual((pleine[cle][0], grosse[cle][0]),
                                 (attendu, attendu))


class ReperesDesPourcentagesTests(_BaseControle):
    """L5S-079 — ``repere`` à côté de chaque ``a_temps_pct``."""

    def _reperes(self, **kw):
        controle = self._controle(**kw)
        ligne = next(ligne for ligne in controle['par_commercial']
                     if ligne['id'] == self.acteur.pk)
        return controle['verdict']['repere'], ligne['repere']

    def test_dix_neuf_cas_ne_suffisent_pas_vingt_suffisent(self):
        lead = self._lead()
        self._suivi(lead)
        for _ in range(19):
            self._fait(lead, _jour(-2))
        attendu = {'cas': 19, 'precedent': None, 'assez_de_cas': False}
        self.assertEqual(self._reperes(), (attendu, attendu))
        self._fait(lead, _jour(-2))
        attendu = {'cas': 20, 'precedent': None, 'assez_de_cas': True}
        self.assertEqual(self._reperes(), (attendu, attendu))

    def test_le_repere_de_chaque_type_d_etape(self):
        """Dix-neuf appels et vingt messages : chaque type a SON dénominateur
        et SA période d'avant, calée sur les mêmes jours ouvrés."""
        lead = self._lead()
        self._suivi(lead)
        message = {'canal': RelanceEtape.Canal.WHATSAPP}
        for _ in range(19):
            self._fait(lead, _jour(-2))
        for _ in range(20):
            self._fait(lead, _jour(-2), **message)
        self._fait(lead, _jour(-15))
        self._fait(lead, _jour(-16), le=_jour(-14))
        lignes = {ligne['type_etape']: (ligne['a_temps_pct'], ligne['repere'])
                  for ligne in self._controle()['par_type']}
        self.assertEqual(lignes, {
            'contact_appel': (100.0, {
                'cas': 19, 'precedent': 50.0, 'assez_de_cas': False}),
            'contact_message': (100.0, {
                'cas': 20, 'precedent': None, 'assez_de_cas': True})})

    def test_la_periode_d_avant_de_chacun(self):
        """Le verdict lit la portée ; chaque ligne, les dossiers de sa personne
        — même avec ``owner``, qui ne filtre pas le tableau."""
        autre = self._utilisateur('autre', role_legacy='responsable')
        mien, sien = self._lead(), self._lead(owner=autre)
        for lead in (mien, sien):
            self._suivi(lead)
            self._fait(lead, _jour(-2))
            self._fait(lead, _jour(-15))
        self._fait(mien, _jour(-16), le=_jour(-14))
        for owner, du_verdict in ((None, 66.7), (autre.pk, 100.0)):
            with self.subTest(owner=owner):
                controle = self._controle(owner=owner)
                verdict = controle['verdict']
                self.assertEqual(verdict['repere']['precedent'], du_verdict)
                self.assertEqual(verdict['precedent_a_temps_pct'], du_verdict)
                self.assertEqual(
                    {ligne['id']: ligne['repere']['precedent']
                     for ligne in controle['par_commercial']},
                    {self.acteur.pk: 50.0, autre.pk: 100.0})

    def test_la_periode_d_avant_a_la_meme_longueur(self):
        """Sur 14 jours sans férié : quatorze jours et dix jours ouvrés de
        chaque côté ; la veille de la période d'avant n'y est pas."""
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-27))                     # premier jour d'avant
        self._fait(lead, _jour(-28), le=_jour(-26))      # un jour trop tôt
        self.assertEqual(
            self._controle()['verdict']['repere']['precedent'], 100.0)
        for debut, fin in ((-13, 0), (-27, -14)):
            jours = [_jour(d) for d in range(debut, fin + 1)]
            self.assertEqual(len(jours), 14)
            self.assertEqual(sum(j.weekday() < 5 for j in jours), 10)


class PeriodePrecedenteTests(_BaseControle):
    """Besoin 2 de l'écran Contrôle — ``periode_precedente`` : les mêmes
    nombres, sur les quatorze jours d'avant (``_jour(-27)`` à ``_jour(-14)``)."""

    def _avant(self, **kw):
        return self._controle(**kw)['periode_precedente']

    def test_chaque_etape_est_comptee_dans_sa_periode(self):
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-27))
        self._fait(lead, _jour(-14))
        self._fait(lead, _jour(-28))                     # un jour trop tôt
        self._fait(lead, _jour(-13))                     # période courante
        self._fait(lead, _jour(-15), outcome='non_joint')
        for retiree_le in (-20, -2):
            etape = self._etape(
                lead, _jour(-20), statut=RelanceEtape.Statut.ANNULEE)
            RelanceEtape.objects.filter(pk=etape.pk).update(
                traite_le=_a(retiree_le, 10))
        controle = self._controle()
        avant, courant = (controle['periode_precedente'],
                          controle['verdict']['comptes'])
        self.assertEqual((avant['du'], avant['au']),
                         (_jour(-27).isoformat(), _jour(-14).isoformat()))
        self.assertEqual(
            {cle: n for cle, n in avant['comptes'].items() if n},
            {'total': 4, 'faites': 2, 'tentees_sans_joindre': 1, 'retirees': 1})
        self.assertEqual((courant['faites'], courant['retirees']), (1, 1))

    def test_les_arrivees_et_leur_premier_contact(self):
        for jours, minutes in ((-15, 30), (-15, 50), (-2, 10)):
            lead = self._lead(cree_le=_a(jours, 10))
            Lead.objects.filter(pk=lead.pk).update(
                first_contacted_at=_a(jours, 10)
                + datetime.timedelta(minutes=minutes))
        controle = self._controle()
        self.assertEqual(controle['periode_precedente']['premier_contact'], {
            'nouveaux': 2, 'dans_le_delai': 2, 'mediane_minutes': 40})
        self.assertEqual(controle['premier_contact']['nouveaux'], 1)
        self.assertEqual(controle['premier_contact']['mediane_minutes'], 10)

    def test_les_resultats_ne_comptent_pas_la_periode_courante(self):
        from apps.visites.models import VisiteTerrain

        lead = self._lead()
        self._suivi(lead)
        for jours in (-20, -1):
            visite = VisiteTerrain.objects.create(
                company=self.company, lead=lead, date_prevue=_jour(4))
            VisiteTerrain.objects.filter(pk=visite.pk).update(
                created_at=_a(jours, 10))
        controle = self._controle()
        vide = {'devis_envoyes': 0, 'devis_acceptes': 0}
        self.assertEqual(controle['resultats'],
                         {'visites_planifiees': 1, **vide})
        self.assertEqual(controle['periode_precedente']['resultats'],
                         {'visites_planifiees': 1, **vide})

    def test_les_passages_au_froid_des_sept_jours_d_avant(self):
        autre = self._utilisateur('autre-froid', role_legacy='responsable')
        for jours, owner in ((-6, self.acteur), (-7, self.acteur),
                             (-13, autre), (-14, self.acteur)):
            lead = self._lead(stage=stages.COLD, owner=owner)
            note = journaliser_mise_au_froid(lead, 'réveils sans réponse')
            LeadActivity.objects.filter(pk=note.pk).update(
                created_at=_a(jours, 10))
        controle = self._controle()
        self.assertEqual(controle['exceptions']['mises_au_froid']['total'], 1)
        self.assertEqual(controle['periode_precedente']['mises_au_froid'], 2)
        self.assertEqual(self._avant(owner=autre.pk)['mises_au_froid'], 1)

    def _ouvres(self, du, au):
        from apps.notifications.calendar_utils import jours_ouvres_entre
        du, au = (datetime.date.fromisoformat(x) for x in (du, au))
        self.assertLessEqual(du, au)
        return len(jours_ouvres_entre(self.company, du, au))

    def test_trente_jours_contre_autant_de_jours_ouvres(self):
        avant = self._avant(jours=30)
        courant = self._ouvres(_jour(-29).isoformat(), _jour(0).isoformat())
        self.assertEqual(avant['au'], _jour(-30).isoformat())
        self.assertEqual(self._ouvres(avant['du'], avant['au']), courant)

    def test_un_ferie_d_avant_fait_reculer_le_debut(self):
        from apps.notifications.models import Holiday

        # Le mardi 15/09 : dans la période d'avant, qui finit le 16/09.
        Holiday.objects.create(
            company=self.company, date=_jour(-15), nom='Férié essai',
            recurrent_annuel=False)
        lead = self._lead()
        self._suivi(lead)
        self._fait(lead, _jour(-28))
        avant = self._avant()
        # Un mercredi de plus : le 02/09 remplace le 15/09.
        self.assertEqual(avant['du'], _jour(-28).isoformat())
        self.assertEqual(self._ouvres(avant['du'], avant['au']), 10)
        self.assertEqual(avant['comptes']['faites'], 1)

    def test_un_ferie_de_la_periode_courante_la_raccourcit(self):
        from apps.notifications.models import Holiday

        Holiday.objects.create(
            company=self.company, date=_jour(-2), nom='Férié essai',
            recurrent_annuel=False)
        avant = self._avant()
        self.assertGreater(avant['du'], _jour(-27).isoformat())
        self.assertEqual(self._ouvres(avant['du'], avant['au']), 9)

    def test_le_controle_vide_n_annonce_aucune_periode(self):
        from apps.crm.controle_suivi import controle_vide

        self.assertIsNone(controle_vide('hors_role')['periode_precedente'])


class SansResponsableTests(_BaseControle):
    """Besoin 6 de l'écran — la ligne « Sans responsable » et les jours ouvrés."""

    def test_la_ligne_complete_la_somme_des_retards(self):
        self._etape(self._lead(), _jour(-2))
        self.assertIsNone(self._controle()['sans_responsable'])
        for _ in range(2):
            lead = self._lead()
            self._etape(lead, _jour(-3))
            Lead.objects.filter(pk=lead.pk).update(owner=None)
        controle = self._controle()
        ligne = controle['sans_responsable']
        self.assertEqual(
            (ligne['id'], ligne['nom'], ligne['du'], ligne['ouvert'],
             ligne['en_retard_actuel']),
            (None, cs.SANS_RESPONSABLE, 2, 2, 2))
        self.assertEqual(set(ligne), set(controle['par_commercial'][0]))
        self.assertNotIn(None, [x['id'] for x in controle['par_commercial']])
        self.assertEqual(
            ligne['en_retard_actuel']
            + sum(x['en_retard_actuel'] for x in controle['par_commercial']),
            controle['exceptions']['en_retard']['total'])

    def test_les_jours_ouvres_sont_ceux_du_suivi(self):
        controle = self._controle()
        with frozen(GEL):
            suivi = self.api.get(
                '/api/django/crm/relance-etapes/suivi/',
                {'date_debut': _jour(0), 'date_fin': _jour(0)})
        self.assertEqual(controle['jours_ouvres'], suivi.data['jours_ouvres'])
        self.assertEqual(len(controle['jours_ouvres']), 10)


class RappelManuelTests(_BaseControle):
    """D-SUIVI-24 — une fiche dont le seul retard est un rappel posé à la main
    est « en retard » partout : contrôle, file « maintenant », équipe."""

    def _fiche(self, jour=-5, **champs):
        lead = self._lead()
        Lead.objects.filter(pk=lead.pk).update(
            relance_date=_jour(jour), **champs)
        return lead

    def _file(self, **params):
        with frozen(GEL):
            resp = self.api.get('/api/django/crm/relance-etapes/',
                                {'scope': 'all', **params})
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data

    def test_le_controle_et_la_file_la_montrent(self):
        sans_etape = self._fiche()
        avec_suite = self._fiche(-2)
        self._etape(avec_suite, _jour(3))
        deja_en_retard = self._fiche()
        self._etape(deja_en_retard, _jour(-1))
        du_jour = self._fiche(-1)
        self._etape(du_jour, _jour(0))
        # Un suivi arrêté laisse sa date sur la fiche : ce n'est pas un rappel.
        arretee = self._fiche(-4)
        self._etape(arretee, _jour(-4),
                    statut=RelanceEtape.Statut.ANNULEE)
        for jour, champs in ((0, {}), (-3, {'stage': stages.COLD}),
                             (-3, {'stage': stages.SIGNED}),
                             (-3, {'perdu': True}),
                             (-3, {'ne_plus_contacter': True}),
                             (-3, {'is_archived': True}),
                             (-3, {'company': Company.objects.create(
                                 nom='Voisine', slug='rappel-voisine')})):
            self._fiche(jour, **champs)

        bloc = self._controle()['exceptions']['en_retard']
        self.assertEqual(bloc['total'], 4)
        self.assertEqual(
            [(x['lead'], x['etape'] is None) for x in bloc['lignes']],
            [(sans_etape.pk, True), (avec_suite.pk, True),
             (deja_en_retard.pk, False), (du_jour.pk, True)])
        rappel, etape = bloc['lignes'][0], bloc['lignes'][2]
        self.assertEqual(set(rappel), set(etape))
        self.assertEqual(
            (rappel['libelle'], rappel['due_date'], rappel['jours_de_retard']),
            (cs.LIBELLE_RAPPEL_MANUEL, _jour(-5).isoformat(), 3))

        data = self._file()
        self.assertEqual(data['count'], 2)
        # ``du_jour`` a déjà sa ligne dans la file.
        self.assertEqual(
            [(x['lead'], x['jours_ouvres_retard'])
             for x in data['file']['rappels_manuels']],
            [(sans_etape.pk, 3), (avec_suite.pk, 2)])
        # La file dit LE nombre du contrôle, et ce qui le compose.
        self.assertEqual(data['file']['en_retard'], {
            'total': bloc['total'], 'etapes': 1,
            'rappels_manuels': bloc['rappels_manuels']})
        self.assertEqual(bloc['rappels_manuels'], 3)
        autre = self._utilisateur('autre')
        self.assertEqual(
            self._file(owner=autre.pk)['file']['rappels_manuels'], [])

    def test_chaque_ligne_dit_l_etape_du_pipeline(self):
        """Sans elle, l'écran offrait « Classer » sur une fiche signée."""
        attendus = {self._fiche().pk: stages.CONTACTED}
        for stage in (stages.SIGNED, stages.QUOTE_SENT):
            lead = self._lead(stage=stage)
            self._etape(lead, _jour(-2))
            attendus[lead.pk] = stage
        exceptions = self._controle()['exceptions']
        self.assertEqual(
            {x['lead']: x['lead_stage']
             for x in exceptions['en_retard']['lignes']}, attendus)
        for cle, bloc in exceptions.items():
            for ligne in bloc['lignes']:
                self.assertIn('lead_stage', ligne, cle)
        [rappel] = self._file()['file']['rappels_manuels']
        self.assertEqual(rappel['lead_stage'], stages.CONTACTED)

    def test_l_equipe_compte_le_meme_nombre(self):
        from apps.crm.cockpit_equipe import (
            _rappels_manuels, _relances_en_retard)

        self._fiche()
        self._etape(self._lead(), _jour(-1))
        with frozen(GEL):
            equipe = _relances_en_retard(self.company, [self.acteur.pk])
        [ligne] = self._controle()['par_commercial']
        self.assertEqual(
            (equipe, ligne['en_retard_actuel']), ({self.acteur.pk: 2}, 2))
        with frozen(GEL):
            self.assertEqual(
                _rappels_manuels(self.company, [self.acteur.pk]),
                {self.acteur.pk: 1})

    def test_une_etape_en_retard_compte_quel_que_soit_son_groupe(self):
        """« Le client nous attend » passe devant « En retard » : le groupe
        en compte une de moins, ``file.en_retard`` non."""
        for jours in (-2, -3):
            etape = self._etape(self._lead(), _jour(jours))
        RelanceEtape.objects.filter(pk=etape.pk).update(
            rappel_convenu_le=etape.due_date)
        file = self._file()['file']
        self.assertEqual(
            {g['cle']: g['compte'] for g in file['groupes']},
            {'client_attend': 1, 'en_retard': 1})
        self.assertEqual(
            (file['en_retard']['total'],
             self._controle()['exceptions']['en_retard']['total']), (2, 2))


class DateDOrigineTests(_BaseControle):
    """L5S-081 — ``nb_reports`` et ``prevu_au_depart`` sur toute liste."""

    def test_une_etape_reportee_deux_fois_garde_sa_premiere_date(self):
        etape = self._etape(self._lead(), _jour(-2))
        jamais = self._etape(self._lead(), _jour(-1))
        for jour in (_jour(1), _jour(2)):
            resp = self.api.post(
                f'/api/django/crm/relance-etapes/{etape.pk}/reporter/',
                {'due_at': _a((jour - AUJOURDHUI).days, 11).isoformat()},
                format='json')
            self.assertEqual(resp.status_code, 200, resp.data)
        # Relue une fois l'échéance repoussée dépassée : elle est en retard.
        controle = self._controle(maintenant=GEL + datetime.timedelta(days=5))
        lignes = {
            cle: {ligne['etape']: (ligne['nb_reports'], ligne['prevu_au_depart'])
                  for ligne in controle['exceptions'][cle]['lignes']}
            for cle in ('en_retard', 'reports')}
        origine = (2, _jour(-2).isoformat())
        self.assertEqual(lignes['en_retard'], {
            etape.pk: origine, jamais.pk: (0, _jour(-1).isoformat())})
        self.assertEqual(lignes['reports'], {etape.pk: origine})

    def test_une_origine_perdue_n_est_pas_inventee(self):
        etape = self._etape(self._lead(), _jour(-2), nb_reports=1)
        RelanceEtape.objects.filter(pk=etape.pk).update(due_initial_at=None)
        [ligne] = self._controle()['exceptions']['en_retard']['lignes']
        self.assertEqual((ligne['nb_reports'], ligne['prevu_au_depart']),
                         (1, None))

    def test_la_date_est_aussi_dans_la_liste_ouverte(self):
        self._fait(self._lead(), _jour(-3))
        resp = self.api.get(URL, {'liste': 'faites'})
        self.assertEqual(resp.status_code, 200, resp.data)
        [ligne] = resp.data['liste']['lignes']
        self.assertEqual((ligne['nb_reports'], ligne['prevu_au_depart']),
                         (0, _jour(-3).isoformat()))


class FroidAvantRegleTests(_BaseControle):
    """D-SUIVI-29 — les fiches rangées au Froid sans raison écrite avant le
    28/12/2026 : à part, jamais « sans suite », sans raison inventée."""

    def _passe_au_froid(self, quand, **champs):
        lead = self._lead(stage=stages.COLD, **champs)
        note = LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.acteur,
            kind=LeadActivity.Kind.MODIFICATION, field='stage',
            old_value=stages.STAGE_LABELS[stages.CONTACTED],
            new_value=stages.STAGE_LABELS[stages.COLD])
        LeadActivity.objects.filter(pk=note.pk).update(created_at=quand)
        return lead

    def _exceptions(self, **kw):
        return self._controle(**kw)['exceptions']

    def test_servies_a_part_et_jamais_sans_suite(self):
        recente = self._passe_au_froid(_instant(_jour(-3)))
        ancienne = self._passe_au_froid(_instant(_jour(-20)))
        muette = self._lead(stage=stages.COLD)
        oubliee = self._lead()
        exceptions = self._exceptions()
        bloc = exceptions['froid_avant_regle']
        self.assertEqual(bloc['total'], 3)
        self.assertEqual(
            [(x['lead'], x['date']) for x in bloc['lignes']],
            [(ancienne.pk, _jour(-20).isoformat()),
             (recente.pk, _jour(-3).isoformat()), (muette.pk, None)])
        self.assertTrue(all('raison' not in x for x in bloc['lignes']))
        self.assertEqual(
            [x['lead'] for x in exceptions['sans_prochaine_etape']['lignes']],
            [oubliee.pk])
        self.assertEqual(exceptions['mises_au_froid']['total'], 0)

    def test_ce_qui_n_y_est_pas(self):
        avec_raison = self._passe_au_froid(_instant(_jour(-3)))
        journaliser_mise_au_froid(avec_raison, RAISON_FROID_REVEILS)
        self._passe_au_froid(_instant(_jour(-3)), parc_raison='budget')
        self._passe_au_froid(_instant(_jour(-3)), perdu=True)
        self._passe_au_froid(_instant(_jour(-3)), ne_plus_contacter=True)
        self._etape(self._passe_au_froid(_instant(_jour(-3))), _jour(2))
        self.assertEqual(self._exceptions()['froid_avant_regle']['total'], 0)

    def test_la_regle_commence_le_28_decembre(self):
        veille = self._passe_au_froid(
            _instant(datetime.date(2026, 12, 27), 23, 59))
        self._passe_au_froid(_instant(datetime.date(2026, 12, 28), 0))
        self.assertEqual(
            [x['lead'] for x in
             self._exceptions()['froid_avant_regle']['lignes']], [veille.pk])

    def test_elle_ne_pese_sur_aucun_niveau_et_s_ouvre(self):
        avant = self._controle()['verdict']['niveau']
        lead = self._passe_au_froid(_instant(_jour(-3)))
        servi = self._controle(ouverte=('froid_avant_regle', 1))
        self.assertEqual(servi['verdict']['niveau'], avant)
        self.assertEqual(
            (servi['liste']['total'],
             [x['lead'] for x in servi['liste']['lignes']]), (1, [lead.pk]))

    def test_une_autre_societe_ne_voit_rien(self):
        self._passe_au_froid(_instant(_jour(-3)))
        autre = Company.objects.create(
            nom=f'Froid autre {self.n}', slug=f'froid-autre-{self.n}')
        voisin = User.objects.create_user(
            username=f'froid-{self.n}-voisin', password='x',
            role_legacy='responsable', company=autre)
        controle = cs.controle_suivi(autre, voisin)
        self.assertEqual(
            controle['exceptions']['froid_avant_regle']['total'], 0)

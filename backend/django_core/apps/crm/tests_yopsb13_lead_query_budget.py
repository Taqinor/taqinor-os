"""YOPSB13 — budget de requêtes sur GET /api/django/crm/leads/ (liste).

Couvre : le nombre de requêtes SQL exécutées par la liste des leads ne doit
PAS grandir avec le nombre de lignes (O(1), pas O(n)) — peuple 10 puis 25
leads (avec owner + client + devis liés, exactement ce que LeadSerializer
touche via owner_nom/owner_poste/owner_avatar/client_nom/devis) et vérifie
que le compte de requêtes ne bouge pas. Casser volontairement le
select_related/prefetch_related de LeadViewSet (apps/crm/views.py) fait
échouer ce test — c'est le contrat de la garde N+1 (YOPSB13)."""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client, Lead
from apps.crm.stages import COLD, SIGNED, STAGES
from core.dates import aujourd_hui_local
from core.test_utils import AssertQueryBudgetMixin

User = get_user_model()
LEADS_URL = '/api/django/crm/leads/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class LeadListQueryBudgetTests(AssertQueryBudgetMixin, TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Budget SARL')
        self.owner = User.objects.create_user(
            username='budget_owner', password='x', role_legacy='admin',
            company=self.company)
        self.api = _api(self.owner)
        # Pré-chauffe le cache ContentType : LeadViewSet.list() appelle
        # ContentType.objects.get_for_model(Lead) (next_activity_map), mis en
        # cache PROCESS-WIDE au 1er appel. Sans ça, le tout premier GET-avec-
        # leads porte cette requête unique (11) alors que le 2e ne l'a plus
        # (10), simulant une croissance. On mesure ainsi le régime permanent
        # (la vraie garde N+1), pas ce coût de cache unique.
        from django.contrib.contenttypes.models import ContentType
        ContentType.objects.get_for_model(Lead)

    def _seed_leads(self, count, start=0):
        for i in range(start, start + count):
            client = Client.objects.create(
                company=self.company, nom=f'Client{i}', prenom='Test')
            lead = Lead.objects.create(
                company=self.company, nom=f'Lead{i}', owner=self.owner,
                client=client)
            # get_devis() itère obj.devis.order_by(...) — au moins un devis
            # par lead pour exercer réellement le prefetch_related('devis').
            # `start` décale la référence : le 2e appel (croissance 10→25) ne
            # doit PAS réutiliser BUDGET-0000..0009 (collision unique company+ref).
            from apps.ventes.models import Devis
            Devis.objects.create(
                company=self.company, lead=lead, client=client,
                created_by=self.owner, reference=f'BUDGET-{i:04d}')

    def test_query_count_does_not_grow_with_row_count(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        self._seed_leads(10)
        with CaptureQueriesContext(connection) as ctx_10:
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)
        count_at_10 = len(ctx_10.captured_queries)

        self._seed_leads(15, start=10)  # total 25
        with CaptureQueriesContext(connection) as ctx_25:
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)
        count_at_25 = len(ctx_25.captured_queries)

        self.assertEqual(
            count_at_10, count_at_25,
            'Le nombre de requêtes a grandi avec le nombre de lignes '
            '(N+1) — vérifier select_related/prefetch_related sur '
            'LeadViewSet.queryset (owner, client, devis).')

    def test_query_count_stays_within_fixed_budget(self):
        """Plafond absolu (pas seulement « ne grandit pas ») — attrape aussi
        un N+1 introduit dès la toute première ligne."""
        self._seed_leads(10)
        with self.assertMaxQueries(15):
            resp = self.api.get(LEADS_URL)
        self.assertEqual(resp.status_code, 200)


class ProchaineActiviteDepartageTests(TestCase):
    """PEM26 — deux activités ouvertes le même jour : la première créée sort
    toujours, sur la liste comme sur la fiche. Sans départage, PostgreSQL rend
    la dernière ligne réécrite et la sortie change d'une lecture à l'autre."""

    def test_meme_jour_la_premiere_sort_avant_et_apres_une_ecriture(self):
        from apps.crm.serializers import LeadSerializer
        from apps.crm.views import LeadViewSet
        from apps.records.models import Activity, ActivityType

        company = Company.objects.create(slug='depart-co', nom='Départage')
        lead = Lead.objects.create(company=company, nom='Essai', stage='NEW')
        genre = ActivityType.objects.create(company=company, nom='Appel essai')
        ct = ContentType.objects.get_for_model(Lead)
        premiere, _seconde = [
            Activity.objects.create(
                company=company, content_type=ct, object_id=lead.pk,
                activity_type=genre, summary=resume,
                due_date=datetime.date(2027, 1, 4))
            for resume in ('Première', 'Seconde')]

        def lire():
            fiche = LeadSerializer(lead, context={}).get_next_activity(lead)
            return (LeadViewSet._next_activity_map([lead])[lead.pk].pk,
                    fiche['summary'])

        # Le plan est un choix du planificateur. Par l'index, la ligne réécrite
        # garde sa place et le défaut se cache ; en lisant la table, il se voit.
        with connection.cursor() as curseur:
            curseur.execute('SET LOCAL enable_indexscan = off')
            curseur.execute('SET LOCAL enable_bitmapscan = off')
        attendu = (premiere.pk, 'Première')
        self.assertEqual(lire(), attendu)
        premiere.save()  # la ligne est réécrite en fin de table
        self.assertEqual(lire(), attendu)


class _BaseCompteurs(TestCase):
    """Des leads mélangés : étapes, archivés, perdus, opposés, sans
    responsable, rappels passés / du jour / à venir, deux sociétés."""

    URL = '/api/django/crm/leads/compteurs/'

    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        self.company = Company.objects.create(
            nom='Compteurs SARL', slug='l5f022')
        self.autre = Company.objects.create(
            nom='Voisine SARL', slug='l5f022-autre')
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        self.commercial, self.collegue = [
            User.objects.create_user(
                username=nom, password='x', company=self.company, role=role)
            for nom in ('l5f022-com', 'l5f022-collegue')]
        self.direction = User.objects.create_user(
            username='l5f022-dir', password='x', role_legacy='admin',
            company=self.company)

    def _semer(self, nombre, company=None, debut=0):
        # Loin du jour (30 jours) : le seuil de « en retard » (jours ouvrés)
        # ne peut pas déplacer une ligne d'un week-end à l'autre.
        aujourdhui = aujourd_hui_local()
        rappels = (None, aujourdhui - datetime.timedelta(days=30), aujourdhui,
                   aujourdhui + datetime.timedelta(days=30))
        etapes = STAGES[:-1]  # la dernière reste vide : elle doit rendre 0
        for i in range(debut, debut + nombre):
            lead = Lead.objects.create(
                company=company or self.company, nom=f'Prospect {i}')
            Lead.objects.filter(pk=lead.pk).update(
                owner=(self.commercial, self.collegue, None)[i % 3],
                stage=etapes[i % len(etapes)],
                is_archived=i % 7 == 0,
                perdu=i % 5 == 0,
                ne_plus_contacter=i % 11 == 0,
                relance_date=rappels[(i // 2) % 4],
                canal=(Lead.Canal.META_ADS, Lead.Canal.REFERENCE)[(i // 3) % 2],
                type_installation=(
                    Lead.TypeInstallation.RESIDENTIEL,
                    Lead.TypeInstallation.AGRICOLE)[(i // 4) % 2],
                ville=('Casablanca', 'Rabat')[(i // 5) % 2])

    def _lire(self, user, **params):
        resp = _api(user).get(self.URL, params)
        self.assertEqual(resp.status_code, 200, getattr(resp, 'data', resp))
        return resp.data

    def _attendu(self, garder=lambda lead: True, archived=None):
        """Le même compte, fait en Python sur les mêmes leads."""
        aujourdhui = aujourd_hui_local()
        leads = [x for x in Lead.objects.filter(company=self.company)
                 if garder(x)]
        liste = [x for x in leads
                 if archived == 'all'
                 or x.is_archived == (archived == 'only')]
        vivants = [x for x in liste if not x.is_archived]
        return {
            'total': len(liste),
            'par_etape': {
                etape: sum(x.stage == etape for x in liste)
                for etape in STAGES},
            'archives': sum(x.is_archived for x in leads),
            'fiches_masquees': sum(
                x.is_archived or x.perdu or x.ne_plus_contacter
                or x.stage in (COLD, SIGNED) for x in leads),
            'perdus': sum(x.perdu for x in liste),
            'opposes': sum(x.ne_plus_contacter for x in liste),
            'perdus_ou_opposes': sum(
                x.perdu or x.ne_plus_contacter for x in liste),
            'sans_responsable': sum(x.owner_id is None for x in liste),
            'en_retard': sum(
                x.relance_date is not None and x.relance_date < aujourdhui
                for x in vivants),
            'aujourdhui': sum(x.relance_date == aujourdhui for x in vivants),
        }


class LeadCompteursTests(_BaseCompteurs):
    """L5F-022 — ``GET crm/leads/compteurs/``."""

    def setUp(self):
        super().setUp()
        self._semer(60)
        self._semer(9, company=self.autre, debut=100)

    def test_chaque_nombre_egale_le_compte_en_python(self):
        attendu = self._attendu()
        recu = self._lire(self.direction)
        self.assertEqual(recu, attendu)
        # Le jeu de données exerce vraiment chaque nombre.
        for cle in attendu:
            self.assertTrue(attendu[cle], cle)
        self.assertEqual(list(recu['par_etape']), list(STAGES))
        self.assertEqual(recu['par_etape'][STAGES[-1]], 0)

    def test_fiche_masquee_pour_deux_raisons_comptee_une_fois(self):
        """L5F-299 — perdue ET « ne plus contacter » (et même Froid et
        archivée) : une seule fiche masquée, quel que soit ``?archived=``."""
        Lead.objects.all().delete()
        for i, champs in enumerate((
                {}, {'perdu': True, 'ne_plus_contacter': True},
                {'perdu': True, 'ne_plus_contacter': True, 'stage': COLD,
                 'is_archived': True},
                {'stage': SIGNED}, {'ne_plus_contacter': True})):
            lead = Lead.objects.create(company=self.company, nom=f'Cas {i}')
            Lead.objects.filter(pk=lead.pk).update(**champs)
        for archived in (None, 'all', 'only'):
            with self.subTest(archived=archived):
                params = {'archived': archived} if archived else {}
                recu = self._lire(self.direction, **params)
                self.assertEqual(recu['fiches_masquees'], 4)
        recu = self._lire(self.direction)
        self.assertEqual((recu['perdus'], recu['opposes']), (1, 2))
        # Hors « À traiter » : 2 fiches masquées dans la liste, jamais 3.
        self.assertEqual(recu['perdus_ou_opposes'], 2)
        self.assertEqual(self._lire(
            self.direction, archived='all')['perdus_ou_opposes'], 3)

    def test_un_commercial_ne_compte_que_les_siens(self):
        attendu = self._attendu(lambda x: x.owner_id == self.commercial.pk)
        self.assertEqual(self._lire(self.commercial), attendu)
        self.assertEqual(attendu['sans_responsable'], 0)
        self.assertLess(attendu['total'], self._attendu()['total'])

    def test_sans_droit_de_lecture_crm_refuse(self):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Sans CRM', permissions=[])
        inconnu = User.objects.create_user(
            username='l5f022-rien', password='x', company=self.company,
            role=role)
        self.assertEqual(_api(inconnu).get(self.URL).status_code, 403)


class LeadCompteursBudgetTests(AssertQueryBudgetMixin, _BaseCompteurs):
    """L5F-023 — même nombre de requêtes avec 5 et 60 leads, et la réponse a
    la forme de l'exemple rangé dans ``contract_samples``."""

    def _mesurer(self, user):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        self._lire(user)  # pré-chauffe les caches de processus
        with CaptureQueriesContext(connection) as ctx:
            self._lire(user)
        return len(ctx.captured_queries)

    def test_meme_nombre_de_requetes_a_5_et_60_leads(self):
        for user in (self.direction, self.commercial):
            with self.subTest(user=user.username):
                Lead.objects.all().delete()
                self._semer(5)
                a_5 = self._mesurer(user)
                self._semer(55, debut=5)
                self.assertEqual(self._mesurer(user), a_5)
                with self.assertMaxQueries(a_5):
                    self._lire(user)

    def test_forme_de_l_exemple_de_contrat(self):
        chemin = (Path(__file__).parent / 'contract_samples'
                  / 'lead_compteurs.json')
        contrat = json.loads(chemin.read_text(encoding='utf-8'))
        self._semer(5)
        recu = self._lire(self.direction)
        for nom in ('exemple', 'exemple_vide'):
            with self.subTest(exemple=nom):
                self.assertEqual(list(contrat[nom]), list(recu))
                self.assertEqual(
                    list(contrat[nom]['par_etape']), list(STAGES))


class LeadCompteursFiltresTests(_BaseCompteurs):
    """L5F-024 — les filtres de la liste qui ont un sens côté serveur."""

    def setUp(self):
        super().setUp()
        self._semer(60)
        self._semer(9, company=self.autre, debut=100)

    def test_chaque_filtre_egale_le_compte_en_python(self):
        cas = (
            ({'ville': 'casablanca'}, lambda x: x.ville == 'Casablanca'),
            ({'owner': self.commercial.pk},
             lambda x: x.owner_id == self.commercial.pk),
            ({'canal': Lead.Canal.META_ADS},
             lambda x: x.canal == Lead.Canal.META_ADS),
            ({'type_installation': Lead.TypeInstallation.AGRICOLE},
             lambda x: x.type_installation == Lead.TypeInstallation.AGRICOLE),
            ({'ville': 'Rabat', 'owner': self.collegue.pk},
             lambda x: (x.ville, x.owner_id) == ('Rabat', self.collegue.pk)),
        )
        for params, garder in cas:
            with self.subTest(**params):
                recu = self._lire(self.direction, **params)
                self.assertEqual(recu, self._attendu(garder))
                self.assertEqual(
                    sum(recu['par_etape'].values()), recu['total'])
                self.assertLess(recu['total'], self._attendu()['total'])

    def test_archives(self):
        for valeur in ('all', 'only'):
            with self.subTest(archived=valeur):
                self.assertEqual(
                    self._lire(self.direction, archived=valeur),
                    self._attendu(archived=valeur))

    def test_le_filtre_ne_sort_pas_de_la_portee(self):
        recu = self._lire(self.commercial, owner=self.collegue.pk)
        self.assertEqual(recu['total'], 0)
        self.assertEqual(recu['archives'], 0)

    def test_responsable_illisible_refuse_en_nommant_le_champ(self):
        resp = _api(self.direction).get(self.URL, {'owner': 'abc'})
        self.assertEqual(resp.status_code, 400)
        self.assertIn('owner', str(resp.data))


class LeadListeParResponsableTests(_BaseCompteurs):
    """Demande 3 du suivi — ``GET crm/leads/?owner=`` lit le responsable comme
    ``compteurs`` ; avant, la liste ignorait le paramètre."""

    LISTE = '/api/django/crm/leads/'

    def setUp(self):
        super().setUp()
        self._semer(60)

    def test_la_liste_rend_les_fiches_du_responsable(self):
        for owner in (self.commercial, self.collegue):
            recu = _api(self.direction).get(
                self.LISTE, {'owner': owner.pk, 'page_size': 100})
            self.assertEqual(recu.status_code, 200, recu.data)
            self.assertEqual(
                {ligne['id'] for ligne in recu.data['results']},
                set(Lead.objects.filter(company=self.company, owner=owner,
                                        is_archived=False)
                    .values_list('pk', flat=True)))
            self.assertEqual(
                recu.data['count'],
                self._lire(self.direction, owner=owner.pk)['total'])

    def test_sans_responsable_liste_et_compteurs(self):
        # Essai 5 — ``owner=__sans__`` répondait 400 : vue vide, nombres à 0.
        recu = _api(self.direction).get(
            self.LISTE, {'owner': '__sans__', 'page_size': 100})
        self.assertEqual(recu.status_code, 200, recu.data)
        orphelins = set(Lead.objects.filter(
            company=self.company, owner=None, is_archived=False)
            .values_list('pk', flat=True))
        self.assertTrue(orphelins)
        self.assertEqual(
            {ligne['id'] for ligne in recu.data['results']}, orphelins)
        self.assertEqual(self._lire(self.direction, owner='__sans__'),
                         self._attendu(lambda x: x.owner_id is None))
        # Un commercial ne voit que ses leads : aucun orphelin.
        siens = _api(self.commercial).get(self.LISTE, {'owner': '__sans__'})
        self.assertEqual((siens.status_code, siens.data['count']), (200, 0))

    def test_la_fiche_sert_la_prochaine_action_de_la_liste(self):
        # Essai 5 — relance dépassée sans étape : la liste dit « en retard ».
        # La fiche reçoit les mêmes champs, donc applique la même règle.
        hier = aujourd_hui_local() - datetime.timedelta(days=30)
        lead = Lead.objects.create(
            company=self.company, nom='Relance sans etape',
            owner=self.commercial, relance_date=hier)
        api = _api(self.direction)
        ligne = next(x for x in api.get(
            self.LISTE, {'search': 'Relance sans etape'}).data['results']
            if x['id'] == lead.pk)
        fiche = api.get(f'{self.LISTE}{lead.pk}/').data
        champs = ('relance_date', 'next_activity', 'prochaine_touche_at',
                  'touche_en_retard', 'jours_ouvres_retard', 'stage', 'perdu')
        self.assertEqual({c: fiche[c] for c in champs},
                         {c: ligne[c] for c in champs})
        self.assertEqual(fiche['relance_date'], hier.isoformat())
        self.assertIsNone(fiche['prochaine_touche_at'])

    def test_la_portee_et_les_bornes_tiennent(self):
        recu = _api(self.commercial).get(self.LISTE, {'owner': self.collegue.pk})
        self.assertEqual((recu.status_code, recu.data['count']), (200, 0))
        for brut in ('0', 'x', str(10 ** 30)):
            recu = _api(self.direction).get(self.LISTE, {'owner': brut})
            self.assertEqual((recu.status_code, 'owner' in recu.data),
                             (400, True), brut)


class LeadCompteursPorteeEtBornesTests(_BaseCompteurs):
    """L5F-299 — même portée que la liste pour chaque rôle, et paramètres
    entiers bornés (400 nommant le champ, jamais un nombre faux)."""

    def setUp(self):
        super().setUp()
        self._semer(30)
        self._semer(9, company=self.autre, debut=100)

    def test_total_egale_la_liste_pour_chaque_role(self):
        for user in (self.direction, self.commercial, self.collegue):
            for archived in ('', 'all', 'only'):
                with self.subTest(user=user.username, archived=archived):
                    liste = _api(user).get(
                        LEADS_URL, {'archived': archived, 'page_size': 200})
                    self.assertEqual(liste.status_code, 200)
                    self.assertEqual(
                        self._lire(user, archived=archived)['total'],
                        liste.data['count'])

    def test_entier_hors_bornes_refuse_en_nommant_le_champ(self):
        for nom in ('owner', 'entite'):
            for valeur in ('0', '-1', str(2 ** 63), '9' * 5000, 'abc', '2.5'):
                with self.subTest(nom=nom, valeur=valeur[:25]):
                    resp = _api(self.direction).get(self.URL, {nom: valeur})
                    self.assertEqual(resp.status_code, 400)
                    self.assertIn(nom, str(resp.data))

    def test_parametre_repete_refuse(self):
        for nom in ('owner', 'entite', 'canal', 'type_installation', 'ville',
                    'archived', 'stage', 'source'):
            with self.subTest(nom=nom):
                resp = _api(self.direction).get(
                    f'{self.URL}?{nom}=1&{nom}=2')
                self.assertEqual(resp.status_code, 400)
                self.assertIn(nom, str(resp.data))

    def test_valeur_vide_et_pagination_sans_effet(self):
        """La route n'est pas paginée : ``page`` / ``limit`` ne sont pas ses
        paramètres, ils ne changent aucun nombre (``page=0`` du fuzz)."""
        attendu = self._lire(self.direction)
        for params in ({'owner': '', 'entite': ''}, {'page': 0},
                       {'limit': 0}, {'page': -1}, {'limit': 'abc'}):
            with self.subTest(**params):
                self.assertEqual(
                    self._lire(self.direction, **params), attendu)


# ── L5F-311 — la liste servie « la plus urgente d'abord » ────────────────────

#: Un mercredi, 10 h au Maroc (UTC+0 depuis le 20/09/2026).
MERCREDI_10H = datetime.datetime(2026, 12, 16, 10, 0, tzinfo=datetime.timezone.utc)
#: Le lundi suivant un week-end : une touche due le dimanche s'y lit autrement.
LUNDI_10H = datetime.datetime(2026, 12, 14, 10, 0, tzinfo=datetime.timezone.utc)

#: Le jeu de leads tel que la liste le sert, réduit aux clés que la règle de
#: l'écran lit, et l'ordre attendu (les noms). L'écran le relit de son côté
#: (``groupesUrgence.js``) : les deux moitiés se comparent au même fichier.
#: Recapture : ``UPDATE_GOLDEN=1 python manage.py test
#: apps.crm.tests_yopsb13_lead_query_budget.LeadListeUrgenceTests``.
_JEU_URGENCE = Path(__file__).resolve().parent / 'golden' / 'liste_urgence.json'
_CLES_ECRAN = (
    'nom', 'stage', 'perdu', 'is_archived', 'relance_date', 'next_activity',
    'prochaine_touche_at', 'touche_en_retard', 'date_creation')


def _ordre_ecran(leads, maintenant):
    """L'ordre de l'écran, transcrit de ``groupesUrgence.js`` (``groupeUrgence``,
    ``echeances``, ``rappelDepasse``, ``trierParUrgence``) et de
    ``sectionsUrgence.js`` : les quatre groupes puis « hors À traiter », dans
    l'ordre reçu. Rend ``(identifiants, {groupe: nombre})``."""
    from apps.crm.stages import COLD, SIGNED
    from core.dates import TZ_METIER

    jour = aujourd_hui_local(maintenant).isoformat()

    def touche(lead):
        brut = lead.get('prochaine_touche_at')
        if not brut:
            return None
        return datetime.datetime.fromisoformat(brut).astimezone(TZ_METIER)

    def echeances(lead):
        dates = [d for d in (lead.get('relance_date'),
                             (lead.get('next_activity') or {}).get('due_date'))
                 if d]
        if touche(lead):
            dates.append(touche(lead).strftime('%Y-%m-%d %H:%M'))
        return sorted(dates)

    def rappel_depasse(lead):
        rappel = lead.get('relance_date')
        if not rappel or rappel >= jour:
            return False
        return not (touche(lead) and touche(lead).date().isoformat() == rappel)

    def groupe(lead):
        if (lead['is_archived'] or lead['perdu']
                or lead['stage'] in (COLD, SIGNED)):
            return 'autres'
        if (lead['touche_en_retard']
                or (lead.get('next_activity') or {}).get('state') == 'overdue'
                or rappel_depasse(lead)):
            return 'retard'
        dates = echeances(lead)
        if not dates:
            return 'rien'
        return 'jour' if dates[0][:10] <= jour else 'plus'

    def creation_ms(lead):  # l'écran lit la date à la milliseconde
        instant = datetime.datetime.fromisoformat(lead['date_creation'])
        return int(instant.timestamp() * 1000)

    rangs = {cle: [] for cle in ('retard', 'jour', 'rien', 'plus', 'autres')}
    for lead in leads:
        rangs[groupe(lead)].append(lead)
    ordre = []
    for cle in ('retard', 'jour', 'rien', 'plus'):
        recents = sorted(rangs[cle], key=creation_ms, reverse=True)
        ordre += sorted(
            recents, key=lambda lead: (echeances(lead) or ['9999'])[0])
    ordre += rangs['autres']
    return ([lead['id'] for lead in ordre],
            {cle: len(fiches) for cle, fiches in rangs.items()})


class LeadListeUrgenceTests(AssertQueryBudgetMixin, TestCase):
    """L5F-311 — ``?ordering=urgence`` sert l'ordre que l'écran calculait dans
    le navigateur après avoir tout chargé."""

    def setUp(self):
        from django.contrib.contenttypes.models import ContentType

        from apps.crm import stages
        from apps.crm.models import RelanceEtape
        from apps.records.models import Activity, ActivityType

        self.company = Company.objects.create(nom='Urgence SARL')
        self.user = User.objects.create_user(
            username='urgence_admin', password='x', role_legacy='admin',
            company=self.company)
        self.type_appel = ActivityType.objects.create(
            company=self.company, nom='Appel')
        ct = ContentType.objects.get_for_model(Lead)
        jour = MERCREDI_10H.date()
        self.n = 0

        def lead(nom, *, rappel=None, touches=(), activites=(), **champs):
            fiche = Lead.objects.create(
                company=self.company, nom=nom, owner=self.user,
                relance_date=(None if rappel is None
                              else jour + datetime.timedelta(days=rappel)),
                **champs)
            # Créations espacées d'une heure, sauf deux fiches à égalité.
            self.n += 1
            Lead.objects.filter(pk=fiche.pk).update(
                date_creation=MERCREDI_10H - datetime.timedelta(
                    days=40, hours=self.n if nom != 'egalite-2' else self.n - 1))
            for ordre, (jours, heure) in enumerate(touches, start=1):
                du = jour + datetime.timedelta(days=jours)
                RelanceEtape.objects.create(
                    company=self.company, lead=fiche, cadence='generique',
                    ordre=ordre, canal=RelanceEtape.Canal.APPEL,
                    libelle='Appeler', cle=f'urg-{ordre}', due_date=du,
                    due_at=heure and datetime.datetime.combine(
                        du, datetime.time(*heure),
                        tzinfo=datetime.timezone.utc))
            for jours in activites:
                Activity.objects.create(
                    company=self.company, content_type=ct, object_id=fiche.pk,
                    activity_type=self.type_appel, summary='Rappeler',
                    due_date=jour + datetime.timedelta(days=jours))
            return fiche

        # Les plus récentes d'abord dans la liste par défaut : les retards
        # sont créés en dernier, donc servis en dernier sans le tri.
        # Plus tard.
        lead('rappel-dans-3-jours', rappel=3)
        lead('touche-demain', touches=[(1, (9, 0))])
        lead('activite-dans-3-jours', activites=[3])
        lead('deux-echeances', rappel=5, touches=[(2, (15, 45))])
        # Rien de prévu : la plus récente d'abord, l'identifiant à égalité.
        lead('rien-1')
        lead('egalite-1')
        lead('egalite-2')
        # Aujourd'hui : un jour sans heure passe avant les heures du même jour.
        lead('touche-10h', touches=[(0, (10, 0))])
        lead('rappel-du-jour', rappel=0)
        lead('touche-8h30', touches=[(0, (8, 30))])
        lead('touche-minuit', touches=[(0, (0, 0))])
        # En retard : touche échue, rappel dépassé, activité échue.
        lead('touche-echue', touches=[(-7, (9, 0))])
        lead('rappel-depasse', rappel=-2)
        lead('activite-echue', activites=[-9])
        lead('touche-echue-sans-heure', touches=[(-8, None)])
        # Rappel recopié de la touche ouverte du dimanche 13 : elle seule dit
        # le retard (le lundi 14, elle n'est pas encore en retard).
        lead('rappel-de-la-touche', rappel=-3, touches=[(-3, (9, 0))])
        # Hors « À traiter » : jamais dans un groupe, même en retard.
        lead('froid', rappel=-4, stage=stages.COLD)
        lead('signe', touches=[(-6, (9, 0))], stage=stages.SIGNED)
        lead('perdu', rappel=-1, perdu=True)
        lead('archive', rappel=-5, is_archived=True)
        ContentType.objects.get_for_model(Lead)

    def _liste(self, **params):
        reponse = _api(self.user).get(
            LEADS_URL, {'archived': 'all', **params})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return json.loads(json.dumps(reponse.json()['results']))

    def test_meme_ordre_que_l_ecran(self):
        """L'ordre servi est celui que l'écran tire de la liste par défaut ;
        l'écran, relisant la liste déjà triée, ne déplace plus rien."""
        from testkit.time import frozen

        for instant in (MERCREDI_10H, LUNDI_10H):
            with self.subTest(instant=instant), frozen(instant):
                attendu, nombres = _ordre_ecran(self._liste(), instant)
                servis = self._liste(ordering='urgence')
                self.assertEqual([lead['id'] for lead in servis], attendu)
                self.assertEqual(_ordre_ecran(servis, instant)[0], attendu)
                # Le jeu porte bien les cinq rangs (sinon le test ne dit rien).
                self.assertTrue(all(nombres.values()), nombres)

    def test_le_jeu_partage_avec_l_ecran(self):
        """``golden/liste_urgence.json`` : la liste par défaut (ce que
        l'écran reçoit) et l'ordre servi par ``?ordering=urgence``. Le test de
        l'écran range ``leads`` avec ``groupesUrgence.js`` et attend
        ``ordre`` : serveur et écran sont tenus au même fichier."""
        import os

        from testkit.time import frozen

        with frozen(MERCREDI_10H):
            jeu = {
                'instant': MERCREDI_10H.isoformat(),
                'leads': [{cle: lead[cle] for cle in _CLES_ECRAN}
                          for lead in self._liste()],
                'ordre': [lead['nom']
                          for lead in self._liste(ordering='urgence')],
            }
        if os.environ.get('UPDATE_GOLDEN') == '1':
            _JEU_URGENCE.write_text(
                json.dumps(jeu, ensure_ascii=False, indent=1) + '\n',
                encoding='utf-8')
        self.assertEqual(
            jeu, json.loads(_JEU_URGENCE.read_text(encoding='utf-8')))

    def test_la_premiere_page_porte_les_retards(self):
        from testkit.time import frozen

        with frozen(MERCREDI_10H):
            page = self._liste(ordering='urgence', page_size=5)
            defaut = self._liste(page_size=5)
        self.assertEqual(
            [lead['nom'] for lead in page],
            ['activite-echue', 'touche-echue', 'rappel-de-la-touche',
             'rappel-depasse', 'touche-echue-sans-heure'])
        # Sans le tri, la première page ne porte pas les cinq retards.
        self.assertNotEqual({lead['nom'] for lead in defaut},
                            {lead['nom'] for lead in page})

    def test_les_retards_d_abord_puis_l_ordre_par_defaut(self):
        """L5F-188 — ``?ordering=retard`` : le groupe « En retard » de l'écran,
        puis tous les autres, chacun dans l'ordre par défaut. D'une page à la
        suivante, aucun retard n'arrive après une fiche qui n'en est pas un."""
        from testkit.time import frozen

        with frozen(MERCREDI_10H):
            defaut = [lead['id'] for lead in self._liste()]
            urgents, nombres = _ordre_ecran(self._liste(), MERCREDI_10H)
            retards = set(urgents[:nombres['retard']])
            servis = [lead['id'] for page in range(1, 6) for lead in
                      self._liste(ordering='retard', page_size=4, page=page)]
        self.assertEqual(len(retards), 5)
        self.assertEqual(servis, [pk for pk in defaut if pk in retards]
                         + [pk for pk in defaut if pk not in retards])

    def test_autre_tri_et_sans_tri_inchanges(self):
        from testkit.time import frozen

        with frozen(MERCREDI_10H):
            defaut = [lead['id'] for lead in self._liste()]
            self.assertEqual(defaut, list(
                Lead.objects.filter(company=self.company)
                .order_by('-date_creation', 'id')
                .values_list('pk', flat=True)))
            par_nom = [lead['nom'] for lead in self._liste(ordering='nom')]
        self.assertEqual(par_nom, sorted(par_nom))

    def test_budget_de_requetes_tenu(self):
        """Le tri ne coûte aucune requête par ligne : même nombre à 20 et à
        45 leads, et pas plus que la liste par défaut plus la lecture du seuil
        de retard (``seuil_retard`` : trois requêtes au plus, lues une fois)."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from testkit.time import frozen

        def requetes(**params):
            api = _api(self.user)
            with CaptureQueriesContext(connection) as contexte:
                reponse = api.get(LEADS_URL, {'archived': 'all', **params})
            self.assertEqual(reponse.status_code, 200)
            return len(contexte.captured_queries)

        with frozen(MERCREDI_10H):
            defaut = requetes()
            a_20 = requetes(ordering='urgence')
            for i in range(25):
                Lead.objects.create(
                    company=self.company, nom=f'de-plus-{i}', owner=self.user,
                    relance_date=MERCREDI_10H.date()
                    - datetime.timedelta(days=i % 4))
            a_45 = requetes(ordering='urgence')
        self.assertEqual(a_20, a_45)
        self.assertLessEqual(a_20, defaut + 3)

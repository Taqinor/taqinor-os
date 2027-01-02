"""TCH12 — sélecteur unique : société ET propriétaire, jours travaillés, recherche `filtrer_q`.

Base requise (`TestCase`) : joué par la CI. Deux sociétés réelles (`'a'`, `'b'`), des comptes dans
chacune ; une ligne posée dans la société B au nom d'un compte de A prouve que le filtre de société
ne dépend pas du seul propriétaire.
"""
import datetime
from unittest import mock

from django.db import connection
from django.test import RequestFactory, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.notifications.models import Holiday
from apps.notifications.selectors import upsert_holiday
from apps.taches.choix import StatutProjet, StatutTache
from apps.taches.confidentialite import est_confidentielle
from apps.taches.models.gestes import GesteAnnulable
from apps.taches.models.rythme import Preference
from apps.taches.models.taches import Etiquette, EtiquetteTache, Rappel, Tache
from apps.taches.selectors.base import (
    TACHE_CONFIDENTIELLE,
    etiquettes_de,
    filtrer_q,
    gestes_de,
    jours_travailles_de,
    prochain_jour_travaille,
    projets_de,
    rappels_de,
    sections_de,
    taches_de,
)
from apps.taches.selectors.calendrier import feries_pour_calendrier, taches_pour_calendrier
from apps.taches.services.taches import rechercher
from apps.taches.tests import fabriques
from authentication.models import CustomUser
from core.models import ModuleToggle

J = datetime.date(2026, 11, 17)  # mardi ; le 18 est férié pour la société A


def _jours(*numeros):
    return {datetime.date(2026, 11, n) for n in numeros}


class IsolementTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a, cls.b = fabriques.societe('a'), fabriques.societe('b')
        cls.u1 = fabriques.compte(cls.a, nom='u1')
        cls.voisin = fabriques.compte(cls.a, nom='u2')
        cls.ailleurs = fabriques.compte(cls.b, nom='u1')

    def test_taches_de_filtre_societe_et_proprietaire(self):
        mienne = fabriques.tache(self.u1)
        fabriques.tache(self.voisin)
        fabriques.tache(self.ailleurs)
        Tache.objects.create(company=self.b, proprietaire=self.u1, titre='Ligne hors de ma société')
        self.assertEqual(list(taches_de(self.u1)), [mienne])

    def test_taches_supprimees_exclues(self):
        tache = fabriques.tache(self.u1)
        tache.soft_delete(self.u1, record=False)
        self.assertFalse(taches_de(self.u1).exists())

    def test_jumeaux_filtrent_pareil(self):
        projet = fabriques.projet(self.u1)
        section = fabriques.section(projet)
        tache = fabriques.tache(self.u1, projet=projet)
        etiquette = Etiquette.objects.create(company=self.a, proprietaire=self.u1, nom='urgent')
        rappel = Rappel.objects.create(company=self.a, proprietaire=self.u1, tache=tache, jour=J,
                                       heure=datetime.time(9, 0))
        geste = GesteAnnulable.objects.create(company=self.a, proprietaire=self.u1, type='creation', message='m')
        fabriques.section(fabriques.projet(self.voisin))
        fabriques.projet(self.ailleurs)
        Etiquette.objects.create(company=self.b, proprietaire=self.u1, nom='hors société')
        self.assertEqual(list(projets_de(self.u1)), [projet])
        self.assertEqual(list(sections_de(self.u1)), [section])
        self.assertEqual(list(etiquettes_de(self.u1)), [etiquette])
        self.assertEqual(list(rappels_de(self.u1)), [rappel])
        self.assertEqual(list(gestes_de(self.u1)), [geste])
        projet.soft_delete(self.u1, record=False)
        self.assertFalse(sections_de(self.u1).exists())

    def test_compte_sans_societe_ne_lit_rien(self):
        fabriques.tache(self.u1)
        self.u1.company = None
        self.assertFalse(taches_de(self.u1).exists())
        self.assertEqual(jours_travailles_de(self.u1, J, J), set())


class JoursTravaillesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a, cls.b = fabriques.societe('a'), fabriques.societe('b')
        Holiday.objects.create(company=cls.a, date=datetime.date(2026, 11, 18), nom='Indépendance')
        cls.u1 = fabriques.compte(cls.a, nom='u1')
        cls.u2 = fabriques.compte(cls.b, nom='u2')

    def _dire(self, compte, cle, valeur):
        Preference.objects.create(company=compte.company, proprietaire=compte, cle=cle, valeur=valeur)

    def test_calendrier_de_la_societe_par_defaut(self):
        du, au = datetime.date(2026, 11, 16), datetime.date(2026, 11, 22)
        self.assertEqual(jours_travailles_de(self.u1, du, au), _jours(16, 17, 19, 20))
        self.assertEqual(jours_travailles_de(self.u2, du, au), _jours(16, 17, 18, 19, 20))

    def test_masque_et_conges_retires(self):
        self._dire(self.u1, 'jours_travailles', '1111000')  # lundi → jeudi
        self._dire(self.u1, 'conges', [{'du': '2026-11-23', 'au': '2026-11-24'}])
        du, au = datetime.date(2026, 11, 16), datetime.date(2026, 11, 27)
        self.assertEqual(jours_travailles_de(self.u1, du, au), _jours(16, 17, 19, 25, 26))
        self.assertEqual(jours_travailles_de(self.u2, du, au), _jours(16, 17, 18, 19, 20, 23, 24, 25, 26, 27))

    def test_prochain_jour_travaille_strictement_apres(self):
        self.assertEqual(prochain_jour_travaille(self.u1, J), datetime.date(2026, 11, 19))
        self._dire(self.u1, 'jours_travailles', '1111000')
        self._dire(self.u1, 'conges', [{'du': '2026-11-23', 'au': '2026-11-24'}])
        self.assertEqual(prochain_jour_travaille(self.u1, datetime.date(2026, 11, 19)), datetime.date(2026, 11, 25))
        self.assertEqual(prochain_jour_travaille(self.u2, J), datetime.date(2026, 11, 18))

    def test_aucun_jour_travaille_dans_l_annee(self):
        self._dire(self.u1, 'conges', [{'du': '2026-01-01', 'au': '2028-01-01'}])
        self.assertIsNone(prochain_jour_travaille(self.u1, J))


class RechercheTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a = fabriques.societe('a')
        cls.u1 = fabriques.compte(cls.a, nom='u1')
        secret = fabriques.projet(cls.u1, nom='Canari-7Q9', confidentiel=True)
        cls.canari = fabriques.tache(cls.u1, projet=secret, titre='Canari-X3K')
        cls.notaire = fabriques.tache(cls.u1, titre='Appeler le notaire', notes='dossier succession')
        cls.tache_client = fabriques.tache(cls.u1, titre='Appeler le client')
        cls.reunion = fabriques.tache(cls.u1, titre='Réunion équipe')
        etiquette = Etiquette.objects.create(company=cls.a, proprietaire=cls.u1, nom='Urgent')
        EtiquetteTache.objects.create(company=cls.a, tache=cls.tache_client, etiquette=etiquette)

    def _trouve(self, q, assistant=False):
        return set(filtrer_q(taches_de(self.u1), q, assistant=assistant))

    def test_confidentielle_introuvable_par_son_titre_sous_l_assistant(self):
        self.assertEqual(self._trouve('Canari'), {self.canari})
        self.assertEqual(self._trouve('Canari', assistant=True), set())
        self.assertEqual(self._trouve('x3k', assistant=True), set())

    def test_mots_en_et(self):
        self.assertEqual(self._trouve('appeler'), {self.notaire, self.tache_client})
        self.assertEqual(self._trouve('appeler notaire'), {self.notaire})

    def test_notes_jamais_lues_sous_l_assistant(self):
        self.assertEqual(self._trouve('succession'), {self.notaire})
        self.assertEqual(self._trouve('succession', assistant=True), set())

    def test_etiquettes_et_nom_de_projet(self):
        self.assertEqual(self._trouve('urgent'), {self.tache_client})
        self.assertEqual(self._trouve('7q9'), {self.canari})

    def test_q_vide_ne_filtre_rien(self):
        self.assertEqual(self._trouve('  '), {self.canari, self.notaire, self.tache_client, self.reunion})

    def test_avec_f_unaccent_la_requete_normalise_les_accents(self):
        # La disponibilité est simulée au point d'entrée interrogé par `filtrer_q` ; on lit le SQL
        # produit (jamais exécuté) : le test ne dépend pas de la présence de `public.f_unaccent`.
        with mock.patch('apps.stock.selectors.recherche_sans_accents_disponible', return_value=True):
            sql = str(filtrer_q(taches_de(self.u1), 'reunion').query)
        self.assertIn('f_unaccent', sql)

    def test_f10_sans_f_unaccent_les_accents_et_la_casse_sont_ignores(self):
        projet = fabriques.projet(self.u1, nom='Été au Café')
        with mock.patch('apps.stock.selectors.recherche_sans_accents_disponible', return_value=False):
            sql = str(filtrer_q(taches_de(self.u1), 'reunion').query)
            self.assertNotIn('f_unaccent', sql)
            self.assertEqual(self._trouve('reunion EQUIPE'), {self.reunion})
            self.assertEqual(self._trouve('RÉUNION équipe'), {self.reunion})
            self.assertEqual(rechercher(self.u1, {'q': 'ete cafe'})[0], [projet])


class ConfidentialiteEnBaseTests(TestCase):
    """`TACHE_CONFIDENTIELLE` (requête) et `est_confidentielle` (Python) disent la même chose."""

    def test_les_deux_regles_concordent(self):
        a = fabriques.societe('a')
        u1 = fabriques.compte(a, nom='u1')
        secret, ouvert = fabriques.projet(u1, confidentiel=True), fabriques.projet(u1)
        parent_secret = fabriques.tache(u1, confidentiel=True)
        parent_dans_secret = fabriques.tache(u1, projet=secret)
        taches = [
            fabriques.tache(u1),
            fabriques.tache(u1, confidentiel=True),
            fabriques.tache(u1, projet=secret),
            fabriques.tache(u1, projet=ouvert),
            fabriques.tache(u1, parent=parent_secret),
            fabriques.tache(u1, parent=parent_dans_secret),
            parent_secret,
            parent_dans_secret,
        ]
        selon_la_base = set(taches_de(u1).filter(TACHE_CONFIDENTIELLE))
        lues = Tache.objects.select_related('projet', 'parent__projet').filter(pk__in=[t.pk for t in taches])
        self.assertEqual(selon_la_base, {t for t in lues if est_confidentielle(t)})
        self.assertEqual(len(selon_la_base), 6)


# --- Le calendrier de l'ERP (`/calendrier`) : les tâches datées DU COMPTE et les jours fériés --------

LUNDI = datetime.date(2027, 3, 8)
DEBUT, FIN = datetime.date(2027, 3, 1), datetime.date(2027, 3, 31)


def instant(heure, minute):
    """L'heure de LUNDI avec son fuseau (Casablanca), en ISO."""
    return timezone.make_aware(datetime.datetime.combine(LUNDI, datetime.time(heure, minute))).isoformat()


def tache_triee(user, **champs):
    """Comme à l'écran : une tâche qu'on a datée est triée."""
    return fabriques.tache(user, **{'triee_le': timezone.now(), **champs})


def titres(evenements):
    return [e['title'] for e in evenements]


class TachesAuCalendrierTests(TestCase):
    def setUp(self):
        self.societe = fabriques.societe('cal')
        self.moi = fabriques.compte(self.societe, nom='moi')

    def lire(self, user=None, **options):
        return taches_pour_calendrier(user or self.moi, DEBUT, FIN, **{'requete': None, **options})

    def test_forme_d_une_tache_prevue_sans_heure(self):
        t = tache_triee(self.moi, titre='Appeler', jour_prevu=LUNDI)
        self.assertEqual(self.lire(), [{
            'id': f'tache-{t.pk}', 'type': 'tache', 'type_label': 'Ma tâche', 'title': 'Appeler',
            'date': '2027-03-08', 'debut': '2027-03-08', 'fin': '2027-03-08', 'journee_entiere': True,
            'statut': 'a_faire', 'statut_libelle': 'À faire', 'assignee_id': self.moi.pk, 'assignee_nom': 'moi',
            'editable': False, 'obj_id': t.pk, 'link_type': 'tache', 'link_id': t.pk,
            'url': f'/taches/aujourdhui?tache={t.pk}'}])

    def test_heure_avec_fuseau_et_fin_par_l_estimation_ou_trente_minutes(self):
        tache_triee(self.moi, titre='Longue', jour_prevu=LUNDI, heure_debut=datetime.time(9), estimation_minutes=90)
        tache_triee(self.moi, titre='Courte', jour_prevu=LUNDI, heure_debut=datetime.time(14, 15))
        longue, courte = self.lire()
        self.assertEqual((longue['debut'], longue['fin'], longue['journee_entiere']),
                         (instant(9, 0), instant(10, 30), False))
        self.assertEqual((courte['debut'], courte['fin']), (instant(14, 15), instant(14, 45)))

    def test_dans_un_jour_les_taches_a_heure_d_abord(self):
        tache_triee(self.moi, titre='Sans heure', jour_prevu=LUNDI)
        tache_triee(self.moi, titre='Dix heures', jour_prevu=LUNDI, heure_debut=datetime.time(10))
        self.assertEqual(titres(self.lire()), ['Dix heures', 'Sans heure'])

    def test_jour_prevu_sinon_echeance_a_rendre(self):
        tache_triee(self.moi, titre='Prévue', jour_prevu=LUNDI, echeance=datetime.date(2027, 3, 20))
        tache_triee(self.moi, titre='Dossier', echeance=datetime.date(2027, 3, 12), echeance_heure=datetime.time(17))
        tache_triee(self.moi, titre='Prévue hors plage', jour_prevu=datetime.date(2027, 4, 2), echeance=LUNDI)
        tache_triee(self.moi, titre='Sans date')
        evenements = self.lire()
        self.assertEqual([(e['title'], e['date']) for e in evenements],
                         [('Prévue', '2027-03-08'), ('Dossier (à rendre)', '2027-03-12')])
        self.assertTrue(evenements[1]['debut'].startswith('2027-03-12T17:00:00+'))

    def test_ouvertes_seulement(self):
        tache_triee(self.moi, titre='Attente', jour_prevu=LUNDI, statut=StatutTache.EN_ATTENTE, en_attente_de='Ali')
        tache_triee(self.moi, titre='Faite', jour_prevu=LUNDI, statut=StatutTache.FAIT, fait_le='2027-03-08T10:00Z')
        tache_triee(self.moi, titre='Abandonnée', jour_prevu=LUNDI, statut=StatutTache.ANNULE)
        tache_triee(self.moi, titre='Supprimée', jour_prevu=LUNDI, is_deleted=True)
        self.assertEqual(titres(self.lire()), ['Attente'])

    def test_les_memes_que_l_agenda_projet_en_pause_ou_termine_et_sous_tache_exclus(self):
        for statut in (StatutProjet.EN_PAUSE, StatutProjet.TERMINE, StatutProjet.ARCHIVE):
            tache_triee(self.moi, titre=statut, projet=fabriques.projet(self.moi, statut=statut), jour_prevu=LUNDI)
        mere = tache_triee(self.moi, titre='Mère', projet=fabriques.projet(self.moi), jour_prevu=LUNDI)
        tache_triee(self.moi, titre='Étape', parent=mere, jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire()), ['Mère'])

    def test_autre_compte_jamais_meme_pour_un_administrateur(self):
        autre = fabriques.compte(self.societe, nom='autre')
        chef = fabriques.compte(self.societe, nom='chef', admin=True)
        tache_triee(autre, titre='Privée de autre', jour_prevu=LUNDI)
        tache_triee(chef, titre='Du chef', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire(chef)), ['Du chef'])
        self.assertEqual(titres(self.lire(chef, assignee_id=chef.pk)), ['Du chef'])
        self.assertEqual(self.lire(chef, assignee_id=autre.pk), [])

    def test_autre_societe_jamais(self):
        ailleurs = fabriques.compte(fabriques.societe('loin'), nom='loin')
        tache_triee(ailleurs, titre='Loin', jour_prevu=LUNDI)
        egaree = tache_triee(self.moi, titre='Égarée', jour_prevu=LUNDI)
        type(egaree).objects.filter(pk=egaree.pk).update(company=ailleurs.company)
        tache_triee(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire()), ['Ici'])

    def test_module_eteint_rien(self):
        tache_triee(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(len(self.lire()), 1)
        ModuleToggle.objects.create(company=self.societe, module='taches', actif=False)
        self.assertEqual(self.lire(), [])

    def test_sans_le_droit_rien(self):
        sans = fabriques.compte(self.societe, nom='sans', voir=False)
        tache_triee(sans, titre='Ancienne', jour_prevu=LUNDI)
        tache_triee(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire()), ['Ici'])
        self.assertEqual(self.lire(sans), [])

    def _confidentielles(self):
        secret = fabriques.projet(self.moi, confidentiel=True)
        tache_triee(self.moi, titre='Médecin', jour_prevu=LUNDI, confidentiel=True)
        tache_triee(self.moi, titre='Dossier secret', projet=secret, echeance=LUNDI)
        tache_triee(self.moi, titre='Ordinaire', jour_prevu=LUNDI)

    def test_confidentielle_masquee_pour_l_assistant(self):
        self._confidentielles()
        requete = RequestFactory().get('/', HTTP_X_TAQINOR_ASSISTANT='1')
        self.assertEqual(sorted(titres(self.lire(requete=requete))),
                         ['Ordinaire', 'Tâche confidentielle', 'Tâche confidentielle (à rendre)'])
        self.assertIn('Médecin', titres(self.lire(requete=RequestFactory().get('/'))))

    def test_confidentielle_en_session_d_assistance_rien_du_tout(self):
        self._confidentielles()
        requete = RequestFactory().get('/')
        requete.auth = {'imp': 7}
        self.assertEqual(len(self.lire()), 3)
        self.assertEqual(self.lire(requete=requete), [])

    def _compter(self):
        user = CustomUser.objects.get(pk=self.moi.pk)
        with CaptureQueriesContext(connection) as capture:
            nombre = len(self.lire(user, requete=RequestFactory().get('/', HTTP_X_TAQINOR_ASSISTANT='1')))
        return nombre, len(capture)

    def test_nombre_de_requetes_constant(self):
        tache_triee(self.moi, jour_prevu=LUNDI)
        _, une = self._compter()
        for _ in range(4):
            tache_triee(self.moi, projet=fabriques.projet(self.moi), jour_prevu=LUNDI)
            tache_triee(self.moi, projet=fabriques.projet(self.moi, confidentiel=True), echeance=LUNDI)
        nombre, neuf = self._compter()
        self.assertEqual(nombre, 9)
        self.assertEqual(neuf, une)


class FeriesAuCalendrierTests(TestCase):
    def setUp(self):
        self.societe = fabriques.societe('fer')

    def poser(self, date, nom, *, recurrent=False, pays='MA', company=None):
        upsert_holiday(company or self.societe, pays=pays, date=date, nom=nom, recurrent_annuel=recurrent)

    def lire(self, debut=DEBUT, fin=FIN):
        return [(e['date'], e['title']) for e in feries_pour_calendrier(self.societe, debut, fin)]

    def test_forme_d_un_ferie(self):
        self.poser(LUNDI, 'Fête test')
        [evenement] = feries_pour_calendrier(self.societe, DEBUT, FIN)
        self.assertEqual(evenement, {
            'id': 'ferie-2027-03-08-1', 'type': 'ferie', 'type_label': 'Jour férié', 'title': 'Fête test',
            'date': '2027-03-08', 'debut': '2027-03-08', 'fin': '2027-03-08', 'journee_entiere': True,
            'statut': None, 'statut_libelle': None, 'assignee_id': None, 'assignee_nom': '',
            'editable': False, 'obj_id': None, 'link_type': None, 'link_id': None, 'url': None})

    def test_dates_et_recurrents_sur_deux_annees_bornes_comprises(self):
        self.poser(datetime.date(2020, 12, 31), 'Réveillon', recurrent=True)
        self.poser(datetime.date(2020, 1, 11), 'Manifeste', recurrent=True)
        self.poser(datetime.date(2027, 1, 2), 'Pont')
        self.poser(datetime.date(2028, 1, 2), 'Pont plus tard')
        self.assertEqual(self.lire(datetime.date(2026, 12, 31), datetime.date(2027, 1, 11)),
                         [('2026-12-31', 'Réveillon'), ('2027-01-02', 'Pont'), ('2027-01-11', 'Manifeste')])

    def test_un_29_fevrier_recurrent_ne_paraît_que_les_annees_bissextiles(self):
        self.poser(datetime.date(2024, 2, 29), 'Rare', recurrent=True)
        self.assertEqual(self.lire(datetime.date(2027, 2, 1), datetime.date(2028, 3, 1)),
                         [('2028-02-29', 'Rare')])

    def test_dedoublonnes(self):
        self.poser(datetime.date(2020, 3, 8), 'Journée', recurrent=True)
        self.poser(LUNDI, 'Journée', pays='FR')
        self.poser(LUNDI, 'Autre fête', pays='BE')
        self.assertEqual(sorted(self.lire()), [('2027-03-08', 'Autre fête'), ('2027-03-08', 'Journée')])

    def test_une_fete_ecrite_de_deux_facons_est_dite_une_fois(self):
        self.poser(datetime.date(2027, 3, 10), 'Aïd al-Fitr')
        self.poser(datetime.date(2027, 3, 10), 'Aïd el-Fitr', pays='FR')
        self.assertEqual(len(self.lire()), 1)

    def test_autre_societe_et_sans_societe(self):
        self.poser(LUNDI, 'Chez eux', company=fabriques.societe('eux'))
        self.poser(LUNDI, 'Chez nous', pays='FR')
        self.assertEqual(self.lire(), [('2027-03-08', 'Chez nous')])
        self.assertEqual(feries_pour_calendrier(None, DEBUT, FIN), [])

"""Le calendrier de l'ERP (`/calendrier`) : les tâches datées DU COMPTE et les jours fériés."""
import datetime

from django.db import connection
from django.test import RequestFactory, TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.notifications.selectors import upsert_holiday
from apps.taches.choix import StatutTache
from apps.taches.selectors.calendrier import feries_pour_calendrier, taches_pour_calendrier
from apps.taches.tests.fabriques import compte, projet, societe, tache
from authentication.models import CustomUser
from core.models import ModuleToggle

LUNDI = datetime.date(2027, 3, 8)
DEBUT, FIN = datetime.date(2027, 3, 1), datetime.date(2027, 3, 31)


def instant(heure, minute):
    """L'heure de LUNDI avec son fuseau (Casablanca), en ISO."""
    return timezone.make_aware(datetime.datetime.combine(LUNDI, datetime.time(heure, minute))).isoformat()


def titres(evenements):
    return [e['title'] for e in evenements]


class TachesAuCalendrierTests(TestCase):
    def setUp(self):
        self.societe = societe('cal')
        self.moi = compte(self.societe, nom='moi')

    def lire(self, user=None, **options):
        return taches_pour_calendrier(user or self.moi, DEBUT, FIN, **{'requete': None, **options})

    def test_forme_d_une_tache_prevue_sans_heure(self):
        t = tache(self.moi, titre='Appeler', jour_prevu=LUNDI)
        self.assertEqual(self.lire(), [{
            'id': f'tache-{t.pk}', 'type': 'tache', 'type_label': 'Ma tâche', 'title': 'Appeler',
            'date': '2027-03-08', 'debut': '2027-03-08', 'fin': '2027-03-08', 'journee_entiere': True,
            'statut': 'a_faire', 'statut_libelle': 'À faire', 'assignee_id': self.moi.pk, 'assignee_nom': 'moi',
            'editable': False, 'obj_id': t.pk, 'link_type': 'tache', 'link_id': t.pk,
            'url': f'/taches/aujourdhui?tache={t.pk}'}])

    def test_heure_avec_fuseau_et_fin_par_l_estimation_ou_trente_minutes(self):
        tache(self.moi, titre='Longue', jour_prevu=LUNDI, heure_debut=datetime.time(9), estimation_minutes=90)
        tache(self.moi, titre='Courte', jour_prevu=LUNDI, heure_debut=datetime.time(14, 15))
        longue, courte = self.lire()
        self.assertEqual((longue['debut'], longue['fin'], longue['journee_entiere']),
                         (instant(9, 0), instant(10, 30), False))
        self.assertEqual((courte['debut'], courte['fin']), (instant(14, 15), instant(14, 45)))

    def test_dans_un_jour_les_taches_a_heure_d_abord(self):
        tache(self.moi, titre='Sans heure', jour_prevu=LUNDI)
        tache(self.moi, titre='Dix heures', jour_prevu=LUNDI, heure_debut=datetime.time(10))
        self.assertEqual(titres(self.lire()), ['Dix heures', 'Sans heure'])

    def test_jour_prevu_sinon_echeance_a_rendre(self):
        tache(self.moi, titre='Prévue', jour_prevu=LUNDI, echeance=datetime.date(2027, 3, 20))
        tache(self.moi, titre='Dossier', echeance=datetime.date(2027, 3, 12), echeance_heure=datetime.time(17))
        tache(self.moi, titre='Prévue hors plage', jour_prevu=datetime.date(2027, 4, 2), echeance=LUNDI)
        tache(self.moi, titre='Sans date')
        evenements = self.lire()
        self.assertEqual([(e['title'], e['date']) for e in evenements],
                         [('Prévue', '2027-03-08'), ('Dossier (à rendre)', '2027-03-12')])
        self.assertTrue(evenements[1]['debut'].startswith('2027-03-12T17:00:00+'))

    def test_ouvertes_seulement(self):
        tache(self.moi, titre='Attente', jour_prevu=LUNDI, statut=StatutTache.EN_ATTENTE, en_attente_de='Ali')
        tache(self.moi, titre='Faite', jour_prevu=LUNDI, statut=StatutTache.FAIT, fait_le='2027-03-08T10:00Z')
        tache(self.moi, titre='Abandonnée', jour_prevu=LUNDI, statut=StatutTache.ANNULE)
        tache(self.moi, titre='Supprimée', jour_prevu=LUNDI, is_deleted=True)
        self.assertEqual(titres(self.lire()), ['Attente'])

    def test_autre_compte_jamais_meme_pour_un_administrateur(self):
        autre = compte(self.societe, nom='autre')
        chef = compte(self.societe, nom='chef', admin=True)
        tache(autre, titre='Privée de autre', jour_prevu=LUNDI)
        tache(chef, titre='Du chef', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire(chef)), ['Du chef'])
        self.assertEqual(titres(self.lire(chef, assignee_id=chef.pk)), ['Du chef'])
        self.assertEqual(self.lire(chef, assignee_id=autre.pk), [])

    def test_autre_societe_jamais(self):
        ailleurs = compte(societe('loin'), nom='loin')
        tache(ailleurs, titre='Loin', jour_prevu=LUNDI)
        egaree = tache(self.moi, titre='Égarée', jour_prevu=LUNDI)
        type(egaree).objects.filter(pk=egaree.pk).update(company=ailleurs.company)
        tache(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire()), ['Ici'])

    def test_module_eteint_rien(self):
        tache(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(len(self.lire()), 1)
        ModuleToggle.objects.create(company=self.societe, module='taches', actif=False)
        self.assertEqual(self.lire(), [])

    def test_sans_le_droit_rien(self):
        sans = compte(self.societe, nom='sans', voir=False)
        tache(sans, titre='Ancienne', jour_prevu=LUNDI)
        tache(self.moi, titre='Ici', jour_prevu=LUNDI)
        self.assertEqual(titres(self.lire()), ['Ici'])
        self.assertEqual(self.lire(sans), [])

    def _confidentielles(self):
        secret = projet(self.moi, confidentiel=True)
        tache(self.moi, titre='Médecin', jour_prevu=LUNDI, confidentiel=True)
        parent = tache(self.moi, titre='Mère', projet=secret)
        tache(self.moi, titre='Fille', parent=parent, echeance=LUNDI)
        tache(self.moi, titre='Ordinaire', jour_prevu=LUNDI)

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
        tache(self.moi, jour_prevu=LUNDI)
        _, une = self._compter()
        for _ in range(4):
            mere = tache(self.moi, projet=projet(self.moi), jour_prevu=LUNDI)
            tache(self.moi, parent=mere, echeance=LUNDI)
        nombre, neuf = self._compter()
        self.assertEqual(nombre, 9)
        self.assertEqual(neuf, une)


class FeriesAuCalendrierTests(TestCase):
    def setUp(self):
        self.societe = societe('fer')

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

    def test_autre_societe_et_sans_societe(self):
        self.poser(LUNDI, 'Chez eux', company=societe('eux'))
        self.poser(LUNDI, 'Chez nous', pays='FR')
        self.assertEqual(self.lire(), [('2027-03-08', 'Chez nous')])
        self.assertEqual(feries_pour_calendrier(None, DEBUT, FIN), [])

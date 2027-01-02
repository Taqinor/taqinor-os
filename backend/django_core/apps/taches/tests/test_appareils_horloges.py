"""TT-58, TT-85 et regles.md §4.11 — la même tâche sur deux appareils, et les horloges qui bougent.

Deux appareils hors ligne qui synchronisent dans chaque ordre ; une tâche supprimée d'un côté, modifiée de l'autre ;
une phrase écrite avant d'être envoyée ; le passage à l'heure d'été et d'hiver (dates réelles du Maroc en 2026).
Chaque test relit l'état STOCKÉ. Base requise (`TestCase`).
"""
import datetime
from unittest import mock
from zoneinfo import ZoneInfo

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.taches import balayage
from apps.taches.choix import StatutRappel, StatutTache
from apps.taches.models.taches import Rappel, RegleRecurrence, Tache
from apps.taches.services.taches import supprimer_tache, terminer_tache
from apps.taches.tests import fabriques

URL = '/api/django/taches/'
CASABLANCA = ZoneInfo('Africa/Casablanca')


def _j(delta):
    return timezone.localdate() + datetime.timedelta(days=delta)


class _Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a = fabriques.societe('a')
        cls.u = fabriques.compte(cls.a, nom='u1')

    def _post(self, chemin, corps=None, **entetes):
        api = APIClient()
        api.force_authenticate(self.u)
        return api.post(URL + chemin, corps or {}, format='json', **entetes)


class DeuxAppareilsTests(_Base):
    """A et B ont lu la même version de la tâche, puis perdu le réseau."""

    def setUp(self):
        self.t = fabriques.tache(self.u, titre='Appeler Karim', jour_prevu=_j(0))
        self.lue = self.t.lock_version

    def _reporter(self, delta, version=None, cle='a'):
        return self._post(f'taches/{self.t.pk}/planifier/', {
            'jour_prevu': _j(delta).isoformat(), 'moment': '', 'quelque_jour': False,
            'lock_version': version or self.lue, 'proprietaire_attendu': self.u.pk}, HTTP_IDEMPOTENCY_KEY=cle)

    def _cocher(self):
        return self._post(f'taches/{self.t.pk}/terminer/', {'proprietaire_attendu': self.u.pk})

    def _etat(self):
        t = Tache.all_objects.get(pk=self.t.pk)
        return t.statut, t.jour_prevu, t.is_deleted

    def test_deux_reports_le_second_arrive_est_demande_jamais_ecrase(self):
        for premier, second in ((1, 4), (4, 1)):
            with self.subTest(ordre=(premier, second)):
                self.assertEqual(self._reporter(premier, cle=f'p{premier}').status_code, 200)
                refus = self._reporter(second, cle=f's{second}')
                self.assertEqual((refus.status_code, refus.json()['code']), (409, 'conflit_version'))
                self.assertEqual(refus.json()['actuel']['jour_prevu'], _j(premier).isoformat())
                self.assertEqual(self._etat()[1], _j(premier))
                # « Garder la mienne » : la même action, avec la version que l'autre appareil a laissée
                garde = self._reporter(second, version=refus.json()['lock_version'], cle=f'g{second}')
                self.assertEqual((garde.status_code, self._etat()[1]), (200, _j(second)))
                self.lue = garde.json()['tache']['lock_version']

    def test_une_coche_et_un_report_dans_chaque_ordre(self):
        self.assertEqual(self._cocher().status_code, 200)
        refus = self._reporter(1)
        self.assertEqual(refus.status_code, 409)  # reporter ne rouvre jamais une tâche faite ailleurs
        self.assertEqual(self._etat()[0], StatutTache.FAIT)
        autre = self.t = fabriques.tache(self.u, jour_prevu=_j(0))
        self.assertEqual(self._reporter(1, version=autre.lock_version, cle='b').status_code, 200)
        self.assertEqual(self._cocher().status_code, 200)  # faite, c'est faite : le report ne l'empêche pas
        self.assertEqual(self._etat()[:2], (StatutTache.FAIT, _j(1)))

    def test_deux_coches_d_une_tache_repetee_font_naitre_une_seule_suite(self):
        regle = RegleRecurrence.objects.create(
            company=self.a, proprietaire=self.u, frequence='quotidien', date_debut=_j(0))
        self.t = fabriques.tache(self.u, jour_prevu=_j(0), recurrence=regle, occurrence_du=_j(0))
        self.assertEqual([self._cocher().status_code, self._cocher().status_code], [200, 200])
        suites = Tache.objects.filter(recurrence=regle, statut=StatutTache.A_FAIRE)
        self.assertEqual([t.jour_prevu for t in suites], [_j(1)])

    def test_supprimee_d_un_cote_modifiee_de_l_autre(self):
        supprimer_tache(self.u, self.t.pk)
        for geste in (lambda: self._reporter(1), self._cocher):
            self.assertEqual(geste().status_code, 404)  # dit « Introuvable », jamais ressuscitée en silence
        self.assertEqual(self._etat(), (StatutTache.A_FAIRE, _j(0), True))

    def test_modifiee_d_abord_puis_supprimee_de_l_autre_reste_recuperable(self):
        self.assertEqual(self._reporter(3).status_code, 200)
        supprimer_tache(self.u, self.t.pk)
        self.assertEqual(self._post(f'taches/{self.t.pk}/restaurer/').status_code, 200)
        self.assertEqual(self._etat(), (StatutTache.A_FAIRE, _j(3), False))

    def test_un_report_rejoue_apres_une_modification_ne_la_defait_pas(self):
        """La réponse du report se perd ; l'autre appareil change le jour ; le rejeu (même clé) n'écrase rien."""
        version = self._reporter(1).json()['tache']['lock_version']
        self.assertEqual(self._reporter(5, version=version, cle='autre').status_code, 200)
        self.assertEqual(self._reporter(1).status_code, 200)
        self.assertEqual(self._etat()[1], _j(5))


class PhraseEcriteAvantTests(_Base):
    """Une phrase tapée sans réseau se lit au moment où elle a été ÉCRITE."""

    def _lire(self, texte, **plus):
        return self._post('saisie-rapide/', {'texte': texte, 'apercu': True, **plus})

    def _champs(self, texte, **plus):
        return self._lire(texte, **plus).json()['lignes'][0]['champs']

    def test_demain_ecrit_avant_hier_est_hier(self):
        self.assertEqual(self._champs('Payer demain')['jour_prevu'], _j(1).isoformat())
        self.assertEqual(self._champs('Payer demain', il_y_a=2 * 86400)['jour_prevu'], _j(-1).isoformat())
        self.assertEqual(self._champs('Payer ce soir', il_y_a=86400)['jour_prevu'], _j(-1).isoformat())

    def test_un_age_absurde_est_refuse(self):
        for age in (-1, 31 * 86400, '60'):
            self.assertEqual(self._lire('Payer demain', il_y_a=age).status_code, 400, age)

    def test_une_ligne_au_jour_passe_est_creee(self):
        ligne = {'index': 0, 'client_id': 'c:0', 'titre': 'Payer', 'jour_prevu': _j(-1).isoformat(),
                 'heure_debut': '15:00', 'rappels': [{'jour': _j(-1).isoformat(), 'heure': '15:00'}]}
        reponse = self._post('saisie-rapide/', {'lignes': [ligne], 'apercu': False})
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(Tache.objects.get().jour_prevu, _j(-1))


class ChangementsDHeureTests(_Base):
    """Au Maroc en 2026 : 03 h devient 02 h le 15/02 ; 02 h devient 03 h le 22/03 ; 02 h devient 01 h le 20/09."""

    def _rappel(self, jour, heure, minute=0):
        return Rappel.objects.create(
            company=self.a, proprietaire=self.u, tache=fabriques.tache(self.u, jour_prevu=jour),
            jour=jour, heure=datetime.time(heure, minute))

    def _balayer(self, rappel, debut_utc, minutes):
        """Un passage par minute ; rend les heures murales où le rappel est parti."""
        partis = []
        for n in range(minutes):
            instant = (debut_utc + datetime.timedelta(minutes=n)).astimezone(CASABLANCA)
            if balayage.executer(instant)['rappels']:
                partis.append(instant.strftime('%H:%M'))
        rappel.refresh_from_db()
        return partis, rappel.statut

    def _utc(self, *quand):
        return datetime.datetime(*quand, tzinfo=datetime.timezone.utc)

    def test_le_rappel_de_9_h_sonne_a_9_h_avant_et_apres(self):
        for jour, utc in (((2026, 2, 14), 8), ((2026, 2, 15), 9), ((2026, 3, 21), 9), ((2026, 3, 22), 8),
                          ((2026, 9, 19), 8), ((2026, 9, 20), 9)):
            with self.subTest(jour=jour):
                rappel = self._rappel(datetime.date(*jour), 9)
                self.assertEqual(self._balayer(rappel, self._utc(*jour, utc - 1, 58), 6),
                                 (['09:00'], StatutRappel.ENVOYE))

    def test_l_heure_qui_revient_deux_fois_ne_sonne_qu_une_fois(self):
        rappel = self._rappel(datetime.date(2026, 2, 15), 2, 30)
        self.assertEqual(self._balayer(rappel, self._utc(2026, 2, 15, 1, 25), 75), (['02:30'], StatutRappel.ENVOYE))

    def test_l_heure_qui_n_existe_pas_sonne_juste_apres(self):
        rappel = self._rappel(datetime.date(2026, 3, 22), 2, 30)
        self.assertEqual(self._balayer(rappel, self._utc(2026, 3, 22, 1, 55), 10), (['03:00'], StatutRappel.ENVOYE))

    def test_une_serie_garde_son_heure_a_travers_le_changement(self):
        for veille in (datetime.date(2026, 2, 14), datetime.date(2026, 3, 21), datetime.date(2026, 9, 19)):
            with self.subTest(veille=veille):
                regle = RegleRecurrence.objects.create(
                    company=self.a, proprietaire=self.u, frequence='quotidien', date_debut=veille)
                t = fabriques.tache(self.u, jour_prevu=veille, heure_debut=datetime.time(2, 30), recurrence=regle,
                                    occurrence_du=veille)
                tard = datetime.datetime.combine(veille, datetime.time(23, 50), tzinfo=CASABLANCA)
                with mock.patch.object(timezone, 'now', return_value=tard):
                    suite = terminer_tache(self.u, t.pk).suivante
                self.assertEqual((suite.jour_prevu, suite.heure_debut),
                                 (veille + datetime.timedelta(days=1), datetime.time(2, 30)))

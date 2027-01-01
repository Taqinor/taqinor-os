"""« Annuler » un report : tout revient où c'était, ou rien ne bouge.
Horloge : mercredi 30/09/2026, 10 h."""
import datetime
import json
import pathlib

from rest_framework.test import APIClient

from testkit.time import frozen

from apps.crm.models import LeadActivity, RelanceEtape
from apps.crm.tests_cockpit_controle import GEL, _Base, _jour

URL = '/api/django/crm/relance-etapes/'
CONTRAT = json.loads(
    (pathlib.Path(__file__).parent / 'contract_samples'
     / 'relance_annuler_report.json').read_text(encoding='utf-8'))


class AnnulerReportTests(_Base):

    def setUp(self):
        super().setUp()
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.lead = self._lead()
        self.etape = self._etape(self.lead, _jour(0), heure=15)
        self.suite = self._etape(self.lead, _jour(2))
        RelanceEtape.objects.filter(lead=self.lead).update(cadence_depart=GEL)

    def _etat(self):
        self.lead.refresh_from_db()
        return (self.lead.relance_date, self.lead.saisies_humaines, list(
            RelanceEtape.objects.filter(lead=self.lead).order_by('pk').values()))

    def _reporter(self, **corps):
        resp = self.api.post(
            f'{URL}{self.etape.pk}/reporter/',
            {'rappel_le': _jour(5).isoformat(), 'note': 'Essai', **corps},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['annulation_report']

    def _annuler(self, jeton, api=None, etape=None):
        return (api or self.api).post(
            f'{URL}{(etape or self.etape).pk}/annuler-report/',
            {'jeton': jeton}, format='json')

    def _refuse(self, resp, statut=409):
        self.assertEqual(resp.status_code, statut, resp.data)

    def test_tout_revient_ou_c_etait(self):
        for mode in ('decaler', 'veille'):
            with self.subTest(mode=mode):
                avant = self._etat()
                jeton = self._reporter(mode=mode)
                self.assertNotEqual(self._etat(), avant)
                resp = self._annuler(jeton)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual(self._etat(), avant)
                self.assertEqual(resp.data['due_date'], _jour(0).isoformat())
                self.assertLessEqual(set(CONTRAT['exemple']), set(resp.data))
                note = LeadActivity.objects.filter(
                    lead=self.lead).latest('pk')
                self.assertIsNone(note.user_id)
                self.assertIn('Report annulé par', note.body)

    def test_une_fiche_qui_a_bouge_n_est_pas_touchee(self):
        jeton = self._reporter()
        RelanceEtape.objects.filter(pk=self.suite.pk).update(note='autre')
        etat = self._etat()
        resp = self._annuler(jeton)
        self._refuse(resp)
        self.assertEqual(resp.data['erreurs'],
                         CONTRAT['exemple_refus']['erreurs'])
        self.assertEqual(self._etat(), etat)

    def test_un_second_clic_ne_defait_rien_de_plus(self):
        jeton = self._reporter()
        self.assertEqual(self._annuler(jeton).status_code, 200)
        self._refuse(self._annuler(jeton))

    def test_le_jeton_est_celui_de_cette_etape_et_de_ce_jour(self):
        jeton = self._reporter()
        self._refuse(self._annuler(jeton, etape=self.suite))
        self._refuse(self._annuler(jeton[:-2] + 'xx'))
        self._refuse(self._annuler(''), 400)
        api = APIClient()
        api.force_authenticate(self.acteur)
        with frozen(GEL + datetime.timedelta(hours=25)):
            self._refuse(self._annuler(jeton, api))

    def test_seuls_l_auteur_et_son_responsable_annulent(self):
        for role, statut in (('responsable', 403), ('admin', 200)):
            with self.subTest(role=role):
                jeton = self._reporter()
                api = APIClient()
                api.force_authenticate(
                    self._utilisateur(f'autre-{role}', role_legacy=role))
                self._refuse(self._annuler(jeton, api), statut)
                if statut == 403:
                    self.assertEqual(self._annuler(jeton).status_code, 200)

    def test_une_veille_longue_ne_s_annule_pas(self):
        self.assertIsNone(self._reporter(
            mode='veille', rappel_le=_jour(61).isoformat()))

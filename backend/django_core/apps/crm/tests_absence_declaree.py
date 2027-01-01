"""L5S-082, L5S-083, L5S-172 — déclarer une absence : ce qui tombe pendant, le
report au retour, et le retrait. Horloge : mercredi 30/09/2026, 10 h."""
import datetime
import json
import pathlib

from rest_framework.test import APIClient

from authentication.models import Company
from testkit.time import frozen

from apps.crm.controle_suivi import controle_suivi
from apps.crm.models import LeadActivity, PeriodeAbsence, RelanceEtape
from apps.crm.tests_cockpit_controle import GEL, _Base, _jour

URL = '/api/django/crm/relance-etapes/absences/'
CONTRAT = json.loads(
    (pathlib.Path(__file__).parent / 'contract_samples' / 'absences.json')
    .read_text(encoding='utf-8'))
#: Du lundi 05/10 au vendredi 09/10 ; retour le lundi 12/10.
DEBUT, FIN, RETOUR = _jour(5), _jour(9), _jour(12)


class _BaseAbsence(_Base):

    def setUp(self):
        super().setUp()
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        self.chef = self._utilisateur('chef', role_legacy='admin')
        self.chef_api = self._client(self.chef)
        self.moi_api = self._client(self.acteur)

    def _client(self, user):
        api = APIClient()
        api.force_authenticate(user)
        return api

    def _corps(self, **champs):
        return {'utilisateur': self.acteur.pk, 'date_debut': DEBUT.isoformat(),
                'date_fin': FIN.isoformat(), **champs}

    def _declarer(self, api=None, **champs):
        return (api or self.chef_api).post(
            URL, self._corps(**champs), format='json')

    def _apercu(self, api=None, **champs):
        return (api or self.chef_api).get(URL + 'apercu/', self._corps(**champs))

    def _promis(self, lead, jour):
        etape = self._etape(lead, jour)
        RelanceEtape.objects.filter(pk=etape.pk).update(rappel_convenu_le=jour)
        return etape

    def _dates(self, lead):
        return list(lead.relance_etapes.order_by('ordre')
                    .values_list('due_date', flat=True))


class ApercuTests(_BaseAbsence):

    def test_trois_rappels_promis_et_douze_etapes_comptes_a_part(self):
        for _ in range(3):
            self._promis(self._lead(), _jour(6))
        for rang in range(12):
            self._etape(self._lead(), _jour(5 + rang % 5))
        lead = self._lead()
        self._etape(lead, _jour(4))                       # avant
        self._etape(lead, _jour(10))                      # après
        avant = RelanceEtape.objects.count()
        resp = self._apercu()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(set(resp.data), set(CONTRAT['exemple_apercu']))
        self.assertEqual(
            (resp.data['rappels_promis'], resp.data['autres_etapes'],
             resp.data['etapes_deplacables'], resp.data['retour_le']),
            (3, 12, 12, RETOUR.isoformat()))
        self.assertEqual(len(resp.data['a_traiter']), 3)
        for ligne in resp.data['a_traiter']:
            self.assertEqual(
                set(ligne), set(CONTRAT['exemple_apercu']['a_traiter'][0]))
            self.assertEqual(ligne['raison'], 'rappel_promis')
        self.assertEqual(RelanceEtape.objects.count(), avant)
        self.assertFalse(PeriodeAbsence.objects.exists())

    def test_une_visite_se_traite_a_la_main(self):
        self._etape(self._lead(), _jour(6), cadence='visite')
        donnees = self._apercu().data
        self.assertEqual(
            (donnees['rappels_promis'], donnees['autres_etapes'],
             donnees['etapes_deplacables'],
             [x['raison'] for x in donnees['a_traiter']]), (0, 1, 0, ['visite']))

    def test_un_commercial_ne_lit_que_ses_propres_dates(self):
        self.assertEqual(self._apercu(self.moi_api).status_code, 200)
        resp = self._apercu(self.moi_api, utilisateur=self.chef.pk)
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(list(resp.data['erreurs']), ['utilisateur'])

    def test_un_parametre_manquant_ou_mal_ecrit_est_nomme(self):
        for champ, valeur in (('utilisateur', 'abc'), ('date_debut', ''),
                              ('date_fin', '31/12')):
            with self.subTest(champ=champ):
                resp = self._apercu(**{champ: valeur})
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])


class DeclarerTests(_BaseAbsence):

    def test_le_report_garde_les_ecarts_et_ne_compte_rien(self):
        lead = self._lead()
        for jour in (_jour(5), _jour(7), _jour(8)):
            self._etape(lead, jour)
        promis = self._lead()
        self._promis(promis, _jour(6))
        self._etape(promis, _jour(7))
        resp = self._declarer(reporter_au_retour=True, remplacant=self.chef.pk)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(set(resp.data), set(CONTRAT['exemple_declaree']))
        self.assertEqual(set(resp.data['absence']),
                         set(CONTRAT['exemple_declaree']['absence']))
        self.assertEqual(resp.data['etapes_reportees'], 3)
        self.assertEqual([x['lead'] for x in resp.data['a_traiter']],
                         [promis.pk] * 2)
        self.assertEqual(self._dates(lead), [_jour(12), _jour(14), _jour(15)])
        self.assertEqual(self._dates(promis), [_jour(6), _jour(7)])
        for etape in lead.relance_etapes.all():
            self.assertEqual((etape.nb_reports, etape.rappel_convenu_le),
                             (0, None))
        lead.refresh_from_db()
        self.assertEqual(lead.owner_id, self.acteur.pk)
        note = LeadActivity.objects.filter(
            lead=lead, body__contains='absence de').get()
        self.assertIsNone(note.user_id)

    def test_sans_report_demande_rien_ne_bouge(self):
        lead = self._lead()
        self._etape(lead, _jour(6))
        resp = self._declarer()
        self.assertEqual(resp.data['etapes_reportees'], 0)
        self.assertEqual(self._dates(lead), [_jour(6)])

    def test_aucun_retard_compte_pendant_l_absence(self):
        """Lu avant, pendant et après : le retard ne commence qu'au retour."""
        lead = self._lead()
        self._etape(lead, _jour(5))
        self.assertEqual(self._declarer().status_code, 201)
        for jours, attendu in ((0, 0), (8, 0), (14, 3)):
            maintenant = GEL + datetime.timedelta(days=jours)
            with self.subTest(jours=jours):
                controle = controle_suivi(
                    self.company, self.acteur, maintenant=maintenant)
                self.assertEqual(
                    sum(x['jours_de_retard'] for x in
                        controle['exceptions']['en_retard']['lignes']), attendu)

    def test_les_refus_nomment_leur_champ(self):
        voisine = Company.objects.create(nom='Voisine', slug='abs-voisine')
        etranger = self._utilisateur('etranger')
        type(etranger).objects.filter(pk=etranger.pk).update(company=voisine)
        for champ, statut, corps in (
                ('date_fin', 409, {'date_fin': _jour(4).isoformat()}),
                ('date_fin', 409, {'date_fin': _jour(900).isoformat()}),
                ('date_fin', 409, {'date_debut': '9999-12-30',
                                   'date_fin': '9999-12-31'}),
                ('utilisateur', 409, {'utilisateur': etranger.pk}),
                ('remplacant', 409, {'remplacant': etranger.pk}),
                ('remplacant', 409, {'remplacant': self.acteur.pk}),
                ('motif', 400, {'motif': 'plage'}),
                ('utilisateur', 400, {'utilisateur': True})):
            with self.subTest(corps=corps):
                resp = self._declarer(**corps)
                self.assertEqual(resp.status_code, statut, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])
        self.assertEqual(
            self._declarer(date_fin=_jour(4).isoformat()).data['erreurs'],
            CONTRAT['exemple_refus']['erreurs'])
        self.assertFalse(PeriodeAbsence.objects.exists())

    def test_deux_absences_ne_se_chevauchent_pas(self):
        self.assertEqual(self._declarer().status_code, 201)
        resp = self._declarer()
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(list(resp.data['erreurs']), ['date_debut'])
        self.assertEqual(PeriodeAbsence.objects.count(), 1)

    def test_un_commercial_declare_les_siennes_jamais_celles_d_un_autre(self):
        self.assertEqual(self._declarer(
            self.moi_api, utilisateur=self.chef.pk).status_code, 409)
        self.assertEqual(self._declarer(self.moi_api).status_code, 201)


class ListeEtRetraitTests(_BaseAbsence):

    def _liste(self, api):
        resp = api.get(URL)
        self.assertEqual(resp.status_code, 200)
        return [x['id'] for x in resp.data['absences']]

    def _absence(self, qui, debut, fin, company=None):
        return PeriodeAbsence.objects.create(
            company=company or self.company, utilisateur=qui,
            date_debut=debut, date_fin=fin)

    def test_chacun_lit_les_siennes_et_celles_de_ses_equipes(self):
        mienne = self._absence(self.acteur, DEBUT, FIN)
        du_chef = self._absence(self.chef, _jour(1), _jour(2))
        fermeture = self._absence(None, _jour(20), _jour(21))
        self._absence(self.acteur, _jour(-9), _jour(-5))      # finie
        self._absence(None, DEBUT, FIN, company=Company.objects.create(
            nom='Ailleurs', slug='abs-ailleurs'))
        self.assertEqual(self._liste(self.chef_api),
                         [du_chef.pk, mienne.pk, fermeture.pk])
        self.assertEqual(self._liste(self.moi_api), [mienne.pk, fermeture.pk])
        [_chef, ligne, _f] = self.chef_api.get(URL).data['absences']
        self.assertEqual(set(ligne), set(CONTRAT['exemple']['absences'][0]))

    def test_le_retrait(self):
        mienne = self._absence(self.acteur, DEBUT, FIN)
        du_chef = self._absence(self.chef, DEBUT, FIN)
        finie = self._absence(self.acteur, _jour(-9), _jour(-5))
        fermeture = self._absence(None, _jour(20), _jour(21))
        for absence, statut in ((mienne, 204), (mienne, 404), (du_chef, 404),
                                (finie, 409), (fermeture, 404)):
            resp = self.moi_api.delete(f'{URL}{absence.pk}/')
            self.assertEqual(resp.status_code, statut)
        self.assertEqual(
            set(PeriodeAbsence.objects.values_list('pk', flat=True)),
            {du_chef.pk, finie.pk, fermeture.pk})

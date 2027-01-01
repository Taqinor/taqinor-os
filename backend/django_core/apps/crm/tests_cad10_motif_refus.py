"""CAD10 — le motif de refus, FACULTATIF, dans le panneau « Refus ».

Avant : « Refus » posait l'étape « Décider la suite » sans demander pourquoi,
et le motif n'était exigé que bien plus tard, à la mise en « perdu » — quand
personne ne se souvient de ce que le client a dit.

Done : le refus SANS motif passe toujours ; le motif choisi atterrit sur la
ligne de chatter de la touche (jamais sur ``Lead.motif_perte`` : « perdu »
reste une décision humaine, MRY22). Contrat partagé : la réponse porte les
clés de l'exemple committé ``relance_etape_v2.json``.
"""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.geste_touche import CLES_DU_GESTE
from apps.crm.models import Lead, LeadActivity, MotifPerte, RelanceEtape
from apps.parametres.models import CompanyProfile

User = get_user_model()

MERCREDI = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)

CONTRATS = Path(__file__).resolve().parent / 'contract_samples'


def _contrat():
    return json.loads((CONTRATS / 'relance_etape_v2.json')
                      .read_text(encoding='utf-8'))


class _Base(TestCase):
    slug = 'cad10'

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom='CAD10 Solaire', slug=self.slug)
        CompanyProfile.objects.get_or_create(company=self.company)
        MotifPerte.objects.create(company=self.company, nom='Prix')
        MotifPerte.objects.create(company=self.company, nom='Ancien motif',
                                  archived=True)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Nadia', stage=stages.CONTACTED,
            owner=self.acteur, telephone='+212661001001')
        quand = MERCREDI + datetime.timedelta(hours=1)
        self.etape = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact', ordre=4,
            canal=RelanceEtape.Canal.APPEL, libelle='Appel 3', due_at=quand,
            due_date=quand.astimezone(horaires.CASABLANCA).date())
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _refus(self, **corps):
        corps.setdefault('outcome', 'refuse')
        return self.api.post(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/fait/',
            corps, format='json')

    def _ligne(self):
        return LeadActivity.objects.get(
            lead=self.lead, kind=LeadActivity.Kind.APPEL, outcome='refuse')


class MotifFacultatifTests(_Base):
    slug = 'cad10-base'

    def test_le_refus_sans_motif_passe_toujours(self):
        resp = self._refus()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertNotIn('Motif de refus', self._ligne().body)

    def test_le_motif_choisi_atterrit_sur_la_ligne_de_chatter(self):
        resp = self._refus(motif_refus='prix')
        self.assertEqual(resp.status_code, 200, resp.data)
        # Le libellé EXACT de la liste, même saisi sans la casse.
        self.assertIn('Motif de refus : Prix.', self._ligne().body)

    def test_jamais_sur_le_motif_de_perte_du_lead(self):
        self._refus(motif_refus='Prix')
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.perdu)
        self.assertIn(self.lead.motif_perte, (None, ''))


class RefusNommeTests(_Base):
    slug = 'cad10-refus'

    def test_un_motif_hors_liste_nomme_le_champ(self):
        resp = self._refus(motif_refus='Trop cher selon le voisin')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('« Motif du refus »',
                      resp.data['erreurs']['motif_refus'])
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.A_FAIRE)

    def test_un_motif_archive_est_refuse(self):
        resp = self._refus(motif_refus='Ancien motif')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('motif_refus', resp.data['erreurs'])

    def test_le_motif_d_une_autre_societe_est_refuse(self):
        autre = Company.objects.create(nom='Voisine', slug='cad10-voisine')
        MotifPerte.objects.create(company=autre, nom='Concurrent')
        resp = self._refus(motif_refus='Concurrent')
        self.assertEqual(resp.status_code, 400)

    def test_un_motif_sans_refus_est_refuse(self):
        resp = self._refus(outcome='non_joint', motif_refus='Prix')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('« Refus »', resp.data['erreurs']['motif_refus'])

    # ── CADV118 — l'appel de décision (J+14 du suivi après devis) ──────────
    def _appel_de_decision(self, nom, ordre=8, **sur_le_lead):
        """Une touche OUVERTE de rang ``ordre`` du suivi après devis. Le
        barreau d'ordre 8 (appel, 14 jours) est RENOMMÉ « Appel avec Karim »
        dans le gabarit de la société : il se reconnaît par son barreau,
        jamais par son libellé."""
        from apps.parametres.models_relance import CadenceRelanceEtape
        CadenceRelanceEtape.seed_cadence(self.company, 'apres_devis')
        CadenceRelanceEtape.objects.filter(
            company=self.company, cadence='apres_devis', ordre=8,
        ).update(libelle='Appel avec Karim')
        self.n_leads = getattr(self, 'n_leads', 10) + 1
        lead = Lead.objects.create(
            company=self.company, nom=nom, stage=stages.QUOTE_SENT,
            owner=self.acteur, telephone=f'+2126610010{self.n_leads}',
            **sur_le_lead)
        quand = MERCREDI + datetime.timedelta(hours=1)
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='apres_devis',
            ordre=ordre, canal=RelanceEtape.Canal.APPEL,
            libelle='Appel avec Karim' if ordre == 8 else 'Appel de suivi J+7',
            due_at=quand,
            due_date=quand.astimezone(horaires.CASABLANCA).date())

    def _fait(self, touche, **corps):
        return self.api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/fait/', corps,
            format='json')

    def test_joint_sans_frein_sur_l_appel_de_decision_rend_409(self):
        bloc = _contrat()['ajout_cadv117_frein_decision']
        touche = self._appel_de_decision('Villa Tazi')
        lead = touche.lead
        for corps in ({'outcome': 'joint'},
                      {'outcome': 'joint', 'frein_principal': 'trop cher'}):
            resp = self._fait(touche, **corps)
            self.assertEqual(resp.status_code, 409, resp.data)
            self.assertEqual(resp.data, bloc['exemple_409'])
        touche.refresh_from_db()
        lead.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertIn(lead.frein_principal, ('', None))
        # Avec le frein : la touche est close, le frein posé, UNE ligne de
        # chatter « modification » — et jamais « perdu ».
        resp = self._fait(touche, outcome='joint', frein_principal='prix')
        self.assertEqual(resp.status_code, 200, resp.data)
        touche.refresh_from_db()
        lead.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.FAIT)
        self.assertEqual(touche.outcome, 'joint')
        self.assertEqual(lead.frein_principal, 'prix')
        self.assertFalse(lead.perdu)
        self.assertEqual(LeadActivity.objects.filter(
            lead=lead, kind=LeadActivity.Kind.MODIFICATION,
            field='frein_principal').count(), 1)
        # Aucun frein demandé : frein déjà posé, pas de réponse, « ne plus me
        # contacter », ou toute autre touche d'appel du suivi.
        sans_frein = (
            (self._appel_de_decision('Villa Frein', frein_principal='timing'),
             {'outcome': 'joint'}),
            (self._appel_de_decision('Villa Répondeur'),
             {'outcome': 'non_joint'}),
            (self._appel_de_decision('Villa Stop'),
             {'reponse': 'ne_plus_contacter'}),
            (self._appel_de_decision('Villa J7', ordre=6),
             {'outcome': 'joint'}),
        )
        for autre, corps in sans_frein:
            with self.subTest(lead=autre.lead.nom):
                resp = self._fait(autre, **corps)
                self.assertEqual(resp.status_code, 200, resp.data)
        sans_frein[0][0].lead.refresh_from_db()
        self.assertEqual(sans_frein[0][0].lead.frein_principal, 'timing')

    def test_classer_le_dossier_perdu_avec_motif_sur_l_appel_de_decision(self):
        touche = self._appel_de_decision('Villa Classée')
        resp = self._fait(touche, reponse='perdu')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('motif_perte', resp.data['erreurs'])
        resp = self._fait(touche, reponse='perdu', motif_perte='Prix')
        self.assertEqual(resp.status_code, 200, resp.data)
        touche.refresh_from_db()
        touche.lead.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.FAIT)
        self.assertTrue(touche.lead.perdu)
        self.assertEqual(touche.lead.motif_perte, 'Prix')
        # Sur toute autre touche d'appel du suivi : refusé, rien n'est écrit.
        autre = self._appel_de_decision('Villa J7', ordre=6)
        resp = self._fait(autre, reponse='perdu', motif_perte='Prix')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('reponse', resp.data['erreurs'])
        autre.lead.refresh_from_db()
        self.assertFalse(autre.lead.perdu)

    def test_la_reponse_a_la_forme_du_contrat_cadv117(self):
        contrat = _contrat()
        bloc = contrat['ajout_cadv117_frein_decision']
        # Les six freins : copie conforme de `Lead.FreinPrincipal`.
        self.assertEqual([(f['valeur'], f['libelle']) for f in bloc['freins']],
                         list(Lead.FreinPrincipal.choices))
        touche = self._appel_de_decision('Villa Contrat')
        autre = self._appel_de_decision('Villa J7', ordre=6)
        # T5-01 — le frein DÉJÀ posé est servi sur l'appel de décision seul.
        connu = self._appel_de_decision('Villa Connu', frein_principal='compare')
        autre_connu = self._appel_de_decision(
            'Villa J7 Connu', ordre=6, frein_principal='prix')
        resp = self.api.get('/api/django/crm/relance-etapes/',
                            {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        lignes = {ligne['id']: ligne
                  for ligne in resp.data.get('results', resp.data)}
        self.assertIs(lignes[touche.pk]['appel_decision'], True)
        self.assertIs(lignes[autre.pk]['appel_decision'], False)
        self.assertIs(lignes[self.etape.pk]['appel_decision'], False)
        self.assertEqual(
            {pk: lignes[pk]['lead_frein_principal'] for pk in (
                touche.pk, connu.pk, autre_connu.pk, self.etape.pk)},
            {touche.pk: '', connu.pk: 'compare', autre_connu.pk: '',
             self.etape.pk: ''})
        forme = set(contrat['exemple']['results'][0])
        self.assertEqual(set(contrat['exemple_appel_decision']['results'][0]),
                         forme)
        resp = self._fait(touche, **bloc['corps_fait'])
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(set(resp.data) - CLES_DU_GESTE, forme)
        self.assertIs(resp.data['appel_decision'], True)


class ContratPartageTests(_Base):
    slug = 'cad10-contrat'

    def test_la_reponse_a_la_forme_du_contrat(self):
        resp = self._refus(motif_refus='Prix')
        self.assertEqual(resp.status_code, 200, resp.data)
        contrat = json.loads((CONTRATS / 'relance_etape_v2.json')
                             .read_text(encoding='utf-8'))
        self.assertEqual(set(resp.data) - CLES_DU_GESTE,
                         set(contrat['exemple']['results'][0]))

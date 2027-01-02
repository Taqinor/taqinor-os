"""CAD6 — la réponse « Plus tard — pas maintenant ».

Avant : « rappelez-moi après l'Aïd » n'avait que « À rappeler le… », qui
CONSOMMAIT un barreau et programmait le barreau scripté SUIVANT à la date
convenue — reporter de six semaines envoyait « Je classe ? » à un client qui
demandait seulement du temps. Le texte ``rappel_plus_tard`` existait et
n'était porté par aucun barreau.

Done : après « Plus tard », AUCUN barreau scripté n'est consommé et la reprise
se fait AU MÊME BARREAU à la date convenue (mécanique de veille de CAD26).
Contrat partagé : la réponse porte les clés de l'exemple committé
``relance_etape_v2.json`` (plus ``prochaine_touche``) et le texte proposé la
forme de ``relance_etape_message.json``.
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
from apps.crm.cadence_plan import calculer_echeances_cadence
from apps.parametres.models import CompanyProfile
from apps.parametres.models_relance import CadenceRelanceEtape

User = get_user_model()

MERCREDI = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
#: « Après la rentrée » : mercredi 14 octobre 2026.
DATE_CONVENUE = '2026-10-14'

CONTRATS = Path(__file__).resolve().parent / 'contract_samples'


def _contrat(nom):
    return json.loads((CONTRATS / f'{nom}.json').read_text(encoding='utf-8'))


class _Base(TestCase):
    slug = 'cad6'

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom='CAD6 Solaire', slug=self.slug)
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Aziz', stage=stages.CONTACTED,
            owner=self.acteur, telephone='+212661000601',
            whatsapp='+212661000601')
        gabarits = CadenceRelanceEtape.cadence_pour(self.company, 'contact')
        echeances = calculer_echeances_cadence(
            self.lead, 'contact', MERCREDI, gabarits=gabarits)
        gabarit, echeance = next(
            (g, e) for g, e in echeances if g.ordre == 4)
        self.etape = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='contact',
            ordre=gabarit.ordre, due_at=echeance,
            due_date=echeance.astimezone(horaires.CASABLANCA).date(),
            canal=gabarit.canal, libelle=gabarit.libelle,
            template_cle=gabarit.template_cle or '', cadence_depart=MERCREDI)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _plus_tard(self, etape=None, **corps):
        corps.setdefault('rappel_le', DATE_CONVENUE)
        corps.setdefault('rappel_heure', '11:00')
        etape = etape or self.etape
        return self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'reponse': 'plus_tard', **corps}, format='json')


class PlusTardTests(_Base):
    slug = 'cad6-base'

    def test_plus_tard_du_client_reste_une_promesse(self):
        """D-SUIVI-34 — la RÉPONSE « Plus tard » du client garde sa date
        convenue : c'est lui qui l'a donnée."""
        self.assertEqual(self._plus_tard().status_code, 200)
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(self.etape.rappel_convenu_le,
                         datetime.date.fromisoformat(DATE_CONVENUE))

    def test_apres_plus_tard_annuler_n_est_pas_propose(self):
        """Jugement du 02/01 (O2) — l'étape reste ouverte après « Plus tard » :
        le serveur n'annonce pas d'annulation possible, et la refuse en
        disant pourquoi, sans prétendre que personne n'a rien fait."""
        resp = self._plus_tard()
        self.assertIs(resp.data['annulation']['possible'], False)
        refus = self.api.post(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/annuler/',
            {}, format='json')
        self.assertEqual(refus.status_code, 409)
        for phrase in (resp.data['annulation']['motif'],
                       refus.data['erreurs']['statut']):
            self.assertEqual(
                phrase,
                'Cette étape est encore à faire : il n’y a rien à annuler.')

    def test_plus_tard_ecrit_l_etat_standby(self):
        """CADV77 — la touche reste déplacée au même barreau ET le lead porte
        Standby jusqu'à la date ; rejouer la même date n'ajoute aucune ligne.
        Mutant : retirer ``parquer_lead`` ⇒ ``parc_etat`` vide."""
        self.assertEqual(self._plus_tard().status_code, 200)
        self.lead.refresh_from_db()
        self.assertEqual(
            (self.lead.parc_etat, self.lead.parc_raison, self.lead.parc_jusqu_au),
            ('standby', 'plus_tard_date', datetime.date.fromisoformat(DATE_CONVENUE)))
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.ordre, 4)
        self.assertEqual(self.lead.activites.filter(field='parc_raison').count(), 1)
        self.assertEqual(self._plus_tard().status_code, 200)
        self.assertEqual(self.lead.activites.filter(field='parc_raison').count(), 1)

    def _deux_cycles(self):
        for jour in ('2026-10-14', '2026-10-21'):
            self.assertEqual(self._plus_tard(rappel_le=jour).status_code, 200)

    def test_la_troisieme_reponse_plus_tard_range_au_froid(self):
        """CADV78 — hors du trimestre en cours (gel au 23/09/2026) : Froid, sans
        date, touche non déplacée ; le compte vient du chatter. Mutant :
        plafond 2 → 3 ⇒ échec."""
        self._deux_cycles()
        self.etape.refresh_from_db()
        date_touche = self.etape.due_date
        self.assertEqual(self._plus_tard(rappel_le='2027-03-01').status_code, 200)
        self.lead.refresh_from_db()
        self.assertEqual(
            (self.lead.parc_etat, self.lead.parc_raison, self.lead.parc_jusqu_au,
             self.lead.stage),
            ('nurture', 'pas_maintenant_sans_date', None, stages.COLD))
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.due_date, date_touche)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, outcome='rappel',
            body__contains='rangé au Froid').exists())

    def test_une_fiche_signee_n_est_ni_rangee_au_froid_ni_perdue(self):
        """La ceinture du suivi : le refus nomme le champ, rien n'est écrit."""
        self._deux_cycles()
        MotifPerte.objects.create(company=self.company, nom='Prix trop élevé')
        Lead.objects.filter(pk=self.lead.pk).update(stage=stages.SIGNED)
        decider = self.lead.relance_etapes.create(
            company=self.company, cadence='generique', ordre=1,
            canal='appel', cle='decider_suite', due_at=MERCREDI,
            due_date=MERCREDI.date(), cadence_depart=MERCREDI,
            libelle='Décider la suite')

        def etat():
            return (list(Lead.objects.filter(pk=self.lead.pk).values()),
                    list(self.lead.relance_etapes.order_by('pk').values()),
                    self.lead.activites.count())

        avant = etat()
        for resp in (
                self._plus_tard(rappel_le='2027-03-01'),
                self.api.post(
                    f'/api/django/crm/relance-etapes/{decider.pk}/fait/',
                    {'reponse': 'perdu', 'motif_perte': 'Prix trop élevé'},
                    format='json')):
            self.assertEqual(resp.status_code, 409, resp.data)
            self.assertEqual(list(resp.data['erreurs']), ['reponse'])
            self.assertIn('est signée', resp.data['erreurs']['reponse'])
        self.assertEqual(etat(), avant)

    def test_une_date_du_trimestre_en_cours_reste_un_standby(self):
        self._deux_cycles()
        self.assertEqual(self._plus_tard(rappel_le='2026-09-29').status_code, 200)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.parc_etat, 'standby')
        self.assertEqual(self.lead.stage, stages.CONTACTED)

    def test_le_deuxieme_plus_tard_reste_un_standby(self):
        self._deux_cycles()
        self.lead.refresh_from_db()
        self.assertEqual((self.lead.parc_etat, self.lead.stage),
                         ('standby', stages.CONTACTED))

    def test_aucun_barreau_scripte_n_est_consomme(self):
        resp = self._plus_tard()
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse(self.lead.relance_etapes.filter(
            statut__in=(RelanceEtape.Statut.FAIT,
                        RelanceEtape.Statut.SAUTEE)).exists())
        # Aucun barreau n'est NÉ non plus : la touche est la seule.
        self.assertEqual(self.lead.relance_etapes.count(), 1)

    def test_la_reprise_se_fait_au_meme_barreau_a_la_date_convenue(self):
        self._plus_tard()
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.statut, RelanceEtape.Statut.A_FAIRE)
        self.assertEqual(self.etape.ordre, 4)
        self.assertEqual(self.etape.due_date,
                         datetime.date.fromisoformat(DATE_CONVENUE))

    def test_la_reponse_du_client_est_tracee_et_typee(self):
        self._plus_tard(note='Après les travaux de la cuisine')
        ligne = LeadActivity.objects.get(
            lead=self.lead, kind=LeadActivity.Kind.APPEL)
        self.assertEqual(ligne.outcome, 'rappel')
        self.assertIn('Plus tard — pas maintenant', ligne.body)
        self.assertIn('reprise à cette même étape', ligne.body)
        self.assertIn('Après les travaux de la cuisine', ligne.body)

    def test_la_date_convenue_est_obligatoire_et_nommee(self):
        resp = self._plus_tard(rappel_le='', rappel_heure='')
        self.assertEqual(resp.status_code, 409)
        self.assertIn('« Rappeler le »', resp.data['erreurs']['rappel_le'])

    def test_une_date_passee_est_refusee(self):
        resp = self._plus_tard(rappel_le='2026-09-22')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('rappel_le', resp.data['erreurs'])
        self.etape.refresh_from_db()
        self.assertEqual(self.etape.due_date,
                         self.etape.due_at.astimezone(
                             horaires.CASABLANCA).date())
        self.assertFalse(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.APPEL).exists())

    def test_sur_une_etape_de_filet_la_reponse_est_refusee(self):
        filet = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='generique',
            ordre=1, canal=RelanceEtape.Canal.APPEL,
            libelle='Préparer et envoyer le devis (ou fixer un rappel)',
            due_at=MERCREDI, due_date=MERCREDI.date())
        resp = self._plus_tard(etape=filet)
        self.assertEqual(resp.status_code, 409)
        self.assertIn('reponse', resp.data['erreurs'])


class ContratPartageTests(_Base):
    slug = 'cad6-contrat'

    def test_la_reponse_a_la_forme_du_contrat(self):
        resp = self._plus_tard()
        self.assertEqual(resp.status_code, 200, resp.data)
        attendu = set(_contrat('relance_etape_v2')['exemple']['results'][0])
        self.assertEqual(set(resp.data) - CLES_DU_GESTE, attendu)
        # La prochaine touche annoncée EST la même, à la date convenue.
        self.assertEqual(resp.data['prochaine_touche']['due_date'],
                         DATE_CONVENUE)

    def test_le_texte_rappel_plus_tard_est_propose(self):
        self._plus_tard()
        resp = self.api.get(
            f'/api/django/crm/relance-etapes/{self.etape.pk}/message/',
            {'cle': 'rappel_plus_tard'})
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(set(resp.data),
                         set(_contrat('relance_etape_message')['exemple']))
        # Les crochets restent des crochets : jamais un jour inventé.
        self.assertIn('[jour]', resp.data['message'])

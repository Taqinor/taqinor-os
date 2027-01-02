"""MRY19 — La première prise de contact, posée UNE fois, mesurée juste.

Quatre endroits écrivaient `first_contacted_at` à la main, avec quatre
conditions LÉGÈREMENT différentes — dont deux qui exigeaient l'étape NEW. Un
lead saisi à la main, déjà CONTACTED, ne recevait donc JAMAIS d'horodatage et
sortait silencieusement du KPI. `services.marquer_premier_contact` est
désormais la seule règle : si le champ est vide, on le pose.

Le KPI, lui, ne vaut quelque chose que parce qu'il compte en minutes OUVRÉES :
un lead arrivé vendredi 21 h et rappelé lundi 08:32 vaut 2 minutes, pas
60 heures. Et il renvoie `null` partout sur zéro lead — jamais un 0 % qui
laisserait croire à un échec.

Ces minutes se comptent sur la fenêtre des MESSAGES (décision fondateur du
07/09/2026 : messages dès 08:30, appels jamais avant 09:00) : la première
touche du protocole est le message d'identité, et la demi-heure pendant
laquelle Meryem écrit compte pour du travail.
"""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.test_utils import AssertQueryBudgetMixin
from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_plan import initialiser_plan_relance
from apps.crm.cadence_reperes import prefixe_activite_touche
from apps.crm.selectors import kpi_premier_contact, leads_sla_depasse
from apps.crm.fiche_funnel import avancer_stage_new_vers_contacted
from apps.crm.leads_premier_contact import (
    marquer_premier_contact, maybe_set_first_contacted_at,
    retirer_premier_contact_annule,
)
from apps.parametres.models import CompanyProfile

User = get_user_model()

CASA = horaires.CASABLANCA
KPI_URL = '/api/django/crm/leads/kpi-premier-contact/'


def _company(slug, objectif=5):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    profil, _ = CompanyProfile.objects.get_or_create(company=company)
    profil.premier_contact_objectif_min = objectif
    profil.save(update_fields=['premier_contact_objectif_min'])
    return company


class MarquerPremierContactTests(TestCase):
    def setUp(self):
        self.company = _company('mry19-pose')
        self.acteur = User.objects.create_user(
            username='mry19-u', password='x', role_legacy='responsable',
            company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Prospect', owner=self.acteur)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def test_pose_une_seule_fois(self):
        self.assertTrue(marquer_premier_contact(self.lead))
        premier = self.lead.first_contacted_at
        self.assertFalse(marquer_premier_contact(self.lead))
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.first_contacted_at, premier)

    def test_pose_meme_hors_de_letape_NEW(self):
        """LE trou fermé : un lead saisi à la main, déjà CONTACTED, ne
        recevait jamais d'horodatage — donc n'entrait jamais dans le KPI."""
        self.lead.stage = stages.CONTACTED
        self.lead.save(update_fields=['stage'])
        self.assertTrue(marquer_premier_contact(self.lead))
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_chemin_noter(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/noter/',
            {'body': 'Appelé, pas de réponse'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_chemin_log_interaction(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_chemin_avancer_stage_new_vers_contacted(self):
        avancer_stage_new_vers_contacted(self.lead, self.acteur)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.CONTACTED)
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_chemin_maybe_set_first_contacted_at(self):
        ancien = Lead.objects.get(pk=self.lead.pk)
        self.lead.stage = stages.CONTACTED
        self.lead.save(update_fields=['stage'])
        maybe_set_first_contacted_at(ancien, self.lead)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_aucun_chemin_necrase_un_horodatage_existant(self):
        pose = timezone.now() - datetime.timedelta(days=3)
        Lead.objects.filter(pk=self.lead.pk).update(first_contacted_at=pose)
        self.lead.refresh_from_db()
        self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/noter/',
            {'body': 'Deuxième appel'}, format='json')
        avancer_stage_new_vers_contacted(self.lead, self.acteur)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.first_contacted_at, pose)

    def test_ne_leve_jamais(self):
        self.assertFalse(marquer_premier_contact(None))


class KpiPremierContactTests(TestCase):
    def setUp(self):
        self.company = _company('mry19-kpi')
        self.acteur = User.objects.create_user(
            username='mry19-kpi-u', password='x', role_legacy='responsable',
            company=self.company)

    def _lead(self, cree_le, contacte_le=None, **kw):
        champs = {'company': self.company, 'nom': 'Prospect',
                  'owner': self.acteur, 'source': Lead.Source.OS_NATIVE}
        champs.update(kw)
        lead = Lead.objects.create(**champs)
        maj = {'date_creation': cree_le}
        if contacte_le is not None:
            maj['first_contacted_at'] = contacte_le
        Lead.objects.filter(pk=lead.pk).update(**maj)
        return Lead.objects.get(pk=lead.pk)

    @frozen('2026-09-24T22:00:00+01:00')
    def test_requetes_constantes_avec_le_nombre_de_leads(self):
        # ACVI79 — profil et jours ouvrés lus une fois, pas une fois par lead.
        # Gelé le soir : la limite « du matin » n'est calculée que pour un lead
        # de nuit, c'est elle qui coûtait 3 requêtes par lead hors journée.
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from django.utils import timezone

        def creer(nombre):
            arrivee = timezone.now() - datetime.timedelta(days=5)
            for _ in range(nombre):
                self._lead(arrivee, arrivee + datetime.timedelta(days=2))

        def cout():
            with CaptureQueriesContext(connection) as ctx:
                kpi = kpi_premier_contact(self.company)
            return len(ctx), kpi['nb_leads']

        creer(3)
        a_trois, nb = cout()
        self.assertEqual(nb, 3)
        creer(6)
        a_neuf, nb = cout()
        self.assertEqual(nb, 9)
        self.assertEqual(a_neuf, a_trois)

    def test_null_partout_sur_zero_lead(self):
        kpi = kpi_premier_contact(self.company)
        self.assertEqual(kpi['nb_leads'], 0)
        for cle in ('nb_sous_objectif', 'pct_sous_objectif',
                    'mediane_minutes_ouvrees', 'nb_nuit_rappeles_avant_930'):
            self.assertIsNone(kpi[cle], cle)

    def test_deux_minutes_ouvrees_par_dessus_un_week_end(self):
        """Le cas qui rendrait un KPI calendaire faux à charge : vendredi
        21 h → lundi 08:32 = 2 minutes ouvrées, pas 60 heures."""
        self._lead(datetime.datetime(2026, 9, 4, 21, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 7, 8, 32, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['mediane_minutes_ouvrees'], 2)
        self.assertEqual(kpi['nb_sous_objectif'], 1)
        self.assertEqual(kpi['pct_sous_objectif'], 100.0)

    def test_les_minutes_ouvrees_comptent_depuis_louverture_des_messages(self):
        """Décision fondateur du 07/09/2026 — la première prise de contact du
        protocole est un MESSAGE, posable dès 08:30 ; les appels, eux,
        n'ouvrent qu'à 09:00. Le compteur de ce KPI doit donc partir de 08:30,
        sinon un lead de nuit répondu par WhatsApp à 08:35 afficherait 0
        minute écoulée — et l'escalade `escalader_premier_contact` ne partirait
        jamais avant 9 h, quel que soit le retard pris avant."""
        # Arrivé dimanche 6 septembre (hors jour ouvré), message lundi 08:35.
        self._lead(datetime.datetime(2026, 9, 6, 12, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 7, 8, 35, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['mediane_minutes_ouvrees'], 5)
        # Le même délai compté sur la fenêtre d'APPEL vaudrait 0 : c'est
        # exactement le chiffre que ce KPI ne doit PAS produire.
        self.assertEqual(
            horaires.minutes_ouvrees_entre(
                datetime.datetime(2026, 9, 6, 12, 0, tzinfo=CASA),
                datetime.datetime(2026, 9, 7, 8, 35, tzinfo=CASA),
                self.company, canal='appel'),
            0)

    def test_un_lead_lent_sort_de_lobjectif(self):
        self._lead(datetime.datetime(2026, 9, 2, 9, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 2, 11, 0, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['nb_sous_objectif'], 0)
        self.assertEqual(kpi['mediane_minutes_ouvrees'], 120)

    def test_leads_de_nuit_comptes_et_rappeles_avant_930(self):
        # Arrivé mercredi 23 h (hors fenêtre), rappelé jeudi 09:00.
        self._lead(datetime.datetime(2026, 9, 2, 23, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 3, 9, 0, tzinfo=CASA))
        # Arrivé mercredi 23 h, rappelé jeudi 14:00 — trop tard.
        self._lead(datetime.datetime(2026, 9, 2, 23, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 3, 14, 0, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['nb_nuit'], 2)
        self.assertEqual(kpi['nb_nuit_rappeles_avant_930'], 1)

    def test_un_lead_de_nuit_rappele_le_lendemain_matin_compte(self):
        # Lundi 7 septembre 2026, 23 h → limite mardi 8 à 09:30.
        self._lead(datetime.datetime(2026, 9, 7, 23, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 8, 8, 40, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['nb_nuit'], 1)
        self.assertEqual(kpi['nb_nuit_rappeles_avant_930'], 1)

    def test_un_lead_de_nuit_rappele_DEUX_JOURS_plus_tard_ne_compte_pas(self):
        """LE défaut : la garde ne regardait que l'HEURE au cadran. Un lead
        arrivé lundi 23 h et rappelé jeudi 08:00 passait pour « rappelé avant
        9 h 30 » alors qu'il avait dormi deux jours — la promesse mesurée est
        « le lendemain matin », pas « un matin »."""
        self._lead(datetime.datetime(2026, 9, 7, 23, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 10, 8, 0, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['nb_nuit'], 1)
        self.assertEqual(kpi['nb_nuit_rappeles_avant_930'], 0)

    def test_le_week_end_ne_compte_pas_comme_un_retard(self):
        """Vendredi 21 h → le prochain jour OUVRÉ est le lundi : un rappel
        lundi 08:32 tient la promesse."""
        self._lead(datetime.datetime(2026, 9, 4, 21, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 7, 8, 32, tzinfo=CASA))
        self.assertEqual(
            kpi_premier_contact(self.company,
                                jours=3650)['nb_nuit_rappeles_avant_930'], 1)

    def test_un_lead_arrive_avant_louverture_a_sa_matinee_le_jour_meme(self):
        """Arrivé mardi 07 h (hors fenêtre mais un jour ouvré) : il n'a pas de
        nuit à attendre, sa limite est 9 h 30 le JOUR MÊME."""
        self._lead(datetime.datetime(2026, 9, 8, 7, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 8, 8, 40, tzinfo=CASA))
        self.assertEqual(
            kpi_premier_contact(self.company,
                                jours=3650)['nb_nuit_rappeles_avant_930'], 1)

    def test_un_lead_jamais_contacte_compte_au_denominateur(self):
        """Il compte comme lead, pas comme délai : l'oublier gonflerait le
        pourcentage de réussite en cachant les leads jamais rappelés."""
        self._lead(datetime.datetime(2026, 9, 2, 9, 0, tzinfo=CASA))
        self._lead(datetime.datetime(2026, 9, 2, 9, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 2, 9, 2, tzinfo=CASA))
        kpi = kpi_premier_contact(self.company, jours=3650)
        self.assertEqual(kpi['nb_leads'], 2)
        self.assertEqual(kpi['nb_sous_objectif'], 1)
        self.assertEqual(kpi['pct_sous_objectif'], 50.0)

    def test_les_leads_du_miroir_odoo_sont_exclus(self):
        self._lead(datetime.datetime(2026, 9, 2, 9, 0, tzinfo=CASA),
                   source=Lead.Source.ODOO_IMPORT_TEST)
        self.assertEqual(
            kpi_premier_contact(self.company, jours=3650)['nb_leads'], 0)

    def test_lobjectif_vient_du_profil_societe(self):
        autre = _company('mry19-kpi-obj', objectif=15)
        self.assertEqual(
            kpi_premier_contact(autre)['objectif_minutes'], 15)

    def test_isolation_entre_societes(self):
        voisine = _company('mry19-kpi-voisine')
        self._lead(datetime.datetime(2026, 9, 2, 9, 0, tzinfo=CASA),
                   datetime.datetime(2026, 9, 2, 9, 2, tzinfo=CASA))
        self.assertEqual(kpi_premier_contact(voisine)['nb_leads'], 0)


class KpiApiTests(AssertQueryBudgetMixin, TestCase):
    def setUp(self):
        self.company = _company('mry19-api')
        # VTA4 — les lectures CRM exigent le code fin ``crm_voir``.
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='mry19-lecteur',
            permissions=['crm_voir'])
        self.normal = User.objects.create_user(
            username='mry19-api-u', password='x', company=self.company,
            role=role)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.normal)}')

    def _mesure_acvi95(self, api, url):
        """ACVI95 — une lecture sous plafond, sans la colonne `etude_params`."""
        with self.assertMaxQueries(40) as ctx:
            resp = api.get(url)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertFalse([q['sql'] for q in ctx.captured_queries
                          if '"etude_params"' in q['sql']])
        return len(ctx.captured_queries)

    def test_budget_deux_tailles_sans_etude_params(self):
        def peupler(nombre):
            for i in range(nombre):
                Lead.objects.create(company=self.company, nom=f'K{i}',
                                    stage=stages.CONTACTED)

        peupler(5)
        self._mesure_acvi95(self.api, KPI_URL)  # échauffement
        n = self._mesure_acvi95(self.api, KPI_URL)
        peupler(10)
        self.assertEqual(self._mesure_acvi95(self.api, KPI_URL), n)

    def test_lecture_ouverte_a_tout_porteur_de_crm_voir(self):
        resp = self.api.get(KPI_URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        for cle in ('objectif_minutes', 'nb_leads', 'nb_sous_objectif',
                    'pct_sous_objectif', 'mediane_minutes_ouvrees',
                    'nb_nuit_rappeles_avant_930', 'nb_nuit'):
            self.assertIn(cle, resp.data)

    def test_chacun_voit_le_chiffre_de_sa_portee(self):
        """L5F-076 (Reda, 27/12/2026) — deux commerciaux : chacun ne compte que
        ses leads (« vos leads ») ; le Directeur compte toute l'équipe."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import SCOPE_SELF
        vendeur = Role.objects.create(
            company=self.company, nom='mry19-vendeur',
            permissions=['crm_voir', SCOPE_SELF])
        directeur = Role.objects.create(
            company=self.company, nom='mry19-directeur',
            permissions=['crm_voir', 'roles_gerer'])
        lus = {}
        for nom, role, nombre in (('a', vendeur, 1), ('b', vendeur, 2),
                                  ('chef', directeur, 0)):
            compte = User.objects.create_user(
                username=f'mry19-portee-{nom}', password='x',
                company=self.company, role=role)
            for i in range(nombre):
                Lead.objects.create(company=self.company, nom=f'{nom}{i}',
                                    stage=stages.NEW, owner=compte)
            lus[nom] = compte
        for nom, attendu in (('a', (1, 'vos_leads')), ('b', (2, 'vos_leads')),
                             ('chef', (3, 'equipe'))):
            api = APIClient()
            api.force_authenticate(lus[nom])
            lu = api.get(KPI_URL).data
            self.assertEqual((lu['nb_leads'], lu['portee']), attendu, nom)

    def test_parametre_jours_invalide_retombe_sur_le_defaut(self):
        resp = self.api.get(KPI_URL, {'jours': 'beaucoup'})
        self.assertEqual(resp.status_code, 200)

    def test_le_chatter_reste_intact(self):
        """Garde négative : le KPI est une LECTURE — il n'écrit rien."""
        avant = LeadActivity.objects.count()
        self.api.get(KPI_URL)
        self.assertEqual(LeadActivity.objects.count(), avant)


#: Un mercredi 10:00, jour et heure ouvrés.
GEL_ANNULATION = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=CASA)
CONTROLE_URL = '/api/django/crm/relance-etapes/controle/'


class RetirerPremierContactAnnuleTests(TestCase):
    """L5F-292 — « joint » puis « Annuler » : le premier contact qui n'a pas
    eu lieu ne reste pas mesuré."""

    def setUp(self):
        gel = frozen(GEL_ANNULATION)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = _company('l5f292')
        self.acteur = User.objects.create_user(
            username='l5f292-u', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _lead(self, nom, cree_le):
        lead = Lead.objects.create(
            company=self.company, nom=nom, owner=self.acteur,
            telephone=f'+212662292{Lead.objects.count():03d}')
        Lead.objects.filter(pk=lead.pk).update(date_creation=cree_le)
        lead.refresh_from_db()
        initialiser_plan_relance(
            lead, self.acteur, depart=GEL_ANNULATION, cadence='contact')
        return lead

    def _ancien(self):
        """Créé six jours plus tôt, jamais contacté : hors délai."""
        return self._lead('Ancien', GEL_ANNULATION - datetime.timedelta(days=6))

    def _recent(self):
        """Créé une heure plus tôt : encore dans le délai."""
        return self._lead('Récent', GEL_ANNULATION - datetime.timedelta(hours=1))

    def _joint(self, lead):
        etape = lead.relance_etapes.filter(statut='a_faire').order_by(
            'due_at', 'ordre').first()
        res = self.api.post(
            f'/api/django/crm/relance-etapes/{etape.pk}/fait/',
            {'outcome': 'joint'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        etape.refresh_from_db()
        return etape

    def _annuler(self, etape):
        """Annule par la route et rend ``(traite_le, pk de la ligne close)``,
        lus AVANT l'annulation (elle efface ``traite_le``)."""
        traite_le = etape.traite_le
        cloture = LeadActivity.objects.filter(
            lead_id=etape.lead_id,
            body__startswith=prefixe_activite_touche(etape),
        ).order_by('-pk').first()
        self._annuler_par_la_route(etape)
        return traite_le, cloture.pk

    def _retirer(self, lead, traite_le, cloture_pk):
        lead.refresh_from_db()
        return retirer_premier_contact_annule(
            lead, traite_le=traite_le, cloture_pk=cloture_pk)

    def _cinq_valeurs(self):
        res = self.api.get(CONTROLE_URL)
        self.assertEqual(res.status_code, 200, res.content)
        mesure = res.data['premier_contact']
        cohorte = [s['premier_contact_median_h']
                   for s in res.data['cohorte_hebdo']]
        return {
            # L5S-247 — la cohorte par semaine oublie aussi le délai annulé.
            'cohorte': [m for m in cohorte if m is not None],
            'mediane_minutes': mesure['mediane_minutes'],
            'dans_le_delai': mesure['dans_le_delai'],
            'plus_longue_attente_heures': mesure['plus_longue_attente_heures'],
            'premier_contact_hors_delai':
                res.data['exceptions']['premier_contact_hors_delai']['total'],
        }

    def _hors_delai(self):
        return set(leads_sla_depasse(self.company).values_list('pk', flat=True))

    def test_annuler_rend_les_cinq_valeurs_et_le_hors_delai(self):
        ancien, recent = self._ancien(), self._recent()
        avant = self._cinq_valeurs()
        self.assertEqual(avant['cohorte'], [])
        self.assertIsNone(avant['mediane_minutes'])
        self.assertEqual(avant['dans_le_delai'], 0)
        self.assertEqual(avant['premier_contact_hors_delai'], 1)
        self.assertEqual(self._hors_delai(), {ancien.pk})

        gestes = [(lead, *self._annuler(self._joint(lead)))
                  for lead in (ancien, recent)]
        faux = self._cinq_valeurs()
        for cle, valeur in avant.items():
            self.assertNotEqual(faux[cle], valeur, cle)

        for lead, traite_le, cloture_pk in gestes:
            version = Lead.objects.get(pk=lead.pk).lock_version
            self.assertTrue(self._retirer(lead, traite_le, cloture_pk))
            self.assertIsNone(lead.first_contacted_at)
            self.assertEqual(lead.lock_version, version + 1)
            self.assertIsNone(
                Lead.objects.get(pk=lead.pk).first_contacted_at)
        self.assertEqual(self._cinq_valeurs(), avant)
        self.assertEqual(self._hors_delai(), {ancien.pk})

    def test_un_autre_contact_le_garde(self):
        lead = self._ancien()
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel saisi à la main.')
        traite_le, cloture_pk = self._annuler(self._joint(lead))
        self.assertFalse(self._retirer(lead, traite_le, cloture_pk))
        lead.refresh_from_db()
        self.assertIsNotNone(lead.first_contacted_at)

    def test_joint_annule_deux_fois_de_suite(self):
        """La ligne close d'une touche DÉJÀ annulée n'est pas un contact."""
        lead = self._ancien()
        for _ in range(2):
            traite_le, cloture_pk = self._annuler(self._joint(lead))
            self.assertTrue(self._retirer(lead, traite_le, cloture_pk))
            lead.refresh_from_db()
            self.assertIsNone(lead.first_contacted_at)

    def _jumelle(self, etape):
        """Une seconde touche à faire de MÊME libellé (second cycle du suivi
        après un réveil)."""
        return RelanceEtape.objects.create(
            company=etape.company, lead=etape.lead, cadence=etape.cadence,
            ordre=etape.ordre + 50, canal=etape.canal, libelle=etape.libelle,
            due_date=etape.due_date, due_at=etape.due_at)

    def _deux_jointes(self):
        """Deux touches « joint » de même libellé, à dix minutes d'écart (hors
        de la fenêtre des effets de la première), et leurs deux lignes."""
        lead = self._ancien()
        premiere = self._joint(lead)
        with frozen(GEL_ANNULATION + datetime.timedelta(minutes=10)):
            seconde = self._jumelle(premiere)
            res = self.api.post(
                f'/api/django/crm/relance-etapes/{seconde.pk}/fait/',
                {'outcome': 'joint'}, format='json')
            self.assertEqual(res.status_code, 200, res.content)
            seconde.refresh_from_db()
        lignes = list(LeadActivity.objects.filter(
            lead=lead, body__startswith=prefixe_activite_touche(premiere),
        ).order_by('pk').values_list('pk', flat=True))
        self.assertEqual(len(lignes), 2)
        return lead, premiere, seconde, lignes

    def _annuler_par_la_route(self, etape, branchee=False):
        """« Annuler » par la route. ``branchee`` faux : sans l'appel que la
        route fait à ``retirer_premier_contact_annule`` (L5S-264), pour juger
        la fonction seule, appelée ensuite par ``_retirer``."""
        url = f'/api/django/crm/relance-etapes/{etape.pk}/annuler/'
        if branchee:
            res = self.api.post(url, {}, format='json')
        else:
            with mock.patch(
                    'apps.crm.leads_premier_contact'
                    '.retirer_premier_contact_annule', return_value=False):
                res = self.api.post(url, {}, format='json')
        self.assertEqual(res.status_code, 200, res.content)

    def test_annuler_par_la_route_rend_les_quatre_mesures(self):
        """L5S-264 — « joint » puis « Annuler », par les routes seules : les
        quatre mesures et la liste « hors délai » reviennent à l'état d'avant
        le geste."""
        ancien, recent = self._ancien(), self._recent()
        avant = self._cinq_valeurs()
        self.assertEqual(self._hors_delai(), {ancien.pk})
        for lead in (ancien, recent):
            etape = self._joint(lead)
            self.assertIsNotNone(
                Lead.objects.get(pk=lead.pk).first_contacted_at)
            self._annuler_par_la_route(etape, branchee=True)
            self.assertIsNone(Lead.objects.get(pk=lead.pk).first_contacted_at)
        self.assertEqual(self._cinq_valeurs(), avant)
        self.assertEqual(self._hors_delai(), {ancien.pk})

    def test_la_route_garde_le_premier_contact_dun_autre_contact(self):
        lead = self._ancien()
        LeadActivity.objects.create(
            company=self.company, lead=lead, user=self.acteur,
            kind=LeadActivity.Kind.APPEL, body='Appel saisi à la main.')
        self._annuler_par_la_route(self._joint(lead), branchee=True)
        self.assertIsNotNone(Lead.objects.get(pk=lead.pk).first_contacted_at)

    def test_joint_annule_deux_fois_de_suite_par_la_route(self):
        """La note d'annulation du premier tour est relue au second."""
        lead = self._ancien()
        for _ in range(2):
            self._annuler_par_la_route(self._joint(lead), branchee=True)
            self.assertIsNone(Lead.objects.get(pk=lead.pk).first_contacted_at)

    def test_deux_touches_de_meme_libelle_la_premiere_annulee(self):
        """La note d'annulation de la PREMIÈRE ne défait pas la ligne de la
        SECONDE, toujours debout : ce contact garde le premier contact."""
        lead, premiere, _seconde, lignes = self._deux_jointes()
        traite_le = premiere.traite_le
        self._annuler_par_la_route(premiere)
        self.assertFalse(self._retirer(lead, traite_le, lignes[0]))
        lead.refresh_from_db()
        self.assertIsNotNone(lead.first_contacted_at)

    def test_deux_touches_de_meme_libelle_les_deux_annulees(self):
        """La première puis la seconde annulées : plus aucun contact."""
        lead, premiere, seconde, lignes = self._deux_jointes()
        traite_premiere, traite_seconde = premiere.traite_le, seconde.traite_le
        self._annuler_par_la_route(premiere)
        self.assertFalse(self._retirer(lead, traite_premiere, lignes[0]))
        self._annuler_par_la_route(seconde)
        # La seconde est hors de la fenêtre du premier contact : rien.
        self.assertFalse(self._retirer(lead, traite_seconde, lignes[1]))
        # Rejouée pour la première, plus aucune ligne debout : il part.
        self.assertTrue(self._retirer(lead, traite_premiere, lignes[0]))
        self.assertIsNone(lead.first_contacted_at)

    def test_annulation_dite_avec_le_mot_etape_reconnue(self):
        """L5S-273 — « Annulation par … : étape « X » » défait la ligne de
        clôture comme « : touche « X » »."""
        lead, premiere, seconde, lignes = self._deux_jointes()
        traite_premiere = premiere.traite_le
        self._annuler_par_la_route(premiere)
        self._annuler_par_la_route(seconde)
        notes = LeadActivity.objects.filter(
            lead=lead, body__startswith='Annulation par ')
        self.assertEqual(notes.count(), 2)
        for note in notes:
            corps = note.body.replace(' : touche « ', ' : étape « ', 1)
            self.assertNotEqual(corps, note.body)
            LeadActivity.objects.filter(pk=note.pk).update(body=corps)
        self.assertTrue(self._retirer(lead, traite_premiere, lignes[0]))
        self.assertIsNone(lead.first_contacted_at)

    def test_hors_de_la_fenetre_il_reste(self):
        lead = self._ancien()
        traite_le, cloture_pk = self._annuler(self._joint(lead))
        for pose_le in (traite_le - datetime.timedelta(seconds=1),
                        traite_le + datetime.timedelta(minutes=2, seconds=1)):
            Lead.objects.filter(pk=lead.pk).update(first_contacted_at=pose_le)
            self.assertFalse(self._retirer(lead, traite_le, cloture_pk))
            lead.refresh_from_db()
            self.assertEqual(lead.first_contacted_at, pose_le)

    def test_la_fiche_d_une_autre_societe_n_est_pas_touchee(self):
        lead = self._ancien()
        traite_le, cloture_pk = self._annuler(self._joint(lead))
        intrus = Lead.objects.get(pk=lead.pk)
        intrus.company = _company('l5f292-autre')
        self.assertFalse(retirer_premier_contact_annule(
            intrus, traite_le=traite_le, cloture_pk=cloture_pk))
        self.assertIsNotNone(
            Lead.objects.get(pk=lead.pk).first_contacted_at)

    def test_idempotente(self):
        lead = self._ancien()
        traite_le, cloture_pk = self._annuler(self._joint(lead))
        self.assertTrue(self._retirer(lead, traite_le, cloture_pk))
        version = Lead.objects.get(pk=lead.pk).lock_version
        self.assertFalse(self._retirer(lead, traite_le, cloture_pk))
        self.assertEqual(Lead.objects.get(pk=lead.pk).lock_version, version)


class UneSeulePoseTests(TestCase):
    """L5F-070 — une seule fonction pose ``first_contacted_at``."""

    def test_aucune_autre_ecriture_dans_le_crm(self):
        import ast
        from pathlib import Path

        racine = Path(__file__).resolve().parent
        ecrivains = set()
        for chemin in racine.rglob('*.py'):
            if chemin.name.startswith('test') or 'migrations' in chemin.parts:
                continue
            for fonction in ast.walk(ast.parse(
                    chemin.read_text(encoding='utf-8'))):
                if not isinstance(fonction, ast.FunctionDef):
                    continue
                for n in ast.walk(fonction):
                    cibles = n.targets if isinstance(n, ast.Assign) else []
                    if any(isinstance(c, ast.Attribute)
                           and c.attr == 'first_contacted_at' for c in cibles):
                        ecrivains.add((chemin.stem, fonction.name))
                    if (isinstance(n, ast.Call)
                            and isinstance(n.func, ast.Attribute)
                            and n.func.attr in ('update', 'create')
                            and any(k.arg == 'first_contacted_at'
                                    for k in n.keywords)):
                        ecrivains.add((chemin.stem, fonction.name))
        self.assertEqual(ecrivains, {
            ('leads_premier_contact', 'marquer_premier_contact'),
            # Annulation d'une étape (L5F-292) : elle efface, ne pose pas.
            ('leads_premier_contact', 'retirer_premier_contact_annule')})

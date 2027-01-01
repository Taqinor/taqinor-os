"""ALEA32 — UNE définition de « en retard », lue partout pareil.

Une touche ``a_faire`` due le vendredi 09/10/2026 : le dimanche 11/10, aucun
jour ouvré de la société ne s'est écoulé depuis l'échéance — elle n'est en
retard NULLE PART (badge ``overdue``, drapeau ``touche_en_retard`` du lead,
scope ``overdue``, chaîne commerciale, ligne du digest de 08:30, cockpit
« Contrôle du suivi », suivi ``statut=en_retard``). Le lundi 12/10 elle l'est
PARTOUT ; un jour férié de la société décale le lundi au mardi, partout.

Horloge par ``testkit.time.frozen`` (aucun mock de la source testée) :
``core.dates.aujourd_hui_local`` et les ``maintenant`` du code lisent la
vraie horloge gelée.
"""
import datetime

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages
from apps.crm.cadence_selectors import (
    jours_ouvres_retard_par_lead, retard_max_par_lead)
from apps.crm.cockpit_equipe import _relances_en_retard
from apps.crm.controle_suivi import (
    compter_en_retard, controle_suivi, retard_ouvre_des_fiches, seuil_retard)
from apps.crm.delegation import apercu_delegation
from apps.crm.management.commands.notifier_relances_dues import (
    _ligne_dossier)
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.models import PeriodeAbsence
from apps.crm.selectors import (
    STATUT_EN_RETARD, chaine_commerciale, ma_file_commercial_items,
    relances_du_jour, relance_etapes_dues,
    relance_etapes_periode)
from apps.crm.serializers_cadence import RelanceEtapeSerializer
from apps.notifications.models import Holiday
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

User = get_user_model()

VENDREDI = datetime.date(2026, 10, 9)
DIMANCHE = datetime.datetime(2026, 10, 11, 10, 0, tzinfo=horaires.CASABLANCA)
LUNDI = datetime.datetime(2026, 10, 12, 10, 0, tzinfo=horaires.CASABLANCA)
MARDI = datetime.datetime(2026, 10, 13, 10, 0, tzinfo=horaires.CASABLANCA)


class RetardUniqueTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='Retard Solaire', slug='alea32-retard')
        CompanyProfile.objects.get_or_create(company=self.company)
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=COMMERCIAL_PERMISSIONS, est_systeme=True)
        self.meryem = User.objects.create_user(
            username='alea32-meryem', password='x',
            company=self.company, role=role)
        self.lead = Lead.objects.create(
            company=self.company, nom='Retard', prenom='P',
            owner=self.meryem, stage=stages.CONTACTED,
            telephone='+212661000321')
        self.etape = RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='generique',
            ordre=1, canal=RelanceEtape.Canal.APPEL, libelle='Faire le devis',
            cle='devis',
            due_at=datetime.datetime.combine(
                VENDREDI, datetime.time(9, 0), tzinfo=horaires.CASABLANCA),
            due_date=VENDREDI)

    def _lectures(self, instant):
        """Les sept lectures de « en retard », à ``instant``."""
        with frozen(instant):
            today = instant.date()
            etape = RelanceEtape.objects.select_related('lead').get(
                pk=self.etape.pk)
            api = APIClient()
            api.credentials(HTTP_AUTHORIZATION=(
                f'Bearer {AccessToken.for_user(self.meryem)}'))
            resp = api.get('/api/django/crm/leads/')
            self.assertEqual(resp.status_code, 200)
            rows = (resp.data['results'] if isinstance(resp.data, dict)
                    else resp.data)
            ligne_lead = next(r for r in rows if r['id'] == self.lead.pk)
            chaine = chaine_commerciale(self.meryem, self.company)
            ligne_chaine = next(
                ligne for ligne in chaine['devis_a_preparer']['leads']
                if ligne['id'] == self.lead.pk)
            controle = controle_suivi(self.company, self.meryem,
                                      maintenant=instant)
            suivi, resume = relance_etapes_periode(
                self.company, self.meryem,
                date_debut=VENDREDI - datetime.timedelta(days=3),
                date_fin=today, statut=STATUT_EN_RETARD)
            fiche = api.get(f'/api/django/crm/leads/{self.lead.pk}/resume/')
            self.assertEqual(fiche.status_code, 200, fiche.data)
            return {
                'resume_assistant': (
                    'relance_en_retard' in fiche.data['alertes']),
                'badge': RelanceEtapeSerializer(etape).data['overdue'],
                'drapeau_lead': ligne_lead['touche_en_retard'],
                'scope_overdue': self.etape.pk in set(relance_etapes_dues(
                    self.company, self.meryem, scope='overdue',
                    today=today).values_list('pk', flat=True)),
                'chaine_commerciale': ligne_chaine['en_retard'],
                'digest': '— en retard' in _ligne_dossier(etape, today),
                'cockpit': controle['exceptions']['en_retard']['total'] == 1,
                'suivi_en_retard': (
                    self.etape.pk in {e.pk for e in suivi}
                    and resume['en_retard'] == 1),
            }

    def test_dimanche_pas_en_retard_partout(self):
        lectures = self._lectures(DIMANCHE)
        self.assertEqual(lectures, {cle: False for cle in lectures})

    def test_resume_assistant_dimanche_pas_en_retard(self):
        self.assertFalse(
            self._lectures(DIMANCHE)['resume_assistant'])
        self.assertTrue(self._lectures(LUNDI)['resume_assistant'])

    def test_lundi_en_retard_partout(self):
        lectures = self._lectures(LUNDI)
        self.assertEqual(lectures, {cle: True for cle in lectures})

    def test_ferie_respecte(self):
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=LUNDI.date())
        lundi = self._lectures(LUNDI)
        self.assertEqual(lundi, {cle: False for cle in lundi})
        mardi = self._lectures(MARDI)
        self.assertEqual(mardi, {cle: True for cle in mardi})

    def _retard_servi(self, instant, pk=None):
        """(pastille, jours) de la fiche et de la liste, toujours égaux."""
        pk = pk or self.lead.pk
        api = APIClient()
        with frozen(instant):
            api.credentials(HTTP_AUTHORIZATION=(
                f'Bearer {AccessToken.for_user(self.meryem)}'))
            fiche = api.get(f'/api/django/crm/leads/{pk}/').data
            liste = next(ligne for ligne in api.get(
                '/api/django/crm/leads/').data['results'] if ligne['id'] == pk)
        lu = [(x['touche_en_retard'], x['jours_ouvres_retard'])
              for x in (fiche, liste)]
        self.assertEqual(lu[0], lu[1])
        self.assertEqual(lu[0][0], lu[0][1] > 0)
        return lu[0][1]

    def test_jours_ouvres_de_retard_servis_sur_la_fiche_et_la_liste(self):
        """L5F-248 — une étape du vendredi : 0 le dimanche, 1 le lundi, 2 le
        mardi, et un jour férié ne compte pas."""
        self.assertEqual([self._retard_servi(j) for j in (
            DIMANCHE, LUNDI, MARDI)], [0, 1, 2])
        # Plus d'un an : la fenêtre du calendrier s'élargit toute seule.
        RelanceEtape.objects.update(due_date=datetime.date(2025, 1, 6))
        self.assertGreater(self._retard_servi(MARDI), 400)
        RelanceEtape.objects.update(due_date=VENDREDI)
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=LUNDI.date())
        self.assertEqual([self._retard_servi(j) for j in (LUNDI, MARDI)],
                         [0, 1])

    def test_jours_ouvres_de_retard_le_nombre_de_la_file_pendant_un_conge(self):
        """L5F-248 — responsable en congé : la fiche, la liste et la file du
        suivi comptent pareil (avant, la fiche comptait les jours de congé)."""
        def file_du_suivi(instant):
            api = APIClient()
            with frozen(instant):
                api.credentials(HTTP_AUTHORIZATION=(
                    f'Bearer {AccessToken.for_user(self.meryem)}'))
                lignes = api.get('/api/django/crm/relance-etapes/', {
                    'lead': self.lead.pk}).data
            lignes = lignes.get('results', lignes) if isinstance(
                lignes, dict) else lignes
            return {x['jours_ouvres_retard'] for x in lignes}

        self.assertEqual(self._retard_servi(MARDI), 2)
        absence = PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.meryem,
            date_debut=LUNDI.date(), date_fin=LUNDI.date())
        self.assertEqual(self._retard_servi(MARDI), 1)
        self.assertEqual(file_du_suivi(MARDI), {1})
        absence.date_fin = MARDI.date()
        absence.save()
        self.assertEqual(self._retard_servi(MARDI), 0)
        self.assertEqual(file_du_suivi(MARDI), {0})

    def test_jours_ouvres_de_retard_requetes_constantes(self):
        """L5F-248 — autant de requêtes pour 5 fiches en retard que pour 60,
        chacune avec une échéance plus ancienne."""
        api = APIClient()

        def mesurer(jusqu_a):
            for n in range(Lead.objects.count(), jusqu_a):
                lead = Lead.objects.create(
                    company=self.company, nom=f'Retard {n}',
                    owner=self.meryem, stage=stages.CONTACTED)
                RelanceEtape.objects.create(
                    company=self.company, lead=lead, cadence='generique',
                    ordre=1, canal=RelanceEtape.Canal.APPEL, libelle='Appel',
                    due_date=VENDREDI - datetime.timedelta(days=n))
            with frozen(MARDI):
                api.credentials(HTTP_AUTHORIZATION=(
                    f'Bearer {AccessToken.for_user(self.meryem)}'))
                url = '/api/django/crm/leads/?page_size=100'
                api.get(url)
                with CaptureQueriesContext(connection) as ctx:
                    lignes = api.get(url).data['results']
            self.assertEqual(len(lignes), jusqu_a)
            self.assertTrue(all(x['jours_ouvres_retard'] for x in lignes))
            return len(ctx.captured_queries)

        self.assertEqual(mesurer(5), mesurer(60))

    def test_seuil_est_le_dernier_jour_compte(self):
        self.assertEqual(seuil_retard(self.company, DIMANCHE.date()),
                         VENDREDI)
        self.assertEqual(seuil_retard(self.company, LUNDI.date()),
                         LUNDI.date())

    def test_files_relances_et_ma_file_lisent_la_regle_unique(self):
        """ALEA65 — ``relance_date`` (lead) lue au seuil en jours ouvrés."""
        Lead.objects.filter(pk=self.lead.pk).update(relance_date=VENDREDI)

        def lectures(instant):
            with frozen(instant):
                today = instant.date()
                relances = relances_du_jour(
                    self.company, self.meryem, scope='overdue', today=today)
                items = ma_file_commercial_items(
                    self.company, self.meryem, today=today)
                return (self.lead.pk in {x.pk for x in relances},
                        any(i['kind'] == 'relance' and
                            i['link'].endswith(f'lead={self.lead.pk}')
                            for i in items))

        self.assertEqual(lectures(DIMANCHE), (False, False))
        self.assertEqual(lectures(LUNDI), (True, True))
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=LUNDI.date())
        self.assertEqual(lectures(LUNDI), (False, False))


class RetardMaxParLeadTests(TestCase):
    """L5S-201 — le plus grand retard COMPTÉ de chaque fiche, en lot."""

    #: Les étapes, les jours ouvrés (réglage, fériés) et les absences.
    REQUETES = 4

    def setUp(self):
        self.company = Company.objects.create(
            nom='Retard Max', slug='l5s201-retard')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.resp = User.objects.create_user(
            username='l5s201-resp', password='x', company=self.company)
        self.lead = self._lead()

    def _lead(self, company=None, owner=None):
        return Lead.objects.create(
            company=company or self.company, nom='Essai suivi 001',
            owner=owner or self.resp, stage=stages.CONTACTED)

    def _etape(self, jour, *, lead=None, ordre=1, **champs):
        lead = lead or self.lead
        return RelanceEtape.objects.create(
            company=lead.company, lead=lead, cadence='generique',
            ordre=ordre, canal=RelanceEtape.Canal.APPEL, libelle='Appel',
            due_date=jour, **champs)

    def _lire(self, today, *leads):
        ids = [lead.pk for lead in (leads or (self.lead,))]
        return retard_max_par_lead(ids, self.company, today)

    def test_vendredi_lu_lundi_un_jour(self):
        self._etape(VENDREDI)
        self.assertEqual(self._lire(LUNDI.date()), {self.lead.pk: 1})

    def test_samedi_lu_dimanche_absent(self):
        self._etape(datetime.date(2026, 10, 10))
        self.assertEqual(self._lire(DIMANCHE.date()), {})

    def test_ferie_non_compte(self):
        self._etape(VENDREDI)
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=LUNDI.date())
        self.assertEqual(self._lire(LUNDI.date()), {})
        self.assertEqual(self._lire(MARDI.date()), {self.lead.pk: 1})

    def test_conge_du_responsable_non_compte(self):
        self._etape(VENDREDI)
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.resp,
            date_debut=LUNDI.date(), date_fin=LUNDI.date())
        self.assertEqual(self._lire(LUNDI.date()), {})
        self.assertEqual(self._lire(MARDI.date()), {self.lead.pk: 1})

    def test_deux_etapes_la_plus_en_retard(self):
        self._etape(LUNDI.date(), ordre=1)
        self._etape(VENDREDI, ordre=2)
        self.assertEqual(self._lire(MARDI.date()), {self.lead.pk: 2})

    def test_etape_close_ou_pas_encore_due_absente(self):
        self._etape(VENDREDI, statut=RelanceEtape.Statut.FAIT)
        self._etape(MARDI.date(), ordre=2)
        self.assertEqual(self._lire(MARDI.date()), {})

    def test_fiche_d_une_autre_societe_absente(self):
        autre = Company.objects.create(
            nom='Retard Max Ailleurs', slug='l5s201-ailleurs')
        ailleurs = self._lead(company=autre, owner=User.objects.create_user(
            username='l5s201-autre', password='x', company=autre))
        self._etape(VENDREDI)
        self._etape(VENDREDI, lead=ailleurs)
        self.assertEqual(self._lire(LUNDI.date(), self.lead, ailleurs),
                         {self.lead.pk: 1})

    def test_meme_nombre_de_requetes_pour_1_et_200_fiches(self):
        self._etape(VENDREDI)
        with self.assertNumQueries(self.REQUETES):
            self.assertEqual(len(self._lire(LUNDI.date())), 1)
        leads = [self.lead] + [self._lead() for _ in range(199)]
        for lead in leads[1:]:
            self._etape(VENDREDI, lead=lead)
        with self.assertNumQueries(self.REQUETES):
            self.assertEqual(len(self._lire(LUNDI.date(), *leads)), 200)

    def test_zero_fiche_zero_requete(self):
        with self.assertNumQueries(0):
            self.assertEqual(
                retard_max_par_lead([], self.company, LUNDI.date()), {})


MERCREDI = datetime.datetime(2026, 10, 14, 10, 0, tzinfo=horaires.CASABLANCA)
LUNDI_5 = datetime.date(2026, 10, 5)


class ComptageCommunTests(TestCase):
    """L5S-041/042 — congé du 12 au 14/10, férié le 13/10, lu le 14/10.

    Deux dossiers de la même personne : échéance du 05/10 (en retard) et du
    09/10 (aucun jour compté depuis : PAS en retard, alors qu'elle précède le
    seuil société du 14/10)."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='Retard Commun', slug='l5s041-retard')
        CompanyProfile.objects.get_or_create(company=self.company)
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=COMMERCIAL_PERMISSIONS, est_systeme=True)
        self.absente = User.objects.create_user(
            username='l5s041-absente', password='x', company=self.company,
            role=role)
        self.chef = User.objects.create_user(
            username='l5s041-chef', password='x', company=self.company,
            role_legacy='responsable')
        Holiday.objects.create(company=self.company, nom='Férié société',
                               date=datetime.date(2026, 10, 13))
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.absente,
            date_debut=LUNDI.date(), date_fin=MERCREDI.date())
        self.poses = 0
        for jour in (LUNDI_5, VENDREDI):
            self._dossier(jour)

    def _dossier(self, jour):
        """Un dossier « joint sans devis » avec sa touche « faire le devis »."""
        self.poses += 1
        lead = Lead.objects.create(
            company=self.company, owner=self.absente, stage=stages.CONTACTED,
            nom=f'Essai retard {self.poses:03d}', telephone='06 00 00 00 01')
        LeadActivity.objects.bulk_create([LeadActivity(
            company=self.company, lead=lead, user=self.absente,
            kind=LeadActivity.Kind.APPEL, outcome='joint', body='appel')])
        RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='generique', ordre=1,
            canal=RelanceEtape.Canal.APPEL, libelle='Faire le devis',
            cle='devis', due_date=jour,
            due_at=datetime.datetime.combine(
                jour, datetime.time(9, 0), tzinfo=horaires.CASABLANCA))

    def _etapes(self):
        return RelanceEtape.objects.filter(company=self.company)

    def _pastilles(self):
        return sum(RelanceEtapeSerializer(e).data['overdue']
                   for e in self._etapes().select_related('lead'))

    def _file(self):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.absente)}'))
        resp = api.get('/api/django/crm/relance-etapes/', {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        return sum(ligne['overdue'] for ligne in resp.data['results'])

    def _ecrans(self):
        company, moi = self.company, self.absente
        suivi, resume = relance_etapes_periode(
            company, moi, date_debut=LUNDI_5, date_fin=MERCREDI.date(),
            statut=STATUT_EN_RETARD)
        chaine = chaine_commerciale(moi, company)
        controle = controle_suivi(company, moi, maintenant=MERCREDI)
        return {
            'file': self._file(),
            'suivi_resume': resume['en_retard'],
            'suivi_liste': len(suivi),
            'chaine_joints': sum(
                x['en_retard']
                for x in chaine['joints_sans_devis']['leads']),
            'chaine_devis': sum(
                x['en_retard']
                for x in chaine['devis_a_preparer']['leads']),
            'equipe': _relances_en_retard(company, [moi.pk]).get(moi.pk, 0),
            'delegation': apercu_delegation(
                self.chef, moi)['etapes_en_retard'],
            'controle': controle['exceptions']['en_retard']['total'],
        }

    def test_compte_egale_les_pastilles_avec_un_conge(self):
        with frozen(MERCREDI):
            self.assertEqual(self._pastilles(), 1)
            self.assertEqual(
                compter_en_retard(self._etapes(), self.company), 1)

    def test_compte_d_une_autre_societe_vide(self):
        autre = Company.objects.create(
            nom='Retard Commun Ailleurs', slug='l5s041-ailleurs')
        with frozen(MERCREDI):
            self.assertEqual(compter_en_retard(self._etapes(), autre), 0)

    def test_meme_nombre_de_requetes_a_2_et_40_etapes(self):
        comptes = []
        with frozen(MERCREDI):
            for total in (2, 40):
                while self.poses < total:
                    self._dossier(LUNDI_5 - datetime.timedelta(self.poses))
                with CaptureQueriesContext(connection) as ctx:
                    compter_en_retard(self._etapes(), self.company)
                comptes.append(len(ctx.captured_queries))
        self.assertEqual(comptes[0], comptes[1])

    def test_tous_les_ecrans_rendent_le_nombre_de_pastilles(self):
        with frozen(MERCREDI):
            pastilles = self._pastilles()
            ecrans = self._ecrans()
        self.assertEqual(pastilles, 1)
        self.assertEqual(ecrans, {nom: pastilles for nom in ecrans})


class JoursRetardServiTests(TestCase):
    """L5S-202 — ``jours_retard`` sur chaque étape servie : LA règle
    ``_jours_comptes``, 0 hors retard, jamais contre la pastille."""

    URL = '/api/django/crm/relance-etapes/'

    def setUp(self):
        gel = frozen(MERCREDI)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom='Retard Servi', slug='l5s202-retard')
        CompanyProfile.objects.get_or_create(company=self.company)
        role, _ = Role.objects.get_or_create(
            company=self.company, nom='Commercial responsable',
            defaults={'permissions': list(COMMERCIAL_PERMISSIONS)})
        self.resp = User.objects.create_user(
            username='l5s202-resp', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.resp)}')

    def _lead(self):
        return Lead.objects.create(
            company=self.company, nom='Essai suivi 002', owner=self.resp,
            stage=stages.CONTACTED)

    def _etape(self, lead, jour, *, ordre=1, **champs):
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='generique',
            ordre=ordre, canal=RelanceEtape.Canal.APPEL, libelle='Appel',
            due_date=jour, **champs)

    def _servies(self, **params):
        resp = self.api.get(self.URL, params)
        self.assertEqual(resp.status_code, 200, resp.data)
        return {ligne['id']: ligne
                for ligne in resp.data.get('results', resp.data)}

    def test_pastille_et_nombre_vont_ensemble(self):
        lead = self._lead()
        # Lundi 5 → mercredi 14 : 7 jours ouvrés, moins le 8 en congé.
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.resp,
            date_debut=datetime.date(2026, 10, 8),
            date_fin=datetime.date(2026, 10, 8))
        vieille = self._etape(lead, LUNDI_5)
        recente = self._etape(lead, MARDI.date(), ordre=2)
        du_jour = self._etape(lead, MERCREDI.date(), ordre=3)
        close = self._etape(
            lead, LUNDI_5, ordre=4, statut=RelanceEtape.Statut.FAIT)
        lignes = self._servies(lead=lead.pk)
        self.assertEqual(
            {e.pk: lignes[e.pk]['jours_retard']
             for e in (vieille, recente, du_jour, close)},
            {vieille.pk: 6, recente.pk: 1, du_jour.pk: 0, close.pk: 0})
        for ligne in lignes.values():
            self.assertEqual(ligne['overdue'], ligne['jours_retard'] > 0)
        self.assertEqual(
            max(ligne['jours_retard'] for ligne in lignes.values()),
            retard_max_par_lead(
                [lead.pk], self.company, MERCREDI.date())[lead.pk])

    def test_pas_une_requete_de_plus_par_ligne(self):
        def mesurer(nombre):
            for _ in range(nombre):
                self._etape(self._lead(), LUNDI_5)
            self._servies(scope='all')  # échauffement
            with CaptureQueriesContext(connection) as ctx:
                lignes = self._servies(scope='all')
            self.assertEqual({ligne['jours_retard']
                              for ligne in lignes.values()}, {7})
            return len(ctx.captured_queries)

        self.assertEqual(mesurer(2), mesurer(18))


class JoursOuvresRetardFicheTests(JoursRetardServiTests):
    """L5S-262(a) — ``jours_ouvres_retard`` : un nombre par FICHE, depuis sa
    plus ancienne échéance dépassée (étape ouverte OU date de relance posée à
    la main), jours ouvrés, congés du responsable déduits."""

    # La classe mère sert de fixtures : ses deux tests ne sont pas rejoués.
    test_pastille_et_nombre_vont_ensemble = None
    test_pas_une_requete_de_plus_par_ligne = None

    def _fiche(self, *, etape=None, **champs):
        lead = self._lead()
        Lead.objects.filter(pk=lead.pk).update(**champs)
        lead.refresh_from_db()
        ligne = self._etape(lead, etape or MERCREDI.date())
        return lead, ligne

    def _nombres(self):
        lignes = self._servies(scope='all')
        return {ligne['lead']: ligne['jours_ouvres_retard']
                for ligne in lignes.values()}

    def test_etape_date_manuelle_et_les_deux(self):
        etape, _ = self._fiche(etape=LUNDI_5)
        date_seule, _ = self._fiche(relance_date=LUNDI_5)
        les_deux, _ = self._fiche(etape=MARDI.date(), relance_date=LUNDI_5)
        rien, _ = self._fiche(relance_date=MERCREDI.date())
        # Lundi 5 → mercredi 14, week-end déduit.
        self.assertEqual(self._nombres(), {
            etape.pk: 7, date_seule.pk: 7, les_deux.pk: 7, rien.pk: 0})

    def test_un_rappel_manuel_en_retard_compte_dans_le_retard_de_la_fiche(self):
        """L5S-290 (D-SUIVI-21) — une date de relance posée à la main et
        dépassée compte comme une étape en retard : même nombre de jours, que
        la fiche ait une étape ouverte à l'heure, plus récente, ou aucune."""
        temoin, _ = self._fiche(etape=LUNDI_5)
        a_l_heure, _ = self._fiche(relance_date=LUNDI_5)
        plus_ancien, _ = self._fiche(etape=MARDI.date(), relance_date=LUNDI_5)
        nombres = self._nombres()
        self.assertEqual(nombres[temoin.pk], 7)
        self.assertEqual(nombres[a_l_heure.pk], nombres[temoin.pk])
        self.assertEqual(nombres[plus_ancien.pk], nombres[temoin.pk])
        sans_etape = self._lead()
        Lead.objects.filter(pk=sans_etape.pk).update(relance_date=LUNDI_5)
        sans_etape.refresh_from_db()
        self.assertEqual(retard_ouvre_des_fiches(
            [sans_etape], self.company, MERCREDI.date()), {sans_etape.pk: 7})

    def test_la_file_sert_le_retard_ouvre_de_chaque_ligne_comme_le_contrat(self):
        """L5S-292 — chaque ligne de la file (``?scope=all``) porte
        ``jours_ouvres_retard``, un entier, tel que le contrat le publie ; le
        seuil du vieux retard (5 jours ouvrés, congé du responsable déduit,
        D-SUIVI-8) se lit dessus."""
        import json
        import pathlib

        contrat = json.loads((
            pathlib.Path(__file__).parent / 'contract_samples'
            / 'relance_etape_v2.json').read_text(encoding='utf-8'))
        self.assertIn('jours_ouvres_retard', contrat['notes'])
        publiees = [ligne for cle, bloc in contrat.items()
                    if cle.startswith('exemple') and isinstance(bloc, dict)
                    for ligne in bloc.get('results', ())]
        self.assertTrue(publiees)
        for ligne in publiees:
            self.assertIs(type(ligne['jours_ouvres_retard']), int, ligne['id'])

        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.resp,
            date_debut=datetime.date(2026, 10, 8),
            date_fin=datetime.date(2026, 10, 8))
        # Mardi 6 → mercredi 14 : 6 jours ouvrés, moins le 8 en congé = 5.
        au_seuil, _ = self._fiche(etape=datetime.date(2026, 10, 6))
        # Mercredi 7 → mercredi 14 : 5 jours ouvrés, moins le congé = 4.
        dessous, _ = self._fiche(etape=datetime.date(2026, 10, 7))
        a_l_heure, _ = self._fiche()
        lignes = self._servies(scope='all')
        self.assertEqual(len(lignes), 3)
        for ligne in lignes.values():
            self.assertIs(type(ligne['jours_ouvres_retard']), int)
        self.assertEqual(self._nombres(), {
            au_seuil.pk: 5, dessous.pk: 4, a_l_heure.pk: 0})

    def test_conge_et_toutes_les_etapes_de_la_fiche(self):
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.resp,
            date_debut=datetime.date(2026, 10, 8),
            date_fin=datetime.date(2026, 10, 8))
        lead, vieille = self._fiche(etape=LUNDI_5)
        recente = self._etape(lead, MARDI.date(), ordre=2)
        lignes = self._servies(lead=lead.pk)
        self.assertEqual(
            [(lignes[e.pk]['jours_retard'], lignes[e.pk]['jours_ouvres_retard'])
             for e in (vieille, recente)], [(6, 6), (1, 6)])

    def test_le_selecteur_par_fiche_rend_le_nombre_de_la_ligne(self):
        """L5S-262(b) — étape échue, rappel manuel seul, les deux, rien ;
        congé du responsable et week-end déduits ; une autre société jugée
        sur SON calendrier, sans le congé d'ici."""
        PeriodeAbsence.objects.create(
            company=self.company, utilisateur=self.resp,
            date_debut=datetime.date(2026, 10, 8),
            date_fin=datetime.date(2026, 10, 8))
        fiches = [self._fiche(**champs)[0] for champs in (
            {'etape': LUNDI_5}, {'relance_date': LUNDI_5},
            {'etape': MARDI.date(), 'relance_date': LUNDI_5}, {})]
        fiches = list(Lead.objects.filter(pk__in=[f.pk for f in fiches]))
        rendu = jours_ouvres_retard_par_lead(fiches)
        self.assertEqual(rendu, self._nombres())
        self.assertEqual(sorted(rendu.values()), [0, 6, 6, 6])
        autre = Company.objects.create(nom='Voisine', slug='l5s262b-voisine')
        voisin = Lead.objects.create(
            company=autre, nom='Essai suivi 004', relance_date=LUNDI_5)
        self.assertEqual(
            jours_ouvres_retard_par_lead([*fiches, voisin]),
            {**rendu, voisin.pk: 7})
        self.assertEqual(jours_ouvres_retard_par_lead([]), {})

    def test_le_selecteur_ne_coute_rien_par_fiche(self):
        """Quatre requêtes pour la page entière : les échéances dépassées, et
        le calendrier de la société (horaires, jours fériés, congés)."""
        def requetes(nombre):
            fiches = [self._fiche(etape=LUNDI_5)[0] for _ in range(nombre)]
            with CaptureQueriesContext(connection) as ctx:
                jours_ouvres_retard_par_lead(fiches)
            return len(ctx.captured_queries)

        requetes(1)  # échauffement
        self.assertEqual((requetes(2), requetes(50)), (4, 4))

    def test_zero_quand_la_fiche_ne_se_relance_plus_ou_autre_societe(self):
        attendus = {}
        for champs in ({'perdu': True}, {'ne_plus_contacter': True},
                       {'stage': stages.SIGNED}, {'stage': stages.COLD}):
            lead, _ = self._fiche(
                etape=LUNDI_5, relance_date=LUNDI_5, **champs)
            attendus[lead.pk] = 0
        autre = Company.objects.create(nom='Voisine', slug='l5s262-voisine')
        voisin = Lead.objects.create(
            company=autre, nom='Essai suivi 003', relance_date=LUNDI_5)
        self.assertEqual(retard_ouvre_des_fiches(
            [voisin], self.company, MERCREDI.date()), {voisin.pk: 0})
        self.assertEqual(self._nombres(), attendus)

    def test_requetes_constantes(self):
        def mesurer(nombre):
            for _ in range(nombre):
                self._fiche(etape=LUNDI_5, relance_date=LUNDI_5)
            self._servies(scope='all')  # échauffement
            with CaptureQueriesContext(connection) as ctx:
                self._servies(scope='all')
            return len(ctx.captured_queries)

        self.assertEqual(mesurer(2), mesurer(18))

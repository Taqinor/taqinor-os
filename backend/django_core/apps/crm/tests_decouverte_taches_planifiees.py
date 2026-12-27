"""L5S-006 — chaque tâche planifiée ``crm.*`` existe vraiment.

Lot de GEL : un seul fichier pour TOUS les noms ``crm.*``. La découverte est
celle d'un worker au démarrage (``app.loader.import_default_modules()``, ce qui
déclenche les ``autodiscover_tasks`` de ``erp_agentique/celery.py``). Aucun
planificateur n'est lancé.
"""
import datetime
import io
from decimal import Decimal
from unittest import mock

from celery.schedules import crontab
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase

from apps.crm import cadence_filet, cadence_reveil_saison, horaires, stages
from apps.crm import tasks as crm_tasks
from apps.crm.models import Client, Lead, LeadActivity, RelanceEtape
from apps.notifications import services as notifications_services
from apps.notifications.models import Notification
from apps.parametres.models import CompanyProfile
from apps.ventes.models import Devis
from authentication.models import Company
from erp_agentique.celery import app
from testkit.time import frozen

User = get_user_model()

#: Les douze noms ``crm.*`` du calendrier. ``crm.appointment_reminders`` vit
#: dans ``apps/ventes/scheduled.py`` : il compte comme les autres.
NOMS_AU_CALENDRIER = (
    'crm.appointment_reminders',
    'crm.attribuer_leads_echus',
    'crm.bilan_hebdo_relances',
    'crm.escalader_premier_contact',
    'crm.escalader_rappels_demandes',
    'crm.notifier_relances_dues',
    'crm.poser_reveils_saisonniers',
    'crm.reancrer_relances_demo',
    'crm.recalculer_scores_obsoletes',
    'crm.recycler_leads_non_travailles',
    'crm.snapshot_forecast_hebdo',
    'crm.traiter_chaine_acceptation',
)

#: Les trois noms ``crm.*`` enregistrés HORS calendrier.
NOMS_HORS_CALENDRIER = (
    'crm.assembler_photos_toit',
    'crm.chercher_emprise_toit',
    'crm.sync_odoo_leads',
)


def _taches_crm_enregistrees():
    app.loader.import_default_modules()
    return {nom for nom in app.tasks if nom.startswith('crm.')}


def _noms_crm_du_calendrier():
    return {entree['task'] for entree in app.conf.beat_schedule.values()
            if entree['task'].startswith('crm.')}


class DecouverteDesTachesCrmTests(SimpleTestCase):

    def test_les_deux_listes_ecrites_font_douze_et_trois(self):
        self.assertEqual(len(set(NOMS_AU_CALENDRIER)), 12)
        self.assertEqual(len(set(NOMS_HORS_CALENDRIER)), 3)
        self.assertEqual(
            set(NOMS_AU_CALENDRIER) & set(NOMS_HORS_CALENDRIER), set())

    def test_le_calendrier_porte_les_douze_noms_ecrits(self):
        self.assertEqual(sorted(_noms_crm_du_calendrier()),
                         sorted(NOMS_AU_CALENDRIER))

    def test_chaque_tache_crm_du_calendrier_est_enregistree(self):
        absentes = sorted(
            _noms_crm_du_calendrier() - _taches_crm_enregistrees())
        self.assertEqual(
            absentes, [],
            f'Tâches planifiées absentes du registre Celery : {absentes}')

    def test_les_quinze_noms_ecrits_sont_enregistres(self):
        attendues = set(NOMS_AU_CALENDRIER) | set(NOMS_HORS_CALENDRIER)
        absentes = sorted(attendues - _taches_crm_enregistrees())
        self.assertEqual(
            absentes, [],
            f'Tâches `crm.*` absentes du registre Celery : {absentes}')

    def test_aucune_tache_crm_hors_des_listes_ecrites(self):
        attendues = set(NOMS_AU_CALENDRIER) | set(NOMS_HORS_CALENDRIER)
        nouvelles = sorted(_taches_crm_enregistrees() - attendues)
        self.assertEqual(
            nouvelles, [],
            f'Tâches `crm.*` enregistrées mais non listées ici : {nouvelles}')


# ── L5S-007 — le calendrier des tâches ``crm.*`` est GELÉ ───────────────────
#
# Horaire crontab : (minute, hour, day_of_week, day_of_month, month_of_year),
# en heure ``Africa/Casablanca``. Aucune entrée ``crm.*`` ne porte d'arguments ;
# la seule option posée est la péremption ``expires`` (en secondes).

def _fige(tache, minute='*', hour='*', day_of_week='*', day_of_month='*',
          month_of_year='*', expire=None):
    return {
        'tache': tache,
        'horaire': ('crontab', minute, hour, day_of_week, day_of_month,
                    month_of_year),
        'args': (),
        'kwargs': {},
        'options': {} if expire is None else {'expires': expire},
    }


CALENDRIER_GELE = {
    'crm-appointment-reminders': _fige(
        'crm.appointment_reminders', minute='*/15', expire=900),
    'crm-recalculer-scores-obsoletes': _fige(
        'crm.recalculer_scores_obsoletes', minute='10', hour='4'),
    'crm-recycler-leads-non-travailles': _fige(
        'crm.recycler_leads_non_travailles', minute='0', expire=3600),
    'crm-notifier-relances-dues': _fige(
        'crm.notifier_relances_dues', minute='30', hour='8'),
    'crm-escalader-premier-contact': _fige(
        'crm.escalader_premier_contact', minute='*/5', expire=300),
    'crm-traiter-chaine-acceptation': _fige(
        'crm.traiter_chaine_acceptation', minute='45', hour='8'),
    'crm-attribuer-leads-echus': _fige(
        'crm.attribuer_leads_echus', expire=60),
    'crm-bilan-hebdo-relances': _fige(
        'crm.bilan_hebdo_relances', minute='0', hour='7', day_of_week='1'),
    'crm-poser-reveils-saisonniers': _fige(
        'crm.poser_reveils_saisonniers', minute='0', hour='9',
        month_of_year='6-9'),
    'crm-escalader-rappels-demandes': _fige(
        'crm.escalader_rappels_demandes', minute='*/30', expire=1800),
    'crm-snapshot-forecast-hebdo': _fige(
        'crm.snapshot_forecast_hebdo', minute='0', hour='5', day_of_week='1'),
    'crm-reancrer-relances-demo': _fige(
        'crm.reancrer_relances_demo', minute='30', hour='5'),
}

_CLES_D_ENTREE_CONNUES = {'task', 'schedule', 'args', 'kwargs', 'options'}


def _horaire_lisible(horaire):
    if isinstance(horaire, crontab):
        return ('crontab',) + tuple(
            str(getattr(horaire, f'_orig_{champ}'))
            for champ in ('minute', 'hour', 'day_of_week', 'day_of_month',
                          'month_of_year'))
    secondes = getattr(horaire, 'run_every', horaire)
    if hasattr(secondes, 'total_seconds'):
        secondes = secondes.total_seconds()
    return ('intervalle', secondes)


def _calendrier_crm_reel():
    reel = {}
    for cle, entree in app.conf.beat_schedule.items():
        if not (entree['task'].startswith('crm.') or cle.startswith('crm-')):
            continue
        ligne = {
            'tache': entree['task'],
            'horaire': _horaire_lisible(entree['schedule']),
            'args': tuple(entree.get('args', ())),
            'kwargs': dict(entree.get('kwargs', {})),
            'options': dict(entree.get('options', {})),
        }
        inconnues = sorted(set(entree) - _CLES_D_ENTREE_CONNUES)
        if inconnues:
            ligne['cles_inconnues'] = inconnues
        reel[cle] = ligne
    return reel


class CalendrierCrmGeleTests(SimpleTestCase):
    maxDiff = None

    def test_aucune_entree_ajoutee_ou_retiree(self):
        reel = _calendrier_crm_reel()
        absentes = sorted(set(CALENDRIER_GELE) - set(reel))
        nouvelles = sorted(set(reel) - set(CALENDRIER_GELE))
        self.assertEqual(
            (absentes, nouvelles), ([], []),
            f'Entrées disparues : {absentes} ; entrées nouvelles : {nouvelles}')

    def test_chaque_entree_est_inchangee(self):
        reel = _calendrier_crm_reel()
        for cle, attendu in CALENDRIER_GELE.items():
            with self.subTest(entree=cle):
                self.assertEqual(
                    reel.get(cle), attendu,
                    f"L'entrée « {cle} » du calendrier a changé")

    def test_les_horaires_sont_en_heure_de_casablanca(self):
        self.assertEqual(app.conf.timezone, 'Africa/Casablanca')


# ── L5S-008 — le SECOND passage des tâches qui écrivent dans le suivi ───────
#
# Chaque corps de tâche est appelé DEUX fois de suite à date fixe (jamais en
# attendant l'heure), puis la commande / fonction équivalente une troisième
# fois. Aucun envoi réel : les trois canaux hors application sont simulés.

#: Mardi ouvré, dans la fenêtre des messages ET des appels, en saison (juin à
#: septembre) des réveils.
INSTANT = datetime.datetime(2026, 7, 14, 10, 0, tzinfo=horaires.CASABLANCA)

_CANAUX = ('_dispatch_email', '_dispatch_whatsapp', '_dispatch_webpush')


def _etat():
    """Ce que les tâches peuvent écrire : étapes, chatter, notifications,
    responsable des leads."""
    return {
        'etapes': sorted(RelanceEtape.objects.values_list(
            'lead_id', 'cadence', 'ordre', 'statut', 'libelle', 'due_date')),
        'activites': sorted(LeadActivity.objects.values_list(
            'lead_id', 'kind', 'body'), key=repr),
        'notifications': sorted(Notification.objects.values_list(
            'recipient_id', 'event_type', 'title')),
        'responsables': sorted(Lead.objects.values_list('pk', 'owner_id'),
                               key=repr),
    }


class SecondPassageDesTachesTests(TestCase):

    def setUp(self):
        gel = frozen(INSTANT)
        gel.start()
        self.addCleanup(gel.stop)
        self.envois = []
        for canal in _CANAUX:
            simulacre = mock.patch.object(notifications_services, canal)
            self.envois.append(simulacre.start())
            self.addCleanup(simulacre.stop)
        self.company = Company.objects.create(
            nom='Essai suivi 001', slug='essai-suivi-001')
        self.profil, _ = CompanyProfile.objects.get_or_create(
            company=self.company)
        self.owner = User.objects.create_user(
            'essai_commercial_001', password='x', role_legacy='responsable',
            company=self.company)

    def _lead(self, numero, jours=0, **champs):
        champs.setdefault('owner', self.owner)
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai suivi {numero:03d}', **champs)
        if jours:
            Lead.objects.filter(pk=lead.pk).update(
                date_creation=INSTANT - datetime.timedelta(days=jours))
            lead.refresh_from_db()
        return lead

    def _passer(self, appel):
        """Un passage, callbacks ``on_commit`` compris ; rend (retour, nombre
        d'appels cumulés aux canaux simulés)."""
        with self.captureOnCommitCallbacks(execute=True):
            retour = appel()
        return retour, sum(simulacre.call_count for simulacre in self.envois)

    def _deux_passages(self, tache, commande=None):
        """Deux passages du corps de tâche, puis la commande : rend les deux
        retours après avoir exigé que seul le premier écrive."""
        avant = _etat()
        premier, envois_1 = self._passer(tache)
        apres_un = _etat()
        self.assertNotEqual(apres_un, avant, "le 1er passage n'écrit rien")
        second, envois_2 = self._passer(tache)
        self.assertEqual(_etat(), apres_un, 'le 2e passage a écrit')
        self.assertEqual(envois_2, envois_1, 'le 2e passage a envoyé')
        self.assertEqual(set(second), set(premier))
        if commande is not None:
            _, envois_3 = self._passer(
                lambda: call_command(commande, stdout=io.StringIO()))
            self.assertEqual(_etat(), apres_un, 'la commande a écrit')
            self.assertEqual(envois_3, envois_1, 'la commande a envoyé')
        self.assertEqual(len(mail.outbox), 0)
        return premier, second

    def _devis_accepte(self, lead, reference, jours):
        client = Client.objects.create(
            company=self.company, nom=f'Client {reference}')
        return Devis.objects.create(
            company=self.company, reference=reference, client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            date_acceptation=INSTANT.date() - datetime.timedelta(days=jours))

    def test_chaine_acceptation(self):
        User.objects.create_user(
            'essai_direction_001', password='x', role_legacy='admin',
            company=self.company)
        sans_acompte = self._lead(1, stage=stages.SIGNED)
        self._devis_accepte(sans_acompte, 'DEV-ESSAI-0001', 14)
        regle = self._lead(2, stage=stages.SIGNED)
        paye = self._devis_accepte(regle, 'DEV-ESSAI-0002', 4)
        RelanceEtape.objects.create(
            company=self.company, lead=regle, cadence='generique', cle='',
            ordre=1, libelle=cadence_filet.LIBELLE_RELANCE_ACOMPTE,
            canal='appel', due_date=INSTANT.date(),
            statut=RelanceEtape.Statut.A_FAIRE)
        with mock.patch('apps.ventes.selectors.acompte_paye_pour_devis',
                        side_effect=lambda pk, company: pk == paye.pk):
            premier, second = self._deux_passages(
                crm_tasks.traiter_chaine_acceptation_task)
            direct, _ = self._passer(lambda: cadence_filet
                                     .traiter_chaine_acceptation(INSTANT))
        self.assertEqual(premier, {'escalades': 1, 'annulees': 1})
        self.assertEqual(second, {'escalades': 0, 'annulees': 0})
        self.assertEqual(direct, second)

    def test_reveils_saisonniers(self):
        self._lead(3, jours=200, stage=stages.COLD)
        premier, second = self._deux_passages(
            crm_tasks.poser_reveils_saisonniers_task)
        direct, _ = self._passer(lambda: cadence_reveil_saison
                                 .poser_reveils_saisonniers(
                                     self.company, maintenant=INSTANT))
        self.assertEqual(premier, {'posees': 1})
        self.assertEqual(second, {'posees': 0})
        self.assertEqual(direct, [])

    def test_notifier_relances_dues_constat_destinataire_recompte(self):
        """Constat : au 2e passage aucun digest ne repart, mais le retour
        annonce encore 1 destinataire (compté avant le contrôle « déjà reçu
        aujourd'hui »). Figé tel quel."""
        lead = self._lead(4, stage=stages.NEW,
                          first_contacted_at=INSTANT)
        RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence='generique', ordre=1,
            libelle='Essai suivi — rappeler', canal='appel',
            due_date=INSTANT.date(), statut=RelanceEtape.Statut.A_FAIRE)
        premier, second = self._deux_passages(
            crm_tasks.notifier_relances_dues_task, 'notifier_relances_dues')
        self.assertEqual(premier, {'digests': 1, 'destinataires': 1})
        self.assertEqual(second, {'digests': 0, 'destinataires': 1})

    def test_escalader_premier_contact(self):
        self._lead(5, jours=1, stage=stages.NEW)
        premier, second = self._deux_passages(
            crm_tasks.escalader_premier_contact_task,
            'escalader_premier_contact')
        self.assertEqual(premier, {'escalades': 1})
        self.assertEqual(second, {'escalades': 0})

    def test_escalader_rappels_demandes(self):
        il_y_a_une_semaine = INSTANT - datetime.timedelta(days=7)
        self._lead(6, jours=7, stage=stages.NEW,
                   contact_preference=Lead.ContactPreference.PHONE_OK,
                   contact_preference_set_at=il_y_a_une_semaine,
                   telephone='06 00 00 00 01')
        premier, second = self._deux_passages(
            crm_tasks.escalader_rappels_demandes_task,
            'escalader_rappels_demandes')
        self.assertEqual(premier, {'escalated': 1})
        self.assertEqual(second, {'escalated': 0})

    def test_recycler_leads_non_travailles(self):
        self._lead(7, jours=7, stage=stages.NEW)
        premier, second = self._deux_passages(
            crm_tasks.recycler_leads_non_travailles_task,
            'recycler_leads_non_travailles')
        self.assertEqual(premier, {'escalated': 1, 'deassigned': 0})
        self.assertEqual(second, {'escalated': 0, 'deassigned': 0})

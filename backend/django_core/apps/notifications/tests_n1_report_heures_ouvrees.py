"""N1 — les notifications partent aux heures de travail, jamais la nuit.

Décision fondateur du 25/09/2026 : « Les notifications ne doivent pas être à
minuit ni 23 h. Garde toutes les notifications importantes mais place-les aux
heures de travail. »

Avant N1, la garde VX209 était ÉTEINTE par défaut et, allumée, elle
SUPPRIMAIT les canaux hors-app d'une notification de nuit au lieu de les
reporter (et exemptait les événements « critiques »). Ce module verrouille le
nouveau contrat :

  * hors de la fenêtre de MESSAGES de la société (`crm.horaires` : jours
    ouvrés, fériés, Ramadan), la notification est CRÉÉE mais DIFFÉRÉE au
    prochain créneau ouvré — ni cloche, ni compteur, ni e-mail avant ;
  * dans la fenêtre, elle part tout de suite ;
  * le balayage `notifications.livrer_differees` livre EXACTEMENT ce qui est
    échu, une seule fois ;
  * le drapeau à 0 rend l'envoi immédiat, à toute heure.

Horloge gelée partout : ces tests parlent d'heures précises.
"""
import datetime
from collections import Counter
from unittest import mock
from zoneinfo import ZoneInfo

from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from authentication.models import Company
from testkit.time import frozen

from apps.installations import tests_suivi_client
from apps.installations.models import Installation
from apps.notifications import selectors, services
from apps.notifications.heures import SONNENT_A_L_OUVERTURE
from apps.notifications.models import (
    Holiday,
    Notification,
    NotificationPreference,
)
from apps.notifications.types_evenements import EventType
from apps.parametres.models import CompanyProfile
from apps.records.models import Activity

User = get_user_model()

CASA = ZoneInfo('Africa/Casablanca')


def _t(annee, mois, jour, heure, minute=0):
    return datetime.datetime(annee, mois, jour, heure, minute, tzinfo=CASA)


#: Mardi 29 septembre 2026 — jour ouvré ordinaire.
MARDI_23H10 = _t(2026, 9, 29, 23, 10)
MARDI_10H = _t(2026, 9, 29, 10, 0)
MARDI_16H = _t(2026, 9, 29, 16, 0)
MERCREDI_08H30 = _t(2026, 9, 30, 8, 30)
MERCREDI_08H35 = _t(2026, 9, 30, 8, 35)
MERCREDI_09H = _t(2026, 9, 30, 9, 0)
JEUDI_08H30 = _t(2026, 10, 1, 8, 30)
#: Dimanche 4 octobre 2026 → lundi 5 octobre.
DIMANCHE_11H = _t(2026, 10, 4, 11, 0)
LUNDI_08H30 = _t(2026, 10, 5, 8, 30)

URL_LISTE = '/api/django/notifications/notifications/'
URL_HEURES = '/api/django/notifications/mes-heures/'
URL_COMPTEUR = '/api/django/notifications/notifications/unread-count/'


class _Base(TestCase):
    slug = 'n1-report'

    def setUp(self):
        self.company = Company.objects.create(
            nom='N1 Solaire', slug=self.slug)
        self.profil, _ = CompanyProfile.objects.get_or_create(
            company=self.company)
        self.meryem = User.objects.create_user(
            username=f'{self.slug}-meryem', password='x',
            email='meryem@example.com', role_legacy='responsable',
            company=self.company)

    def _notifier(self, moment, event_type=EventType.RELANCE_DUE,
                  link='/crm/cockpit', **kw):
        """Émet à `moment` (horloge gelée) ; renvoie (notification, mock
        e-mail). `relance_due` a l'e-mail activé par défaut (MRY17)."""
        with frozen(moment):
            with mock.patch.object(
                    services, '_dispatch_email', return_value=True) as email:
                with self.captureOnCommitCallbacks(execute=True):  # APAR18
                    n = services.notify(
                        self.meryem, event_type, 'Relances du jour',
                        body='3 relances', link=link,
                        company=self.company, **kw)
        return n, email

    def _api(self):
        client = APIClient()
        client.force_authenticate(self.meryem)
        return client


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True)
class ReportHorsFenetreTests(_Base):

    def test_emise_a_23h10_creee_mais_differee_au_lendemain_08h30(self):
        n, email = self._notifier(MARDI_23H10)
        self.assertIsNotNone(n)
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, MERCREDI_08H30)
        email.assert_not_called()

    def test_une_notification_differee_est_invisible_dans_la_cloche(self):
        self._notifier(MARDI_23H10)
        with frozen(MARDI_23H10):
            client = self._api()
            compteur = client.get(URL_COMPTEUR)
            liste = client.get(URL_LISTE)
        self.assertEqual(compteur.status_code, 200)
        self.assertEqual(compteur.data['unread'], 0)
        resultats = (liste.data['results'] if 'results' in liste.data
                     else liste.data)
        self.assertEqual(len(resultats), 0)

    def test_emise_a_10h_part_immediatement(self):
        n, email = self._notifier(MARDI_10H)
        n.refresh_from_db()
        self.assertIsNone(n.programmee_pour)
        email.assert_called_once()

    def test_emise_un_dimanche_part_le_lundi_a_louverture(self):
        n, email = self._notifier(DIMANCHE_11H)
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, LUNDI_08H30)
        email.assert_not_called()

    def test_un_jour_ferie_est_saute(self):
        Holiday.objects.create(
            company=self.company, date=datetime.date(2026, 9, 30),
            nom='Férié de test')
        n, _email = self._notifier(MARDI_23H10)
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, JEUDI_08H30)

    def _livrer(self, moment):
        with frozen(moment), mock.patch.object(
                services, '_dispatch_email', return_value=True) as email:
            livrees = services.livrer_notifications_differees(now=moment)
        return livrees, email.call_count

    def test_un_pont_attend_le_premier_jour_travaille(self):
        """Vendredi soir, week-end, lundi férié : mardi à l'ouverture."""
        Holiday.objects.create(
            company=self.company, date=LUNDI_08H30.date(), nom='Férié')
        mardi = LUNDI_08H30 + datetime.timedelta(days=1)
        n, _email = self._notifier(_t(2026, 10, 2, 21))
        self.assertEqual(n.programmee_pour, mardi)
        self.assertEqual(self._livrer(LUNDI_08H30), (0, 0))
        self.assertEqual(self._livrer(mardi), (1, 1))

    def test_un_ferie_annonce_la_veille_retient_ce_qui_attendait(self):
        """La date de l'Aïd est confirmée le soir, après l'émission : rien ne
        sonne le jour férié, tout part le lendemain, une fois."""
        n, _email = self._notifier(MARDI_23H10)
        self.assertEqual(n.programmee_pour, MERCREDI_08H30)
        Holiday.objects.create(
            company=self.company, date=MERCREDI_08H30.date(),
            nom='Aïd al-Fitr', recurrent_annuel=False)
        self.assertEqual(self._livrer(MERCREDI_08H35), (0, 0))
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, JEUDI_08H30)
        self.assertEqual(self._livrer(JEUDI_08H30), (1, 1))

    def test_un_balayage_en_retard_ne_sonne_pas_la_nuit(self):
        """Serveur arrêté la journée, reparti à 23 h."""
        self._notifier(DIMANCHE_11H)
        self.assertEqual(self._livrer(_t(2026, 10, 5, 23)), (0, 0))
        self.assertEqual(self._livrer(_t(2026, 10, 6, 8, 30)), (1, 1))

    def test_l_heure_choisie_par_la_personne_est_tenue(self):
        """« Reporter » à 20 h 30 : sa demande, pas une alerte de nuit."""
        n, _email = self._notifier(MARDI_10H)
        Notification.objects.filter(pk=n.pk).update(
            reportee_le=MARDI_16H, programmee_pour=_t(2026, 9, 29, 20, 30))
        self.assertEqual(self._livrer(_t(2026, 9, 29, 20, 30))[0], 1)

    def test_reportee_a_un_jour_devenu_ferie_elle_attend_l_ouverture(self):
        from apps.notifications.gestes import reporter
        n, _email = self._notifier(MARDI_10H, event_type=EventType.DEVIS_REPLY)
        with frozen(MARDI_16H):
            reporter(n, 'demain')
        Holiday.objects.create(
            company=self.company, date=MERCREDI_08H30.date(), nom='Aïd')
        self.assertEqual(self._livrer(MERCREDI_08H30)[0], 0)
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, JEUDI_08H30)
        self.assertEqual(self._livrer(JEUDI_08H30)[0], 1)

    def test_un_rappel_ne_sonne_pas_la_nuit_parce_qu_on_a_reporte_avant(self):
        """Le rappel n'est pas à l'heure que la personne avait demandée."""
        from apps.notifications.gestes import reporter
        from apps.notifications.rappels import _rappeler
        n, _email = self._notifier(
            MARDI_10H, event_type=EventType.LEAD_ASSIGNED)
        with frozen(MARDI_16H):
            reporter(n, 'demain')
        self.assertEqual(self._livrer(MERCREDI_08H30)[0], 1)
        n.refresh_from_db()
        with frozen(_t(2026, 10, 1, 8)):
            _rappeler(n, _t(2026, 10, 1, 8))
        n.refresh_from_db()
        self.assertIsNone(n.reportee_le)
        self.assertEqual(self._livrer(_t(2026, 10, 1, 22))[0], 0)

    def test_un_prospect_du_soir_reporte_garde_son_email(self):
        """F8 — l'e-mail n'est pas encore parti : il part au retour. S'il est
        parti, il ne part pas deux fois et ne cache pas un push raté."""
        from apps.notifications.envois import _canaux_a_reprendre
        from apps.notifications.gestes import reporter
        n, _email = self._notifier(
            _t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        with frozen(_t(2026, 10, 3, 11)):
            reporter(n, 'demain')
        self.assertEqual(self._balayage(LUNDI_08H30), 1)
        n.refresh_from_db()
        with frozen(LUNDI_08H30):
            reporter(n, 'demain')
        self.assertTrue(n.sans_email)
        for envois in (None, {'email': {  # ligne d'avant le suivi, ou sans réponse
                'etat': 'echec', 'motif': 'envoi interrompu, résultat inconnu'}}):
            n.envois, n.sans_email = envois, False
            with frozen(LUNDI_08H30):
                reporter(n, 'demain')
            self.assertTrue(n.sans_email)
        # Rangée au résumé : aucun e-mail n'est jamais parti.
        n.envois, n.sans_email, n.au_resume = None, False, True
        with frozen(LUNDI_08H30):
            reporter(n, 'demain')
        self.assertFalse(n.sans_email)
        n.envois = {
            'push': {'etat': 'echec', 'motif': 'refusé'},
            'email': {'etat': 'parti', 'motif': 'e-mail envoyé par ailleurs'}}
        with mock.patch('apps.notifications.envois.empechement',
                        return_value=''):
            self.assertEqual(_canaux_a_reprendre(n, True), ['push'])

    def test_apres_le_ramadan_l_ouverture_habituelle_revient(self):
        self.profil.ramadan_debut = datetime.date(2026, 9, 1)
        self.profil.ramadan_fin = MARDI_10H.date()
        self.profil.save(update_fields=['ramadan_debut', 'ramadan_fin'])
        n, _email = self._notifier(MARDI_16H)
        self.assertEqual(n.programmee_pour, MERCREDI_08H30)

    def _role(self, nom):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        return Role.objects.create(
            nom=nom, company=self.company,
            permissions=dict(CANONICAL_SYSTEM_ROLES)[nom])

    def _devenir_directeur(self):
        self.meryem.role = self._role('Directeur')
        self.meryem.save(update_fields=['role'])
        self.meryem = User.objects.get(pk=self.meryem.pk)

    def test_le_resume_garde_son_heure_pendant_le_ramadan(self):
        """7 h 30 est l'heure du résumé, avant l'ouverture de 9 h ; ce qui
        attend le Directeur, lui, sonne à 9 h."""
        from apps.notifications.digests import daily_digest
        self.profil.ramadan_debut = datetime.date(2026, 9, 28)
        self.profil.ramadan_fin = datetime.date(2026, 10, 10)
        self.profil.save(update_fields=['ramadan_debut', 'ramadan_fin'])
        self._devenir_directeur()
        self._notifier(MARDI_16H, event_type=EventType.DEVIS_OPENED)
        self._notifier(MARDI_16H, event_type=EventType.CHAT_MENTION)
        with frozen(_t(2026, 9, 30, 7, 30)):
            daily_digest()
        resume = Notification.objects.get(event_type=EventType.DIGEST)
        self.assertIsNone(resume.programmee_pour)
        self.assertEqual(self._livrer(MERCREDI_08H30)[0], 0)
        self.assertEqual(self._livrer(MERCREDI_09H)[0], 1)

    def test_ses_heures_apres_un_jour_ferie(self):
        from apps.notifications.heures import regler
        regler(self.meryem, self.company, datetime.time(10), datetime.time(17))
        Holiday.objects.create(
            company=self.company, date=MERCREDI_08H30.date(), nom='Férié')
        n, _email = self._notifier(MARDI_23H10)
        self.assertEqual(n.programmee_pour, _t(2026, 10, 1, 10))

    def test_un_prospect_du_soir_se_lit_et_sonne_a_l_ouverture(self):
        """F8 (fondateur, 02/01/2027, à la place du 04/10/2026)."""
        _n, email = self._notifier(
            _t(2026, 10, 2, 19), event_type=EventType.LEAD_NEW)
        email.assert_called_once()  # à 19 h, la journée (20 h) court encore
        vendredi = _t(2026, 10, 2, 20, 15)
        for event_type in SONNENT_A_L_OUVERTURE:
            n, email = self._notifier(
                vendredi, event_type=event_type, link='/crm/leads?lead=7')
            email.assert_not_called()
            self.assertIsNone(n.programmee_pour)  # dans la cloche le soir même
            self.assertEqual(n.created_at, vendredi)
        self.assertEqual(self._balayage(DIMANCHE_11H), 0)
        self.assertEqual(self._balayage(LUNDI_08H30), 1)  # un prospect, un envoi
        self.assertEqual(self._balayage(
            LUNDI_08H30 + datetime.timedelta(minutes=30)), 0)

    def _balayage(self, moment, parti=True):
        """Les e-mails du passage de cinq minutes."""
        from apps.notifications.sweeps import livrer_differees
        with frozen(moment), mock.patch.object(
                services, '_dispatch_email', return_value=parti) as email:
            livrer_differees()
        return email.call_count

    def test_lundi_le_prospect_du_week_end_ne_sonne_pas_deux_fois(self):
        """F3 et F8 — « Lead non contacté », écrit pendant le week-end, garde
        sa ligne ; seule l'arrivée sonne. Si la personne a coupé l'arrivée,
        c'est lui qui sonne."""
        NotificationPreference.objects.create(
            company=self.company, user=self.meryem, email=True,
            event_type=EventType.LEAD_NON_CONTACTE)
        vendredi = _t(2026, 10, 2, 21)
        for lead, coupe in ((7, False), (8, True)):
            NotificationPreference.objects.update_or_create(
                company=self.company, user=self.meryem,
                event_type=EventType.LEAD_NEW,
                defaults={'email': not coupe, 'push': not coupe})
            lien = f'/crm/leads?lead={lead}'
            self._notifier(vendredi, event_type=EventType.LEAD_NEW, link=lien)
            self._notifier(DIMANCHE_11H, link=lien,
                           event_type=EventType.LEAD_NON_CONTACTE)
            with mock.patch('apps.notifications.envois.empechement',
                            return_value=''):
                self.assertEqual(self._balayage(LUNDI_08H30), 1, coupe)
        self.assertEqual(Notification.objects.filter(
            event_type=EventType.LEAD_NON_CONTACTE,
            terminee_le__isnull=True).count(), 2)

    def _prospects(self, *arrivees):
        """Des prospects confiés à Meryem : (instant, nom, du site ?)."""
        from apps.crm.leads_notifications import notify_new_lead
        from apps.crm.models import Lead
        for instant, nom, du_site in arrivees:
            with frozen(instant), mock.patch.object(
                    services, '_dispatch_email', return_value=True) as email, \
                    self.captureOnCommitCallbacks(execute=True):
                lead = Lead.objects.create(
                    company=self.company, nom=nom, owner=self.meryem)
                if du_site:
                    notify_new_lead(lead)
            email.assert_not_called()

    def _lundi(self, moment=LUNDI_08H30):
        """Les envois du passage de cinq minutes : (titre, texte)."""
        from apps.notifications.sweeps import livrer_differees
        with frozen(moment), mock.patch(
                'apps.notifications.envois.empechement',
                return_value=''), mock.patch.object(
                    services, '_dispatch_webpush', return_value=1) as push, \
                mock.patch.object(
                    services, '_dispatch_email', return_value=True) as email:
            livrer_differees()
        return [[a.args[1:3] for a in m.call_args_list] for m in (push, email)]

    def test_les_prospects_du_week_end_font_un_seul_envoi(self):
        """L2 — deux confiés à la main, deux du site (deux lignes chacun) :
        « 4 prospects confiés », chaque prospect garde sa ligne."""
        NotificationPreference.objects.create(
            company=self.company, user=self.meryem, email=True, push=True,
            event_type=EventType.LEAD_ASSIGNED)
        self._prospects(
            (_t(2026, 10, 2, 21), 'Slaoui', False),
            (DIMANCHE_11H, 'Kettani', True), (DIMANCHE_11H, 'Tazi', False),
            (_t(2026, 10, 5, 7), 'Chraibi', True))
        push, email = self._lundi()
        self.assertEqual(push, [(
            '4 prospects confiés',
            'Ouvrez la notification pour voir le dossier.')])
        ((titre, texte),) = email
        self.assertEqual(titre, '4 prospects confiés')
        self.assertEqual(len(texte.splitlines()), 4)
        self.assertEqual(Notification.objects.filter(
            event_type=EventType.LEAD_ASSIGNED, terminee_le__isnull=True,
            read=False).count(), 4)
        self.assertEqual(self._lundi(_t(2026, 10, 5, 9)), [[], []])

    def test_un_seul_prospect_du_week_end_garde_son_message(self):
        """L2 — même du site, avec ses deux lignes ; et un prospect supprimé
        pendant le week-end ne compte pas."""
        from apps.crm.models import Lead
        self._prospects((DIMANCHE_11H, 'Kettani', True),
                        (DIMANCHE_11H, 'Parti', False))
        Lead.objects.filter(nom='Parti').delete()
        push, _email = self._lundi()
        self.assertEqual(len(push), 1)
        self.assertNotIn('prospects confiés', push[0][0])

    def test_en_journee_chaque_prospect_sonne_a_son_arrivee(self):
        """L2 ne vaut que pour ce qui attendait l'ouverture."""
        from apps.notifications import groupe
        self._prospects((_t(2026, 10, 5, 7), 'De la nuit', False))
        with frozen(_t(2026, 10, 5, 10)):
            jour = services.notify(
                self.meryem, EventType.LEAD_ASSIGNED, 'Nouveau lead assigné',
                body='Du jour', link='/crm/leads?lead=99', company=self.company)
        self.assertIsNone(groupe.cle(jour))
        nuit = Notification.objects.get(body__contains='De la nuit')
        self.assertEqual(groupe.cle(nuit), groupe.A_L_OUVERTURE)

    def test_une_ligne_en_masse_compte_ses_prospects(self):
        """NT-49 et L2 — « 3 prospects » confiés d'un geste, puis un seul."""
        from apps.notifications import groupe
        lignes = [Notification.objects.create(
            company=self.company, recipient=self.meryem, objet=objet,
            title='Nouveau lead assigné', event_type=EventType.LEAD_ASSIGNED,
            dossier=dossier, envois={})
            for objet, dossier in (('3 prospects', ''), ('Tazi', 'lead:4'))]
        Notification.objects.update(created_at=DIMANCHE_11H)
        for ligne in lignes:
            ligne.refresh_from_db()
        self.assertEqual(groupe.message(lignes)[0], '4 prospects confiés')

    def test_lead_non_contacte_sonne_si_l_arrivee_ne_sonnera_pas(self):
        """Arrivée reportée à la semaine prochaine, ou sans aucun canal qui
        joigne la personne ; cloche coupée pour l'arrivée, un seul envoi."""
        NotificationPreference.objects.create(
            company=self.company, user=self.meryem, email=True,
            event_type=EventType.LEAD_NON_CONTACTE)
        vendredi = _t(2026, 10, 2, 21)
        muettes = ('deux cloches coupees', 'cloche de l alerte coupee')
        for lead, cas in ((7, 'reportee'), (8, 'injoignable'),
                          (9, 'cloche coupee'), (10, 'deux cloches coupees'),
                          (12, 'cloche de l alerte coupee'),
                          (11, 'arrivee au resume')):
            Notification.objects.all().delete()
            lien = f'/crm/leads?lead={lead}'
            NotificationPreference.objects.update_or_create(
                company=self.company, user=self.meryem,
                event_type=EventType.LEAD_NEW, defaults={
                    'in_app': not cas.endswith(
                        ('cloche coupee', 'cloches coupees')), 'push': True,
                    'email': cas != 'injoignable'})
            n, _email = self._notifier(
                vendredi, event_type=EventType.LEAD_NEW, link=lien)
            NotificationPreference.objects.filter(
                event_type=EventType.LEAD_NON_CONTACTE).update(
                    in_app=cas not in muettes)
            if cas == 'arrivee au resume':
                Notification.objects.filter(pk=n.pk).update(
                    au_resume=True, envois=None, programmee_pour=vendredi)
            if cas == 'reportee':
                Notification.objects.filter(pk=n.pk).update(
                    reportee_le=vendredi, programmee_pour=_t(2026, 10, 12, 9))
            self._notifier(DIMANCHE_11H, link=lien,
                           event_type=EventType.LEAD_NON_CONTACTE)
            with mock.patch(
                    'apps.notifications.envois.empechement', side_effect=(
                        lambda _u, canal: canal == 'push' and 'sans appareil'
                        or '')):
                self.assertEqual(self._balayage(LUNDI_08H30), 1, cas)
            self.assertEqual(Notification.objects.filter(
                event_type=EventType.LEAD_NON_CONTACTE,
                programmee_pour__isnull=True).count(),
                0 if cas in muettes else 1)

    def test_un_prospect_lu_dans_le_week_end_ne_sonne_plus(self):
        n, _email = self._notifier(
            _t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        Notification.objects.filter(pk=n.pk).update(vue_le=DIMANCHE_11H)
        self.assertEqual(self._balayage(LUNDI_08H30), 0)

    def test_un_prospect_d_avant_un_long_pont_sonne_a_la_reouverture(self):
        for jour in range(5, 9):
            Holiday.objects.create(
                company=self.company, date=datetime.date(2026, 10, jour),
                nom='Pont')
        self._notifier(_t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        self.assertEqual(self._balayage(LUNDI_08H30), 0)
        self.assertEqual(self._balayage(_t(2026, 10, 9, 8, 30)), 1)

    def _fermer(self, jusqu_au):
        """Chaque jour du lundi 5 octobre à ``jusqu_au`` est férié."""
        jour = LUNDI_08H30.date()
        while jour <= jusqu_au:
            Holiday.objects.create(company=self.company, date=jour, nom='Pont')
            jour += datetime.timedelta(days=1)

    def test_un_prospect_d_avant_trois_semaines_de_conges_sonne(self):
        self._fermer(datetime.date(2026, 10, 23))
        self._notifier(_t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        self.assertEqual(self._balayage(_t(2026, 10, 26, 8, 30)), 1)

    def test_apres_un_long_pont_un_envoi_rate_se_reprend(self):
        self._fermer(datetime.date(2026, 10, 8))
        self._notifier(_t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        with mock.patch('apps.notifications.envois.empechement',
                        return_value=''):
            self._balayage(_t(2026, 10, 9, 8, 30), parti=False)
            self.assertEqual(self._balayage(_t(2026, 10, 9, 8, 35)), 1)
            self.assertEqual(self._balayage(_t(2026, 10, 9, 15)), 0)

    def test_arrive_juste_avant_l_ouverture_il_sonne_a_l_ouverture(self):
        self._notifier(_t(2026, 10, 5, 8, 20), event_type=EventType.LEAD_NEW)
        self.assertEqual(self._balayage(LUNDI_08H30), 1)

    def test_des_prospects_reportes_sonnent_a_l_heure_demandee(self):
        """« Demain » vaut 8 h 30, même pour qui a choisi 10 h — 17 h ; les
        trois rappels n'y font qu'un envoi, qui les compte tous."""
        from apps.notifications import regroupement
        from apps.notifications.gestes import reporter
        from apps.notifications.heures import regler
        regler(self.meryem, self.company, datetime.time(10), datetime.time(17))
        from apps.crm.models import Lead
        for nom in ('Un', 'Deux', 'Trois'):
            lead = Lead.objects.create(company=self.company, nom=nom)
            n, _email = self._notifier(
                MARDI_10H, event_type=EventType.LEAD_ASSIGNED,
                link=f'/crm/leads?lead={lead.pk}')
            Notification.objects.filter(pk=n.pk).update(rappels=1)
            n.refresh_from_db()
            with frozen(MARDI_16H):
                self.assertEqual(reporter(n, 'demain'), MERCREDI_08H30)
        with mock.patch('apps.notifications.sweeps.envoyer_apres_retouches'
                        '.apply_async') as attente, \
                self.captureOnCommitCallbacks(execute=True):
            self._balayage(MERCREDI_08H30)
        with frozen(MERCREDI_08H35), mock.patch.object(
                services, '_dispatch_webpush', return_value=1) as push:
            for appel in attente.call_args_list:
                regroupement.envoyer(*appel.args[0])
        self.assertEqual([a.args[1] for a in push.call_args_list],
                         ['Rappel : 3 prospects confiés'])

    def test_cloche_coupee_le_prospect_sonne_aussi_a_l_ouverture(self):
        NotificationPreference.objects.create(
            company=self.company, user=self.meryem, in_app=False, email=True,
            event_type=EventType.LEAD_NEW)
        _n, email = self._notifier(
            _t(2026, 10, 2, 21), event_type=EventType.LEAD_NEW)
        email.assert_not_called()
        self.assertEqual(self._balayage(LUNDI_08H30), 1)

    @override_settings(NOTIFICATIONS_TOUJOURS_IMMEDIATES=(
        'lead_new', 'stock_low', 'inconnu'))
    def test_l_ecran_dit_ce_qui_sonne_malgre_ses_heures(self):
        """F8 — un prospect n'y est plus, même si la société le nomme."""
        self.assertEqual(
            self._api().get(URL_HEURES).data['a_toute_heure'],
            ['une alerte de sécurité', '« Stock bas »'])
        magasinier = User.objects.create_user(
            username='n1-magasin', password='x', company=self.company,
            role=self._role('Magasinier'))
        from apps.notifications.heures import a_toute_heure
        self.assertEqual(
            a_toute_heure(magasinier), ['une alerte de sécurité', '« Stock bas »'])

    def test_le_lendemain_d_un_pont_un_seul_resume_dit_tout(self):
        """Le Directeur : rien le jour férié ; le lendemain à 7 h 30 un résumé
        compte les trois jours, et ce qui l'attend sonne à l'ouverture."""
        from apps.notifications.digests import daily_digest
        Holiday.objects.create(
            company=self.company, date=LUNDI_08H30.date(), nom='Férié')
        self._devenir_directeur()
        vendredi = _t(2026, 10, 2, 21)
        for jours in range(3):
            self._notifier(vendredi + datetime.timedelta(days=jours),
                           event_type=EventType.DEVIS_OPENED,
                           link=f'/ventes/devis?devis={jours + 1}')
        self._notifier(DIMANCHE_11H, event_type=EventType.CHAT_MENTION)
        recaps = Notification.objects.filter(event_type=EventType.DIGEST)
        mardi = LUNDI_08H30 + datetime.timedelta(days=1)
        with frozen(LUNDI_08H30 - datetime.timedelta(hours=1)):
            daily_digest()
        self.assertFalse(recaps.exists())
        with frozen(mardi - datetime.timedelta(hours=1)):
            daily_digest()
            daily_digest()
        self.assertIn('3 × ', recaps.get().body)
        self.assertEqual(self._livrer(mardi)[0], 1)
        self.assertFalse(Notification.objects.filter(
            programmee_pour__isnull=False).exists())

    def test_pendant_le_ramadan_louverture_du_ramadan_fait_foi(self):
        """Fenêtre du Ramadan (défaut 09:00-15:00, CAD38/CAD39) : commune
        aux messages et aux appels."""
        self.profil.ramadan_debut = datetime.date(2026, 9, 28)
        self.profil.ramadan_fin = datetime.date(2026, 10, 10)
        self.profil.save(update_fields=['ramadan_debut', 'ramadan_fin'])
        for moment in (MARDI_23H10, MARDI_16H):
            with self.subTest(emise=moment):
                n, email = self._notifier(moment)
                n.refresh_from_db()
                self.assertEqual(n.programmee_pour, MERCREDI_09H)
                email.assert_not_called()

    def test_un_evenement_critique_attend_lui_aussi_louverture(self):
        """Décision fondateur : « aux heures de travail », sans exemption de
        sévérité (VX209 laissait passer les critiques à 3 h du matin)."""
        n, email = self._notifier(
            MARDI_23H10, event_type=EventType.PREMIER_CONTACT_DEPASSE)
        n.refresh_from_db()
        self.assertEqual(n.programmee_pour, MERCREDI_08H30)
        email.assert_not_called()

    def test_une_alerte_de_securite_part_a_toute_heure(self):
        n, email = self._notifier(MARDI_23H10, respect_quiet_hours=False)
        n.refresh_from_db()
        self.assertIsNone(n.programmee_pour)
        email.assert_called_once()

    @override_settings(NOTIFICATIONS_TOUJOURS_IMMEDIATES=('relance_due',))
    def test_la_liste_des_exceptions_part_immediatement(self):
        n, email = self._notifier(MARDI_23H10)
        n.refresh_from_db()
        self.assertIsNone(n.programmee_pour)
        email.assert_called_once()

    def test_in_app_coupe_la_ligne_ne_sert_que_de_support(self):
        """In-app coupé, e-mail actif : `notify` renvoie None (contrat
        historique) mais l'e-mail n'est pas perdu — il part au réveil, puis
        la ligne support disparaît."""
        NotificationPreference.objects.create(
            company=self.company, user=self.meryem,
            event_type=EventType.RELANCE_DUE, in_app=False, email=True)
        n, email = self._notifier(MARDI_23H10)
        self.assertIsNone(n)
        email.assert_not_called()
        self.assertEqual(Notification.objects.filter(
            recipient=self.meryem, event_type=EventType.RELANCE_DUE,
            programmee_pour__isnull=False).count(), 1)
        with mock.patch.object(
                services, '_dispatch_email', return_value=True) as email:
            livrees = services.livrer_notifications_differees(
                now=MERCREDI_08H35)
        self.assertEqual(livrees, 1)
        email.assert_called_once()
        self.assertFalse(Notification.objects.filter(
            recipient=self.meryem,
            event_type=EventType.RELANCE_DUE).exists())


class DrapeauAZeroTests(_Base):
    slug = 'n1-drapeau'

    @override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=False)
    def test_drapeau_a_zero_tout_part_immediatement_meme_a_23h(self):
        n, email = self._notifier(MARDI_23H10)
        n.refresh_from_db()
        self.assertIsNone(n.programmee_pour)
        email.assert_called_once()

    def test_sous_le_test_runner_le_report_est_coupe_par_defaut(self):
        """Un `.env` local ne doit jamais rendre la suite dépendante de
        l'heure : le défaut de production (ALLUMÉ) ne vaut pas ici."""
        self.assertFalse(settings.NOTIFICATIONS_QUIET_HOURS_ENABLED)


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True)
class LivraisonDiffereeTests(_Base):
    slug = 'n1-livraison'

    def test_le_balayage_livre_exactement_ce_qui_est_echu(self):
        echue, _ = self._notifier(MARDI_23H10)         # → mercredi 08:30
        plus_tard, _ = self._notifier(  # → jeudi
            _t(2026, 9, 30, 21, 0), link='/crm/leads?lead=1')
        with mock.patch.object(
                services, '_dispatch_email', return_value=True) as email:
            livrees = services.livrer_notifications_differees(
                now=MERCREDI_08H35)
        self.assertEqual(livrees, 1)
        email.assert_called_once()
        echue.refresh_from_db()
        plus_tard.refresh_from_db()
        self.assertIsNone(echue.programmee_pour)
        # Reçue à 08:35, elle ne s'affiche pas « 23:10 » dans la cloche.
        self.assertEqual(echue.created_at, MERCREDI_08H35)
        self.assertEqual(plus_tard.programmee_pour, JEUDI_08H30)

    def test_la_ligne_dit_recue_pendant_les_heures_calmes(self):
        """NT-39 — le lendemain d'un envoi de nuit ; jamais en journée."""
        self._notifier(MARDI_23H10)
        self._notifier(MARDI_10H, event_type=EventType.CHAT_MENTION)
        services.livrer_notifications_differees(now=MERCREDI_08H35)
        with frozen(MERCREDI_08H35):
            lignes = self._api().get(URL_LISTE).data['results']
        self.assertEqual(
            {n['event_type']: n['retenue_le'] and datetime.datetime.fromisoformat(
                n['retenue_le']) for n in lignes},
            {'relance_due': MARDI_23H10, 'chat_mention': None})

    def test_deux_personnes_deux_heures_de_remise(self):
        """NT-40 — chacun ses heures, dans celles de la société."""
        api = self._api()
        defaut = api.get(URL_HEURES).data
        self.assertEqual(
            (defaut['debut'], defaut['fin'], defaut['personnelles']),
            ('08:30', '20:00', False))
        siennes = api.put(
            URL_HEURES, {'debut': '10:00', 'fin': '17:00'}, format='json').data
        self.assertEqual((siennes['debut'], siennes['personnelles']),
                         ('10:00', True))
        collegue = User.objects.create_user(
            username='n1-sami', password='x', company=self.company,
            role_legacy='responsable')
        with frozen(_t(2026, 9, 29, 18, 0)):  # société ouverte, Meryem non
            a_meryem, a_sami = services.notify_many(
                [self.meryem, collegue], EventType.RELANCE_DUE, 'Relances')
        self.assertEqual(a_meryem.programmee_pour, _t(2026, 9, 30, 10))
        self.assertIsNone(a_sami.programmee_pour)
        nuit, _ = self._notifier(_t(2026, 10, 2, 23, 0))  # vendredi
        self.assertEqual(nuit.programmee_pour, _t(2026, 10, 5, 10))
        # Jamais hors de la journée de la société, et le retour au défaut.
        for debut, fin in (('07:00', '17:00'), ('10:00', '23:00'),
                           ('12:00', '12:00')):
            refus = api.put(URL_HEURES, {'debut': debut, 'fin': fin},
                            format='json')
            self.assertEqual(refus.status_code, 409, refus.data)
            self.assertTrue(refus.data['detail'])
        self.assertFalse(
            api.put(URL_HEURES, {}, format='json').data['personnelles'])

    def test_des_heures_hors_du_ramadan_ne_bloquent_rien(self):
        """Ses heures de fin d'après-midi n'existent pas ce mois-là."""
        from apps.notifications.heures import fenetre_de, regler
        regler(self.meryem, self.company, datetime.time(17), datetime.time(19))
        matin = selectors.FenetreNotifications(True, MARDI_10H)
        with mock.patch.object(
                selectors, 'fenetre_notifications', return_value=matin):
            self.assertEqual(
                fenetre_de(self.meryem, self.company, MARDI_10H), matin)

    def test_le_balayage_est_idempotent(self):
        self._notifier(MARDI_23H10)
        with mock.patch.object(
                services, '_dispatch_email', return_value=True) as email:
            premier = services.livrer_notifications_differees(
                now=MERCREDI_08H35)
            second = services.livrer_notifications_differees(
                now=MERCREDI_08H35)
        self.assertEqual((premier, second), (1, 0))
        email.assert_called_once()

    def test_rien_nest_livre_avant_lecheance(self):
        self._notifier(MARDI_23H10)
        with mock.patch.object(
                services, '_dispatch_email', return_value=True) as email:
            livrees = services.livrer_notifications_differees(
                now=_t(2026, 9, 30, 8, 29))
        self.assertEqual(livrees, 0)
        email.assert_not_called()

    def test_une_fois_livree_elle_apparait_dans_la_cloche(self):
        self._notifier(MARDI_23H10)
        with mock.patch.object(services, '_dispatch_email', return_value=True):
            services.livrer_notifications_differees(now=MERCREDI_08H35)
        with frozen(MERCREDI_08H35):
            compteur = self._api().get(URL_COMPTEUR)
        self.assertEqual(compteur.data['unread'], 1)

    def test_la_tache_beat_delegue_au_service(self):
        from apps.notifications.sweeps import livrer_differees
        self._notifier(MARDI_23H10)
        with mock.patch.object(services, '_dispatch_email', return_value=True):
            self.assertEqual(livrer_differees(now=MERCREDI_08H35), 1)

    def test_une_mention_differee_nentre_pas_dans_ma_file(self):
        with frozen(MARDI_23H10):
            services.notify(self.meryem, EventType.CHAT_MENTION,
                            'Vous avez été mentionné', company=self.company)
        self.assertFalse(
            selectors.mentions_non_lues(self.meryem, self.company).exists())


class FenetreNotificationsTests(_Base):
    slug = 'n1-fenetre'

    def test_ouverte_en_journee(self):
        fenetre = selectors.fenetre_notifications(self.company, MARDI_10H)
        self.assertTrue(fenetre.ouverte)
        self.assertEqual(fenetre.prochaine_ouverture, MARDI_10H)

    def test_fermee_la_nuit_avec_la_prochaine_ouverture(self):
        fenetre = selectors.fenetre_notifications(self.company, MARDI_23H10)
        self.assertFalse(fenetre.ouverte)
        self.assertEqual(fenetre.prochaine_ouverture, MERCREDI_08H30)

    def test_repli_08h30_19h_si_les_horaires_sont_illisibles(self):
        with mock.patch('apps.crm.horaires.prochain_creneau_appel',
                        side_effect=RuntimeError('horaires illisibles')):
            nuit = selectors.fenetre_notifications(self.company, MARDI_23H10)
            soir = selectors.fenetre_notifications(
                self.company, _t(2026, 9, 29, 19, 30))
            jour = selectors.fenetre_notifications(self.company, MARDI_10H)
        self.assertEqual(nuit, (False, MERCREDI_08H30))
        self.assertEqual(soir, (False, MERCREDI_08H30))
        self.assertTrue(jour.ouverte)


class BeatTests(SimpleTestCase):
    """Incident du 14/09/2026 : une tâche planifiée mais jamais enregistrée
    ne tourne jamais (garde générale : core/tests/test_celery_task_routes)."""

    def test_livrer_differees_est_planifiee_routee_et_enregistree(self):
        from erp_agentique.celery import app
        entrees = [e for e in app.conf.beat_schedule.values()
                   if e['task'] == 'notifications.livrer_differees']
        self.assertEqual(len(entrees), 1)
        self.assertEqual(
            settings.CELERY_TASK_ROUTES['notifications.livrer_differees'][
                'queue'], 'scheduled')
        app.loader.import_default_modules()
        self.assertIn('notifications.livrer_differees', app.tasks)

    def test_n4_les_comptes_dormants_ne_notifient_plus_a_02h20(self):
        """N4 — seule tâche de NUIT dont la notification contourne le report
        (alerte de sécurité, `respect_quiet_hours=False`) : déplacée dans la
        fenêtre de travail."""
        from erp_agentique.celery import app
        planif = app.conf.beat_schedule[
            'authentication-desactiver-comptes-dormants']['schedule']
        self.assertEqual((planif.hour, planif.minute), ({8}, {50}))


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True)
class DemandeDeLienLeSamediTests(TestCase):
    """PT-18 — le client demande un nouveau lien un samedi : la tâche existe
    tout de suite, la cloche du responsable la dit à l'ouverture du lundi."""
    setUp = tests_suivi_client.SuiviClientTests.setUp
    _user = tests_suivi_client.SuiviClientTests._user

    def test_tache_tout_de_suite_notification_a_l_ouverture(self):
        Installation.objects.filter(pk=self.inst.pk).update(
            technicien_responsable=self.chef, annule=True)
        samedi, lundi = _t(2026, 10, 3, 11), _t(2026, 10, 5, 8, 30)
        with frozen(samedi):
            rep = APIClient().post(
                f'{tests_suivi_client.PUBLIC}{self.token}/nouveau-lien/')
        self.assertEqual(rep.status_code, 200)
        tache = Activity.objects.get(
            object_id=self.inst.pk, assigned_to=self.chef)
        self.assertEqual(tache.due_date, samedi.date())
        ligne = Notification.objects.get(
            recipient=self.chef, event_type=EventType.CHANTIER_LIEN_DEMANDE)
        self.assertEqual(ligne.programmee_pour, lundi)
        services.livrer_notifications_differees(
            now=lundi - datetime.timedelta(minutes=1))
        ligne.refresh_from_db()
        self.assertEqual(ligne.programmee_pour, lundi)
        services.livrer_notifications_differees(now=lundi)
        ligne.refresh_from_db()
        self.assertIsNone(ligne.programmee_pour)
        self.assertFalse(ligne.read)


@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True)
class ChaqueTypeChaqueCanalTests(_Base):
    """Tous les types × cloche, push, e-mail, WhatsApp × le moment : une fois
    par canal, ni plus tôt, ni deux fois, ni jamais."""
    slug = 'n1-tous'
    CANAUX = ('push', 'email', 'whatsapp')

    def setUp(self):
        super().setUp()
        self.partis = Counter()
        double = mock.patch.object(
            services, 'envoyer_par', side_effect=self._compter)
        double.start()
        self.addCleanup(double.stop)
        User.objects.filter(pk=self.meryem.pk).update(is_superuser=True)
        self.meryem.refresh_from_db()

    def _compter(self, canal, user, event_type, *args, **kwargs):
        self.partis[event_type, canal] += 1
        return canal != 'whatsapp'

    def _choisir(self, **canaux):
        NotificationPreference.objects.bulk_create([
            NotificationPreference(
                user=self.meryem, company=self.company, event_type=t,
                **{c: canaux.get(c, True) for c in ('in_app', *self.CANAUX)})
            for t in EventType.values])

    def _tout_emettre(self, moment):
        with frozen(moment), self.captureOnCommitCallbacks(execute=True):
            for event_type in EventType.values:
                services.notify(
                    self.meryem, event_type, f'Message {event_type}',
                    link=f'/notifications?type={event_type}',
                    company=self.company)

    def _balayer(self, moment):
        from apps.notifications.sweeps import livrer_differees
        with frozen(moment):
            livrer_differees()

    def _visibles(self):
        return set(Notification.objects.filter(
            programmee_pour__isnull=True).values_list('event_type', flat=True))

    def _attendus(self, types, canaux=CANAUX):
        return Counter({(t, c): 1 for t in types for c in canaux})

    def _sonneries(self, types):
        """F2 — le téléphone a sonné : pas d'e-mail « attend depuis 5 min »."""
        attendus = self._attendus(types)
        attendus.pop((EventType.PREMIER_CONTACT_DEPASSE, 'email'), None)
        return attendus

    def _jouer(self, moment, ouverture):
        """Ce qui part tout de suite, puis tout le reste à ``ouverture``."""
        tous = set(EventType.values)
        immediats = tous if ouverture is None else tous & set(
            settings.NOTIFICATIONS_TOUJOURS_IMMEDIATES)
        # F4 — les devis à relancer attendent leurs voisins ; F8 — un prospect
        # se lit la nuit, mais ne sonne qu'à l'ouverture.
        attendent = {EventType.DEVIS_NUDGE_DUE} if ouverture is None \
            else SONNENT_A_L_OUVERTURE
        self._tout_emettre(moment)
        self.assertEqual(self._visibles(), immediats)
        self.assertEqual(
            self.partis, self._sonneries(immediats - attendent))
        for passage in range(3):
            self._balayer((ouverture or moment) + datetime.timedelta(
                minutes=5 + 20 * passage))
        self.assertEqual(self._visibles(), tous)
        self.assertEqual(self.partis, self._sonneries(tous))

    def test_aux_heures_de_travail_tout_part_une_fois(self):
        self._choisir()
        self._jouer(MARDI_10H, None)

    def test_la_nuit_tout_attend_l_ouverture(self):
        self._choisir()
        self._jouer(MARDI_23H10, MERCREDI_08H30)

    def test_un_jour_non_travaille_tout_attend_le_suivant(self):
        self._choisir()
        self._jouer(DIMANCHE_11H, LUNDI_08H30)

    def test_canaux_coupes_rien_ne_sort_sauf_ce_qui_ne_se_coupe_pas(self):
        from apps.notifications.reglages import OBLIGATOIRES
        self._choisir(in_app=False, push=False, email=False, whatsapp=False)
        self._tout_emettre(MARDI_10H)
        self._balayer(MARDI_16H)
        self.assertEqual(self._visibles(), set(OBLIGATOIRES))
        self.assertEqual(
            self.partis, self._attendus(OBLIGATOIRES, ('push',)))

    def test_chez_le_directeur_le_reste_tient_dans_un_resume(self):
        from apps.notifications.digests import daily_digest
        from apps.notifications.resume_directeur import (
            SONNE_CHEZ_LE_DIRECTEUR)
        from apps.roles.models import Role
        User.objects.filter(pk=self.meryem.pk).update(
            role=Role.objects.create(
                nom='Directeur', company=self.company,
                permissions=['crm_voir']))
        self.meryem = User.objects.get(pk=self.meryem.pk)
        self._choisir()
        self._tout_emettre(MARDI_16H)
        sonnent = self._attendus(SONNE_CHEZ_LE_DIRECTEUR)
        self.assertEqual(self._visibles(), set(SONNE_CHEZ_LE_DIRECTEUR))
        self.assertEqual(self.partis, sonnent)
        self._balayer(MERCREDI_08H35)
        self.assertEqual(self.partis, sonnent)
        for _ in range(2):
            with frozen(MERCREDI_09H), \
                    self.captureOnCommitCallbacks(execute=True):
                daily_digest()
        self.assertEqual(
            self.partis, sonnent + self._attendus([EventType.DIGEST]))
        self.assertEqual(self._visibles(), set(EventType.values))

    def test_le_recapitulatif_du_jour_remplace_celui_de_la_veille(self):
        """SEM-27 — le Directeur gardait un récapitulatif par matin ;
        l'hebdomadaire reste à côté du quotidien."""
        from apps.notifications.digests import _envoyer
        for moment, titres in (
                (MARDI_10H, ('Quotidien', 'Hebdomadaire')),
                (MERCREDI_09H, ('Quotidien',))):
            with frozen(moment):
                for titre in titres:
                    services.notify(self.meryem, EventType.CHAT_MENTION, 'N')
                    _envoyer(self.meryem, self.company, titre,
                             [('SAV ouverts', 1)], 'du jour',
                             titre == 'Quotidien')
        self.assertEqual(
            [(ligne.title, ligne.terminee_le is None)
             for ligne in Notification.objects.filter(
                 recipient=self.meryem,
                 event_type=EventType.DIGEST).order_by('pk')],
            [('Quotidien : 1 à faire', False), ('Hebdomadaire', True),
             ('Quotidien : 1 à faire', True)])

    def test_le_code_de_signature_part_a_toute_heure_tout_coupe(self):
        """D-PP-39 — le client attend ce code devant son écran : ni les heures
        calmes, ni un jour chômé, ni les envois coupés ne le retiennent."""
        from apps.parametres.envois_clients import TITRES_COUPABLES
        from apps.ventes.services import request_esign_otp
        CompanyProfile.objects.filter(pk=self.profil.pk).update(
            envois_client_coupes=sorted(TITRES_COUPABLES))
        client = apps.get_model('crm', 'Client').objects.create(
            company=self.company, nom='Cliente', email='cliente@example.com')
        devis = apps.get_model('ventes', 'Devis').objects.create(
            company=self.company, client=client, reference='DEV-CODE-1',
            taux_tva=20, statut='envoye', etude_params={'devis_final': True})
        lien = apps.get_model('ventes', 'ShareLink').objects.create(
            company=self.company, devis=devis)
        with mock.patch.dict('os.environ', {'ESIGN_OTP_ENABLED': '1'}):
            for envois, moment in enumerate(
                    (MARDI_10H, MARDI_23H10, DIMANCHE_11H), start=1):
                with frozen(moment):
                    self.assertIsNone(request_esign_otp(lien))
                self.assertEqual(len(mail.outbox), envois)
        self.assertEqual(mail.outbox[-1].to, ['cliente@example.com'])

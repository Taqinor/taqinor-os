"""VX209 — `notify()` devient humain : heures calmes, bon event de mention,
purge, émetteurs manquants.

Couvre : (a) `notify()` respecte les heures de travail — N1 (25/09/2026) : hors
fenêtre, la notification est créée mais DIFFÉRÉE (aucun canal ne part la nuit,
critique compris ; le parcours complet est dans
`tests_n1_report_heures_ouvrees.py`) ; (c) `purge_notifications_anciennes` supprime
les LUES > 60 j et archive les NON-LUES > 60 j ; (d) `SAV_ACTIVITE_DUE` et
`STOCK_EXPIRATION_SOON` sont désormais réellement émis, et warranty/
maintenance routent vers le technicien responsable quand il existe.

(b) — le fix `CHAT_MENTION` (au lieu de `LEAD_ASSIGNED`) est testé côté
appelant dans `apps/records/tests.py::test_mention_emits_chat_mention_event_type`
(c'est là que vit `_notify_mentions`)."""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.db.models import F
from django.test import TestCase, override_settings
from django.utils import timezone

from authentication.models import Company

from .models import Notification
from .types_evenements import EventType
from .services import notify

User = get_user_model()


def _make_company(name='VX209 Co'):
    return Company.objects.create(nom=name)


def _make_user(
        company, username='vx209_user', email='a@example.com',
        phone='+212600000000'):
    return User.objects.create_user(
        username=username, password='pw', email=email,
        company=company, phone_number=phone)


def _aware(y, m, d, hh, mm=0):
    # 2026-07-08 est un mercredi (jour ouvré par défaut, aucun férié configuré).
    return timezone.make_aware(datetime.datetime(y, m, d, hh, mm))


# VX209 — heures calmes désormais OPT-IN (défaut off) : on l'active pour cette
# suite qui vérifie précisément le comportement de mise en sourdine.
@override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True)
class NotifyQuietHoursTests(TestCase):
    """VX209(a)."""

    def setUp(self):
        self.company = _make_company()
        self.user = _make_user(self.company)
        from .models import NotificationPreference
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.DIGEST, in_app=True, email=True,
            whatsapp=True)
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.INCIDENT_CRITICAL, in_app=True, email=True,
            whatsapp=True)

    def test_non_critical_at_23h_skips_offapp_channels_but_creates_inapp(self):
        # N1 — la ligne est créée tout de suite mais DIFFÉRÉE au lendemain :
        # aucun canal hors-app ne part à 23 h (ils partiront au réveil).
        with mock.patch(
                'apps.notifications.services.timezone.now',
                return_value=_aware(2026, 7, 8, 23, 0)):
            with mock.patch(
                    'apps.notifications.services._dispatch_email') as email, \
                mock.patch(
                    'apps.notifications.services._dispatch_whatsapp') as wa:
                with self.captureOnCommitCallbacks(execute=True):  # APAR18
                    n = notify(self.user, EventType.DIGEST, 'Récap')
        self.assertIsNotNone(n)
        self.assertEqual(Notification.objects.count(), 1)
        self.assertIsNotNone(n.programmee_pour)
        email.assert_not_called()
        wa.assert_not_called()

    def test_non_critical_in_daytime_dispatches_offapp_channels(self):
        with mock.patch(
                'apps.notifications.services.timezone.now',
                return_value=_aware(2026, 7, 8, 14, 0)):
            with mock.patch(
                    'apps.notifications.services._dispatch_email',
                    return_value=True) as email:
                with self.captureOnCommitCallbacks(execute=True):  # APAR18
                    notify(self.user, EventType.DIGEST, 'Récap')
        email.assert_called_once()

    def test_critical_event_at_23h_is_deferred_too(self):
        # N1 (décision fondateur du 25/09/2026) — « garde toutes les
        # notifications importantes mais place-les aux heures de travail » :
        # la sévérité n'exempte plus du report (VX209 laissait passer les
        # critiques à toute heure). Seul `respect_quiet_hours=False` (alertes
        # de sécurité) ou `NOTIFICATIONS_TOUJOURS_IMMEDIATES` part la nuit.
        with mock.patch(
                'apps.notifications.services.timezone.now',
                return_value=_aware(2026, 7, 8, 23, 0)):
            with mock.patch(
                    'apps.notifications.services._dispatch_email',
                    return_value=True) as email:
                with self.captureOnCommitCallbacks(execute=True):  # APAR18
                    n = notify(self.user, EventType.INCIDENT_CRITICAL, 'Incident !')
        email.assert_not_called()
        self.assertIsNotNone(n.programmee_pour)

    def test_respect_quiet_hours_false_bypasses_gating(self):
        with mock.patch(
                'apps.notifications.services.timezone.now',
                return_value=_aware(2026, 7, 8, 23, 0)):
            with mock.patch(
                    'apps.notifications.services._dispatch_email',
                    return_value=True) as email:
                with self.captureOnCommitCallbacks(execute=True):  # APAR18
                    notify(self.user, EventType.DIGEST, 'Récap',
                           respect_quiet_hours=False)
        email.assert_called_once()


class PurgeNotificationsAnciennesTests(TestCase):
    """VX209(c)."""

    def setUp(self):
        self.company = _make_company('Purge Co')
        self.user = _make_user(self.company, username='purge_user')

    def _create_at(self, *, read, days_old):
        n = Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.DIGEST, title='T', read=read)
        old = timezone.now() - datetime.timedelta(days=days_old)
        Notification.objects.filter(pk=n.pk).update(created_at=old)
        n.refresh_from_db()
        return n

    def test_read_older_than_60_days_is_deleted(self):
        from .sweeps import _sweep_purge_notifications
        old = self._create_at(read=True, days_old=61)
        _sweep_purge_notifications(self.company)
        self.assertFalse(Notification.objects.filter(pk=old.pk).exists())

    def test_unread_older_than_60_days_is_archived_not_deleted(self):
        from .sweeps import _sweep_purge_notifications
        old = self._create_at(read=False, days_old=61)
        _sweep_purge_notifications(self.company)
        old.refresh_from_db()
        self.assertTrue(old.archived)

    def test_un_a_faire_sans_suite_reste(self):
        """NT-50 — lu ou non, un « à faire » ouvert ne disparaît pas ; la
        liste et la purge s'arrêtent au même âge."""
        from rest_framework.test import APIClient

        from .sweeps import _sweep_purge_notifications
        lue, non_lue, faite, info = (
            self._create_at(read=lu, days_old=61)
            for lu in (True, False, True, False))
        Notification.objects.filter(
            pk__in=[lue.pk, non_lue.pk, faite.pk]).update(
            event_type=EventType.APPROVAL_REQUESTED)
        self._age(faite, terminee_le=61)  # K1 : 61 jours depuis le geste
        api = APIClient()
        api.force_authenticate(info.recipient)

        def montrees():
            return {n['id'] for n in api.get(
                '/api/django/notifications/notifications/').data['results']}
        self.assertEqual(montrees(), {lue.pk, non_lue.pk})
        _sweep_purge_notifications(self.company)
        self.assertEqual(montrees(), {lue.pk, non_lue.pk})
        self.assertFalse(Notification.objects.filter(pk=faite.pk).exists())
        self.assertTrue(Notification.objects.get(pk=info.pk).archived)

    def test_classer_ne_fait_rien_supprimer(self):
        """D-PP-33 — la purge de la nuit qui suit garde tout ce que la
        commande a classé, et les archives qu'elle n'a pas à toucher."""
        from io import StringIO

        from django.core.management import call_command

        from .sweeps import _sweep_purge_notifications
        a_faire, archivee, recente = (
            self._create_at(read=False, days_old=j) for j in (90, 200, 10))
        Notification.objects.filter(pk=a_faire.pk).update(
            event_type=EventType.APPROVAL_REQUESTED)
        Notification.objects.filter(pk=archivee.pk).update(archived=True)
        sortie = StringIO()
        call_command('classer_anciennes_notifications', '--appliquer',
                     f'--avant={timezone.now().isoformat()}', stdout=sortie)
        self.assertIn('2 ligne(s) classée(s)', sortie.getvalue())
        self.assertIn('1 ont plus de 60 jours', sortie.getvalue())
        _sweep_purge_notifications(self.company)
        for ligne in (a_faire, archivee, recente):
            ligne.refresh_from_db()
        self.assertFalse(archivee.read)
        self.assertIsNone(archivee.terminee_le)
        self.assertTrue(a_faire.archived)
        self.assertEqual(a_faire.terminee_le, a_faire.created_at)

    def _age(self, ligne, **jours):
        """Pose ``champ=jours`` écoulés ; ``archived`` tel quel."""
        Notification.objects.filter(pk=ligne.pk).update(**{
            champ: valeur if champ == 'archived' or valeur is None
            else timezone.now() - datetime.timedelta(days=valeur)
            for champ, valeur in jours.items()})
        return ligne

    def test_soixante_jours_depuis_le_jour_ou_elle_est_terminee(self):
        """K1 (fondateur, 02/01/2027) — terminée ce matin, une vieille ligne
        se lit dans « Terminées » et passe la nuit ; 61 jours après le geste
        elle n'y est plus et le ménage l'efface."""
        from rest_framework.test import APIClient

        from .sweeps import _sweep_purge_notifications
        ce_matin, hier_encore, finie = (
            self._age(self._create_at(read=True, days_old=200), terminee_le=j)
            for j in (0, 59, 61))
        api = APIClient()
        api.force_authenticate(self.user)
        vues = {n['id'] for n in api.get(
            '/api/django/notifications/notifications/?vue=terminees'
        ).data['results']}
        self.assertEqual(vues, {ce_matin.pk, hier_encore.pk})
        _sweep_purge_notifications(self.company)
        self.assertEqual(set(Notification.objects.values_list(
            'pk', flat=True)), vues)

    def test_une_vieille_information_rouverte_ou_reportee_reste(self):
        """Rouverte, elle revient dans la cloche et passe la nuit ; reportée,
        elle n'est pas archivée avant son retour."""
        from rest_framework.test import APIClient

        from .sweeps import _sweep_purge_notifications
        rouverte = self._age(
            self._create_at(read=True, days_old=200), terminee_le=20)
        la_veille = self._age(
            self._create_at(read=True, days_old=59.9), terminee_le=20)
        reportee = self._age(
            self._create_at(read=False, days_old=61),
            reportee_le=0, programmee_pour=-1)
        api = APIClient()
        api.force_authenticate(self.user)
        url = '/api/django/notifications/notifications/'
        api.post(f'{url}{la_veille.pk}/rouvrir/')
        la_veille.refresh_from_db()
        self.assertGreater(
            la_veille.created_at, timezone.now() - datetime.timedelta(hours=1))
        la_veille.delete()
        api.post(f'{url}{rouverte.pk}/rouvrir/')
        for _nuit in range(2):
            self.assertEqual(
                [n['id'] for n in api.get(url).data['results']],
                [rouverte.pk])
            reportee.refresh_from_db()
            self.assertFalse(reportee.archived)
            _sweep_purge_notifications(self.company)

    def test_une_archive_part_au_bout_de_24_mois(self):
        """K2 (fondateur, 02/01/2027) — pas un jour plus tôt, par paquets, et
        seulement dans la société du ménage."""
        from unittest import mock

        from . import conservation
        vieilles = [self._age(self._create_at(read=False, days_old=800),
                              archived=True) for _ in range(5)]
        # 24 mois d'âge, mais archivée 60 jours après son arrivée.
        pas_encore = self._age(
            self._create_at(read=False, days_old=740), archived=True)
        lue_depuis = self._age(self._create_at(read=True, days_old=900),
                               archived=True, read_at=30)
        ailleurs = _make_company('Purge Co voisine')
        voisine = Notification.objects.create(
            company=ailleurs, recipient=_make_user(
                ailleurs, username='purge_voisine'),
            event_type=EventType.DIGEST, title='T')
        self._age(voisine, archived=True, created_at=800)
        with mock.patch.object(conservation, 'PAQUET', 2):
            self.assertEqual(conservation.nettoyer(self.company), len(vieilles))
        self.assertEqual(
            set(Notification.objects.values_list('pk', flat=True)),
            {pas_encore.pk, lue_depuis.pk, voisine.pk})

    def test_les_lignes_classees_d_office_restent_24_mois(self):
        """K2 — rangées le 02/01/2027 : archivées à 60 jours au lieu d'être
        supprimées, puis gardées 24 mois depuis le rangement, même celles qui
        étaient déjà vieilles ce jour-là."""
        from io import StringIO

        from dateutil.relativedelta import relativedelta
        from django.core.management import call_command

        from .conservation import nettoyer
        for lu in (True, False):
            for age in (5, 300):
                self._create_at(read=lu, days_old=age)
        jour = timezone.now()
        call_command('classer_anciennes_notifications', '--appliquer',
                     f'--avant={jour.isoformat()}', stdout=StringIO())
        for nuit in (datetime.timedelta(days=1), datetime.timedelta(days=61),
                     relativedelta(months=24)):
            nettoyer(self.company, jour + nuit)
            self.assertEqual(Notification.objects.count(), 4, nuit)
        self.assertEqual(Notification.objects.filter(archived=True).count(), 4)
        nettoyer(self.company, jour + relativedelta(months=24, days=61))
        self.assertEqual(Notification.objects.count(), 0)

    def test_compter_le_menage_n_ecrit_rien(self):
        """L'essai à blanc annonce exactement ce que la nuit fera."""
        from io import StringIO

        from django.core.management import CommandError, call_command

        from .conservation import nettoyer
        self._create_at(read=True, days_old=61)
        self._create_at(read=False, days_old=61)
        self._age(self._create_at(read=False, days_old=800), archived=True)
        avant = list(Notification.objects.order_by('pk').values())
        sortie = StringIO()
        call_command('compter_nettoyage_notifications', stdout=sortie)
        self.assertIn(
            f'Société {self.company.pk} : 1 lue(s) ou terminée(s) à '
            'supprimer, 1 à archiver, 1 archive(s) de plus de 24 mois',
            sortie.getvalue())
        self.assertEqual(
            list(Notification.objects.order_by('pk').values()), avant)
        self.assertEqual(nettoyer(self.company), 3)
        call_command('compter_nettoyage_notifications', '--le=2099-01-01',
                     stdout=sortie)
        self.assertIn('au 01/01/2099', sortie.getvalue())
        with self.assertRaises(CommandError):
            call_command('compter_nettoyage_notifications', '--le=demain')

    def test_recent_notifications_untouched(self):
        from .sweeps import _sweep_purge_notifications
        recent_read = self._create_at(read=True, days_old=10)
        recent_unread = self._create_at(read=False, days_old=10)
        _sweep_purge_notifications(self.company)
        self.assertTrue(
            Notification.objects.filter(pk=recent_read.pk).exists())
        recent_unread.refresh_from_db()
        self.assertFalse(recent_unread.archived)

    def test_purge_task_runs_across_companies(self):
        from .sweeps import purge_notifications_anciennes
        self._create_at(read=True, days_old=61)
        result = purge_notifications_anciennes()
        self.assertIsInstance(result, int)
        self.assertGreaterEqual(result, 1)


class SweepSavActiviteDueTests(TestCase):
    """VX209(d) — `SAV_ACTIVITE_DUE` déclarée jamais émise."""

    def setUp(self):
        self.company = _make_company('SAV Activite Co')
        self.manager = User.objects.create_user(
            username='sav_act_mgr', password='pw',
            company=self.company, role_legacy='admin')

    def test_overdue_activite_notifies_assignee(self):
        from apps.crm.models import Client
        from apps.sav.models import Ticket, TicketActiviteAFaire
        from .sweeps import _sweep_sav_activite_due

        tech = User.objects.create_user(
            username='sav_act_tech', password='pw',
            company=self.company, role_legacy='technicien')
        client = Client.objects.create(company=self.company, nom='ClientTAF')
        ticket = Ticket.objects.create(
            company=self.company, client=client, reference='T-TAF-1',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=datetime.date.today())
        TicketActiviteAFaire.objects.create(
            company=self.company, ticket=ticket, type='appel',
            titre='Rappeler le client',
            echeance=datetime.date.today() - datetime.timedelta(days=1),
            assigne=tech, fait=False)

        count = _sweep_sav_activite_due(self.company)
        self.assertEqual(count, 1)
        self.assertTrue(
            Notification.objects.filter(
                recipient=tech,
                event_type=EventType.SAV_ACTIVITE_DUE).exists())
        self.assertFalse(
            Notification.objects.filter(
                recipient=self.manager,
                event_type=EventType.SAV_ACTIVITE_DUE).exists())

    def test_unassigned_overdue_activite_notifies_managers(self):
        from apps.crm.models import Client
        from apps.sav.models import Ticket, TicketActiviteAFaire
        from .sweeps import _sweep_sav_activite_due

        client = Client.objects.create(company=self.company, nom='ClientTAF2')
        ticket = Ticket.objects.create(
            company=self.company, client=client, reference='T-TAF-2',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=datetime.date.today())
        TicketActiviteAFaire.objects.create(
            company=self.company, ticket=ticket, type='visite',
            titre='Visite site',
            echeance=datetime.date.today() - datetime.timedelta(days=2),
            assigne=None, fait=False)

        count = _sweep_sav_activite_due(self.company)
        self.assertEqual(count, 1)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.manager,
                event_type=EventType.SAV_ACTIVITE_DUE).exists())

    def test_done_activite_is_ignored(self):
        from apps.crm.models import Client
        from apps.sav.models import Ticket, TicketActiviteAFaire
        from .sweeps import _sweep_sav_activite_due

        client = Client.objects.create(company=self.company, nom='ClientTAF3')
        ticket = Ticket.objects.create(
            company=self.company, client=client, reference='T-TAF-3',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=datetime.date.today())
        TicketActiviteAFaire.objects.create(
            company=self.company, ticket=ticket, type='email',
            titre='Déjà faite',
            echeance=datetime.date.today() - datetime.timedelta(days=1),
            fait=True, fait_le=timezone.now())

        count = _sweep_sav_activite_due(self.company)
        self.assertEqual(count, 0)


class SweepStockExpirationSoonTests(TestCase):
    """VX209(d) — `STOCK_EXPIRATION_SOON` déclarée jamais émise."""

    def setUp(self):
        self.company = _make_company('Stock Expi Co')
        self.manager = User.objects.create_user(
            username='stock_expi_mgr', password='pw',
            company=self.company, role_legacy='admin')

    def test_une_peremption_connue_par_la_reception_est_dite_une_fois(self):
        """NT-51 — ``stock.expiration_alerts`` la dit déjà : le balayage ne la
        répète pas, mais garde les lots que la réception ne connaît pas."""
        from apps.stock.models import (
            BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur,
            LigneReceptionFournisseur, LotEntrepot, Produit,
            ReceptionFournisseur)
        from apps.stock.tasks import expiration_alerts_task
        from .sweeps import _sweep_stock_expiration_soon
        bientot = datetime.date.today() + datetime.timedelta(days=10)
        recu, autre = (Produit.objects.create(
            company=self.company, nom=nom, sku=nom, prix_vente=1)
            for nom in ('Recu', 'Autre'))
        bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-51',
            fournisseur=Fournisseur.objects.create(
                company=self.company, nom='F'))
        LigneReceptionFournisseur.objects.create(
            reception=ReceptionFournisseur.objects.create(
                company=self.company, reference='REC-51', bon_commande=bcf),
            ligne_commande=LigneBonCommandeFournisseur.objects.create(
                bon_commande=bcf, produit=recu, quantite=1,
                prix_achat_unitaire=1),
            produit=recu, quantite=1, date_peremption=bientot)
        for produit in (recu, autre):
            LotEntrepot.objects.create(
                company=self.company, produit=produit,
                numero_lot=f'L-{produit.nom}', quantite_restante=1,
                date_peremption=bientot)
        expiration_alerts_task()
        self.assertEqual(_sweep_stock_expiration_soon(self.company), 1)
        corps = ' | '.join(Notification.objects.filter(
            recipient=self.manager,
            event_type=EventType.STOCK_EXPIRATION_SOON,
        ).values_list('body', flat=True))
        self.assertEqual((corps.count('Recu'), corps.count('L-Autre')), (1, 1))
        self.assertTrue(Notification.objects.filter(
            recipient=self.manager, body__contains='L-Autre',
            link='/stock/lots-entrepot').exists())

    def test_lot_expiring_soon_with_stock_emits(self):
        from apps.stock.models import LotEntrepot, Produit
        from .sweeps import _sweep_stock_expiration_soon

        produit = Produit.objects.create(
            company=self.company, nom='Batterie VX209', prix_vente=0)
        LotEntrepot.objects.create(
            company=self.company, produit=produit, numero_lot='LOT-1',
            date_peremption=datetime.date.today() + datetime.timedelta(days=10),
            quantite_recue=5, quantite_restante=3)

        count = _sweep_stock_expiration_soon(self.company)
        self.assertEqual(count, 1)
        n = Notification.objects.filter(
            recipient=self.manager,
            event_type=EventType.STOCK_EXPIRATION_SOON).first()
        self.assertIsNotNone(n)
        self.assertIn('LOT-1', n.body)

    def test_exhausted_lot_is_ignored(self):
        from apps.stock.models import LotEntrepot, Produit
        from .sweeps import _sweep_stock_expiration_soon

        produit = Produit.objects.create(
            company=self.company, nom='Batterie épuisée', prix_vente=0)
        LotEntrepot.objects.create(
            company=self.company, produit=produit, numero_lot='LOT-2',
            date_peremption=datetime.date.today() + datetime.timedelta(days=5),
            quantite_recue=5, quantite_restante=0)

        count = _sweep_stock_expiration_soon(self.company)
        self.assertEqual(count, 0)

    def test_far_future_lot_is_ignored(self):
        from apps.stock.models import LotEntrepot, Produit
        from .sweeps import _sweep_stock_expiration_soon

        produit = Produit.objects.create(
            company=self.company, nom='Batterie lointaine', prix_vente=0)
        LotEntrepot.objects.create(
            company=self.company, produit=produit, numero_lot='LOT-3',
            date_peremption=datetime.date.today() + datetime.timedelta(days=200),
            quantite_recue=5, quantite_restante=5)

        count = _sweep_stock_expiration_soon(self.company)
        self.assertEqual(count, 0)


class SweepOwnerFirstRoutingTests(TestCase):
    """VX209(d) — warranty/maintenance routent vers l'owner (technicien
    responsable du chantier) quand il existe, au lieu de toujours notifier
    tous les managers."""

    def setUp(self):
        self.company = _make_company('Owner First Co')
        self.manager = User.objects.create_user(
            username='ownerfirst_mgr', password='pw',
            company=self.company, role_legacy='admin')
        self.tech = User.objects.create_user(
            username='ownerfirst_tech', password='pw',
            company=self.company, role_legacy='technicien')

    def test_warranty_expiring_notifies_owner_when_present(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from .sweeps import _sweep_warranty_expiring

        client = Client.objects.create(company=self.company, nom='ClientOwner')
        chantier = Installation.objects.create(
            company=self.company, client=client, reference='CH-OWNER-1',
            statut=Installation.Statut.CLOTURE,
            technicien_responsable=self.tech)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur Owner', prix_vente=0)
        Equipement.objects.create(
            company=self.company, produit=produit, installation=chantier,
            statut=Equipement.Statut.EN_SERVICE,
            date_fin_garantie=datetime.date.today() + datetime.timedelta(days=30))

        count = _sweep_warranty_expiring(self.company)
        self.assertEqual(count, 1)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.tech,
                event_type=EventType.WARRANTY_EXPIRING).exists())
        self.assertFalse(
            Notification.objects.filter(
                recipient=self.manager,
                event_type=EventType.WARRANTY_EXPIRING).exists())


class PremierMatinTests(TestCase):
    """D-PP-33 — le matin qui suit le classement, rien de ce qui a été classé
    ne revient : ni résumé, ni appareil, ni rappel, ni alerte refaite."""

    def setUp(self):
        self.company = _make_company('Premier Matin Co')
        self.user = User.objects.create_user(
            username='matin', password='pw', email='matin@example.com',
            company=self.company, role_legacy='admin')

    def _ligne(self, type_, title='Ancienne', link='', jours=1, **champs):
        ligne = Notification.objects.create(
            company=self.company, recipient=self.user, event_type=type_,
            title=title, link=link, **champs)
        Notification.objects.filter(pk=ligne.pk).update(
            created_at=timezone.now() - datetime.timedelta(days=jours))
        return ligne

    def _classer(self):
        from io import StringIO

        from django.core.management import call_command
        call_command('classer_anciennes_notifications', '--appliquer',
                     f'--avant={timezone.now().isoformat()}',
                     stdout=StringIO())

    def _demain(self):
        """Tout ce qui tourne seul dans les jours ouvrés qui suivent."""
        from . import digests, rappels, sweeps
        ici = 'apps.notifications'
        with mock.patch(f'{ici}.digests.is_jour_ouvre', return_value=True), \
                mock.patch(f'{ici}.sweeps.is_jour_ouvre', return_value=True), \
                mock.patch(f'{ici}.services._dispatch_webpush') as push, \
                mock.patch(f'{ici}.services._dispatch_email') as email, \
                self.captureOnCommitCallbacks(execute=True):
            digests.daily_digest()
            digests.weekly_digest()
            sweeps.livrer_differees()
            sweeps.reveiller_snoozes()
            sweeps.sweep_daily()
            rappels.relancer(
                self.company, timezone.now() + datetime.timedelta(days=12))
        return push, email

    def test_rien_de_classe_ne_repart_et_les_compteurs_sont_a_zero(self):
        from rest_framework.test import APIClient

        from .regroupement import envoyer
        from .resume_directeur import nouvelles
        echec = {'etat': 'echec', 'le': timezone.now().isoformat(),
                 'motif': '', 'essais': 1}
        anciennes = [
            self._ligne(EventType.LEAD_ASSIGNED, dossier='lead:1'),
            self._ligne(EventType.DEVIS_REPLY, dossier='devis:1', envois={}),
            self._ligne(EventType.SAV_TICKET_OPENED, dossier='ticket:1',
                        envois={'push': echec, 'email': echec}),
            self._ligne(EventType.STOCK_LOW, jours=0),
            self._ligne(EventType.DIGEST, jours=0)]
        self._classer()
        push, email = self._demain()
        for ligne in anciennes:
            ligne.refresh_from_db()
            self.assertFalse(envoyer(ligne.pk, ligne.created_at.isoformat()))
            self.assertTrue(ligne.read, ligne.event_type)
            self.assertEqual(ligne.terminee_le, ligne.created_at)
        # Seul l'hebdomadaire sonne : des totaux, aucune ligne classée.
        self.assertEqual([appel.args[1] for canal in (push, email)
                          for appel in canal.call_args_list],
                         ['Récapitulatif hebdomadaire'])
        self.assertEqual(
            Notification.objects.exclude(event_type=EventType.DIGEST).count(), 4)
        resumes = Notification.objects.filter(
            event_type=EventType.DIGEST, terminee_le__isnull=True)
        self.assertTrue(resumes)
        for resume in resumes:
            self.assertNotIn('à faire', resume.title)
            self.assertNotIn('Ancienne', f'{resume.body} {resume.phrase}')
        resumes.delete()
        self.assertEqual(nouvelles(self.user, self.company), (0, 0))
        api = APIClient()
        api.force_authenticate(self.user)
        compteurs = api.get(
            '/api/django/notifications/notifications/unread-count/').data
        self.assertEqual(set(compteurs.values()), {0}, compteurs)

    def test_une_alerte_deja_recue_ne_revient_pas_sous_son_marqueur(self):
        """Facture, demande d'achat, stock : ces alertes partaient chaque jour
        sans marqueur ; le premier passage le pose, sans renvoyer la ligne."""
        from .etats import alerter_etat, alerter_une_fois
        self._ligne(EventType.BCF_LATE, 'BCF en retard (BCF-1)')
        self._ligne(EventType.STOCK_LOW,
                    link=f'stock-reappro-{self.company.pk}-2027-01-01')
        self._classer()

        def bcf(numero):
            return alerter_une_fois(
                self.company, EventType.BCF_LATE, f'bcf:{numero}', '2026-12-20',
                [self.user], title=f'BCF en retard (BCF-{numero})')

        def stock(*produits):
            return alerter_etat(
                self.company, EventType.STOCK_LOW, 'reappro', produits,
                title='Stock bas', link=f'stock-reappro-{self.company.pk}')
        self.assertFalse(bcf(1))
        self.assertFalse(stock(1, 2))
        self.assertFalse(stock(1, 2))
        self.assertTrue(bcf(2))
        self.assertTrue(stock(1, 2, 3))
        self.assertEqual(Notification.objects.filter(
            terminee_le__isnull=True).count(), 2)

    def test_une_demande_d_achat_en_attente_ne_revient_pas(self):
        from apps.installations.models import DemandeAchat

        from .sweeps import _sweep_da_soumise_stale
        da = DemandeAchat.objects.create(
            company=self.company, reference='DA-MATIN-1', objet='Câbles',
            statut=DemandeAchat.Statut.SOUMISE, created_by=self.user)
        DemandeAchat.objects.filter(pk=da.pk).update(
            date_modification=timezone.now() - datetime.timedelta(days=9))
        Notification.objects.all().delete()
        self._ligne(EventType.DA_SOUMISE_STALE,
                    link=f'/chantiers/demandes-achat?demande={da.pk}')
        self._classer()
        self.assertEqual(_sweep_da_soumise_stale(self.company), 0)
        self.assertEqual(Notification.objects.count(), 1)

    def test_un_prospect_chaud_ne_resonne_pas_apres_la_purge(self):
        from .sweeps import (
            HOT_LEAD_TITRE, _leads_deja_escalades, _sweep_purge_notifications)
        self._ligne(EventType.HOT_LEAD_UNREAD, HOT_LEAD_TITRE,
                    '/crm/leads?lead=42', jours=10)
        self._classer()
        self.assertEqual(_leads_deja_escalades(self.company), {42})
        Notification.objects.update(
            created_at=timezone.now() - datetime.timedelta(days=90))
        # Terminée par quelqu'un : une ligne classée d'office, elle, est gardée.
        Notification.objects.update(
            terminee_le=F('created_at') + datetime.timedelta(minutes=1))
        _sweep_purge_notifications(self.company)
        self.assertFalse(Notification.objects.exists())
        self.assertEqual(_leads_deja_escalades(self.company), {42})

    def test_classer_ne_dit_pas_que_le_superieur_a_vu(self):
        from .selectors import superior_contact_status
        lien = '/ventes/devis?devis=7'
        ligne = self._ligne(
            EventType.DEVIS_SUPERIOR_CONTACT_REQUESTED, link=lien)
        self._classer()
        etat = superior_contact_status(self.company, lien)
        self.assertTrue(etat['requested'])
        self.assertEqual(etat['seen_by'], [])
        Notification.objects.filter(pk=ligne.pk).update(
            read_at=ligne.created_at)
        self.assertEqual(
            superior_contact_status(self.company, lien)['seen_by'], ['matin'])

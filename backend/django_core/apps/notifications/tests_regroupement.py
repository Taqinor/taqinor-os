"""Ce qui se répète tient en une ligne, et un seul push."""
import datetime
from unittest import mock

from django.utils import timezone

from apps.crm.models import Lead
from apps.crm.services import notify_devis_opened

from . import regroupement
from .models import Notification, NotificationPreference
from .tests_signals import SocleRoles
from .types_evenements import EventType


class RetouchesTests(SocleRoles):
    def test_trois_retouches_en_une_minute_un_envoi_a_jour(self):
        autre = self.compte('nt-autre-commercial')
        attendus = []
        with mock.patch('apps.notifications.services._dispatch_webpush') \
                as push, mock.patch(
                    'apps.notifications.sweeps.envoyer_apres_retouches'
                    '.apply_async') as plus_tard, \
                self.captureOnCommitCallbacks(execute=True):
            lead = Lead.objects.create(
                company=self.company, nom='Essai', owner=self.commercial)
            lead.owner = autre
            lead.save()
            lead.owner = self.commercial
            lead.save()
            lead.nom = 'Nom corrigé'
            lead.save()
        push.assert_not_called()
        attendus = [appel.args[0] for appel in plus_tard.call_args_list]
        self.assertEqual(len(attendus), 3)
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as push:
            partis = [regroupement.envoyer(*envoi) for envoi in attendus]
        self.assertEqual(partis, [False, False, True])
        self.assertEqual(push.call_args.args[0], self.commercial)
        self.assertEqual(
            push.call_args.kwargs['notification'].body, 'Nom corrigé')


class RegroupementTests(SocleRoles):
    def setUp(self):
        super().setUp()
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai', owner=self.commercial)
        Notification.objects.all().delete()
        NotificationPreference.objects.create(
            company=self.company, user=self.commercial, push=True,
            event_type=EventType.DEVIS_OPENED)

    def ouvrir(self, fois=1, reference='DEV-1'):
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as push, \
                self.captureOnCommitCallbacks(execute=True):
            for _ in range(fois):
                notify_devis_opened(reference, self.lead, reprise=True)
        return [appel for appel in push.call_args_list
                if appel.args[0] == self.commercial]

    def lignes(self):
        return Notification.objects.filter(
            recipient=self.commercial, event_type=EventType.DEVIS_OPENED)

    def test_cinq_ouvertures_en_une_heure_une_ligne_et_un_push(self):
        self.assertEqual(len(self.ouvrir()), 1)
        recu = timezone.now() - datetime.timedelta(minutes=50)
        self.lignes().update(created_at=recu, read=True)
        self.assertEqual(self.ouvrir(fois=4), [])
        ligne = self.lignes().get()
        self.assertEqual((ligne.occurrences, ligne.read), (5, False))
        self.assertEqual(ligne.premiere_le, recu)
        self.assertGreater(ligne.created_at, recu)

        # Un autre devis, ou plus d'une heure après : une nouvelle ligne.
        self.ouvrir(reference='DEV-2')
        self.lignes().update(
            premiere_le=timezone.now() - datetime.timedelta(minutes=61))
        self.assertEqual(len(self.ouvrir()), 1)
        self.assertEqual(self.lignes().count(), 3)

    def test_une_nuit_d_ouvertures_donne_une_seule_livraison(self):
        self.ouvrir()
        self.lignes().update(
            created_at=timezone.now() - datetime.timedelta(hours=6),
            programmee_pour=timezone.now() + datetime.timedelta(hours=1))
        self.assertEqual(self.ouvrir(fois=2), [])
        self.assertEqual(self.lignes().get().occurrences, 3)

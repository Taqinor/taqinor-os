"""APAR19 — canaux de notification honnêtes (C-APAR-025).

WhatsApp n'a AUCUN transport serveur : le journal ne dit plus « envoyé » mais
« non envoyé : canal non configuré » ; ``_dispatch_email`` renvoie le vrai
résultat de ``send()`` (0 message remis ⇒ « échec »). La préférence stockée
n'est jamais effacée.
"""
import datetime
import json
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.mail.backends.base import BaseEmailBackend
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import AuditLog
from authentication.models import Company
from testkit.time import frozen

from .envois import COUPE, relayer
from .models import (
    Notification, NotificationPreference, PushSubscription)
from .services import _dispatch_email, _dispatch_whatsapp, notify
from .types_evenements import EventType

User = get_user_model()
_MERCREDI_14H = timezone.make_aware(datetime.datetime(2026, 7, 8, 14, 0))


class BackendQuiEchoue(BaseEmailBackend):
    """Backend réel au sens Django : n'en remet aucun (comme un SMTP refusé
    en ``fail_silently``)."""

    def send_messages(self, email_messages):
        return 0


@override_settings(
    EMAIL_BACKEND='apps.notifications.tests_apar19_canaux_honnetes.BackendQuiEchoue')
class CanauxHonnetesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='APAR19')
        self.user = User.objects.create_user(
            username='apar19', password='pw', company=self.company,
            email='apar19@example.ma', phone_number='+212600000000')
        self.pref = NotificationPreference.objects.create(
            user=self.user, company=self.company,
            event_type=EventType.LEAD_ASSIGNED, whatsapp=True, email=True)

    def _notify(self):
        with mock.patch('apps.notifications.services.timezone.now',
                        return_value=_MERCREDI_14H), \
                mock.patch('apps.notifications.services._is_email_configured',
                           return_value=True):
            with self.captureOnCommitCallbacks(execute=True):
                notify(self.user, EventType.LEAD_ASSIGNED, 'Titre', body='Corps')

    def test_whatsapp_jamais_envoye_sans_transport(self):
        self.assertFalse(_dispatch_whatsapp(self.user, 'Titre', 'Corps'))

    def test_dispatch_email_renvoie_le_vrai_resultat(self):
        with mock.patch('apps.notifications.services._is_email_configured',
                        return_value=True):
            self.assertFalse(_dispatch_email(self.user, 'Titre', 'Corps'))

    def test_journal_honnete(self):
        self._notify()
        wa = AuditLog.objects.get(action=AuditLog.Action.WHATSAPP)
        self.assertIn('whatsapp (non envoyé : canal non configuré)', wa.detail)
        self.assertNotIn('(envoyé)', wa.detail)
        mail = AuditLog.objects.get(action=AuditLog.Action.EMAIL)
        self.assertIn('email (échec)', mail.detail)

    def test_preference_whatsapp_conservee(self):
        self._notify()
        self.pref.refresh_from_db()
        self.assertTrue(self.pref.whatsapp)


class EmailReussiTests(TestCase):
    def test_backend_locmem_compte_comme_envoye(self):
        company = Company.objects.create(nom='APAR19 ok')
        user = User.objects.create_user(
            username='apar19ok', password='pw', company=company,
            email='ok@example.ma')
        with mock.patch('apps.notifications.services._is_email_configured',
                        return_value=True):
            self.assertTrue(_dispatch_email(user, 'Titre', 'Corps'))


@override_settings(VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv')
class EtatParCanalTests(TestCase):
    """NT-42, NT-43 — l'état réel de chaque canal, et le relais."""

    def setUp(self):
        self.company = Company.objects.create(nom='NT-43')
        self.user = User.objects.create_user(
            username='nt43', password='pw', company=self.company,
            role_legacy='responsable', email='nt43@example.ma')
        brancher = mock.patch(
            'apps.notifications.services._is_email_configured',
            return_value=True)
        brancher.start()
        self.addCleanup(brancher.stop)

    def prevenir(self, event_type=EventType.CHAT_MENTION, lien='/annonces'):
        with frozen(_MERCREDI_14H), \
                self.captureOnCommitCallbacks(execute=True):
            ligne = notify(self.user, event_type, 'Citation', link=lien,
                           company=self.company)
        ligne.refresh_from_db()
        return ligne

    def etats(self, ligne):
        ligne.refresh_from_db()
        return {c: (v['etat'], v['motif']) for c, v in ligne.envois.items()}

    def appareil(self):
        return PushSubscription.objects.create(
            company=self.company, user=self.user, p256dh='p', auth='a',
            endpoint='https://push.example/nt43')

    def relayer_dans(self, minutes):
        return relayer(_MERCREDI_14H + timedelta(minutes=minutes))

    def test_la_ligne_et_le_journal_disent_pourquoi_rien_n_est_parti(self):
        ligne = self.prevenir()
        self.assertEqual(self.etats(ligne), {
            'push': ('non_envoye', 'aucun appareil activé'),
            'email': ('non_envoye', COUPE)})
        self.assertTrue(AuditLog.objects.filter(
            detail__contains='push (non envoyé : aucun appareil activé)'
        ).exists())
        self.appareil()
        with mock.patch('pywebpush.webpush', side_effect=OSError('coupé')):
            self.assertEqual(self.etats(self.prevenir())['push'],
                             ('echec', "refusé par le service d'envoi"))
        with mock.patch('pywebpush.webpush'):
            self.assertEqual(self.etats(self.prevenir())['push'],
                             ('parti', ''))

    def test_un_a_faire_non_vu_part_par_e_mail_une_seule_fois(self):
        ligne = self.prevenir()
        self.assertEqual(self.relayer_dans(10), 0)
        self.assertEqual(self.relayer_dans(16), 1)
        self.assertEqual([m.to for m in mail.outbox], [['nt43@example.ma']])
        self.assertEqual(self.etats(ligne)['email'], ('parti', ''))
        self.assertEqual(self.relayer_dans(30), 0)

    def test_vu_deja_parti_ou_coupe_rien_ne_part_en_double(self):
        vue = self.prevenir()
        Notification.objects.filter(pk=vue.pk).update(vue_le=_MERCREDI_14H)
        self.prevenir(EventType.DEVIS_OPENED)  # information : elle attend
        NotificationPreference.objects.create(  # son choix : pas d'e-mail
            user=self.user, company=self.company, email=False, push=True,
            event_type=EventType.VISITE_TERRAIN_ASSIGNEE)
        self.prevenir(EventType.VISITE_TERRAIN_ASSIGNEE)
        self.appareil()
        with mock.patch('pywebpush.webpush'):
            self.prevenir()
        with mock.patch('pywebpush.webpush', side_effect=OSError):
            self.assertEqual(self.relayer_dans(16), 0)
        self.assertEqual(mail.outbox, [])

    def test_l_essai_dit_vrai(self):
        api = APIClient()
        api.force_authenticate(self.user)

        def essai(**corps):
            rep = api.post('/api/django/notifications/essai/', corps,
                           format='json')
            return rep.data['etat'], rep.data['motif']

        appareil = self.appareil()
        autre = {'canal': 'push', 'endpoint': 'https://push.example/autre'}
        self.assertEqual(
            essai(**autre), ('non_envoye', "cet appareil n'est pas activé"))
        ici = {'canal': 'push', 'endpoint': appareil.endpoint}
        with mock.patch('pywebpush.webpush') as envoi:
            self.assertEqual(essai(**ici), ('parti', ''))
        self.assertTrue(json.loads(envoi.call_args.kwargs['data'])['essai'])
        with mock.patch('pywebpush.webpush', side_effect=OSError):
            self.assertEqual(essai(**ici)[0], 'echec')
        self.assertEqual(essai(canal='email'), ('parti', ''))
        self.user.email = ''
        self.assertEqual(
            essai(canal='email'), ('non_envoye', 'aucune adresse e-mail'))

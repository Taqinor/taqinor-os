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

from .envois import COUPE, INTERROMPU, relayer
from .liens import lien_suivi
from .regroupement import envoyer
from .resume_directeur import ranger
from .models import (
    Notification, NotificationPreference, PushSubscription)
from .services import (
    _dispatch_email, _dispatch_whatsapp, envoyer_par,
    livrer_notifications_differees, notify, notify_security_change)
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

    def test_objet_apercu_mode_sombre_et_reglage(self):
        """NT-48 — lu sur un téléphone : un objet d'une ligne coupé entre deux
        mots, le titre entier dans le corps, le message à côté de l'objet, des
        couleurs de mode sombre et le lien de réglage."""
        user = User.objects.create_user(
            username='apar19_tel', password='x', email='tel@example.com',
            company=Company.objects.create(nom='Tel Co', slug='apar19-tel'))
        titre = ('Réponse de Karim Bennani-Smirès, Coopérative Al Amal de '
                 'Sidi Kacem, sur le devis DEV-202701-0042')
        with override_settings(PUBLIC_BASE_URL='https://erp.exemple.ma'), \
                mock.patch('apps.notifications.services._is_email_configured',
                           return_value=True):
            self.assertTrue(envoyer_par(
                'email', user, EventType.DEVIS_REPLY, titre,
                'Ajoutez la batterie.', '/ventes/devis?devis=1'))
        message = mail.outbox[-1]
        self.assertEqual(
            message.subject, 'Réponse de Karim Bennani-Smirès, Coopérative '
            'Al Amal de Sidi Kacem, sur le…')
        self.assertTrue(message.body.startswith(f'{titre}\n\nAjoutez'))
        html = message.alternatives[0][0]
        self.assertRegex(html, r'display:none[^>]*>Ajoutez la batterie\.')
        self.assertIn('prefers-color-scheme: dark', html)
        self.assertIn(
            'https://erp.exemple.ma/parametres/notifications#devis_reply', html)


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


@override_settings(VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv')
class RepriseApresEchecTests(TestCase):
    """Un envoi raté est repris, dit au journal, et ne part jamais deux fois."""

    def setUp(self):
        self.company = Company.objects.create(nom='Reprise')
        self.user = User.objects.create_user(
            username='reprise', password='pw', company=self.company,
            role_legacy='responsable', email='reprise@example.ma')
        PushSubscription.objects.create(
            company=self.company, user=self.user, p256dh='p', auth='a',
            endpoint='https://push.example/reprise')
        self.push = self._remplacer('pywebpush.webpush')
        self._remplacer('apps.notifications.services._is_email_configured',
                        return_value=True)

    def _remplacer(self, cible, **options):
        double = mock.patch(cible, **options)
        self.addCleanup(double.stop)
        return double.start()

    def regler(self, event_type, **canaux):
        NotificationPreference.objects.create(
            user=self.user, company=self.company, event_type=event_type,
            **{'in_app': True, 'push': True, 'email': False, **canaux})

    def prevenir(self, event_type, a=_MERCREDI_14H, **plus):
        with frozen(a), self.captureOnCommitCallbacks(execute=True):
            return notify(self.user, event_type, 'Message', link='/annonces',
                          company=self.company, **plus)

    def passer(self, minutes, balayage=relayer):
        quand = _MERCREDI_14H + timedelta(minutes=minutes)
        with frozen(quand):
            return balayage(quand)

    def echecs_au_journal(self, canal):
        return AuditLog.objects.filter(
            detail__contains=f'{canal} (échec)').count()

    def test_la_fenetre_se_calcule_une_fois_par_personne(self):
        """Le week-end, 200 lignes en attente relues toutes les 5 minutes."""
        for _ in range(3):
            self.prevenir(EventType.APPROVAL_REQUESTED)
        from apps.notifications import heures
        with mock.patch.object(
                heures, 'fenetre_de', wraps=heures.fenetre_de) as fenetre:
            self.passer(60 * 24 * 3)  # samedi
        fenetre.assert_called_once()

    def test_une_information_est_reprise_trois_fois_puis_abandonnee(self):
        self.regler(EventType.DEVIS_OPENED)
        self.push.side_effect = OSError('coupé')
        ligne = self.prevenir(EventType.DEVIS_OPENED)
        for minutes in (10, 16, 20, 77, 100, 318, 600):
            self.assertEqual(self.passer(minutes), 0)
        self.assertEqual(self.push.call_count, 4)
        self.assertEqual(self.echecs_au_journal('push'), 4)
        ligne.refresh_from_db()
        self.assertEqual(ligne.envois['push']['etat'], 'echec')
        self.assertEqual(mail.outbox, [])

    def test_une_panne_qui_passe_livre_une_seule_fois(self):
        self.regler(EventType.DEVIS_OPENED)
        self.push.side_effect = OSError('coupé')
        self.prevenir(EventType.DEVIS_OPENED)
        self.push.side_effect = None
        self.assertEqual(self.passer(16), 1)
        self.assertEqual([self.passer(m) for m in (17, 80, 400)], [0, 0, 0])
        self.assertEqual(self.push.call_count, 2)

    def test_un_canal_parti_suffit(self):
        self.regler(EventType.DEVIS_OPENED, email=True)
        with override_settings(EMAIL_BACKEND=(
                'apps.notifications.tests_apar19_canaux_honnetes'
                '.BackendQuiEchoue')):
            self.prevenir(EventType.DEVIS_OPENED)
        self.assertEqual(self.echecs_au_journal('email'), 1)
        self.assertEqual(self.passer(16), 0)
        self.assertEqual((self.push.call_count, mail.outbox), (1, []))

    def test_un_envoi_jamais_parti_est_rattrape_sans_doublon(self):
        """Le serveur s'arrête entre l'écriture et l'envoi ; puis l'envoi
        d'origine arrive quand même, en retard."""
        self.regler(EventType.DEVIS_OPENED)
        with frozen(_MERCREDI_14H), self.captureOnCommitCallbacks() as rates:
            ligne = notify(self.user, EventType.DEVIS_OPENED, 'Message',
                           company=self.company)
        self.assertEqual(self.push.call_count, 0)
        self.assertEqual([self.passer(m) for m in (5, 16, 17)], [0, 1, 0])
        for retardataire in rates:
            retardataire()
        self.assertEqual(self.push.call_count, 1)
        ligne.refresh_from_db()
        self.assertEqual(ligne.envois['push']['etat'], 'parti')

    def test_un_envoi_interrompu_ne_repart_pas(self):
        ligne = self.prevenir(EventType.CHAT_MENTION)
        coupe = {c: {'etat': 'echec', 'motif': INTERROMPU,
                     'le': _MERCREDI_14H.isoformat()}
                 for c in ('push', 'email')}
        Notification.objects.filter(pk=ligne.pk).update(envois=coupe)
        self.assertEqual(self.passer(16), 0)
        self.assertEqual((self.push.call_count, mail.outbox), (1, []))

    def test_une_retouche_apres_l_envoi_part_aussi(self):
        dossier = {'dossier': 'ticket:7'}
        self.regler(EventType.SAV_TICKET_OPENED)
        with mock.patch('apps.notifications.sweeps.envoyer_apres_retouches'):
            for secondes in (0, 30):
                ligne = self.prevenir(
                    EventType.SAV_TICKET_OPENED,
                    _MERCREDI_14H + timedelta(seconds=secondes), **dossier)
                touchee = ligne.created_at.isoformat()
                self.assertTrue(envoyer(ligne.pk, touchee))
                envoyer(ligne.pk, touchee)
        self.assertEqual(Notification.objects.count(), 1)
        self.assertEqual(self.push.call_count, 2)

    def test_un_changement_de_securite_rate_repart_meme_la_nuit(self):
        self.push.side_effect = OSError('coupé')
        nuit = _MERCREDI_14H + timedelta(hours=9)
        with override_settings(EMAIL_BACKEND=(
                'apps.notifications.tests_apar19_canaux_honnetes'
                '.BackendQuiEchoue')), frozen(nuit), \
                self.captureOnCommitCallbacks(execute=True):
            ligne = notify_security_change(self.user, 'Mot de passe changé')
        self.assertEqual(
            [self.echecs_au_journal(c) for c in ('push', 'email')], [1, 1])
        self.assertEqual(self.passer(9 * 60 + 16), 1)
        self.assertEqual([m.to for m in mail.outbox], [['reprise@example.ma']])
        self.assertEqual(self.passer(9 * 60 + 90), 0)
        ligne.refresh_from_db()
        self.assertEqual(ligne.envois['email']['etat'], 'parti')

    def _compter_a_la_cloche(self):
        api = APIClient()
        api.force_authenticate(self.user)
        return api.get('/api/django/notifications/notifications/'
                       'unread-count/').data['unread']

    def test_cloche_coupee_la_reprise_reste_invisible(self):
        self.regler(EventType.DEVIS_OPENED, in_app=False)
        self.push.side_effect = OSError('coupé')
        self.assertIsNone(self.prevenir(EventType.DEVIS_OPENED))
        self.assertEqual(Notification.objects.count(), 1)
        self.assertEqual(self._compter_a_la_cloche(), 0)
        self.push.side_effect = None
        envois = [self.passer(m, livrer_notifications_differees)
                  for m in (30, 61, 62)]
        self.assertEqual(envois, [0, 1, 0])
        self.assertEqual(self.push.call_count, 2)
        self.assertFalse(Notification.objects.exists())

    def test_cloche_coupee_la_reprise_s_arrete(self):
        self.regler(EventType.DEVIS_OPENED, in_app=False)
        self.push.side_effect = OSError('coupé')
        self.prevenir(EventType.DEVIS_OPENED)
        for minutes in (61, 120, 302, 900):
            self.passer(minutes, livrer_notifications_differees)
        self.assertEqual(self.push.call_count, 3)
        self.assertEqual(self.echecs_au_journal('push'), 3)
        self.assertFalse(Notification.objects.exists())

    def test_un_compte_du_portail_est_repris_par_le_canal_rate(self):
        User.objects.filter(pk=self.user.pk).update(
            portee=User.PORTEE_PORTAIL_CLIENT)
        self.user.refresh_from_db()
        self.regler(EventType.PORTAIL_TICKET_MAJ)
        self.push.side_effect = OSError('coupé')
        self.assertIsNotNone(self.prevenir(EventType.PORTAIL_TICKET_MAJ))
        self.push.side_effect = None
        self.assertEqual([self.passer(m) for m in (16, 17)], [1, 0])
        self.assertEqual((self.push.call_count, mail.outbox), (2, []))

    def test_un_appareil_desinscrit_est_retire_et_ne_se_reprend_pas(self):
        from pywebpush import WebPushException
        self.regler(EventType.DEVIS_OPENED)
        self.push.side_effect = WebPushException(
            'parti', response=mock.Mock(status_code=410, text=''))
        ligne = self.prevenir(EventType.DEVIS_OPENED)
        self.assertFalse(PushSubscription.objects.exists())
        ligne.refresh_from_db()
        self.assertEqual(
            (ligne.envois['push']['etat'], ligne.envois['push']['motif']),
            ('non_envoye', 'aucun appareil activé'))
        self.assertEqual(self.passer(16), 0)

    def test_un_service_muet_est_abandonne_apres_dix_secondes(self):
        connexion = self._remplacer('django.core.mail.get_connection')
        self.regler(EventType.DEVIS_OPENED, email=True)
        self.prevenir(EventType.DEVIS_OPENED)
        self.assertEqual(
            (self.push.call_args.kwargs['timeout'],
             connexion.call_args.kwargs['timeout']), (10, 10))


@override_settings(VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv',
                   PUBLIC_BASE_URL='https://erp.example')
class SuiviDesEnvoisTests(TestCase):
    """Le suivi de l'administration : un test par état."""

    def setUp(self):
        self.company = Company.objects.create(nom='Suivi')
        self.user = User.objects.create_user(
            username='suivie', password='pw', company=self.company,
            role_legacy='responsable', email='suivie@example.ma')
        self.chef = User.objects.create_user(
            username='chef', password='pw', company=self.company,
            role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(self.chef)
        courrier = mock.patch(
            'apps.notifications.services._is_email_configured',
            return_value=True)
        envoi = mock.patch('pywebpush.webpush')
        self.addCleanup(courrier.stop)
        self.addCleanup(envoi.stop)
        courrier.start()
        self.push = envoi.start()
        NotificationPreference.objects.create(
            user=self.user, company=self.company, push=True, email=True,
            event_type=EventType.CHAT_MENTION)
        PushSubscription.objects.create(
            company=self.company, user=self.user, p256dh='p', auth='a',
            endpoint='https://push.example/suivie')

    def prevenir(self, a=_MERCREDI_14H):
        with frozen(a), self.captureOnCommitCallbacks(execute=True), \
                override_settings(NOTIFICATIONS_QUIET_HOURS_ENABLED=True):
            return notify(self.user, EventType.CHAT_MENTION, 'Citation',
                          body='Texte privé', link='/annonces',
                          company=self.company)

    def suivi(self, **params):
        rep = self.api.get('/api/django/notifications/suivi/', params)
        self.assertEqual(rep.status_code, 200, rep.data)
        return rep.data['lignes']

    def etats(self, **params):
        ligne = self.suivi(**params)[0]
        return tuple(ligne[c]['etat'] for c in ('cloche', 'push', 'email'))

    def lire(self, ligne, **corps):
        api = APIClient()
        api.force_authenticate(self.user)
        return api.post(
            f'/api/django/notifications/notifications/{ligne.pk}/read/',
            corps, format='json')

    def test_partie_puis_vue_puis_ouverte_dans_la_cloche(self):
        ligne = self.prevenir()
        self.assertEqual(self.etats(), ('recue', 'parti', 'parti'))
        Notification.objects.update(vue_le=_MERCREDI_14H)
        self.assertEqual(self.etats()[0], 'vue')
        self.lire(ligne)
        self.assertEqual(self.etats(), ('ouverte', 'parti', 'parti'))
        Notification.objects.update(terminee_le=_MERCREDI_14H)
        self.assertEqual(self.etats()[0], 'terminee')

    def test_ouverte_depuis_le_telephone_ou_l_e_mail(self):
        ligne = self.prevenir()
        self.assertEqual(self.lire(ligne, par='push').status_code, 200)
        self.assertEqual(self.etats(), ('ouverte', 'ouvert', 'parti'))
        premiere = self.suivi()[0]['push']['le']
        self.lire(ligne, par='push')
        self.assertEqual(self.suivi()[0]['push']['le'], premiere)
        self.lire(ligne, par='email')
        self.assertEqual(self.etats(), ('ouverte', 'ouvert', 'ouvert'))
        self.assertEqual(self.lire(ligne, par='pigeon').status_code, 400)

    def test_l_e_mail_porte_la_marque_de_sa_notification(self):
        ligne = self.prevenir()
        self.assertIn(
            f'https://erp.example/annonces?notif={ligne.pk}.email',
            mail.outbox[0].body)
        self.assertEqual(
            lien_suivi('/crm/leads?lead=4#notes', ligne, 'email'),
            f'/crm/leads?lead=4&notif={ligne.pk}.email#notes')

    def test_ratee_dit_sa_reprise_puis_son_abandon(self):
        self.push.side_effect = OSError('coupé')
        with self.settings(EMAIL_BACKEND=f'{__name__}.BackendQuiEchoue'):
            self.prevenir()
            ligne = self.suivi(filtre='echecs')[0]
            self.assertEqual(ligne['push']['etat'], 'echec')
            self.assertIn('refusé', ligne['push']['motif'])
            self.assertEqual(ligne['reprise'], {
                'le': _MERCREDI_14H + timedelta(minutes=15),
                'canaux': ['push', 'email'], 'essai': 1, 'sur': 3})
            relayer(_MERCREDI_14H + timedelta(minutes=16))
            reprise = self.suivi()[0]['reprise']
            self.assertEqual((reprise['essai'], reprise['le']), (
                2, _MERCREDI_14H + timedelta(minutes=76)))
            Notification.objects.update(vue_le=_MERCREDI_14H)
            self.assertIsNone(self.suivi()[0]['reprise'])
            Notification.objects.update(vue_le=None)
            relayer(_MERCREDI_14H + timedelta(minutes=77))
            relayer(_MERCREDI_14H + timedelta(hours=19))  # jeudi, 9 h
            self.assertIsNone(self.suivi()[0]['reprise'])

    def test_non_envoyee_dit_pourquoi(self):
        PushSubscription.objects.all().delete()
        self.prevenir()
        self.assertEqual(self.suivi()[0]['push']['motif'],
                         'aucun appareil activé')
        self.assertEqual(self.etats(), ('recue', 'non_envoye', 'parti'))
        self.assertEqual(self.suivi(filtre='echecs'), [])

    def test_un_email_de_secours_ne_se_dit_pas_coupe(self):
        """Éteint au départ, jamais coupé par la personne : il part si rien
        d'autre n'a porté la notification, et le suivi ne se contredit pas."""
        PushSubscription.objects.all().delete()
        NotificationPreference.objects.all().delete()
        self.prevenir()
        ligne = self.suivi()[0]
        self.assertEqual(ligne['reprise']['canaux'], ['email'])
        self.assertEqual(ligne['email']['motif'], 'gardé en secours')
        Notification.objects.update(vue_le=timezone.now())
        self.assertEqual(
            self.suivi()[0]['email']['motif'], 'pas prévu pour ce type')
        NotificationPreference.objects.create(
            user=self.user, company=self.company, push=True, email=False,
            event_type=EventType.CHAT_MENTION)
        ligne = self.suivi()[0]
        self.assertIsNone(ligne['reprise'])
        self.assertEqual(ligne['email']['motif'], 'coupé dans les réglages')

    def test_en_attente_la_nuit(self):
        self.prevenir(_MERCREDI_14H + timedelta(hours=9))
        self.assertEqual(
            self.etats(filtre='attente'), ('attente', 'attente', 'attente'))
        self.assertIsNotNone(self.suivi()[0]['cloche']['le'])

    def test_comptee_dans_le_resume_du_directeur(self):
        ligne = Notification.objects.create(
            company=self.company, recipient=self.chef, title='x', envois={},
            event_type=EventType.LEAD_NEW, au_resume=True,
            programmee_pour=_MERCREDI_14H)
        self.assertEqual(self.etats(filtre='attente'),
                         ('resume', 'non_envoye', 'non_envoye'))
        self.assertIn('résumé', self.suivi()[0]['push']['motif'])
        ranger(self.company, [ligne.pk])
        self.assertEqual(self.etats()[0], 'resumee')
        self.assertEqual(self.suivi(filtre='attente'), [])

    def test_d_avant_le_suivi(self):
        self.prevenir()
        Notification.objects.update(envois=None)
        self.assertEqual(self.etats(), ('recue', 'inconnu', 'inconnu'))

    def test_reserve_a_la_direction_et_a_sa_societe_sans_le_texte(self):
        self.prevenir()
        ligne = self.suivi()[0]
        self.assertNotIn('Texte privé', str(ligne))
        self.assertNotIn('title', ligne)
        self.api.force_authenticate(self.user)
        url = '/api/django/notifications/suivi/'
        self.assertEqual(self.api.get(url).status_code, 403)
        self.api.force_authenticate(User.objects.create_user(
            username='ailleurs', password='pw', role_legacy='admin',
            company=Company.objects.create(nom='Ailleurs')))
        self.assertEqual(self.suivi(), [])

    def test_par_pages(self):
        Notification.objects.bulk_create([Notification(
            company=self.company, recipient=self.user, title='x',
            event_type=EventType.DIGEST) for _ in range(31)])
        page = self.api.get('/api/django/notifications/suivi/').data
        self.assertEqual((len(page['lignes']), page['suite']), (30, True))
        self.assertEqual(len(self.suivi(avant=page['lignes'][-1]['id'])), 1)

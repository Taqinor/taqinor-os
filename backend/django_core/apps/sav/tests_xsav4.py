"""XSAV4 — Notifications client aux transitions du ticket SAV.

Couvre :
  * OFF par défaut (notifications_client_sav=False) → aucune notification à
    la transition de statut (comportement actuel inchangé) ;
  * ON → message généré (wa_draft_url et/ou email) avec le contenu du
    template effectif (défaut ou personnalisé société) ;
  * jamais de prix interne (cout) dans le corps du message ;
  * migration additive (le champ existe avec le défaut correct).

Run :
    docker compose exec django_core python manage.py test apps.sav.tests_xsav4 -v 2
"""
from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.notifications.selectors import FenetreNotifications
from apps.sav.messages_client import TEXTES_PAR_DEFAUT
from apps.sav.models import SavSlaSettings, Ticket
from apps.sav.notifications_client import notify_ticket_transition

User = get_user_model()


def make_company(slug='sav-xsav4', nom='Sav Co XSAV4'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


class XSAV4NotificationsClientTest(TestCase):
    def setUp(self):
        self.company = make_company()
        self.user = User.objects.create_user(
            username='xsav4_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Test',
            email='xsav4-client@example.invalid',
            telephone='0612345678')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-XSAV4', client=self.client_obj)
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV4-1',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
            created_by=self.user)
        # Ancien mécanisme seul : D18 cède quand ses textes sont vidés.
        sla = SavSlaSettings.get(self.company)
        sla.textes_client = {'rouverte': '', 'rdv_pose': ''}
        sla.save(update_fields=['textes_client'])

    def test_off_par_defaut_aucune_notification(self):
        sla = SavSlaSettings.get(self.company)
        self.assertFalse(sla.notifications_client_sav)
        result = notify_ticket_transition(self.ticket, 'resolu')
        self.assertFalse(result['sent'])
        self.assertIsNone(result['wa_draft_url'])
        self.assertFalse(result['email_sent'])

    def test_on_genere_message_avec_lien_client(self):
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])

        result = notify_ticket_transition(self.ticket, 'resolu')
        self.assertTrue(result['sent'])
        self.assertIsNotNone(result['wa_draft_url'])
        self.assertIn('wa.me', result['wa_draft_url'])
        self.ticket.refresh_from_db()
        self.assertTrue(self.ticket.share_token)

    def test_statut_sans_cle_associee_no_op(self):
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        result = notify_ticket_transition(self.ticket, 'en_cours')
        self.assertFalse(result['sent'])

    def test_jamais_de_prix_interne_dans_le_message(self):
        self.ticket.cout = Decimal('1234.56')
        self.ticket.save(update_fields=['cout'])
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        from apps.sav.notifications_client import build_ticket_transition_message
        wa_corps, email = build_ticket_transition_message(
            self.ticket, 'ticket_resolu')
        self.assertNotIn('1234.56', wa_corps)
        self.assertNotIn('1234.56', email['corps'])
        self.assertNotIn('1234.56', email['sujet'])

    @override_settings(PUBLIC_BASE_URL='https://api.taqinor.ma')
    def test_lien_suivi_absolu_hors_requete(self):
        # ASOC26 — hors requête (maintenance, intervention terminée), le lien
        # /suivi/<jeton> du message client commence par la base publique.
        from apps.sav.notifications_client import build_ticket_transition_message
        wa_corps, email = build_ticket_transition_message(
            self.ticket, 'ticket_planifie')
        attendu = f'https://api.taqinor.ma/suivi/{self.ticket.share_token}'
        self.assertIn(attendu, wa_corps)
        self.assertIn(attendu, email['corps'])

    def test_client_arabe_recoit_le_message_arabe(self):
        # ASOC83 — client `langue_document='ar'` : sujet/corps e-mail et
        # WhatsApp du ticket dans l'arabe de la société ; client FR inchangé.
        from apps.parametres.models import MessageTemplate
        from apps.parametres.models_email import EmailTemplate
        from apps.sav.notifications_client import build_ticket_transition_message
        EmailTemplate.objects.create(
            company=self.company, cle='ticket_planifie',
            sujet='FR {reference}', corps='Corps FR {reference}',
            sujet_ar='تدخل {reference}', corps_ar='مبرمج {reference}')
        MessageTemplate.objects.create(
            company=self.company, cle='ticket_planifie',
            corps_fr='WA FR {reference}', corps_ar='واتساب {reference}')
        wa_fr, email_fr = build_ticket_transition_message(
            self.ticket, 'ticket_planifie')
        self.assertEqual(email_fr['sujet'], 'FR SAV-XSAV4-1')
        self.client_obj.langue_document = 'ar'
        self.client_obj.save(update_fields=['langue_document'])
        self.ticket.refresh_from_db()
        wa_corps, email = build_ticket_transition_message(
            self.ticket, 'ticket_planifie')
        self.assertEqual(email['sujet'], 'تدخل SAV-XSAV4-1')
        self.assertEqual(email['corps'], 'مبرمج SAV-XSAV4-1')
        self.assertEqual(wa_corps, 'واتساب SAV-XSAV4-1')
        self.assertEqual(wa_fr, 'WA FR SAV-XSAV4-1')

    @override_settings(ANYMAIL={}, EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_sans_email_configure_brouillon_remis(self):
        """AMSG57 — sans clé d'envoi : ``email_sent`` faux, aucun e-mail, et la
        transition remet le brouillon WhatsApp en tâche « Envoyer ce WhatsApp »."""
        from django.core import mail
        from apps.records.models import Activity
        from apps.sav.services import appliquer_transition_ticket
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        mail.outbox = []
        self.assertFalse(notify_ticket_transition(self.ticket, 'planifie')['email_sent'])
        appliquer_transition_ticket(self.ticket, Ticket.Statut.PLANIFIE, self.user)
        self.assertEqual(mail.outbox, [])
        taches = Activity.objects.filter(object_id=self.ticket.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual(taches.count(), 1)
        self.assertIn('wa.me', taches.get().note)
        self.assertIn('/suivi/', taches.get().note)

    def test_brouillon_remis_assigne_au_technicien_du_ticket(self):
        """AMSG99 — la tâche « Envoyer ce WhatsApp » va au technicien
        responsable actif, à défaut au créateur actif, sinon non assignée."""
        from apps.records.models import Activity
        from apps.sav.services import appliquer_transition_ticket
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        tech = User.objects.create_user(
            username='xsav4_tech', password='x', company=self.company)
        self.ticket.technicien_responsable = tech
        self.ticket.save(update_fields=['technicien_responsable'])
        appliquer_transition_ticket(self.ticket, Ticket.Statut.PLANIFIE, self.user)
        t1 = Activity.objects.get(object_id=self.ticket.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual((t1.assigned_to_id, t1.created_by_id), (tech.pk, self.user.pk))

        ticket2 = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV4-2',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
            created_by=self.user)
        appliquer_transition_ticket(ticket2, Ticket.Statut.PLANIFIE, None)
        t2 = Activity.objects.get(object_id=ticket2.pk, summary='Envoyer ce WhatsApp')
        self.assertEqual((t2.assigned_to_id, t2.created_by_id), (self.user.pk, None))

        tech.is_active = False
        tech.save(update_fields=['is_active'])
        self.user.is_active = False
        self.user.save(update_fields=['is_active'])
        ticket3 = Ticket.objects.create(
            company=self.company, reference='SAV-XSAV4-3',
            client=self.client_obj, installation=self.inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.NOUVEAU,
            created_by=self.user, technicien_responsable=tech)
        appliquer_transition_ticket(ticket3, Ticket.Statut.PLANIFIE, None)
        t3 = Activity.objects.get(object_id=ticket3.pk, summary='Envoyer ce WhatsApp')
        self.assertIsNone(t3.assigned_to_id)

    @override_settings(ANYMAIL={'SENDGRID_API_KEY': 'sg-test-key'},
                       EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend')
    def test_transition_notifie_le_compte_portail(self):
        """ASOC27 (C-ASOC-136) — la transition « planifié » notifie le compte
        portail ACTIF du client (1 ``portail_ticket_maj``, sans e-mail : celui
        du SAV reste le seul) ; compte désactivé : 0."""
        from django.core import mail
        from apps.notifications.models import Notification
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        compte = User.objects.create_user(
            username='xsav4_portail', password='x', company=self.company,
            email='xsav4-portail@example.invalid', portee='portail_client',
            portail_client_id=self.client_obj.id)
        User.objects.create_user(
            username='xsav4_portail_inactif', password='x', is_active=False,
            company=self.company, portee='portail_client',
            portail_client_id=self.client_obj.id)
        mail.outbox = []
        with self.captureOnCommitCallbacks(execute=True):
            result = notify_ticket_transition(self.ticket, 'planifie')
        self.assertTrue(result['email_sent'])
        lignes = Notification.objects.filter(event_type='portail_ticket_maj')
        self.assertEqual([n.recipient_id for n in lignes], [compte.id])
        self.assertEqual([m.to for m in mail.outbox],
                         [['xsav4-client@example.invalid']])

    def test_migration_defaut_off(self):
        """Migration additive : le champ existe, défaut False (comportement
        actuel inchangé pour toute société déjà en base)."""
        other = make_company(slug='sav-xsav4-other', nom='Sav Co XSAV4 Other')
        sla = SavSlaSettings.get(other)
        self.assertFalse(sla.notifications_client_sav)


class MessagesClientD1D18Test(TestCase):
    """D1 + D18 — brouillons WhatsApp écrits par le fondateur, jamais envoyés
    tout seuls."""

    URL = '/api/django/sav/tickets/{}/message-client/'

    def setUp(self):
        self.company = make_company('sav-d1', 'Soleil du Sud')
        self.autre = make_company('sav-d1-b', 'Autre Co')
        self.user = self._user('d1_admin', self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='D1',
            telephone='0612345678')
        self.ticket = Ticket.objects.create(
            company=self.company, reference='SAV-D1-1', client=self.client_obj,
            type=Ticket.Type.CORRECTIF, created_by=self.user,
            date_tournee=date(2099, 1, 5))
        self.api = self._api(self.user)
        self.fenetre = patch(
            'apps.notifications.selectors.fenetre_notifications',
            return_value=FenetreNotifications(True, None))
        self.fenetre.start()
        self.addCleanup(self.fenetre.stop)

    def _user(self, nom, company, role='admin'):
        return User.objects.create_user(
            username=nom, password='x', role_legacy=role, company=company)

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _textes(self, **textes):
        sla = SavSlaSettings.get(self.company)
        sla.textes_client = textes
        sla.save(update_fields=['textes_client'])

    def _lire(self, cas, **params):
        r = self.api.get(self.URL.format(self.ticket.pk), {'cas': cas, **params})
        self.assertEqual(r.status_code, 200, r.content)
        return r.data

    def _envoye(self, cas, api=None, ticket=None, **corps):
        url = self.URL.format((ticket or self.ticket).pk) + 'envoye/'
        return (api or self.api).post(
            url, {'cas': cas, 'texte': 'Bonjour', **corps}, format='json')

    def test_quatre_textes_approuves_mot_pour_mot(self):
        """D18 — approuvés par Reda le 02/01/2027."""
        fin = ' Votre numéro de suivi : SAV-D1-1. '
        rep = ('Si cette date ne vous convient pas, répondez à ce message. '
               'Soleil du Sud')
        lundi, dimanche = 'lundi 5 janvier 2099', 'dimanche 4 janvier 2099'
        Ticket.objects.filter(pk=self.ticket.pk).update(reopen_count=1)
        self.assertEqual(
            self._lire('rdv_pose')['texte'],
            f'Bonjour, notre visite est prévue le {lundi}.{fin}{rep}')
        self.assertEqual(
            self._lire('rdv_deplace', ancienne_date='2099-01-04')['texte'],
            f'Bonjour, notre visite prévue le {dimanche} est déplacée au '
            f'{lundi}.{fin}{rep}')
        texte = self._lire('rouverte')['texte']
        self.ticket.refresh_from_db()
        self.assertTrue(texte.startswith(
            f'Bonjour, nous avons rouvert votre demande.{fin}'
            'Vous pouvez suivre son avancement ici : http'), texte)
        self.assertTrue(texte.endswith(
            f'/suivi/{self.ticket.share_token}. Soleil du Sud'), texte)
        self._jour(None)
        self.assertEqual(
            self._lire('rdv_annule', ancienne_date='2099-01-05')['texte'],
            f'Bonjour, notre visite prévue le {lundi} est annulée.{fin}'
            'Pour toute question, répondez à ce message. Soleil du Sud')

    def test_quatre_textes_jamais_la_nuit_ni_a_un_oppose_ni_vides(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(reopen_count=1)
        nuit = patch('apps.notifications.selectors.fenetre_notifications',
                     return_value=FenetreNotifications(False, None))
        oppose = patch('apps.sav.messages_client.client_oppose',
                       return_value=True)

        def verifier():
            for cas, avant in (('rouverte', None), ('rdv_pose', None),
                               ('rdv_deplace', '2099-01-04'),
                               ('rdv_annule', '2099-01-05')):
                self._jour(None if cas == 'rdv_annule' else date(2099, 1, 5))
                params = {'ancienne_date': avant} if avant else {}
                yield cas, self._lire(cas, **params)
        for cas, data in verifier():
            self.assertIn('wa.me/212612345678', data['lien_wa'], cas)
            self.assertNotRegex(data['texte'], r'[{}]', cas)
        for code, contexte in (('nuit', nuit), ('client_oppose', oppose)):
            with contexte:
                for cas, data in verifier():
                    self.assertEqual(data.get('code'), code, cas)
                    self.assertNotIn('lien_wa', data)
        # Ancienne date inconnue : rien, plutôt qu'un message à trou.
        self._jour(date(2099, 1, 5))
        self.assertEqual(
            self._lire('rdv_deplace')['code'], 'variable_sans_valeur')
        self._textes(rouverte='', rdv_pose='', rdv_deplace='', rdv_annule='')
        for cas, data in verifier():  # vidé à la main : éteint
            self.assertEqual(data['code'], 'texte_vide', cas)

    def test_demande_recue_texte_choisi_par_le_fondateur(self):
        data = self._lire('recue')
        self.ticket.refresh_from_db()
        self.assertTrue(data['texte'].startswith(
            'Bonjour, nous avons bien reçu votre demande. Votre numéro de '
            'suivi : SAV-D1-1. Vous pouvez suivre son avancement ici : http'))
        self.assertTrue(data['texte'].endswith(
            f'/suivi/{self.ticket.share_token}. Soleil du Sud'))
        Ticket.objects.filter(pk=self.ticket.pk).update(type='preventif')
        self.assertEqual(self._lire('recue')['code'], 'sans_objet')
        Ticket.objects.filter(pk=self.ticket.pk).update(type='correctif')
        self._textes(recue='')  # vidé à la main : plus rien n'est proposé
        self.assertEqual(self._lire('recue')['code'], 'texte_vide')

    def test_brouillon_variables_remplies(self):
        self._textes(recue='{societe} : {reference} le {date}. {lien}')
        data = self._lire('recue')
        self.ticket.refresh_from_db()
        self.assertIn('Soleil du Sud : SAV-D1-1 le lundi 5 janvier 2099.',
                      data['texte'])
        self.assertIn(f'/suivi/{self.ticket.share_token}', data['texte'])
        self.assertTrue(data['lien_wa'].startswith('https://wa.me/212612345678'))

    def test_variable_sans_valeur_pas_de_brouillon(self):
        self._textes(recue='Le {date}', rdv_deplace='Du {ancienne_date}')
        self.ticket.date_tournee = None
        self.ticket.save(update_fields=['date_tournee'])
        self.assertEqual(self._lire('recue')['code'], 'variable_sans_valeur')

    def test_rendez_vous_deplace_avant_apres_et_annule(self):
        self._textes(rdv_deplace='Avant {ancienne_date}, après {date}',
                     rdv_annule='Annulé : {date}')
        data = self._lire('rdv_deplace', ancienne_date='2099-01-04')
        self.assertEqual(
            data['texte'],
            'Avant dimanche 4 janvier 2099, après lundi 5 janvier 2099')
        self.assertEqual(self._lire('rdv_annule')['code'], 'sans_objet')
        self.ticket.date_tournee = None
        self.ticket.save(update_fields=['date_tournee'])
        data = self._lire('rdv_annule', ancienne_date='2099-01-05')
        self.assertEqual(data['texte'], 'Annulé : lundi 5 janvier 2099')

    def test_oppose_sans_telephone_et_nuit(self):
        self._textes(recue='Bonjour')
        with patch('apps.sav.messages_client.client_oppose', return_value=True):
            self.assertEqual(self._lire('recue')['code'], 'client_oppose')
        with patch('apps.notifications.selectors.fenetre_notifications',
                   return_value=FenetreNotifications(False, None)):
            self.assertEqual(self._lire('recue')['code'], 'nuit')
        Client.objects.filter(pk=self.client_obj.pk).update(telephone='')
        self.assertEqual(self._lire('recue')['code'], 'sans_telephone')

    def test_trace_ouverte_par_et_anti_doublon_par_cas(self):
        self._textes(recue='Bonjour', rdv_pose='Le {date}',
                     rouverte='Rouvert')
        self.assertEqual(self._envoye('recue').status_code, 201)
        self.assertEqual(self._envoye('recue').status_code, 200)
        trace = self.ticket.activites.get(kind='whatsapp')
        self.assertIn('ouvert dans WhatsApp par d1_admin', trace.body)
        self.assertTrue(trace.body.endswith('Bonjour'))
        self.assertNotIn('envoyé', trace.body)
        self.assertFalse(trace.visible_client)
        self.assertEqual(self._lire('recue')['code'], 'deja_envoye')
        # Rendez-vous : une fois par date.
        self._envoye('rdv_pose')
        self.assertEqual(self._lire('rdv_pose')['code'], 'deja_envoye')
        self.ticket.date_tournee = date(2099, 1, 6)
        self.ticket.save(update_fields=['date_tournee'])
        self.assertIn('lien_wa', self._lire('rdv_pose'))
        # Réouverture : une fois par réouverture.
        self.assertEqual(self._lire('rouverte')['code'], 'sans_objet')
        Ticket.objects.filter(pk=self.ticket.pk).update(reopen_count=1)
        self._envoye('rouverte')
        self.assertEqual(self._lire('rouverte')['code'], 'deja_envoye')
        Ticket.objects.filter(pk=self.ticket.pk).update(reopen_count=2)
        self.assertIn('lien_wa', self._lire('rouverte'))

    def test_droits_et_autre_societe(self):
        lecteur = self._api(self._user('d1_lecteur', self.company, 'normal'))
        etranger = self._api(self._user('d1_autre', self.autre))
        url = self.URL.format(self.ticket.pk)
        self.assertEqual(
            etranger.get(url, {'cas': 'recue'}).status_code, 404)
        self.assertEqual(
            self._envoye('recue', api=etranger).status_code, 404)
        self.assertEqual(self._envoye('recue', api=lecteur).status_code, 403)
        self.assertEqual(self.api.get(url, {'cas': 'zzz'}).status_code, 400)
        self.assertEqual(
            self.api.get(url, {'cas': 'recue', 'ancienne_date': 'x'})
            .status_code, 400)
        self.assertFalse(self.ticket.activites.filter(kind='whatsapp').exists())

    def test_reglage_variable_inconnue_refusee_et_nommee(self):
        url = '/api/django/sav/sla-settings/'
        self.assertEqual(
            self.api.get(url).data['textes_client'], TEXTES_PAR_DEFAUT)
        r = self.api.post(url, {'textes_client': {'recue': 'Salut {prenom}'}},
                          format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn('{prenom}', str(r.data['textes_client']))
        for mauvais in ({'autre': 'x'}, {'recue': 5}, {'recue': '{date'}):
            r = self.api.post(url, {'textes_client': mauvais}, format='json')
            self.assertEqual(r.status_code, 400, mauvais)
        r = self.api.post(url, {'textes_client': {'recue': 'Réf {reference}'}},
                          format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['textes_client'],
                         {**TEXTES_PAR_DEFAUT, 'recue': 'Réf {reference}'})

    def test_ancien_mecanisme_cede_quand_un_texte_est_ecrit(self):
        self._textes(rdv_pose='')  # vidé : l'ancien brouillon revient
        sla = SavSlaSettings.get(self.company)
        sla.notifications_client_sav = True
        sla.save(update_fields=['notifications_client_sav'])
        self.assertTrue(notify_ticket_transition(
            self.ticket, 'planifie')['wa_draft_url'])
        self._textes(rdv_pose='Le {date}')
        self.assertIsNone(notify_ticket_transition(
            self.ticket, 'planifie')['wa_draft_url'])

    def _jour(self, jour):
        Ticket.objects.filter(pk=self.ticket.pk).update(date_tournee=jour)

    def test_rendez_vous_doublon_seulement_contre_la_derniere_trace(self):
        self._textes(rdv_pose='Le {date}', rdv_deplace='Au {date}',
                     rdv_annule='Annulé {date}')
        a, b = date(2099, 1, 5), date(2099, 1, 6)
        self.assertEqual(self._envoye('rdv_pose').status_code, 201)
        # Même jour, autre tournure : le client le sait déjà.
        self.assertEqual(self._envoye('rdv_pose').status_code, 200)
        for nouveau, ancien in ((b, a), (a, b), (b, a)):
            self._jour(nouveau)
            self.assertIn('lien_wa', self._lire('rdv_deplace', ancienne_date=ancien))
            self.assertEqual(self._envoye(
                'rdv_deplace', ancienne_date=ancien).status_code, 201)
            self.assertEqual(self._lire('rdv_pose')['code'], 'deja_envoye')
        # Posé, annulé, reposé au même jour.
        self._jour(None)
        self.assertEqual(self._envoye(
            'rdv_annule', ancienne_date=b).status_code, 201)
        self._jour(b)
        self.assertIn('lien_wa', self._lire('rdv_pose'))
        self.assertEqual(self._envoye('rdv_pose').status_code, 201)

    def test_brouillon_exige_sav_gerer_et_le_droit_au_numero(self):
        from apps.roles.models import Role
        self._textes(recue='{lien}')
        url = self.URL.format(self.ticket.pk)
        apis = {}
        for nom, perms in (('lecteur', ['sav_voir', 'client_pii_voir']),
                           ('masque', ['sav_voir', 'sav_gerer'])):
            role = Role.objects.create(
                company=self.company, nom=nom, permissions=perms)
            user = self._user(f'd1_{nom}', self.company, 'normal')
            user.role = role
            user.save(update_fields=['role'])
            apis[nom] = self._api(user)
        self.assertEqual(
            apis['lecteur'].get(url, {'cas': 'recue'}).status_code, 403)
        data = apis['masque'].get(url, {'cas': 'recue'}).data
        self.assertEqual(data['code'], 'coordonnees_masquees')
        self.assertNotIn('lien_wa', data)
        self.ticket.refresh_from_db()
        self.assertFalse(self.ticket.share_token)

    def test_sans_objet_ticket_fini_ou_rendez_vous_passe(self):
        self._textes(recue='A', rdv_pose='B', rdv_deplace='C')
        for statut in (Ticket.Statut.RESOLU, Ticket.Statut.CLOTURE):
            Ticket.objects.filter(pk=self.ticket.pk).update(statut=statut)
            for cas in ('recue', 'rdv_pose', 'rdv_deplace'):
                self.assertEqual(self._lire(cas)['code'], 'sans_objet', cas)
        Ticket.objects.filter(pk=self.ticket.pk).update(statut=Ticket.Statut.PLANIFIE)
        self._jour(timezone.localdate() - timedelta(days=1))
        for cas in ('rdv_pose', 'rdv_deplace'):
            self.assertEqual(self._lire(cas)['code'], 'sans_objet', cas)
        self._jour(timezone.localdate())
        self.assertIn('lien_wa', self._lire('rdv_pose'))

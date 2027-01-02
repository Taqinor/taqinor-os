"""Tests du moteur de notifications (N75)."""
import datetime
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.db import connection
from django.test import TestCase, override_settings, SimpleTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from psycopg2 import sql
from rest_framework.test import APIClient
from rest_framework.parsers import JSONParser
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from testkit.time import frozen

from .models import (
    Annonce,
    Notification,
    NotificationPreference,
    NotificationRoutingRule,
    PushSubscription,
)
from .serializers import NotificationRoutingRuleSerializer
from .types_evenements import EventType
from .services import merged_preferences, notify, notify_many, resolve_recipients
from apps.notifications.serializers import AnnonceSerializer, NotificationSerializer
from apps.notifications import views

User = get_user_model()


def _make_company(name='Acme'):
    return Company.objects.create(nom=name)


def _make_user(company, username='alice', email='', phone=''):
    return User.objects.create_user(
        username=username, password='pw', email=email,
        company=company, phone_number=phone or None)


class NotifyServiceTests(TestCase):
    def setUp(self):
        self.company = _make_company()
        self.user = _make_user(self.company, email='alice@example.com')

    def test_in_app_created_by_default(self):
        n = notify(self.user, EventType.LEAD_ASSIGNED, 'Nouveau lead',
                   'Lead #4 vous est assigné', link='/crm/leads?lead=4')
        self.assertIsNotNone(n)
        self.assertEqual(n.recipient, self.user)
        self.assertEqual(n.company, self.company)
        self.assertEqual(n.event_type, EventType.LEAD_ASSIGNED)
        self.assertFalse(n.read)
        self.assertEqual(n.link, '/crm/leads?lead=4')
        self.assertEqual(Notification.objects.count(), 1)

    def test_in_app_disabled_creates_no_row(self):
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.LEAD_ASSIGNED, in_app=False)
        n = notify(self.user, EventType.LEAD_ASSIGNED, 'Titre')
        self.assertIsNone(n)
        self.assertEqual(Notification.objects.count(), 0)

    def test_unknown_event_type_is_ignored(self):
        n = notify(self.user, 'not_a_real_event', 'Titre')
        self.assertIsNone(n)
        self.assertEqual(Notification.objects.count(), 0)

    def test_sla_credit_recalcule_catalogue(self):
        """AMON85 — le littéral émis par ``core.sla`` est catalogué."""
        n = notify(self.user, 'sla_credit_recalcule',
                   'Crédit SLA recalculé — septembre 2026',
                   company=self.company)
        self.assertIsNotNone(n)
        self.assertEqual(n.event_type, EventType.SLA_CREDIT_RECALCULE)
        self.assertEqual(Notification.objects.count(), 1)

    def test_monitoring_sous_performance_catalogue_et_masquable(self):
        """AMON86 — catalogué et masqué quand le module monitoring est éteint."""
        from core.models import ModuleToggle

        titre = 'Sous-performance — CHT-1'
        n = notify(self.user, 'monitoring_sous_performance', titre,
                   company=self.company)
        self.assertIsNotNone(n)
        self.assertEqual(n.event_type, EventType.MONITORING_SOUS_PERFORMANCE)
        ModuleToggle.objects.create(
            company=self.company, module='monitoring', actif=False)
        self.assertIsNone(notify(self.user, 'monitoring_sous_performance',
                                 titre, company=self.company))
        self.assertEqual(Notification.objects.count(), 1)

    def test_none_user_is_safe(self):
        self.assertIsNone(notify(None, EventType.LEAD_ASSIGNED, 'Titre'))

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.console.EmailBackend')
    def test_email_channel_noop_when_unconfigured(self):
        # Canal email activé mais aucune configuration réelle → aucun envoi
        # réseau ; l'in-app est tout de même créée. Aucun crash.
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.DEVIS_ACCEPTED, in_app=True, email=True)
        with mock.patch(
                'apps.notifications.services._dispatch_email') as disp:
            # is_email_configured() renvoie False pour le backend console, donc
            # _dispatch_email part en no-op interne ; on vérifie surtout qu'aucune
            # exception ne remonte et que l'in-app existe.
            disp.return_value = False
            n = notify(self.user, EventType.DEVIS_ACCEPTED, 'Devis accepté')
        self.assertIsNotNone(n)
        self.assertEqual(Notification.objects.count(), 1)

    def test_dispatch_email_noop_without_address(self):
        from .services import _dispatch_email
        user = _make_user(self.company, username='noemail', email='')
        self.assertFalse(_dispatch_email(user, 'Titre', 'Corps'))

    def test_whatsapp_noop_without_phone(self):
        from .services import _dispatch_whatsapp
        user = _make_user(self.company, username='nophone', phone='')
        self.assertFalse(_dispatch_whatsapp(user, 'Titre', 'Corps'))

    def test_dispatch_best_effort_never_raises(self):
        # Même si une diffusion lève, notify ne propage jamais.
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.STOCK_LOW, in_app=True, email=True)
        with mock.patch(
                'apps.notifications.services._dispatch_email',
                side_effect=RuntimeError('boom')):
            n = notify(self.user, EventType.STOCK_LOW, 'Stock bas')
        self.assertIsNotNone(n)

    def test_in_app_body_is_bounded(self):
        # ERR91 — le corps in-app est borné comme le titre/lien, pas illimité.
        from .services import MAX_BODY_LEN
        huge = 'x' * (MAX_BODY_LEN + 500)
        n = notify(self.user, EventType.LEAD_ASSIGNED, 'Titre', body=huge)
        self.assertIsNotNone(n)
        self.assertEqual(len(n.body), MAX_BODY_LEN)
        n.refresh_from_db()
        self.assertEqual(len(n.body), MAX_BODY_LEN)

    def test_merged_preferences_covers_all_events(self):
        from .reglages import ADMINISTRATION, FAMILLE_DE, FAMILLES
        from .types_evenements import POUR_LE_PORTAIL, SANS_EMETTEUR
        prefs = merged_preferences(self.user)
        self.assertEqual(
            {p['event_type'] for p in prefs},
            set(FAMILLE_DE) - set(FAMILLES[ADMINISTRATION])
            # Des files qu'un compte sans rôle ne peut pas ouvrir.
            - {EventType.PORTAIL_DEMANDE_CLIENT,
               EventType.VISITE_TERRAIN_A_VALIDER,
               # L'outillage exige « installation_voir », comme le routeur.
               EventType.OUTILLAGE_CALIBRATION_PROCHE})
        # Un type envoyé a sa famille ; ajouter un type sans la choisir échoue.
        self.assertEqual(
            set(EventType.values) - SANS_EMETTEUR - POUR_LE_PORTAIL,
            set(FAMILLE_DE))
        first = prefs[0]
        self.assertIn('event_type', first)
        self.assertIn('event_label', first)
        self.assertTrue(first['in_app'])  # défaut
        self.assertTrue(first['push'])

    def test_aucune_information_ne_sonne_par_defaut(self):
        from .severity import INFO_EVENT_TYPES, INFO_QUI_SONNE
        sonnent = {p['event_type'] for p in merged_preferences(self.user)
                   if p['push']}
        self.assertEqual(sonnent & INFO_EVENT_TYPES, INFO_QUI_SONNE)
        self.assertIn(EventType.LEAD_ASSIGNED, sonnent)


class NotificationApiTests(TestCase):
    def setUp(self):
        self.company = _make_company()
        self.alice = _make_user(self.company, username='alice')
        self.bob = _make_user(self.company, username='bob')
        self.client = APIClient()
        self.client.force_authenticate(self.alice)

    def _notify_alice(self, **kw):
        return notify(self.alice, EventType.LEAD_ASSIGNED,
                      kw.get('title', 'T'), kw.get('body', ''))

    def test_list_only_my_notifications(self):
        self._notify_alice(title='A1')
        notify(self.bob, EventType.LEAD_ASSIGNED, 'B1')
        res = self.client.get('/api/django/notifications/notifications/')
        self.assertEqual(res.status_code, 200)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], 'A1')

    def test_unread_filter(self):
        n1 = self._notify_alice(title='unread')
        n2 = self._notify_alice(title='read')
        n2.read = True
        n2.save(update_fields=['read'])
        res = self.client.get(
            '/api/django/notifications/notifications/?unread=1')
        results = res.data['results'] if 'results' in res.data else res.data
        ids = {r['id'] for r in results}
        self.assertIn(n1.id, ids)
        self.assertNotIn(n2.id, ids)

    def test_unread_count(self):
        self._notify_alice()
        self._notify_alice()
        res = self.client.get(
            '/api/django/notifications/notifications/unread-count/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['unread'], 2)

    def test_mark_read(self):
        n = self._notify_alice()
        res = self.client.post(
            f'/api/django/notifications/notifications/{n.id}/read/')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['read'])
        n.refresh_from_db()
        self.assertTrue(n.read)
        self.assertIsNotNone(n.read_at)

    def test_mark_all_read(self):
        self._notify_alice()
        self._notify_alice()
        res = self.client.post(
            '/api/django/notifications/notifications/read-all/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['updated'], 2)
        self.assertEqual(
            Notification.objects.filter(recipient=self.alice, read=False).count(), 0)

    def test_la_liste_complete_cherche_et_continue(self):
        """NT-34 — la suite, la recherche sans accents, les terminées."""
        url = '/api/django/notifications/notifications/'
        lignes = [self._notify_alice(title=f'Villa {ville}')
                  for ville in ('Fès', 'Salé', 'Rabat')]
        chez_bob = notify(self.bob, EventType.LEAD_ASSIGNED, 'Villa Agadir')

        def ids(**params):
            return [r['id'] for r in self.client.get(url, params).data['results']]

        self.assertEqual(ids(search='fes'), [lignes[0].id])
        self.assertEqual(ids(search='VILLA sale'), [lignes[1].id])
        # Une ligne terminée entre-temps ne fait rien sauter à la suite.
        self.client.post(f'{url}{lignes[2].id}/terminer/')
        self.assertEqual(ids(vue='a_faire', avant=lignes[2].id),
                         [lignes[1].id, lignes[0].id])
        self.assertEqual(ids(vue='terminees'), [lignes[2].id])
        self.assertEqual(ids(avant=chez_bob.id), [])
        self.assertEqual(
            self.client.get(url, {'avant': 'x'}).status_code, 400)

    def test_un_client_a_rappeler_reste_en_tete(self):
        """L1 — devant les plus récentes, même lu, jusqu'à ce que sa ligne
        soit terminée ; la suite de la liste ne le répète ni ne le saute."""
        url = '/api/django/notifications/notifications/'
        rappels = [notify(self.alice, t, 'R', link=f'/crm/leads?lead={n}')
                   for n, t in enumerate((EventType.LEAD_CALLBACK_REQUESTED,
                                          EventType.CLIENT_CONTACT_REQUEST))]
        autres = [self._notify_alice(title=f'Villa {n}') for n in range(3)]
        attendu = [n.id for n in rappels[::-1] + autres[::-1]]
        self.client.post(f'{url}{rappels[0].id}/read/')

        def page(**params):
            res = self.client.get(url, {'vue': 'a_faire', **params}).data
            return [(r['id'], r['en_tete']) for r in res['results']]

        self.assertEqual(page(), [
            (pk, pk in attendu[:2]) for pk in attendu])
        lues, avant = [], {}
        while suite := page(page_size=1, **avant):
            lues += [pk for pk, _ in suite]
            avant = {'avant': lues[-1]}
        self.assertEqual(lues, attendu)
        for rappel in rappels:
            self.client.post(f'{url}{rappel.id}/terminer/')
        self.assertEqual(page(), [(pk, False) for pk in attendu[2:]])
        # Terminées : l'ordre des dates, sans place à part.
        self.assertEqual(
            page(vue='terminees', avant=attendu[0]), [(attendu[1], False)])

    def test_classer_les_anciennes_une_seule_fois(self):
        """D-PP-33 — « À faire » repart vide, rien n'est perdu."""
        from io import StringIO

        from django.core.management import CommandError, call_command

        from .chiffres import par_type

        def lancer(avant, *options):
            sortie = StringIO()
            call_command('classer_anciennes_notifications',
                         f'--avant={avant}', *options, stdout=sortie)
            return sortie.getvalue()
        vieille, lue, retenue = (self._notify_alice() for _ in range(3))
        Notification.objects.filter(pk=lue.pk).update(read=True)
        Notification.objects.filter(pk=retenue.pk).update(
            programmee_pour=timezone.now() + datetime.timedelta(hours=8))
        instant = timezone.now().isoformat()
        recente = self._notify_alice()
        self.assertIn('2 ligne(s) seraient', lancer(instant))
        vieille.refresh_from_db()
        self.assertFalse(vieille.read)
        sortie = lancer(instant, '--appliquer')
        self.assertIn('2 ligne(s) classée(s)', sortie)
        self.assertIn('1 non lue(s) ; 1 retenue(s)', sortie)
        url = '/api/django/notifications/notifications/'

        def ids(vue):
            return {r['id'] for r in self.client.get(
                url, {'vue': vue}).data['results']}
        self.assertEqual(ids('a_faire'), {recente.pk})
        self.assertEqual(ids('terminees'), {vieille.pk, lue.pk})
        suivi = {c['event_type']: c for c in par_type(self.company)}
        self.assertEqual(suivi['lead_assigned']['suivies'], 0)
        self.assertIn('0 ligne(s) classée(s)', lancer(instant, '--appliquer'))
        for faux in ('demain', '2027-01-03T08:00:00', '2999-01-01T00:00:00Z'):
            with self.assertRaises(CommandError):
                lancer(faux)

    def test_cannot_mark_others_notification(self):
        n = notify(self.bob, EventType.LEAD_ASSIGNED, 'B')
        res = self.client.post(
            f'/api/django/notifications/notifications/{n.id}/read/')
        self.assertEqual(res.status_code, 404)
        n.refresh_from_db()
        self.assertFalse(n.read)

    def test_couper_une_famille_puis_annuler(self):
        url = '/api/django/notifications/preferences/'
        avant = {p['event_type']: p for p in self.client.get(url).data}
        self.assertFalse(avant['stock_low']['personnel'])
        stock = [t for t, p in avant.items()
                 if p['famille'] == 'Stock et achats']
        rep = self.client.post(f'{url}lot/', {'reglages': [
            {'event_type': t, 'push': False, 'email': False} for t in stock]},
            format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        apres = {p['event_type']: p for p in rep.data}
        self.assertEqual({apres[t]['push'] for t in stock}, {False})
        self.assertEqual({apres[t]['in_app'] for t in stock}, {True})
        self.assertTrue(apres['lead_assigned']['push'])
        self.assertFalse(merged_preferences(self.bob)[0]['personnel'])
        rep = self.client.post(f'{url}lot/', {'reglages': [
            {'event_type': t, 'defaut': True} for t in stock]}, format='json')
        self.assertEqual({p['event_type']: p for p in rep.data}, avant)
        rep = self.client.post(f'{url}lot/', {'reglages': [
            {'event_type': 'inconnu', 'push': False}]}, format='json')
        self.assertEqual(rep.status_code, 400)

    def test_ce_qui_attend_la_personne_part_toujours(self):
        for type_ in (EventType.CHAT_MENTION, EventType.STOCK_LOW):
            NotificationPreference.objects.create(
                user=self.alice, company=self.company, event_type=type_,
                in_app=False, push=False)
        lignes = {p['event_type']: p for p in merged_preferences(self.alice)}
        self.assertTrue(lignes['chat_mention']['push'])
        self.assertTrue(lignes['chat_mention']['obligatoire'])
        self.assertFalse(lignes['stock_low']['push'])
        self.assertIsNotNone(notify(self.alice, EventType.CHAT_MENTION, 'T'))

    def test_preferences_list(self):
        res = self.client.get('/api/django/notifications/preferences/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), len(merged_preferences(self.alice)))

    def test_preferences_upsert(self):
        res = self.client.patch(
            f'/api/django/notifications/preferences/{EventType.FACTURE_OVERDUE}/',
            {'email': True, 'in_app': False}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['email'])
        self.assertFalse(res.data['in_app'])
        pref = NotificationPreference.objects.get(
            user=self.alice, event_type=EventType.FACTURE_OVERDUE)
        self.assertTrue(pref.email)
        self.assertEqual(pref.company, self.company)

    def test_preferences_upsert_push_field(self):
        # NTMOB8 — le canal « push » est upsertable comme in_app/whatsapp/email.
        res = self.client.patch(
            f'/api/django/notifications/preferences/{EventType.SAV_TICKET_OPENED}/',
            {'push': False}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data['push'])
        # NT-25 — toucher un canal n'en rallume aucun autre.
        res = self.client.patch(
            f'/api/django/notifications/preferences/{EventType.DEVIS_OPENED}/',
            {'email': True}, format='json')
        self.assertEqual((res.data['email'], res.data['push']), (True, False))
        pref = NotificationPreference.objects.get(
            user=self.alice, event_type=EventType.SAV_TICKET_OPENED)
        self.assertFalse(pref.push)

    def test_preferences_upsert_booleens_stricts(self):
        # CI #997 fuzz : ``{"push": {}}`` était lu « vrai » (200) alors que le
        # schéma déclare un booléen : seuls les vrais booléens JSON passent.
        url = f'/api/django/notifications/preferences/{EventType.STOCK_LOW}/'
        for verbe in ('patch', 'put'):
            for valeur in ({}, [], 0, 'true', None):
                with self.subTest(verbe=verbe, valeur=valeur):
                    res = getattr(self.client, verbe)(
                        url, {'push': valeur}, format='json')
                    self.assertEqual(res.status_code, 400, res.data)
        res = self.client.patch(url, ['push'], format='json')
        self.assertEqual(res.status_code, 400, res.data)
        # Rien n'est créé par un corps refusé.
        self.assertFalse(
            NotificationPreference.objects.filter(user=self.alice).exists())

    def test_preferences_upsert_rejects_unknown_event(self):
        res = self.client.patch(
            '/api/django/notifications/preferences/bogus/',
            {'email': True}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_preferences_are_per_user(self):
        self.client.patch(
            f'/api/django/notifications/preferences/{EventType.STOCK_LOW}/',
            {'email': True}, format='json')
        # Bob garde les défauts (aucune ligne).
        self.assertFalse(
            NotificationPreference.objects.filter(user=self.bob).exists())


class DigestTaskTests(TestCase):
    """N76 — récapitulatifs quotidien & hebdomadaire par société."""

    def setUp(self):
        self.company = _make_company('DigestCo')
        # Destinataire « gérant » : on force le rôle legacy admin.
        self.manager = _make_user(self.company, username='manager')
        self.manager.role_legacy = 'admin'
        self.manager.save(update_fields=['role_legacy'])
        # NT-48 — le quotidien ne part que s'il y a du nouveau non lu.
        Notification.objects.create(
            company=self.company, recipient=self.manager, title='N',
            event_type=EventType.STOCK_LOW)
        # ASOC22 — jour figé ouvré (mardi) : le récap ne part qu'un jour ouvré.
        from datetime import date
        jour = mock.patch('apps.notifications.digests.localdate',
                          return_value=date(2026, 11, 10))
        jour.start()
        self.addCleanup(jour.stop)

    def test_recap_et_balayage_muets_un_jour_non_ouvre(self):
        """ASOC22 (C-ASOC-141) — samedi (lun-ven par défaut) : ni récap ni
        balayage ; mardi : récap et garantie émis."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from apps.ventes.models import Devis
        from .digests import daily_digest
        from .sweeps import sweep_daily
        client = Client.objects.create(company=self.company, nom='Client J')
        Devis.objects.create(company=self.company, client=client,
                             reference='DV-J', statut=Devis.Statut.ENVOYE)
        Equipement.objects.create(
            company=self.company, statut=Equipement.Statut.EN_SERVICE,
            produit=Produit.objects.create(
                company=self.company, nom='Onduleur J', prix_vente=0),
            installation=Installation.objects.create(
                company=self.company, client=client, reference='CH-J',
                statut=Installation.Statut.CLOTURE),
            date_fin_garantie=date.today() + timedelta(days=30))
        for jour, attendu in ((date(2026, 11, 14), False),
                              (date(2026, 11, 17), True)):
            with mock.patch('apps.notifications.digests.localdate',
                            return_value=jour), \
                    mock.patch('apps.notifications.sweeps.localdate',
                               return_value=jour):
                daily_digest()
                sweep_daily()
            for event in (EventType.DIGEST, EventType.WARRANTY_EXPIRING):
                self.assertEqual(Notification.objects.filter(
                    company=self.company, event_type=event).exists(),
                    attendu, (jour, event))

    def _seed_data(self):
        """Sème un enregistrement par section pour vérifier le comptage."""
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import ContratMaintenance, Ticket
        from apps.ventes.models import Devis, Facture

        client = Client.objects.create(company=self.company, nom='Client X')
        # Chantier à planifier (signé).
        Installation.objects.create(
            company=self.company, client=client, reference='CH-1',
            statut=Installation.Statut.SIGNE)
        # Devis envoyé (en attente d'acceptation).
        Devis.objects.create(
            company=self.company, client=client, reference='DV-1',
            statut=Devis.Statut.ENVOYE)
        # Facture en retard (ASOC94 : échue et non soldée, comme l'alerte).
        from datetime import date, timedelta
        from decimal import Decimal
        Facture.objects.create(
            company=self.company, client=client, reference='FA-1',
            statut=Facture.Statut.EN_RETARD, montant_ttc=Decimal('1200'),
            date_echeance=date.today() - timedelta(days=5))
        # SAV ouvert.
        Ticket.objects.create(
            company=self.company, client=client, reference='SAV-1',
            statut=Ticket.Statut.NOUVEAU)
        # Maintenance due (date de début dans le passé, contrat actif).
        from datetime import date, timedelta
        ContratMaintenance.objects.create(
            company=self.company, client=client,
            date_debut=date.today() - timedelta(days=400), actif=True)

    def test_daily_digest_produces_notification_with_seeded_data(self):
        from .digests import daily_digest
        self._seed_data()
        emitted = daily_digest()
        self.assertGreaterEqual(emitted, 1)
        notif = Notification.objects.filter(
            recipient=self.manager, event_type=EventType.DIGEST).first()
        self.assertIsNotNone(notif)
        self.assertEqual(notif.company, self.company)
        self.assertIn('quotidien', notif.title.lower())
        # Le corps liste chaque section ; chaque section sème 1 → compte 1.
        self.assertIn('Chantiers à planifier : 1', notif.body)
        self.assertIn('Devis en attente', notif.body)
        self.assertIn('Paiements en retard : 1', notif.body)
        self.assertIn('SAV ouverts : 1', notif.body)
        self.assertIn('maintenances dues : 1, SAV ouverts : 1', notif.phrase)
        self.assertIn('Maintenances dues : 1', notif.body)

    def test_recap_retard_meme_definition_que_l_alerte(self):
        """ASOC94 (C-ASOC-007) — une facture ÉMISE échue J-5 non soldée compte
        1 au récap le jour même (sans attendre le statut « en retard » posé par
        le beat) ; un brouillon identique compte 0."""
        from datetime import date, timedelta
        from decimal import Decimal
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        from .digests import build_summary
        client = Client.objects.create(company=self.company, nom='Client R')
        for statut in (Facture.Statut.EMISE, Facture.Statut.BROUILLON):
            Facture.objects.create(
                company=self.company, client=client, statut=statut,
                reference=f'FA-ASOC94-{statut}', montant_ttc=Decimal('1000'),
                date_echeance=date.today() - timedelta(days=5))
        self.assertEqual(
            dict(build_summary(self.company))['Paiements en retard'], 1)

    def test_weekly_digest_produces_notification(self):
        from .digests import weekly_digest
        self._seed_data()
        emitted = weekly_digest()
        self.assertGreaterEqual(emitted, 1)
        notif = Notification.objects.filter(
            recipient=self.manager, event_type=EventType.DIGEST).first()
        self.assertIsNotNone(notif)
        self.assertIn('hebdomadaire', notif.title.lower())

    def test_le_lundi_un_seul_recapitulatif(self):
        """F1 — celui de la semaine porte les chiffres et le « nouveau » du
        jour, et remplace celui du vendredi."""
        from datetime import date

        from .digests import daily_digest, weekly_digest
        recaps = Notification.objects.filter(
            recipient=self.manager, event_type=EventType.DIGEST)
        for jour, attendu in (
                (date(2026, 11, 16), ['Récapitulatif hebdomadaire : 1 à faire']),
                (date(2026, 11, 17), ['Récapitulatif quotidien : 1 à faire'])):
            recaps.delete()
            with mock.patch('apps.notifications.digests.localdate',
                            return_value=jour):
                daily_digest()
                if jour.weekday() == 0:
                    weekly_digest()
            self.assertEqual(
                list(recaps.values_list('title', flat=True)), attendu)

    def test_digest_scoped_per_company(self):
        """Un manager ne reçoit QUE le résumé de SA société."""
        from .digests import daily_digest
        other = _make_company('AutreCo')
        other_mgr = _make_user(other, username='othermgr')
        other_mgr.role_legacy = 'admin'
        other_mgr.save(update_fields=['role_legacy'])
        notify(other_mgr, EventType.STOCK_LOW, 'N')
        self._seed_data()  # données uniquement dans self.company
        daily_digest()
        # L'autre société n'a aucune donnée : son résumé est tout à zéro.
        other_notif = Notification.objects.filter(
            recipient=other_mgr, event_type=EventType.DIGEST).first()
        self.assertIsNotNone(other_notif)
        self.assertIn('Chantiers à planifier : 0', other_notif.body)
        self.assertNotIn('Chantiers à planifier : 1', other_notif.body)

    def test_le_resume_ne_part_que_sur_du_nouveau(self):
        """NT-48 — rien de neuf depuis le précédent : rien ne part ; l'objet
        tient sur un téléphone et l'e-mail a un bouton et son motif."""
        from .digests import OBJET_EMAIL_MAX, daily_digest
        self._seed_data()
        pour_lui = Notification.objects.filter(
            recipient=self.manager, event_type=EventType.DIGEST)
        Notification.objects.filter(recipient=self.manager).update(
            created_at=timezone.make_aware(datetime.datetime(2026, 11, 9, 15)))
        with frozen('2026-11-10T07:30:00Z'):
            daily_digest()
        premier = pour_lui.get()
        self.assertLessEqual(len(premier.title), OBJET_EMAIL_MAX)
        self.assertIn('2 à faire', premier.title)
        with frozen('2026-11-10T10:00:00Z'):
            daily_digest()
            self.assertEqual(pour_lui.count(), 1)
            notify(self.manager, EventType.APPROVAL_REQUESTED, 'Remise de 12 %')
        NotificationPreference.objects.create(
            user=self.manager, company=self.company,
            event_type=EventType.DIGEST, email=True)
        self.manager.email = 'patron@exemple.test'
        self.manager.save(update_fields=['email'])
        with frozen('2026-11-10T11:00:00Z'), \
                override_settings(PUBLIC_BASE_URL='https://erp.exemple.test'), \
                mock.patch('apps.notifications.services._is_email_configured',
                           return_value=True), \
                self.captureOnCommitCallbacks(execute=True):
            daily_digest()
        self.assertIn('1 à faire', pour_lui.first().title)
        message = mail.outbox[-1]
        html = message.alternatives[0][0]
        for texte in (message.body, html):
            self.assertIn('https://erp.exemple.test/notifications', texte)
            self.assertIn('Vous recevez «', texte)
            self.assertNotIn('Remise de 12 %', texte)
        self.assertEqual(html.count('Ouvrir ma liste'), 1)

    def test_digest_noop_without_recipients(self):
        """Société sans utilisateur → aucune notification, aucune erreur."""
        from .digests import daily_digest
        empty = _make_company('VideCo')  # société sans user
        emitted = daily_digest()
        # Aucune notification pour la société vide ; pas de crash.
        self.assertEqual(
            Notification.objects.filter(company=empty).count(), 0)
        self.assertIsInstance(emitted, int)


class WebPushTests(TestCase):
    """N92 — Web push (PWA) : abonnement par appareil + no-op sans clés VAPID."""

    def setUp(self):
        from .models import PushSubscription
        self.assertTrue(PushSubscription._meta.db_table)  # le modèle existe
        self.company = _make_company('PushCo')
        self.user = _make_user(self.company, username='pushuser')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_etat_des_canaux_dit_si_cet_appareil_est_connu(self):
        from .models import PushSubscription
        PushSubscription.objects.create(
            company=self.company, user=self.user, p256dh='x', auth='y',
            endpoint='https://fcm.googleapis.com/connu')
        for endpoint, connu in (('https://fcm.googleapis.com/connu', True),
                                ('https://fcm.googleapis.com/perdu', False),
                                ('', False)):
            rep = self.client.post(
                '/api/django/notifications/etat-canaux/',
                {'endpoint': endpoint}, format='json')
            self.assertEqual(rep.status_code, 200, rep.data)
            self.assertEqual(rep.data['appareil_connu'], connu)
        self.assertEqual(rep.data['adresse'], self.user.email)

    def test_subscribe_stores_company_scoped_subscription(self):
        from .models import PushSubscription
        res = self.client.post(
            '/api/django/notifications/push/subscribe/',
            {'endpoint': 'https://fcm.googleapis.com/abc',
             'keys': {'p256dh': 'KEYp256', 'auth': 'KEYauth'}},
            format='json')
        self.assertEqual(res.status_code, 201, res.data)
        sub = PushSubscription.objects.get(endpoint='https://fcm.googleapis.com/abc')
        # company + user posés CÔTÉ SERVEUR (jamais lus du corps).
        self.assertEqual(sub.company, self.company)
        self.assertEqual(sub.user, self.user)
        self.assertEqual(sub.p256dh, 'KEYp256')
        self.assertEqual(sub.auth, 'KEYauth')

    def test_subscribe_is_idempotent_by_endpoint(self):
        from .models import PushSubscription
        body = {'endpoint': 'https://fcm.googleapis.com/dup',
                'keys': {'p256dh': 'A', 'auth': 'B'}}
        self.client.post(
            '/api/django/notifications/push/subscribe/', body, format='json')
        body['keys'] = {'p256dh': 'A2', 'auth': 'B2'}
        self.client.post(
            '/api/django/notifications/push/subscribe/', body, format='json')
        subs = PushSubscription.objects.filter(endpoint='https://fcm.googleapis.com/dup')
        self.assertEqual(subs.count(), 1)
        self.assertEqual(subs.first().p256dh, 'A2')

    def test_le_serveur_n_appelle_que_les_services_push_connus(self):
        """L'adresse vient de la personne : sans ce filtre, un essai faisait
        appeler au serveur une adresse de son réseau interne."""
        from .models import PushSubscription
        from .services import _dispatch_webpush
        refusees = (
            'http://fcm.googleapis.com/x', 'http://127.0.0.1:8000/x',
            'https://127.0.0.1/x', 'https://169.254.169.254/latest',
            'https://localhost/x', 'file:///etc/passwd',
            'https://moi@fcm.googleapis.com/x',
            'https://fcm.googleapis.com:8443/x',
            'https://interne.local\\@fcm.googleapis.com/x',
            'https://interne.local#.push.apple.com/x',
            'https://interne.local?.push.apple.com/x')
        for adresse in refusees:
            rep = self.client.post(
                '/api/django/notifications/push/subscribe/', {
                    'endpoint': adresse,
                    'keys': {'p256dh': 'k', 'auth': 'a'}}, format='json')
            self.assertEqual(rep.status_code, 400, adresse)
        connues = (
            'https://fcm.googleapis.com/fcm/send/a:b',
            'https://updates.push.services.mozilla.com/wpush/v2/g',
            'https://web.push.apple.com/Q',
            'https://wns2-par02p.notify.windows.com/w/?token=BQ%3d')
        # Une ligne déjà enregistrée, ou un hôte inconnu, n'est pas appelé.
        for adresse in (*refusees, 'https://interne.exemple.ma/x',
                        'https://fcm.googleapis.com.exemple.ma/x', *connues):
            PushSubscription.objects.create(
                company=self.company, user=self.user, endpoint=adresse,
                p256dh='k', auth='a')
        with override_settings(VAPID_PUBLIC_KEY='p', VAPID_PRIVATE_KEY='k'), \
                mock.patch('pywebpush.webpush') as envoi:
            self.assertEqual(
                _dispatch_webpush(self.user, 'T', ''), len(connues))
        self.assertCountEqual([
            appel.kwargs['subscription_info']['endpoint']
            for appel in envoi.call_args_list], connues)

    def test_subscribe_rejects_incomplete(self):
        res = self.client.post(
            '/api/django/notifications/push/subscribe/',
            {'endpoint': 'https://fcm.googleapis.com/x'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_unsubscribe_only_own_subscription(self):
        from .models import PushSubscription
        other = _make_user(self.company, username='other')
        PushSubscription.objects.create(
            company=self.company, user=other,
            endpoint='https://fcm.googleapis.com/other', p256dh='p', auth='a')
        res = self.client.post(
            '/api/django/notifications/push/unsubscribe/',
            {'endpoint': 'https://fcm.googleapis.com/other'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['deleted'], 0)  # pas le mien → rien supprimé
        self.assertTrue(PushSubscription.objects.filter(
            endpoint='https://fcm.googleapis.com/other').exists())

    @override_settings(VAPID_PUBLIC_KEY='', VAPID_PRIVATE_KEY='')
    def test_vapid_public_key_empty_when_unconfigured(self):
        res = self.client.get(
            '/api/django/notifications/push/vapid-public-key/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['public_key'], '')

    @override_settings(
        VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv',
        VAPID_ADMIN_EMAIL='admin@x.com')
    def test_push_preference_off_skips_dispatch(self):
        # NTMOB8 — désactiver la catégorie « push » pour un évènement empêche
        # le dispatch web push, sans toucher aux autres canaux/catégories
        # (extension de N92, qui ne gère que l'opt-in device global).
        from .models import PushSubscription
        PushSubscription.objects.create(
            company=self.company, user=self.user,
            endpoint='https://fcm.googleapis.com/off', p256dh='p', auth='a')
        NotificationPreference.objects.create(
            company=self.company, user=self.user,
            event_type=EventType.SAV_TICKET_OPENED, push=False)
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as disp:
            n = notify(self.user, EventType.SAV_TICKET_OPENED, 'Ticket SAV')
        disp.assert_not_called()
        self.assertIsNotNone(n)  # l'in-app reste créée normalement

    @override_settings(
        VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv',
        VAPID_ADMIN_EMAIL='admin@x.com')
    def test_push_preference_default_true_still_dispatches(self):
        # Sans ligne de préférence stockée, comportement historique préservé :
        # le push reste tenté (défaut push=True).
        from .models import PushSubscription
        PushSubscription.objects.create(
            company=self.company, user=self.user,
            endpoint='https://fcm.googleapis.com/on', p256dh='p', auth='a')
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as disp:
            with self.captureOnCommitCallbacks(execute=True):  # APAR18
                notify(self.user, EventType.LEAD_ASSIGNED, 'Nouveau lead')
        disp.assert_called_once()

    def test_le_push_ne_montre_ni_nom_de_client_ni_montant(self):
        # NT-15 — la cloche garde tout ; l'écran verrouillé, le type seul.
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as disp:
            with self.captureOnCommitCallbacks(execute=True):
                ligne = notify(
                    self.user, EventType.DEVIS_ACCEPTED,
                    'Devis accepté par Karim Bennani',
                    body='Le devis DEV-1 (84 500 DH) a été accepté.')
        self.assertIn('84 500 DH', ligne.body)
        envoye = ' '.join(str(a) for a in disp.call_args.args[1:])
        self.assertIn('Devis accepté', envoye)
        for secret in ('Karim', 'Bennani', '84 500', 'DH'):
            self.assertNotIn(secret, envoye)

    @override_settings(VAPID_PUBLIC_KEY='', VAPID_PRIVATE_KEY='')
    def test_notify_no_vapid_keys_does_not_error(self):
        from .models import PushSubscription
        # Même avec un abonnement présent, sans clés VAPID le push est un NO-OP
        # total : notify() ne lève jamais et l'in-app est créée normalement.
        PushSubscription.objects.create(
            company=self.company, user=self.user,
            endpoint='https://fcm.googleapis.com/me', p256dh='p', auth='a')
        n = notify(self.user, EventType.LEAD_ASSIGNED, 'Test push')
        self.assertIsNotNone(n)
        self.assertEqual(Notification.objects.count(), 1)

    @override_settings(
        VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv',
        VAPID_ADMIN_EMAIL='admin@x.com')
    def test_dispatch_webpush_noop_without_subscriptions(self):
        # Clés présentes mais aucun abonnement → 0 envoi, aucune erreur.
        from .services import _dispatch_webpush
        self.assertEqual(
            _dispatch_webpush(self.user, 'Titre', 'Corps'), 0)

    @override_settings(
        VAPID_PUBLIC_KEY='', VAPID_PRIVATE_KEY='', VAPID_AUTOGENERATE=True)
    def test_dispatch_webpush_actually_signs_with_autogenerated_key(self):
        """RÉGRESSION : un push réel doit pouvoir être SIGNÉ + chiffré + envoyé
        avec la clé VAPID auto-générée (stockée en PEM).

        Le bug de prod : on passait le TEXTE du PEM à
        ``pywebpush.webpush(vapid_private_key=...)`` qui ne sait pas le
        désérialiser (« Could not deserialize key data / ASN.1 invalid length »)
        → CHAQUE push échouait, sur TOUS les appareils, sans qu'aucun test ne le
        voie (les autres tests ne couvrent que le no-op). Ici on génère un VRAI
        abonnement (clés client valides), on mocke UNIQUEMENT le POST réseau, et
        on exige que l'envoi réussisse (``sent == 1``) : si la clé VAPID ne peut
        pas être chargée, ``webpush`` lève à la signature et ``sent`` reste 0."""
        import base64
        import os

        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec

        from .models import PushSubscription
        from .services import _dispatch_webpush

        # Abonnement client réaliste : p256dh = point EC non compressé (base64url),
        # auth = 16 octets aléatoires — nécessaires au chiffrement du payload.
        client_key = ec.generate_private_key(ec.SECP256R1())
        p256dh = base64.urlsafe_b64encode(
            client_key.public_key().public_bytes(
                serialization.Encoding.X962,
                serialization.PublicFormat.UncompressedPoint)
        ).rstrip(b'=').decode()
        auth = base64.urlsafe_b64encode(os.urandom(16)).rstrip(b'=').decode()
        PushSubscription.objects.create(
            company=self.company, user=self.user,
            endpoint='https://web.push.apple.com/regression-test',
            p256dh=p256dh, auth=auth)

        # On mocke SEULEMENT l'appel réseau : la signature VAPID + le chiffrement
        # (là où était le bug) s'exécutent réellement.
        resp = mock.MagicMock(status_code=201)
        with mock.patch('requests.post', return_value=resp) as mpost:
            sent = _dispatch_webpush(
                self.user, 'Nouveau lead', 'Bennani — Casablanca',
                link='/leads/1')

        self.assertEqual(
            sent, 1,
            "le push VAPID auto-généré doit pouvoir être signé et envoyé "
            "(régression « Could not deserialize key data »)")
        mpost.assert_called_once()

    @override_settings(
        VAPID_PUBLIC_KEY='', VAPID_PRIVATE_KEY='', VAPID_AUTOGENERATE=True)
    def test_autogenerate_creates_persistent_singleton(self):
        # N109 — sans clé d'env mais auto-génération activée : l'endpoint renvoie
        # une clé publique NON vide, une ligne VapidKeyPair est créée, et un
        # second appel renvoie EXACTEMENT la même clé (singleton, pas régénéré).
        from .models import VapidKeyPair
        self.assertEqual(VapidKeyPair.objects.count(), 0)
        res = self.client.get(
            '/api/django/notifications/push/vapid-public-key/')
        self.assertEqual(res.status_code, 200)
        first_key = res.data['public_key']
        self.assertTrue(first_key)  # non vide
        self.assertEqual(VapidKeyPair.objects.count(), 1)
        res2 = self.client.get(
            '/api/django/notifications/push/vapid-public-key/')
        self.assertEqual(res2.data['public_key'], first_key)
        self.assertEqual(VapidKeyPair.objects.count(), 1)  # pas régénéré

    @override_settings(
        VAPID_PUBLIC_KEY='envpub', VAPID_PRIVATE_KEY='envpriv',
        VAPID_AUTOGENERATE=True)
    def test_env_keys_take_precedence_no_db_row(self):
        # N109 — précédence de l'environnement : même avec auto-génération ON, des
        # clés d'env présentes l'emportent et AUCUNE ligne DB n'est créée.
        from .models import VapidKeyPair
        res = self.client.get(
            '/api/django/notifications/push/vapid-public-key/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['public_key'], 'envpub')
        self.assertEqual(VapidKeyPair.objects.count(), 0)

    @override_settings(
        VAPID_PUBLIC_KEY='', VAPID_PRIVATE_KEY='', VAPID_AUTOGENERATE=False)
    def test_resolve_vapid_keys_empty_when_disabled(self):
        # Contrat verrouillé : env vide ET auto-génération OFF → ('', '') sans
        # jamais toucher la base.
        from .models import VapidKeyPair
        from .services import resolve_vapid_keys
        self.assertEqual(resolve_vapid_keys(), ('', ''))
        self.assertEqual(VapidKeyPair.objects.count(), 0)


class SweepTaskTests(TestCase):
    """FG1 — Balayages quotidiens des EventTypes morts."""

    def setUp(self):
        from authentication.models import Company, CustomUser
        self.company = Company.objects.create(nom='SweepCo')
        self.manager = CustomUser.objects.create_user(
            username='sweepmgr', password='x',
            company=self.company, role_legacy='admin')

    def test_sweep_daily_noop_without_data(self):
        """Sans données → 0 notifications, aucune erreur."""
        from .sweeps import sweep_daily
        result = sweep_daily()
        self.assertIsInstance(result, int)
        self.assertEqual(Notification.objects.count(), 0)

    def test_sweep_warranty_expiring_emits_for_in_service_equipment(self):
        """Un équipement EN SERVICE dont la garantie expire dans 30 jours
        → notification WARRANTY_EXPIRING émise vers le manager."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from .sweeps import _sweep_warranty_expiring

        client = Client.objects.create(company=self.company, nom='ClientTest')
        chantier = Installation.objects.create(
            company=self.company, client=client,
            reference='CH-SW-1', statut=Installation.Statut.CLOTURE)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur SW', prix_vente=0)
        Equipement.objects.create(
            company=self.company, produit=produit, installation=chantier,
            statut=Equipement.Statut.EN_SERVICE, numero_serie='1999-05-17',
            date_fin_garantie=date.today() + timedelta(days=30))

        count = _sweep_warranty_expiring(self.company)
        self.assertEqual(count, 1)
        n = Notification.objects.filter(
            recipient=self.manager, event_type=EventType.WARRANTY_EXPIRING).first()
        self.assertIsNotNone(n)
        self.assertIn('30 jours', n.body)
        # D2 — un numéro de série en forme de date reste un numéro.
        self.assertIn('(n° série : 1999-05-17)', n.body)

    def test_sweep_warranty_ignores_expired_or_far_equipment(self):
        """Équipement dont la garantie est déjà expirée → pas de notification."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from .sweeps import _sweep_warranty_expiring

        client = Client.objects.create(company=self.company, nom='ClientOld')
        chantier = Installation.objects.create(
            company=self.company, client=client, reference='CH-SW-2',
            statut=Installation.Statut.CLOTURE)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau SW', prix_vente=0)
        # Garantie déjà expirée (hier).
        Equipement.objects.create(
            company=self.company, produit=produit, installation=chantier,
            statut=Equipement.Statut.EN_SERVICE,
            date_fin_garantie=date.today() - timedelta(days=1))
        count = _sweep_warranty_expiring(self.company)
        self.assertEqual(count, 0)
        self.assertEqual(Notification.objects.count(), 0)

    def test_sweep_maintenance_due_emits_for_due_contrat(self):
        """Contrat de maintenance dont is_due() vrai → MAINTENANCE_DUE émise."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.sav.models import ContratMaintenance
        from .sweeps import _sweep_maintenance_due

        client = Client.objects.create(company=self.company, nom='ClientM')
        # date_debut très ancienne (400 jours) → is_due() doit renvoyer True.
        ContratMaintenance.objects.create(
            company=self.company, client=client,
            date_debut=date.today() - timedelta(days=400), actif=True,
            periodicite='annuel')

        count = _sweep_maintenance_due(self.company)
        self.assertEqual(count, 1)
        n = Notification.objects.filter(
            recipient=self.manager,
            event_type=EventType.MAINTENANCE_DUE).first()
        self.assertIsNotNone(n)
        self.assertIn('ClientM', n.body)

    def test_sweep_sav_breaching_emits_for_old_open_ticket(self):
        """Ticket ouvert depuis 10 jours → SAV_TICKET_BREACHING émis."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.sav.models import Ticket
        from .sweeps import _sweep_sav_breaching

        from apps.sav.models import SavSlaSettings
        # ASAV20 — le balayage suit le drapeau SLA : société au SLA activé,
        # ticket dont l'échéance est dépassée.
        sla = SavSlaSettings.get(self.company)
        sla.sla_breach_enabled = True
        sla.save()
        client = Client.objects.create(company=self.company, nom='ClientSAV')
        Ticket.objects.create(
            company=self.company, client=client, reference='T-SW-1',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=date.today() - timedelta(days=10),
            sla_due_at=date.today() - timedelta(days=3))

        count = _sweep_sav_breaching(self.company)
        self.assertEqual(count, 1)
        n = Notification.objects.filter(
            recipient=self.manager,
            event_type=EventType.SAV_TICKET_BREACHING).first()
        self.assertIsNotNone(n)
        self.assertIn('T-SW-1', n.body)

    def test_sweep_chantier_due_emits_for_upcoming_chantier(self):
        """Chantier signé avec date_pose_prevue dans 5 jours → CHANTIER_DUE."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from .sweeps import _sweep_chantier_due

        client = Client.objects.create(company=self.company, nom='ClientCH')
        Installation.objects.create(
            company=self.company, client=client, reference='CH-SW-DUE',
            statut=Installation.Statut.SIGNE,
            date_pose_prevue=date.today() + timedelta(days=5))

        count = _sweep_chantier_due(self.company)
        self.assertEqual(count, 1)
        n = Notification.objects.filter(
            recipient=self.manager,
            event_type=EventType.CHANTIER_DUE).first()
        self.assertIsNotNone(n)
        pose = f'{date.today() + timedelta(days=5):%d/%m/%Y}'  # SEM-07
        self.assertIn(f'dans 5 jours ({pose})', n.body)
        self.assertEqual(n.objet, 'ClientCH')
        self.assertIn(f'Pose le {pose}', n.phrase)

    def test_sweep_chantier_due_suit_la_date_de_pose(self):
        """Échouerait sans la correction : le rappel disait la colonne
        ``date_pose_prevue`` (5 jours) et partait aussi pour la date seulement
        estampillée (count 2)."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.installations.models import Installation, Intervention
        from .sweeps import _sweep_chantier_due

        client = Client.objects.create(company=self.company, nom='ClientIV')
        colonne = date.today() + timedelta(days=5)
        chantier = Installation.objects.create(
            company=self.company, client=client, reference='CH-SW-IV',
            statut=Installation.Statut.SIGNE, date_pose_prevue=colonne)
        Intervention.objects.create(
            company=self.company, installation=chantier,
            type_intervention='pose', date_prevue=date.today() + timedelta(days=3))
        Installation.objects.create(
            company=self.company, client=client, reference='CH-SW-EST',
            statut=Installation.Statut.SIGNE, date_pose_prevue=colonne,
            custom_data={'date_pose_estampillee': str(colonne)})

        self.assertEqual(_sweep_chantier_due(self.company), 1)
        n = Notification.objects.get(
            recipient=self.manager, event_type=EventType.CHANTIER_DUE)
        self.assertIn('3 jours', n.body)
        self.assertIn('CH-SW-IV', n.body)

    def test_sweep_scoped_per_company(self):
        """Les notifications d'une sweep ne sortent pas vers une autre société."""
        from datetime import date, timedelta
        from authentication.models import Company, CustomUser
        from apps.crm.models import Client
        from apps.sav.models import Ticket
        from .sweeps import _sweep_sav_breaching

        other_co = Company.objects.create(nom='AutreCo')
        CustomUser.objects.create_user(
            username='other_sweepmgr', password='x',
            company=other_co, role_legacy='admin')

        # Ticket de l'AUTRE société.
        other_client = Client.objects.create(company=other_co, nom='OtherClient')
        Ticket.objects.create(
            company=other_co, client=other_client, reference='T-OTHER',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=date.today() - timedelta(days=10))

        # Sweep pour self.company : ne touche pas l'autre société.
        count = _sweep_sav_breaching(self.company)
        self.assertEqual(count, 0)
        # Aucune notification pour notre manager.
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.manager,
                event_type=EventType.SAV_TICKET_BREACHING).count(), 0)


class RoutingRuleTests(TestCase):
    """FG4 — Règles de routage des notifications."""

    def setUp(self):
        self.company = _make_company('RoutingCo')
        # Un manager (admin) et un responsable.
        self.admin = _make_user(self.company, username='admin_r')
        self.admin.role_legacy = 'admin'
        self.admin.save(update_fields=['role_legacy'])
        self.resp = _make_user(self.company, username='resp_r')
        self.resp.role_legacy = 'responsable'
        self.resp.save(update_fields=['role_legacy'])
        self.normal = _make_user(self.company, username='normal_r')
        # self.normal garde role_legacy='normal' (défaut)

    def test_resolve_recipients_default_returns_directeur(self):
        """NT-06 — sans règle : le Directeur, plus « tous les responsables »."""
        recipients = list(resolve_recipients(self.company, EventType.FACTURE_OVERDUE))
        pks = {u.pk for u in recipients}
        self.assertEqual(pks, {self.admin.pk})

    def test_resolve_recipients_with_role_rule(self):
        """Règle ciblant le rôle 'admin' → seuls les admins."""
        NotificationRoutingRule.objects.create(
            company=self.company,
            event_type=EventType.FACTURE_OVERDUE,
            target_role='admin')
        recipients = list(resolve_recipients(self.company, EventType.FACTURE_OVERDUE))
        pks = {u.pk for u in recipients}
        self.assertIn(self.admin.pk, pks)
        self.assertNotIn(self.resp.pk, pks)
        self.assertNotIn(self.normal.pk, pks)

    def test_resolve_recipients_with_user_rule(self):
        """Règle ciblant un utilisateur précis → uniquement cet utilisateur."""
        NotificationRoutingRule.objects.create(
            company=self.company,
            event_type=EventType.STOCK_LOW,
            target_user=self.normal)
        recipients = list(resolve_recipients(self.company, EventType.STOCK_LOW))
        pks = {u.pk for u in recipients}
        self.assertIn(self.normal.pk, pks)
        self.assertNotIn(self.admin.pk, pks)

    def test_disabled_rule_is_ignored(self):
        """Une règle désactivée n'est pas consultée → retour aux défauts."""
        NotificationRoutingRule.objects.create(
            company=self.company,
            event_type=EventType.CHANTIER_DUE,
            target_role='admin', enabled=False)
        recipients = list(resolve_recipients(self.company, EventType.CHANTIER_DUE))
        # Règle désactivée → défaut (NT-06) : le Directeur, pas le palier.
        self.assertEqual({u.pk for u in recipients}, {self.admin.pk})

    def test_resolve_recipients_scoped_per_company(self):
        """Les règles d'une société n'affectent pas une autre."""
        other = _make_company('OtherRoutingCo')
        other_admin = _make_user(other, username='other_admin_r')
        other_admin.role_legacy = 'admin'
        other_admin.save(update_fields=['role_legacy'])
        # Règle pour other : cibler uniquement other_admin.
        NotificationRoutingRule.objects.create(
            company=other,
            event_type=EventType.FACTURE_OVERDUE,
            target_role='admin')
        # Pour self.company, aucune règle → défaut.
        recipients = list(resolve_recipients(self.company, EventType.FACTURE_OVERDUE))
        pks = {u.pk for u in recipients}
        self.assertIn(self.admin.pk, pks)
        self.assertNotIn(other_admin.pk, pks)

    def test_notify_many_delivers_to_all_recipients(self):
        """notify_many() émet une notification vers chaque utilisateur fourni."""
        recipients = [self.admin, self.resp]
        created = notify_many(
            recipients, EventType.STOCK_LOW,
            'Stock bas', 'Un produit est sous le seuil.',
            company=self.company)
        self.assertEqual(len(created), 2)
        pks_notified = {n.recipient_id for n in created}
        self.assertIn(self.admin.pk, pks_notified)
        self.assertIn(self.resp.pk, pks_notified)

    def test_routing_rule_api_crud(self):
        """L'API CRUD des règles de routage est accessible à l'admin."""
        api = APIClient()
        api.force_authenticate(self.admin)
        # Création.
        res = api.post(
            '/api/django/notifications/routing-rules/',
            {'event_type': EventType.FACTURE_OVERDUE, 'target_role': 'admin'},
            format='json')
        self.assertEqual(res.status_code, 201, res.data)
        rule_id = res.data['id']
        self.assertEqual(
            NotificationRoutingRule.objects.get(pk=rule_id).company, self.company)
        # Liste.
        res = api.get('/api/django/notifications/routing-rules/')
        self.assertEqual(res.status_code, 200)
        results = res.data['results'] if 'results' in res.data else res.data
        self.assertEqual(len(results), 1)
        # Suppression.
        res = api.delete(f'/api/django/notifications/routing-rules/{rule_id}/')
        self.assertEqual(res.status_code, 204)

    def test_une_regle_deja_posee_est_refusee(self):
        api = APIClient()
        api.force_authenticate(self.admin)

        def poser(role):
            return api.post('/api/django/notifications/routing-rules/', {
                'event_type': EventType.FACTURE_OVERDUE,
                'target_role': role}, format='json')
        regle = poser('admin')
        self.assertEqual(regle.status_code, 201)
        self.assertEqual(poser('admin').status_code, 409)
        self.assertEqual(poser('responsable').status_code, 201)
        # Enregistrer de nouveau la même règle n'est pas un double.
        self.assertEqual(api.patch(
            f"/api/django/notifications/routing-rules/{regle.data['id']}/",
            {'enabled': False}, format='json').status_code, 200)

    def test_routing_rule_sur_utilisateur_libelle_de_role_null(self):
        """CI #997 fuzz : une règle qui vise une personne n'a pas de rôle —
        ``target_role_label`` est ``null`` (et publié nullable)."""
        from .serializers import NotificationRoutingRuleSerializer

        api = APIClient()
        api.force_authenticate(self.admin)
        res = api.post(
            '/api/django/notifications/routing-rules/',
            {'event_type': EventType.FACTURE_OVERDUE,
             'target_user': self.resp.pk}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertIsNone(res.data['target_role_label'])
        champ = NotificationRoutingRuleSerializer().fields['target_role_label']
        self.assertTrue(champ.allow_null)

    def test_routing_rule_api_normal_user_cannot_write(self):
        """Un utilisateur normal ne peut pas créer de règle de routage."""
        api = APIClient()
        api.force_authenticate(self.normal)
        res = api.post(
            '/api/django/notifications/routing-rules/',
            {'event_type': EventType.FACTURE_OVERDUE, 'target_role': 'admin'},
            format='json')
        self.assertEqual(res.status_code, 403)

    def test_routing_rule_requires_role_or_user(self):
        """Créer une règle sans target_role ni target_user renvoie 400."""
        api = APIClient()
        api.force_authenticate(self.admin)
        res = api.post(
            '/api/django/notifications/routing-rules/',
            {'event_type': EventType.FACTURE_OVERDUE},
            format='json')
        self.assertEqual(res.status_code, 400)
        # ENF11 (nocturne 15/10) — en MODIFICATION la cible en place compte :
        # PATCH ``{}`` d'une règle valide = 200 ; retirer sa seule cible = 409.
        regle = NotificationRoutingRule.objects.create(
            company=self.admin.company, event_type=EventType.FACTURE_OVERDUE,
            target_user=self.admin)
        url = f'/api/django/notifications/routing-rules/{regle.pk}/'
        self.assertEqual(api.patch(url, {}, format='json').status_code, 200)
        self.assertEqual(api.patch(url, {'target_user': None}, format='json').status_code, 409)


# ENF8 — schéma OpenAPI exact de l'app notifications (décision D2 : JSON seul).
# Aucune vue de cette app ne reçoit de fichier : toutes n'acceptent que du JSON, et les sérialiseurs
# annoncent le vrai type de leurs champs calculés.
class NotificationsSchemaTests(SimpleTestCase):
    def test_viewsets_json_seul(self):
        for vue in (
            views.NotificationViewSet, views.NotificationPreferenceViewSet,
            views.NotificationRoutingRuleViewSet,
            views.WorkingHoursConfigViewSet, views.HolidayViewSet,
            views.WhatsAppTemplateViewSet, views.AnnonceViewSet,
            views.MessageAccueilViewSet,
        ):
            with self.subTest(vue=vue.__name__):
                self.assertEqual(vue.parser_classes, [JSONParser])

    def test_fonctions_push_json_seul(self):
        for fn in (views.push_subscribe, views.push_unsubscribe):
            with self.subTest(vue=fn.__name__):
                self.assertEqual(fn.cls.parser_classes, [JSONParser])

    def test_champs_calcules_types(self):
        annonce = AnnonceSerializer().fields
        self.assertTrue(annonce['is_expiree'].read_only)
        notif = NotificationSerializer().fields
        self.assertEqual(type(notif['reason']).__name__, 'CharField')

# ── ENF17 — FK des sérialiseurs notifications bornées société ──────────
# ``NotificationRoutingRuleSerializer.target_user`` (une règle ne cible plus
# le compte d'une autre société) (``AnnonceLectureSerializer``, mort et cassé — champs absents du modèle — a été retiré)
# :
# id d'ailleurs = id absent (400), id de la société accepté.


ID_ABSENT = 99999999
URL_REGLES_ROUTAGE = '/api/django/notifications/routing-rules/'


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class FkNotificationsBorneesSocieteTests(TestCase):
    def setUp(self):
        self.co_a = Company.objects.create(nom='enf17-not-a', slug='enf17-not-a')
        self.co_b = Company.objects.create(nom='enf17-not-b', slug='enf17-not-b')
        self.admin_a = User.objects.create_user(
            username='enf17-not-admin-a', password='x', role_legacy='admin',
            company=self.co_a)
        self.user_a = User.objects.create_user(
            username='enf17-not-user-a', password='x', role_legacy='normal',
            company=self.co_a)
        self.user_b = User.objects.create_user(
            username='enf17-not-user-b', password='x', role_legacy='normal',
            company=self.co_b)
        self.annonce_a = Annonce.objects.create(
            company=self.co_a, titre='Note A', corps='Lire',
            cible_type=Annonce.Cible.TOUS, lecture_obligatoire=True)
        self.annonce_b = Annonce.objects.create(
            company=self.co_b, titre='Note B', corps='Lire',
            cible_type=Annonce.Cible.TOUS, lecture_obligatoire=True)
        self.ctx = {'request': SimpleNamespace(user=self.admin_a)}

    def _assert_borne(self, cls, champ, propre, etranger):
        with self.subTest(serializer=cls.__name__, champ=champ):
            ser = cls(data={champ: etranger.pk}, partial=True,
                      context=self.ctx)
            self.assertFalse(ser.is_valid())
            self.assertEqual(ser.errors[champ][0].code, 'does_not_exist')
            absent = cls(data={champ: ID_ABSENT}, partial=True,
                         context=self.ctx)
            self.assertFalse(absent.is_valid())
            self.assertEqual(
                str(ser.errors[champ][0]).replace(str(etranger.pk), '<ID>'),
                str(absent.errors[champ][0]).replace(str(ID_ABSENT), '<ID>'))
            champ_lie = cls(context=self.ctx).fields[champ]
            self.assertEqual(champ_lie.to_internal_value(propre.pk), propre)

    def test_regle_routage_target_user(self):
        self._assert_borne(NotificationRoutingRuleSerializer, 'target_user',
                           self.user_a, self.user_b)

    def test_post_regle_target_user_etranger_404(self):
        api = _api(self.admin_a)
        r = api.post(URL_REGLES_ROUTAGE, {
            'event_type': EventType.FACTURE_OVERDUE,
            'target_user': self.user_b.pk}, format='json')
        # ENF11 : id absent de la société (inconnu OU voisin) = 404, même corps.
        self.assertEqual(r.status_code, 404, r.data)
        self.assertIn('target_user', str(r.data))
        self.assertFalse(NotificationRoutingRule.objects.filter(
            target_user=self.user_b).exists())
        r_ok = api.post(URL_REGLES_ROUTAGE, {
            'event_type': EventType.FACTURE_OVERDUE,
            'target_user': self.user_a.pk}, format='json')
        self.assertEqual(r_ok.status_code, 201, r_ok.data)


# ── ERR-ENF11-FUZZ-NOTIFICATIONS (2e tour) — entrées hors schéma = 400 ────
class Enf11Notifications2eTourTests(TestCase):
    def setUp(self):
        self.company = _make_company('ENF11 N2')
        self.admin = User.objects.create_user(
            username='enf11_n2', password='pw', company=self.company,
            role_legacy='admin')
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.base = '/api/django/notifications/'

    def test_filtres_enumeres_hors_schema_400(self):
        for chemin, requete in (
                ('notifications/', 'unread=zzz'),
                ('routing-rules/', 'enabled=zzz'),
                ('whatsapp-templates/', 'statut_approbation=zzz'),
                ('annonces/', 'active=zzz'),
                ('annonces/', 'epinglee=zzz'),
                ('holidays/', 'year=abc'),
                ('holidays/', 'year='),
                ('calendar/check/', 'date=20250101'),
                ('calendar/check/', 'date=2025-W01-1')):
            r = self.client.get(f'{self.base}{chemin}?{requete}')
            self.assertEqual(r.status_code, 400, (chemin, requete, r.content))

    def test_valeurs_publiees_toujours_acceptees(self):
        # ``unread=0`` : le cloche de l'écran demande « toutes ».
        for chemin, requete in (
                ('notifications/', 'unread=0'), ('notifications/', 'unread=1'),
                ('routing-rules/', 'enabled=false'),
                ('annonces/', 'active=1&epinglee=0'),
                ('holidays/', 'year=2026'), ('holidays/', 'year=99999999999'),
                ('calendar/check/', 'date=2025-06-23')):
            r = self.client.get(f'{self.base}{chemin}?{requete}')
            self.assertEqual(r.status_code, 200, (chemin, requete, r.content))

    def test_push_cles_trop_longues_400_pas_500(self):
        url = f'{self.base}push/subscribe/'
        r = self.client.post(url, {
            'endpoint': 'https://fcm.googleapis.com/x',
            'keys': {'p256dh': 'k' * 256, 'auth': 'a'}}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.client.post(url, {
            'endpoint': 'https://fcm.googleapis.com/' + 'e' * 1000,
            'keys': {'p256dh': 'k', 'auth': 'a'}}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.client.post(f'{self.base}push/unsubscribe/', {
            'endpoint': 'https://fcm.googleapis.com/' + 'e' * 1000}, format='json')
        self.assertEqual(r.status_code, 400, r.content)

    def test_longueur_brute_et_decimal_litteral(self):
        # Le surplus de blancs de bord ne masque plus un dépassement de longueur.
        r = self.client.post(f'{self.base}holidays/', {
            'date': '2026-05-01', 'nom': ' ' + 'x' * 150}, format='json')
        self.assertEqual(r.status_code, 400, r.content)
        r = self.client.post(f'{self.base}holidays/', {
            'date': '2026-05-01', 'nom': 'Fête du travail'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        url = f'{self.base}working-hours/1/'
        for valeur in ('1e1', ' 8', '+8', '8_0'):
            r = self.client.patch(url, {'hours_per_day': valeur}, format='json')
            self.assertEqual(r.status_code, 400, (valeur, r.content))
        r = self.client.patch(url, {'hours_per_day': '7.50'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)

    def test_message_accueil_corps_blanc_400(self):
        r = self.client.post(f'{self.base}messages-accueil/', {
            'destinataire': self.admin.id, 'corps': '   ',
            'visible_a_partir_de': '2026-01-01T08:00:00Z'}, format='json')
        self.assertEqual(r.status_code, 400, r.content)


# ── ERR-ENF11-FUZZ-NOTIFICATIONS (3e tour) — le schéma publié dit le réel ───
class Enf11NotificationsSchemaTests(SimpleTestCase):
    """Nocturne api-fuzz du 13/10/2026 : ``GET working-hours/`` publié en
    tableau (le singleton sert un objet), ``POST routing-rules/`` sans la
    règle « un rôle OU un utilisateur », ``?date=`` vide refusé par le schéma
    alors que la vue le lit « aujourd'hui »."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        generateur = SchemaGenerator(patterns=[path(
            'api/django/notifications/', include('apps.notifications.urls'))])
        cls.schema = generateur.get_schema(request=None, public=True)

    def _operation(self, methode, suffixe):
        return self.schema['paths'][
            '/api/django/notifications/' + suffixe][methode]

    def _composant(self, noeud):
        nom = noeud['$ref'].rsplit('/', 1)[-1]
        return self.schema['components']['schemas'][nom]

    def test_nocturne_1510_motifs_publies_egaux_aux_acceptes(self):
        """ENF11 (nocturne 15/10) — heures/jour : la forme littérale que
        DecimalLitteral accepte (« .0 » publié puis refusé avant) ; clés push
        sans caractère nul (DRF le refuse)."""
        import re

        from apps.notifications.serializers import MOTIF_HEURES_PAR_JOUR
        corps = self._operation('patch', 'working-hours/{id}/')['requestBody']
        composant = self._composant(corps['content']['application/json']['schema'])
        self.assertEqual(composant['properties']['hours_per_day']['pattern'], MOTIF_HEURES_PAR_JOUR)
        for valeur in ('.0', '8.'):
            self.assertIsNone(re.fullmatch(MOTIF_HEURES_PAR_JOUR, valeur))
        corps = self._operation('post', 'push/subscribe/')['requestBody']
        cles = self._composant(corps['content']['application/json']['schema'])['properties']['keys']
        cles = self._composant(cles) if '$ref' in cles else cles
        self.assertIn('u0000', cles['properties']['p256dh']['pattern'])

    def test_working_hours_liste_publie_un_objet(self):
        reponse = self._operation('get', 'working-hours/')['responses']['200']
        schema = reponse['content']['application/json']['schema']
        self.assertNotEqual(schema.get('type'), 'array')
        self.assertIn('working_days', self._composant(schema)['properties'])

    def test_regle_routage_publie_la_cible_obligatoire(self):
        for methode in ('post', 'put'):
            with self.subTest(methode=methode):
                suffixe = ('routing-rules/' if methode == 'post'
                           else 'routing-rules/{id}/')
                corps = self._operation(methode, suffixe)['requestBody']
                schema = self._composant(
                    corps['content']['application/json']['schema'])
                self.assertEqual(
                    sorted(tuple(b['required']) for b in schema['anyOf']),
                    [('target_company_role',), ('target_role',),
                     ('target_user',)])
                self.assertIs(corps.get('required'), True)
        corps = self._operation('patch', 'routing-rules/{id}/')['requestBody']
        self.assertNotIn('anyOf', self._composant(
            corps['content']['application/json']['schema']))

    def test_calendar_check_date_ou_vide(self):
        parametre = next(
            p for p in self._operation('get', 'calendar/check/')['parameters']
            if p['name'] == 'date')
        self.assertIn({'type': 'string', 'maxLength': 0},
                      parametre['schema']['anyOf'])


# ── TCH20 — les quatre événements du gestionnaire de tâches personnel ──────
TYPES_TACHES = (
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL)


class TypesTachesTests(TestCase):
    """Fin d'énum, push + in-app seuls par défaut, gatés par le module
    ``taches`` (``module_gating`` ET ``module_map``)."""

    def setUp(self):
        self.company = Company.objects.create(nom='TCH20', slug='tch20-n')
        self.user = _make_user(self.company, username='tch20')

    def test_quatre_types_en_fin_d_enum(self):
        self.assertEqual(
            [x.value for x in list(EventType)[-4:]],
            ['taches_plan_du_jour', 'taches_bilan_soir', 'taches_relance',
             'taches_rappel'])

    def test_push_et_in_app_seuls_par_defaut(self):
        from .services import default_prefs_for
        for event_type in TYPES_TACHES:
            with self.subTest(event_type=event_type):
                self.assertEqual(default_prefs_for(event_type), {
                    'in_app': True, 'push': True, 'email': False,
                    'whatsapp': False})

    def test_module_actif_notifie(self):
        for event_type in TYPES_TACHES:
            with self.subTest(event_type=event_type):
                self.assertIsNotNone(notify(
                    self.user, event_type, 'Titre', company=self.company,
                    respect_quiet_hours=False))

    def test_module_eteint_ne_notifie_ni_ne_propose(self):
        from core.models import ModuleToggle

        from .module_gating import EVENT_MODULE
        from .module_map import EVENT_TYPE_MODULE, event_types_masques
        ModuleToggle.objects.create(
            company=self.company, module='taches', actif=False)
        masques = event_types_masques(self.company)
        for event_type in TYPES_TACHES:
            with self.subTest(event_type=event_type):
                self.assertEqual(EVENT_MODULE[event_type], 'taches')
                self.assertEqual(EVENT_TYPE_MODULE[event_type.value], 'taches')
                self.assertIn(event_type.value, masques)
                self.assertIsNone(notify(
                    self.user, event_type, 'Titre', company=self.company,
                    respect_quiet_hours=False))
        self.assertFalse(Notification.objects.filter(
            event_type__startswith='taches_').exists())


# ── TCH21 — ``notify(badge=…)`` porte la pastille dans la charge push ───────
@override_settings(
    VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv',
    VAPID_ADMIN_EMAIL='admin@x.com')
class BadgePushTests(TestCase):

    def setUp(self):
        from .models import PushSubscription
        self.company = Company.objects.create(nom='TCH21', slug='tch21-n')
        self.user = _make_user(self.company, username='tch21')
        PushSubscription.objects.create(
            company=self.company, user=self.user,
            endpoint='https://fcm.googleapis.com/tch21', p256dh='p', auth='a')

    def _charge(self, **kwargs):
        import json as json_module
        capture = {}

        def faux_webpush(subscription_info, data, vapid_private_key, vapid_claims, **_):
            capture['data'] = json_module.loads(data)

        with mock.patch('pywebpush.webpush', side_effect=faux_webpush):
            with self.captureOnCommitCallbacks(execute=True):
                notify(self.user, EventType.TACHES_RAPPEL, 'Rappel',
                       company=self.company, respect_quiet_hours=False, **kwargs)
        return capture['data']

    def test_badge_porte_dans_la_charge(self):
        self.assertEqual(self._charge(badge=3)['badge'], 3)

    def test_badge_zero_porte(self):
        self.assertEqual(self._charge(badge=0)['badge'], 0)

    def test_sans_badge_aucun_champ(self):
        self.assertNotIn('badge', self._charge())


@override_settings(VAPID_PUBLIC_KEY='pub', VAPID_PRIVATE_KEY='priv')
class VolumeEtDeuxSocietesTests(TestCase):
    """La cloche reste rapide et vraie : beaucoup de lignes, une rafale, une
    personne de deux sociétés."""
    URL = '/api/django/notifications/notifications/'

    def setUp(self):
        from apps.roles.models import Role
        self.company = _make_company('Volume')
        self.role = Role.objects.create(
            nom='Vente', company=self.company, permissions=['crm_voir'])
        self.user = User.objects.create_user(
            username='volume', password='x', company=self.company,
            role=self.role)
        PushSubscription.objects.create(
            company=self.company, user=self.user, p256dh='p', auth='a',
            endpoint='https://fcm.googleapis.com/volume')
        envoi = mock.patch('pywebpush.webpush')
        self.push = envoi.start()
        self.addCleanup(envoi.stop)

    def lire(self, suite='', user=None, requetes=None):
        """``requetes`` : le nombre attendu, droits de la personne compris."""
        api = APIClient()
        api.force_authenticate(
            user or User.objects.get(pk=self.user.pk))
        if requetes is None:
            return api.get(self.URL + suite).data
        with self.assertNumQueries(requetes):
            return api.get(self.URL + suite).data

    def _lignes(self, nombre, etat=lambda i: {}):
        types = [
            (EventType.LEAD_ASSIGNED, '/crm/leads?lead={}'),
            (EventType.SAV_TICKET_OPENED, '/sav?ticket={}'),
            (EventType.DEVIS_OPENED, '/ventes/devis?devis={}'),
            (EventType.STOCK_LOW, '/stock?produit={}'),
            (EventType.CHAT_MENTION, '')]
        Notification.objects.all().delete()
        Notification.objects.bulk_create([
            Notification(
                company=self.company, recipient=self.user, auteur=self.user,
                event_type=types[i % 5][0], title=f'Ligne {i}',
                link=types[i % 5][1].format(i), **etat(i))
            for i in range(nombre)])

    def test_le_nombre_de_requetes_ne_depend_pas_du_nombre_de_lignes(self):
        for nombre in (5, 500):
            self._lignes(nombre)
            page = self.lire(requetes=4)
            lignes = page['results'] if isinstance(page, dict) else page
            self.assertEqual(len(lignes), min(nombre, 50))
            compte = self.lire('unread-count/', requetes=4)
            self.assertEqual(compte['unread'], nombre)
            self.assertEqual(
                compte['actions'] + compte['infos'], nombre)

    def test_cinq_mille_lignes_et_un_long_historique(self):
        """5 000 lignes dont 300 non lues, et des années d'archives : autant
        de requêtes, et le compteur ne lit que les 300."""
        self._lignes(5000, lambda i: {
            'read': i < 4700,
            'terminee_le': timezone.now() if i < 2000 else None})
        Notification.objects.bulk_create([Notification(
            company=self.company, recipient=self.user, archived=True,
            event_type=EventType.STOCK_LOW, title='Ancienne')
            for _ in range(5000)])
        with connection.cursor() as curseur:
            curseur.execute('ANALYZE notifications_notification')
        for suite in ('', '?vue=a_faire', '?vue=info', '?vue=terminees'):
            self.lire(suite, requetes=4)
        with CaptureQueriesContext(connection) as requetes:
            compte = self.lire('unread-count/', requetes=4)
        self.assertEqual(compte['unread'], 300)
        du_compteur = next(r['sql'] for r in requetes
                           if 'COUNT(*)' in r['sql'])
        with connection.cursor() as curseur:
            # Sur une si petite table, tous les chemins coûtent pareil : on
            # demande si l'index SAIT répondre, sans rien relire en trop.
            curseur.execute('SET LOCAL enable_seqscan = off')
            curseur.execute('SET LOCAL enable_bitmapscan = off')
            curseur.execute(
                'SELECT indexname FROM pg_indexes WHERE tablename = %s '
                "AND indexname NOT IN ('notif_cloche_idx', "
                "'notifications_notification_pkey')",
                ['notifications_notification'])
            for (autre,) in curseur.fetchall():
                curseur.execute(sql.SQL('DROP INDEX {}').format(sql.Identifier(autre)))
            # ``du_compteur`` est la requête de l'ORM capturée ci-dessus.
            curseur.execute(sql.Composed([
                sql.SQL('EXPLAIN (ANALYZE, FORMAT JSON) '), sql.SQL(du_compteur)]))
            plan = str(curseur.fetchone()[0])
        self.assertIn('notif_cloche_idx', plan)
        self.assertIn("'Rows Removed by Filter': 0", plan)

    def _rafale(self, event_type, dossier, lien):
        with self.captureOnCommitCallbacks(execute=True):
            for i in range(50):
                notify(self.user, event_type, f'Message {i}',
                       dossier=dossier.format(i), link=lien.format(i),
                       company=self.company)

    def test_cinquante_fois_le_meme_dossier_une_ligne_un_push(self):
        self.role.permissions = ['crm_voir', 'ventes_voir']
        self.role.save()
        self.user.refresh_from_db()
        NotificationPreference.objects.create(
            user=self.user, company=self.company, push=True,
            event_type=EventType.DEVIS_OPENED)
        self._rafale(
            EventType.DEVIS_OPENED, 'devis:3', '/ventes/devis?devis=3')
        ligne = Notification.objects.get()
        self.assertEqual((ligne.occurrences, ligne.title),
                         (50, 'Message 49'))
        self.assertEqual(self.lire('unread-count/')['unread'], 1)
        self.assertEqual(self.push.call_count, 1)

    def test_cinquante_dossiers_differents_restent_cinquante(self):
        self._rafale(EventType.PREMIER_CONTACT_DEPASSE, 'lead:{}',
                     '/crm/leads?lead={}')
        self.assertEqual(self.lire('unread-count/')['unread'], 50)
        self.assertEqual(self.push.call_count, 50)

    def test_une_personne_de_deux_societes(self):
        """Chaque cloche ne compte que la sienne, et le rôle qui décide est
        celui que la personne tient dans la société du message."""
        from apps.roles.models import Role
        from authentication.active_company import resolve_active_company
        from authentication.models import AppartenanceSociete
        autre = _make_company('Volume bis')
        AppartenanceSociete.objects.create(
            user=self.user, company=autre, role=Role.objects.create(
                nom='SAV', company=autre, permissions=['sav_voir']))
        for company in (self.company, autre):
            with self.captureOnCommitCallbacks(execute=True):
                notify(self.user, EventType.PREMIER_CONTACT_DEPASSE,
                       'Prospect', link='/crm/leads?lead=1', company=company)
                notify(self.user, EventType.SAV_ACTIVITE_DUE, 'Ticket',
                       link='/sav?ticket=1', company=company)
        self.assertEqual(
            sorted(Notification.objects.values_list('company', 'title')),
            sorted([(self.company.pk, 'Prospect'), (autre.pk, 'Ticket')]))
        self.assertEqual(self.push.call_count, 2)
        ici = User.objects.get(pk=self.user.pk)
        la = User.objects.get(pk=self.user.pk)
        la.company = resolve_active_company(la, autre.pk)
        for user, titre in ((ici, 'Prospect'), (la, 'Ticket')):
            self.assertEqual(
                self.lire('unread-count/', user)['unread'], 1)
            page = self.lire(user=user)
            lignes = page['results'] if isinstance(page, dict) else page
            self.assertEqual([x['title'] for x in lignes], [titre])
            self.assertTrue(lignes[0]['link'])

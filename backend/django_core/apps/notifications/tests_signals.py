"""ERR50 — le moteur de notifications est désormais câblé aux évènements métier.

Vérifie que les producteurs émettent bien une notification in-app :
- LEAD_ASSIGNED quand un Lead reçoit/réassigne un owner ;
- DEVIS_ACCEPTED quand un Devis passe au statut « accepté » ;
- SAV_TICKET_OPENED (YEVNT4) quand un ticket SAV est CRÉÉ.
"""
import contextlib
import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead, LeadActivity
from apps.crm.services import notify_devis_opened
from apps.notifications import (
    gestes, groupe, regroupement, resume_directeur)
from apps.notifications.envois import relayer
from apps.notifications.models import (
    Notification, NotificationPreference)
from apps.notifications.rappels import relancer, terminer_rappels_perimes
from apps.notifications.selectors import _CASABLANCA
from apps.notifications.services import (
    livrer_notifications_differees, notify)
from apps.notifications.types_evenements import EventType
from apps.roles.models import Role
from apps.ventes.models import Devis
from authentication.models import Company
from testkit.time import frozen

User = get_user_model()
CLOCHE = '/api/django/notifications/notifications/'


class TestNotificationProducers(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='notif-sig-co', nom='Notif Sig Co')
        self.owner = User.objects.create_user(
            username='notif_owner', password='x', company=self.company)
        self.actor = User.objects.create_user(
            username='notif_actor', password='x', company=self.company)

    def test_lead_assignment_notifies_owner(self):
        Lead.objects.create(company=self.company, nom='Bennani', owner=self.owner)
        notifs = Notification.objects.filter(
            recipient=self.owner, event_type=EventType.LEAD_ASSIGNED)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('Bennani', notifs.first().body)

    def test_lead_reassignment_notifies_new_owner_only(self):
        lead = Lead.objects.create(company=self.company, nom='X', owner=self.owner)
        Notification.objects.all().delete()
        lead.owner = self.actor
        lead.save()
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.actor, event_type=EventType.LEAD_ASSIGNED).count(), 1)
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.owner, event_type=EventType.LEAD_ASSIGNED).count(), 0)

    def test_lead_save_without_owner_change_emits_nothing(self):
        lead = Lead.objects.create(company=self.company, nom='X', owner=self.owner)
        Notification.objects.all().delete()
        lead.nom = 'Y'
        lead.save()
        self.assertEqual(
            Notification.objects.filter(event_type=EventType.LEAD_ASSIGNED).count(), 0)

    def test_trashed_lead_resave_does_not_notify_assigned(self):
        # ERR-NOTIF-LEAD-ASSIGNE-CORBEILLE
        lead = Lead.objects.create(company=self.company, nom='X', owner=self.owner)
        Notification.objects.all().delete()
        lead.soft_delete(self.actor)
        lead.save()  # re-sauvegarde d'un lead en corbeille (cadence)
        lead.nom = 'Y'
        lead.save()
        self.assertEqual(
            Notification.objects.filter(event_type=EventType.LEAD_ASSIGNED).count(), 0)

    def test_trashed_lead_reassigned_does_not_notify(self):
        lead = Lead.objects.create(company=self.company, nom='X', owner=self.owner)
        lead.soft_delete(self.actor)
        Notification.objects.all().delete()
        lead.owner = self.actor
        lead.save()
        self.assertEqual(
            Notification.objects.filter(event_type=EventType.LEAD_ASSIGNED).count(), 0)

    def test_devis_accepted_notifies_creator(self):
        client = Client.objects.create(
            company=self.company, nom='ClientCo', email='c@example.com')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-NOTIF-1', client=client,
            statut='brouillon', taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.actor)
        Notification.objects.all().delete()
        devis.statut = Devis.Statut.ACCEPTE
        devis.save()
        notifs = Notification.objects.filter(
            recipient=self.actor, event_type=EventType.DEVIS_ACCEPTED)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('DEV-NOTIF-1', notifs.first().body)

    def test_ntplt11_redis_coupe_a_l_acceptation_notif_livree_au_redemarrage(self):
        """NTPLT11 — l'envoi DEVIS_ACCEPTED est un effet durable de l'outbox :
        une panne pendant l'émission (Redis/cache coupé ⇒ ``notify`` lève)
        n'empêche pas l'acceptation et ne perd pas la notification — le
        worker la livre au redémarrage, UNE fois."""
        from datetime import timedelta
        from unittest import mock

        from django.utils import timezone

        from core import dispatch_outbox
        from core.models import OutboxEvent
        from apps.notifications import signals as notif_signals
        client = Client.objects.create(
            company=self.company, nom='ClientCo', email='c4@example.com')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-NTPLT11', client=client,
            statut='brouillon', taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.actor)
        Notification.objects.all().delete()
        with mock.patch.object(notif_signals, 'notify',
                               side_effect=ConnectionError('Redis coupé')):
            devis.statut = Devis.Statut.ACCEPTE
            devis.save()
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        notifs = Notification.objects.filter(
            recipient=self.actor, event_type=EventType.DEVIS_ACCEPTED)
        self.assertEqual(notifs.count(), 0)
        ligne = OutboxEvent.objects.get(
            event_name=notif_signals.EFFET_DEVIS_ACCEPTE,
            company=self.company)
        self.assertEqual(ligne.statut, OutboxEvent.STATUT_FAILED)
        # Redémarrage : le worker rejoue — deux passages, une notification.
        plus_tard = timezone.now() + timedelta(hours=2)
        dispatch_outbox.dispatch_pending(now=plus_tard)
        dispatch_outbox.dispatch_pending(now=plus_tard)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('DEV-NTPLT11', notifs.first().body)
        ligne.refresh_from_db()
        self.assertEqual(ligne.statut, OutboxEvent.STATUT_DELIVERED)

    def test_ntplt11_etape_crm_reste_synchrone_sur_devis_accepted(self):
        """NTPLT11 — l'invariant in-process (avancement d'étape crm) reste un
        récepteur SYNCHRONE du signal, jamais un effet d'outbox."""
        from core import events
        uids = {r[0][0] for r in events.devis_accepted.receivers}
        self.assertIn('crm_advance_stage_on_devis_accepted', uids)
        self.assertEqual(events.durable_handlers('devis_accepted'), [])

    def test_devis_already_accepted_resave_emits_nothing(self):
        client = Client.objects.create(
            company=self.company, nom='ClientCo', email='c2@example.com')
        devis = Devis.objects.create(
            company=self.company, reference='DEV-NOTIF-2', client=client,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.actor)
        Notification.objects.all().delete()
        devis.save()  # re-save while already accepted
        self.assertEqual(
            Notification.objects.filter(event_type=EventType.DEVIS_ACCEPTED).count(), 0)

    def test_vnt53_avenant_accepte_ne_notifie_pas(self):
        client = Client.objects.create(
            company=self.company, nom='ClientCo', email='c3@example.com')
        v2 = Devis.objects.create(
            company=self.company, reference='DEV-NOTIF-3B', client=client,
            statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.actor)
        Devis.objects.create(
            company=self.company, reference='DEV-NOTIF-3A', client=client,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20.00'),
            remise_globale=Decimal('0'), created_by=self.actor,
            is_active=False, superseded_by=v2)
        Notification.objects.all().delete()
        v2.statut = Devis.Statut.ACCEPTE
        v2.save()
        self.assertEqual(
            Notification.objects.filter(event_type=EventType.DEVIS_ACCEPTED).count(), 0)

    # ── YEVNT4 — SAV_TICKET_OPENED ───────────────────────────────────────────

    def test_sav_ticket_creation_notifies_assigned_technicien(self):
        from apps.sav.models import Ticket
        client = Client.objects.create(company=self.company, nom='SAV Client')
        Ticket.objects.create(
            company=self.company, client=client, reference='SAV-NOTIF-1',
            technicien_responsable=self.actor)
        notifs = Notification.objects.filter(
            recipient=self.actor, event_type=EventType.SAV_TICKET_OPENED)
        self.assertEqual(notifs.count(), 1)
        self.assertIn('SAV-NOTIF-1', notifs.first().body)
        # SEM-08 — le client en titre, et « vous confie » plutôt que « ouvert ».
        self.assertEqual(notifs.first().objet, 'SAV Client')
        self.assertEqual(
            notifs.first().phrase,
            'On vous confie le ticket SAV-NOTIF-1 (priorité : Normale).')

    def test_sav_ticket_creation_without_technicien_falls_back_to_managers(self):
        from apps.sav.models import Ticket
        self.owner.role_legacy = 'admin'
        self.owner.save(update_fields=['role_legacy'])
        client = Client.objects.create(company=self.company, nom='SAV Client 2')
        Ticket.objects.create(
            company=self.company, client=client, reference='SAV-NOTIF-2')
        self.assertTrue(Notification.objects.filter(
            recipient=self.owner, event_type=EventType.SAV_TICKET_OPENED).exists())

    def test_devis_expire_vendeur_inactif_va_au_responsable_actif(self):
        """ASOC1 (C-ASOC-001) — auteur inactif ⇒ le responsable actif du lead
        reçoit l'expiration ; jamais rien hors de l'app vers l'inactif ;
        `_notify_user_or_managers(inactif)` ⇒ les managers."""
        from unittest import mock

        from core.events import devis_expired
        from apps.notifications.services import notify
        from apps.notifications.sweeps import _notify_user_or_managers
        inactif = User.objects.create_user(
            username='notif_inactif', password='x', company=self.company,
            is_active=False)
        self.owner.role_legacy = 'admin'  # manager M
        self.owner.save(update_fields=['role_legacy'])
        lead = Lead.objects.create(
            company=self.company, nom='Lead ASOC1', owner=self.actor)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-ASOC1-1',
            client=Client.objects.create(company=self.company, nom='C1'),
            lead=lead, statut=Devis.Statut.EXPIRE, taux_tva=Decimal('20'),
            created_by=inactif)
        Notification.objects.all().delete()
        devis_expired.send(sender=Devis, devis=devis, ancien_statut='envoye')
        expire = Notification.objects.filter(event_type=EventType.DEVIS_EXPIRED)
        self.assertEqual(expire.filter(recipient=self.actor).count(), 1)
        self.assertEqual(expire.filter(recipient=inactif).count(), 0)
        # Sans responsable actif ⇒ les managers.
        lead.owner = None
        lead.save()
        Notification.objects.all().delete()
        devis_expired.send(sender=Devis, devis=devis, ancien_statut='envoye')
        self.assertEqual(list(expire.values_list('recipient', flat=True)),
                         [self.owner.pk])
        # notify(inactif) : in-app seul, aucun canal hors-app.
        with mock.patch('apps.notifications.services._diffuser_hors_app') \
                as diffuser, self.captureOnCommitCallbacks(execute=True):
            notify(inactif, EventType.DEVIS_EXPIRED, 'T', company=self.company,
                   respect_quiet_hours=False)
        self.assertEqual(set(diffuser.call_args.args[6]), {'in_app'})
        Notification.objects.all().delete()
        _notify_user_or_managers(
            inactif, self.company, EventType.DEVIS_EXPIRED, 'T', 'B')
        self.assertEqual(list(expire.values_list('recipient', flat=True)),
                         [self.owner.pk])

    def test_sav_ticket_update_does_not_reemit(self):
        from apps.sav.models import Ticket
        ticket = Ticket.objects.create(
            company=self.company, client=Client.objects.create(
                company=self.company, nom='SAV Client 3'),
            reference='SAV-NOTIF-3', technicien_responsable=self.actor)
        Notification.objects.all().delete()
        ticket.statut = Ticket.Statut.EN_COURS
        ticket.save()
        self.assertEqual(
            Notification.objects.filter(
                event_type=EventType.SAV_TICKET_OPENED).count(), 0)


class SoclePassations(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='NT Co', slug='nt-co')
        self.auteur = self.compte('nt-auteur', role_legacy='admin')
        self.collegue = self.compte('nt-collegue', role_legacy='responsable')
        self.tiers = self.compte('nt-tiers', role_legacy='responsable')

    def compte(self, nom, **extra):
        return User.objects.create_user(
            username=nom, password='x', company=self.company, **extra)

    def compte_role(self, nom, permissions, role='Essai'):
        role = Role.objects.create(
            company=self.company, nom=role, permissions=permissions)
        return self.compte(nom, role=role)

    def api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def recues(self, user, event_type=None):
        qs = Notification.objects.filter(recipient=user)
        return qs.filter(event_type=event_type) if event_type else qs


class TicketConfieTests(SoclePassations):
    """NT-01 — confier un ticket SAV prévient la personne, pas l'auteur."""

    def setUp(self):
        super().setUp()
        from apps.sav.models import Ticket
        self.client_sav = Client.objects.create(
            company=self.company, nom='Client NT')
        self.ticket = Ticket.objects.create(
            company=self.company, client=self.client_sav, reference='TCK-NT-1')
        Notification.objects.all().delete()

    def confier(self, user):
        rep = self.api(self.auteur).patch(
            f'/api/django/sav/tickets/{self.ticket.pk}/',
            {'technicien_responsable': user.pk}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)

    def test_l_assigne_est_prevenu_avec_le_lien_du_ticket(self):
        self.confier(self.collegue)
        notif = self.recues(self.collegue, EventType.SAV_TICKET_ASSIGNE).get()
        self.assertEqual(notif.link, f'/sav?id={self.ticket.pk}')
        self.assertIn('TCK-NT-1', notif.body)
        self.assertIn('Client NT', notif.body)
        self.assertEqual(notif.reason, 'assigne_a_vous')
        self.assertFalse(self.recues(self.auteur).exists())

    def test_un_autre_changement_ne_previent_personne(self):
        self.confier(self.collegue)
        Notification.objects.all().delete()
        self.ticket.refresh_from_db()
        self.ticket.description = 'autre chose'
        self.ticket.save()
        self.assertFalse(Notification.objects.exists())


class CitationNoteLeadTests(SoclePassations):
    """NT-03 — être cité dans une note de lead prévient la personne."""

    def setUp(self):
        super().setUp()
        self.lead = Lead.objects.create(
            company=self.company, nom='Lead NT', owner=self.collegue)
        Notification.objects.all().delete()

    def noter(self, body):
        rep = self.api(self.auteur).post(
            f'/api/django/crm/leads/{self.lead.pk}/noter/', {'body': body},
            format='json')
        self.assertEqual(rep.status_code, 201, rep.content)

    def test_le_collegue_cite_recoit_une_ligne(self):
        self.noter('Peux-tu rappeler ce client, @nt-collegue.')
        notif = self.recues(self.collegue, EventType.CHAT_MENTION).get()
        self.assertEqual(notif.link, f'/crm/leads?lead={self.lead.pk}')
        self.assertIn('Lead NT', notif.title)
        self.assertFalse(self.recues(self.tiers).exists())

    def test_ni_soi_meme_ni_une_adresse_de_courriel(self):
        self.noter('@nt-auteur écrire à contact@nt-collegue')
        self.assertFalse(Notification.objects.filter(
            event_type=EventType.CHAT_MENTION).exists())

    def test_qui_ne_peut_pas_ouvrir_le_lead_n_est_ni_cite_ni_propose(self):
        sans_crm = self.compte_role('nt-sanscrm', ['stock_voir'])
        self.noter('Voir avec @nt-sanscrm')
        self.assertFalse(self.recues(sans_crm).exists())
        rep = self.api(self.auteur).get(
            '/api/django/crm/assignable-users/',
            {'permission': 'crm_voir', 'lead': self.lead.pk})
        noms = {ligne['username'] for ligne in rep.data}
        self.assertIn('nt-collegue', noms)
        self.assertNotIn('nt-sanscrm', noms)


class SonPropreGesteTests(SoclePassations):
    """NT-04 — personne n'est prévenu de son propre geste."""

    def creer_lead(self, owner):
        rep = self.api(self.auteur).post(
            '/api/django/crm/leads/',
            {'nom': 'Lead geste', 'owner': owner.pk}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)

    def test_s_assigner_un_lead_n_envoie_rien_a_soi(self):
        self.creer_lead(self.auteur)
        self.assertFalse(
            self.recues(self.auteur, EventType.LEAD_ASSIGNED).exists())

    def test_l_assigner_a_un_autre_le_previent(self):
        self.creer_lead(self.collegue)
        self.assertEqual(
            self.recues(self.collegue, EventType.LEAD_ASSIGNED).count(), 1)

    def test_hors_requete_rien_ne_change(self):
        Lead.objects.create(
            company=self.company, nom='Tâche planifiée', owner=self.auteur)
        self.assertEqual(
            self.recues(self.auteur, EventType.LEAD_ASSIGNED).count(), 1)

    def test_auteur_explicite_et_types_adresses_a_l_auteur(self):
        from apps.notifications.services import notify
        self.assertIsNone(notify(
            self.auteur, EventType.LEAD_ASSIGNED, 'T', auteur=self.auteur))
        self.assertIsNotNone(notify(
            self.auteur, EventType.SECURITY_ALERT, 'T', auteur=self.auteur))


class DevisAccepteTests(SoclePassations):
    """NT-05 — l'acceptation prévient les personnes liées au dossier."""

    def setUp(self):
        super().setUp()
        from apps.installations.models import Installation
        self.commerciale = self.compte('nt-commerciale')
        self.charge = self.compte('nt-charge')
        client = Client.objects.create(company=self.company, nom='Client D')
        lead = Lead.objects.create(
            company=self.company, nom='Lead D', owner=self.commerciale)
        self.devis = Devis.objects.create(
            company=self.company, client=client, lead=lead,
            reference='DEV-NT-1', created_by=self.collegue,
            statut=Devis.Statut.ENVOYE)
        Installation.objects.create(
            company=self.company, client=client, reference='CHT-NT-1',
            devis=self.devis, technicien_responsable=self.charge)
        Notification.objects.all().delete()

    def accepter(self, auteur):
        from unittest import mock
        self.devis.statut = self.devis.Statut.ACCEPTE
        with mock.patch('apps.audit.recorder.current_user',
                        return_value=auteur), \
                mock.patch('core.audit_registry._CURRENT_USER',
                           return_value=auteur):
            self.devis.save()

    def prevenus(self):
        return set(Notification.objects.filter(
            event_type=EventType.DEVIS_ACCEPTED,
            link=f'/ventes/devis?devis={self.devis.pk}',
        ).values_list('recipient__username', flat=True))

    def test_createur_commerciale_et_charge_recoivent_pas_l_auteur(self):
        self.accepter(self.auteur)
        self.assertEqual(
            self.prevenus(), {'nt-collegue', 'nt-commerciale', 'nt-charge'})

    def test_la_commerciale_qui_accepte_ne_se_previent_pas(self):
        self.accepter(self.commerciale)
        self.assertEqual(self.prevenus(), {'nt-collegue', 'nt-charge'})

    def test_un_envoi_rejoue_plus_tard_se_souvient_de_l_auteur(self):
        from core.models import OutboxEvent

        from apps.notifications.signals import EFFET_DEVIS_ACCEPTE, livrer_devis_accepte
        self.accepter(self.commerciale)
        Notification.objects.all().delete()
        livrer_devis_accepte(OutboxEvent.objects.get(
            event_name=EFFET_DEVIS_ACCEPTE))
        self.assertEqual(self.prevenus(), {'nt-collegue', 'nt-charge'})


class SocleRoles(SoclePassations):
    def setUp(self):
        super().setUp()
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        droits = dict(CANONICAL_SYSTEM_ROLES)
        self.directeur = self.compte_role(
            'nt-directeur', droits['Directeur'], 'Directeur')
        self.responsable = self.compte_role(
            'nt-resp', droits['Commercial responsable'],
            'Commercial responsable')
        self.commercial = self.compte_role(
            'nt-commercial', droits['Commercial'], 'Commercial')
        User.objects.filter(pk__in=[
            self.auteur.pk, self.collegue.pk, self.tiers.pk]).delete()


class DestinatairesLiesTests(SocleRoles):
    """NT-06 — les six plus gros types ne visent que les personnes liées."""

    def vises(self, event_type):
        return set(Notification.objects.filter(
            event_type=event_type).values_list('recipient__username', flat=True))

    def lead(self, **extra):
        lead = Lead.objects.create(
            company=self.company, nom='Lead lié', owner=self.commercial,
            **extra)
        return lead

    def test_nouveau_lead_et_devis_ouvert(self):
        from apps.crm.services import notify_devis_opened, notify_new_lead
        lead = self.lead()
        notify_new_lead(lead)
        notify_devis_opened('DEV-1', lead)
        for event_type in (EventType.LEAD_NEW, EventType.DEVIS_OPENED):
            # Le Directeur reste ajouté (décision fondateur) : à son résumé.
            self.assertEqual(
                self.vises(event_type), {'nt-commercial', 'nt-directeur'})
        self.assertEqual(self.vises(EventType.LEAD_ASSIGNED), {'nt-commercial'})
        self.assertFalse(self.recues(self.responsable).exists())

    def test_le_superieur_direct_est_lie(self):
        from apps.crm.services import notify_new_lead
        self.commercial.supervisor = self.responsable
        self.commercial.save()
        notify_new_lead(self.lead())
        self.assertIn('nt-resp', self.vises(EventType.LEAD_NEW))

    def test_un_lead_sans_responsable_previent_l_equipe(self):
        from apps.crm.services import notify_new_lead
        lead = Lead.objects.create(company=self.company, nom='Orphelin')
        notify_new_lead(lead)
        self.assertEqual(
            self.vises(EventType.LEAD_NEW), {'nt-resp', 'nt-directeur'})

    def test_appareil_suspect_stock_bas_et_recapitulatif(self):
        from apps.crm.visites import _destinataires_des_leads
        from apps.notifications.digests import _recipients
        from apps.notifications.services import resolve_recipients
        self.assertEqual(
            {u.username for u in _destinataires_des_leads(
                self.company, [self.lead().pk])},
            {'nt-commercial', 'nt-directeur'})
        self.assertEqual(list(resolve_recipients(
            self.company, EventType.STOCK_LOW)), [self.directeur])
        self.assertEqual(_recipients(self.company), [self.directeur])

    def test_la_ligne_dit_le_dossier_qui_a_fait_quoi_et_la_valeur(self):
        # NT-11 — les six plus gros types, dont un nom en arabe.
        from apps.crm.models import VisiteExterne
        from apps.crm.services import notify_devis_opened, notify_new_lead
        from apps.crm.visites import detecter_concurrent
        from apps.notifications.digests import daily_digest
        from apps.notifications.gabarit import sous_le_seuil
        from core import audit_registry
        from unittest import mock

        with mock.patch.object(
                audit_registry, '_CURRENT_USER', lambda: self.responsable):
            lead = self.lead(prenom='كريم', ville='Fès', canal=Lead.Canal.TELEPHONE)
        autre = self.lead(ville='Salé')
        notify_new_lead(lead)
        notify_devis_opened('DEV-1', lead)
        for fiche in (lead, autre):
            VisiteExterne.objects.create(
                company=self.company, lead=fiche, appareil_id='appareil-9',
                point=VisiteExterne.Point.PROPOSITION)
        detecter_concurrent(self.company, appareil_id='appareil-9')
        with mock.patch('apps.notifications.digests.is_jour_ouvre',
                        return_value=True), mock.patch(
                            'apps.notifications.digests.jour_de_la_semaine',
                            return_value=False):
            daily_digest()

        def ligne(event_type):
            n = Notification.objects.filter(event_type=event_type).earliest('pk')
            return n.objet, n.phrase, n.auteur
        self.assertEqual(ligne(EventType.LEAD_ASSIGNED), (
            'كريم Lead lié, Fès', 'nt-resp vous confie ce prospect.',
            self.responsable))
        self.assertEqual(ligne(EventType.LEAD_NEW)[:2], (
            'كريم Lead lié, Fès', 'Nouvelle demande, canal : Téléphone.'))
        self.assertEqual(ligne(EventType.DEVIS_OPENED)[1],
                         "Le client vient d'ouvrir le devis DEV-1.")
        self.assertIn('de 2 prospects en 30 jours',
                      ligne(EventType.VISITEUR_CONCURRENT_SUSPECTE)[1])
        self.assertTrue(ligne(EventType.DIGEST)[1])
        self.assertEqual(
            sous_le_seuil([{'nom': 'Câble 6 mm²', 'disponible': 3,
                            'seuil_alerte': 10}]),
            ('Câble 6 mm²', 'Stock : 3, seuil : 10.'))

    def test_le_stock_bas_previent_qui_tient_le_magasin(self):
        from apps.notifications.destinataires import ROLE_MAGASINIER
        from apps.notifications.services import resolve_recipients
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        magasinier = self.compte_role(
            'nt-magasinier', dict(CANONICAL_SYSTEM_ROLES)[ROLE_MAGASINIER],
            ROLE_MAGASINIER)
        self.assertEqual(
            set(resolve_recipients(self.company, EventType.STOCK_LOW)),
            {magasinier, self.directeur})
        self.assertNotIn(magasinier, resolve_recipients(
            self.company, EventType.DEVIS_EXPIRED))
        # Sans Directeur, le magasin est toujours prévenu.
        User.objects.filter(pk=self.directeur.pk).update(is_active=False)
        self.assertIn(magasinier, resolve_recipients(
            self.company, EventType.STOCK_LOW))


class AccesTermineTests(SocleRoles):
    """D1 — un accès terminé hier : plus rien ne sort pour cette personne, et
    ce qui n'attendait qu'elle va à qui répond de la société."""

    def setUp(self):
        super().setUp()
        self.fin(self.commercial)
        for canal, rend in (('email', True), ('webpush', 1)):
            envoi = mock.patch(
                f'apps.notifications.services._dispatch_{canal}',
                return_value=rend)
            setattr(self, canal, envoi.start())
            self.addCleanup(envoi.stop)

    def fin(self, compte, jours=-1):
        compte.acces_jusquau = timezone.localdate() + datetime.timedelta(
            days=jours)
        compte.save(update_fields=['acces_jusquau'])

    def sortis(self):
        """Les comptes qu'un e-mail ou un push a visés."""
        return {appel.args[0].username for appel in
                self.email.call_args_list + self.webpush.call_args_list}

    def prevenir(self, user, event_type=EventType.LEAD_NEW):
        with self.captureOnCommitCallbacks(execute=True):
            return notify(user, event_type, 'Karim Bennani attend',
                          link='/crm/leads?lead=7', company=self.company,
                          respect_quiet_hours=False)

    def test_rien_ne_sort_de_l_application(self):
        self.prevenir(self.commercial)
        self.assertEqual(self.sortis(), set())
        self.fin(self.commercial, jours=0)  # son dernier jour
        self.prevenir(self.commercial)
        self.assertEqual(self.sortis(), {'nt-commercial'})

    def test_ni_ce_que_la_nuit_retenait_ni_un_envoi_a_reprendre(self):
        from apps.notifications.envois import relayer
        retenue = self.prevenir(self.commercial)
        Notification.objects.filter(pk=retenue.pk).update(
            programmee_pour=timezone.now())
        reprise = self.prevenir(self.commercial)
        Notification.objects.filter(pk=reprise.pk).update(
            envois={}, created_at=timezone.now() - datetime.timedelta(
                minutes=30))
        with self.captureOnCommitCallbacks(execute=True):
            livrer_notifications_differees()
            relayer()
        self.assertEqual(self.sortis(), set())

    def test_ni_un_prospect_confie_juste_avant_la_fin(self):
        self.fin(self.commercial, jours=0)
        Lead.objects.create(
            company=self.company, nom='X', owner=self.commercial)
        ligne = self.recues(self.commercial, EventType.LEAD_ASSIGNED).get()

        def envoyer():
            return regroupement.envoyer(
                ligne.pk, ligne.created_at.isoformat())
        self.assertTrue(envoyer())
        self.fin(self.commercial)
        self.assertFalse(envoyer())

    def test_la_garantie_de_son_chantier_va_aux_responsables(self):
        from apps.notifications.sweeps import _notify_user_or_managers
        _notify_user_or_managers(
            self.commercial, self.company, EventType.WARRANTY_EXPIRING,
            'Garantie bientôt expirée', '', '/equipements')
        self.assertEqual(
            set(Notification.objects.values_list(
                'recipient__username', flat=True)),
            {'nt-directeur', 'nt-resp'})

    def test_une_regle_vers_cette_seule_personne_va_aux_responsables(self):
        from apps.notifications.models import NotificationRoutingRule
        from apps.notifications.services import resolve_recipients
        regle = NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.APPROVAL_REQUESTED,
            target_user=self.commercial)

        def vises():
            return {u.username for u in resolve_recipients(
                self.company, regle.event_type)}
        self.assertEqual(vises(), {'nt-directeur', 'nt-resp'})
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=regle.event_type,
            target_user=self.responsable)
        self.assertEqual(vises(), {'nt-resp'})

    def test_les_listes_de_la_societe_ne_la_citent_plus(self):
        from apps.notifications.selectors import utilisateurs_internes_actifs
        from apps.notifications.tasks import _admins_rh
        self.assertEqual(
            set(utilisateurs_internes_actifs(self.company)),
            {self.directeur, self.responsable})
        self.fin(self.directeur)
        self.assertNotIn(self.directeur, _admins_rh(self.company))

    def test_le_resume_d_un_directeur_parti_ne_part_pas(self):
        self.prevenir(self.directeur, EventType.STOCK_LOW)
        attente = resume_directeur.destinataires_en_attente
        self.assertEqual(attente(self.company), [self.directeur])
        self.fin(self.directeur)
        self.assertEqual(attente(self.company), [])

    def test_le_devis_de_deux_personnes_parties_va_au_directeur(self):
        from apps.notifications.destinataires import personnes_du_devis
        from apps.notifications.services import destinataire_actif
        lead = Lead.objects.create(
            company=self.company, nom='X', owner=self.commercial)
        devis = Devis.objects.create(
            company=self.company, reference='DEV-FIN-1', lead=lead,
            client=Client.objects.create(company=self.company, nom='C'),
            taux_tva=Decimal('20'), created_by=self.commercial)
        self.assertEqual(personnes_du_devis(devis), [self.directeur])
        self.assertIsNone(destinataire_actif(self.commercial, lead=lead))
        devis.created_by = self.responsable
        self.assertEqual(personnes_du_devis(devis), [self.responsable])

    def test_ce_qui_l_attendait_monte_sans_la_rappeler(self):
        lead = Lead.objects.create(company=self.company, nom='X')
        Notification.objects.all().delete()
        ligne = notify(
            self.commercial, EventType.LEAD_CALLBACK_REQUESTED, 'À rappeler',
            link=f'/crm/leads?lead={lead.pk}', company=self.company,
            respect_quiet_hours=False)
        Notification.objects.filter(pk=ligne.pk).update(
            created_at=timezone.now() - datetime.timedelta(days=20))
        self.fin(self.responsable)
        self.commercial.supervisor = self.responsable
        self.commercial.save()
        relancer(self.company)
        montee = self.recues(self.directeur).get()
        self.assertIn('est terminé', montee.phrase)
        self.assertFalse(self.recues(self.responsable).exists())

    def test_ni_message_d_accueil_ni_portail(self):
        from rest_framework.exceptions import APIException

        from apps.notifications.serializers import MessageAccueilSerializer
        from apps.notifications.services import notifier_portail_client
        with self.assertRaises(APIException):
            MessageAccueilSerializer().validate_destinataire(self.commercial)
        client = Client.objects.create(company=self.company, nom='C')
        acces = User.objects.create_user(
            username='nt-portail', password='x', company=self.company,
            portee=User.PORTEE_PORTAIL_CLIENT, portail_client_id=client.pk)
        with mock.patch('apps.portail.selectors.compte_portail_client_actif',
                        return_value=True):
            envoyer = [notifier_portail_client(
                self.company, client.pk, EventType.PORTAIL_TICKET_MAJ, 'T')]
            self.fin(acces)
            envoyer.append(notifier_portail_client(
                self.company, client.pk, EventType.PORTAIL_TICKET_MAJ, 'T'))
        self.assertEqual(envoyer, [1, 0])


class EcritureMaisonTests(SimpleTestCase):
    """D2 — l'écriture de la maison ne change jamais un numéro ni un lien."""

    def dire(self, texte, event_type=EventType.WARRANTY_EXPIRING):
        from apps.notifications.gabarit import au_format
        return au_format(event_type, texte)[0].replace('\u202f', ' ').replace(
            '\xa0', ' ')

    def test_numeros_et_liens_restent_tels_quels(self):
        for texte in (
                '(n° série : 2024-05-17)', 'N° de série 1234-56-78',
                '1234-56-78', 'Motif : lot 2026-03-15',
                'Motif : lot 2026-03-15 défectueux', '?q=12.5%25',
                'https://x.ma/?q=12.5%25', '/crm/leads?jour=2026-01-05',
                'Référence client 2026-01-05', 'Référence 2026-99-99',
                'Numéro 2026-02-30', 'Il a écrit "payé le 2026-01-05"',
                '« dit « 2026-01-05 » encore 2026-01-05 »',
                'Solde 1250.505 DH', 'FAC-2026-12-31'):
            self.assertEqual(self.dire(texte), texte)

    def test_un_texte_sans_fin_n_est_relu_qu_au_debut(self):
        self.assertEqual(len(self.dire('motif 12 ' * 5000)), 2000)

    def test_vraies_dates_et_montants_sont_ecrits(self):
        for recu, lu in (
                ('Prévue le 2026-01-05.', 'Prévue le 05/01/2026.'),
                ('Lot reçu le 2026-01-05', 'Lot reçu le 05/01/2026'),
                ('Réf. FAC-12, échéance 2026-01-05',
                 'Réf. FAC-12, échéance 05/01/2026'),
                ('2026-01-05 : pose', '05/01/2026 : pose'),
                ('Reste 1250.50 DH', 'Reste 1 250,50 DH'),
                ('Reste 250.00 DH', 'Reste 250 DH'),
                ('Remise de 12.5 %', 'Remise de 12,5 %')):
            self.assertEqual(self.dire(recu), lu)

    def test_l_emetteur_marque_une_valeur_litterale(self):
        from apps.notifications.gabarit import champs_de_ligne, litteral
        marque = litteral('2026-01-05')
        for event_type in (EventType.WARRANTY_EXPIRING,
                           EventType.CHAT_MENTION):
            self.assertEqual(
                self.dire(f'Plaque {marque}.', event_type),
                'Plaque 2026-01-05.')
        self.assertEqual(
            champs_de_ligne(marque, '', None)['objet'], '2026-01-05')


class ResumeDuDirecteurTests(SocleRoles):
    """D-PP-7 — ce qui l'attend sonne, le reste est dans le résumé."""

    def prevenir(self, event_type, user=None, **extra):
        from apps.notifications.services import notify
        return notify(user or self.directeur, event_type, 'Titre',
                      link='/x', **extra)

    def cloche(self, user):
        rep = self.api(user).get('/api/django/notifications/notifications/')
        self.assertEqual(rep.status_code, 200, rep.content)
        lignes = rep.data if isinstance(rep.data, list) else rep.data['results']
        return [ligne['event_type'] for ligne in lignes]

    def test_ce_qui_l_attend_sonne_le_reste_est_masque(self):
        self.prevenir(EventType.APPROVAL_REQUESTED)
        self.prevenir(EventType.DEVIS_OPENED)
        self.prevenir(EventType.DEVIS_OPENED, user=self.commercial)
        self.assertEqual(
            self.cloche(self.directeur), [EventType.APPROVAL_REQUESTED])
        self.assertEqual(self.cloche(self.commercial), [EventType.DEVIS_OPENED])

    def test_les_deux_alertes_de_visiteurs_sonnent_tout_de_suite(self):
        types = {EventType.VISITEUR_CONCURRENT_SUSPECTE,
                 EventType.VISITEUR_APPAREIL_PARTAGE}
        for event_type in types:
            self.prevenir(event_type)
        self.assertEqual(set(self.cloche(self.directeur)), types)

    def test_le_balayage_ne_livre_pas_les_lignes_du_resume(self):
        from apps.notifications.services import livrer_notifications_differees
        self.prevenir(EventType.DEVIS_OPENED)
        self.assertEqual(livrer_notifications_differees(), 0)
        self.assertEqual(self.cloche(self.directeur), [])

    @contextlib.contextmanager
    def un_mardi(self):
        from apps.notifications import digests
        with mock.patch.object(
                digests, 'is_jour_ouvre', return_value=True), \
                mock.patch.object(
                    digests, 'jour_de_la_semaine', return_value=False):
            yield

    def le_plan_du_matin(self, prevues):
        """Le récapitulatif, puis le message du matin de Tâches ; ce que dit
        le premier et ce que le téléphone reçoit du second."""
        from apps.notifications import digests
        self.prevenir(EventType.STOCK_LOW)
        with self.un_mardi(), mock.patch(
                'apps.taches.selectors.journee.compter_journee',
                return_value=prevues):
            digests.daily_digest()
        with mock.patch('apps.notifications.services._dispatch_webpush') \
                as push, self.captureOnCommitCallbacks(execute=True):
            self.prevenir(EventType.TACHES_PLAN_DU_JOUR)
        self.assertEqual(self.recues(
            self.directeur, EventType.TACHES_PLAN_DU_JOUR).filter(
                terminee_le__isnull=True).count(), 1)
        return self.recues(
            self.directeur, EventType.DIGEST).get().body, push.call_count

    def test_le_plan_du_matin_rejoint_le_recapitulatif(self):
        """F6 — dit à 7 h 30, il garde sa ligne et ne sonne plus à 8 h 30."""
        corps, push = self.le_plan_du_matin(3)
        self.assertIn("\n\nTâches : 3 prévues aujourd'hui.", corps)
        self.assertEqual(push, 0)

    def test_le_plan_sonne_si_le_recapitulatif_ne_sonne_plus(self):
        NotificationPreference.objects.create(
            company=self.company, user=self.directeur, push=False,
            email=False, event_type=EventType.DIGEST)
        corps, push = self.le_plan_du_matin(3)
        self.assertIn('Tâches : 3 prévues', corps)
        self.assertEqual(push, 1)

    def test_un_plan_que_le_recapitulatif_n_a_pas_dit_sonne(self):
        corps, push = self.le_plan_du_matin(0)
        self.assertNotIn('Tâches :', corps)
        self.assertEqual(push, 1)

    def test_le_resume_compte_puis_range_les_lignes(self):
        from apps.notifications import digests
        self.prevenir(EventType.DEVIS_OPENED)
        self.prevenir(EventType.DEVIS_OPENED)
        self.prevenir(EventType.STOCK_LOW)
        with self.un_mardi():
            self.assertEqual(digests.daily_digest(), 1)
        resume = self.recues(self.directeur, EventType.DIGEST).get()
        self.assertIsNone(resume.programmee_pour)
        self.assertIn('• 2 × ', resume.body)
        self.assertFalse(self.recues(self.directeur).filter(
            programmee_pour__isnull=False).exists())
        self.assertEqual(self.recues(self.directeur).filter(
            au_resume=True, read=True).count(), 3)

    def test_le_resume_se_rejoue_sur_une_base_d_essai_seulement(self):
        from io import StringIO

        from django.core.management import CommandError, call_command
        with self.assertRaises(CommandError):  # DEBUG est éteint ici
            call_command('rejouer_resume_directeur', self.directeur.username)
        self.assertFalse(self.recues(self.directeur).exists())
        with self.settings(DEBUG=True):
            call_command('rejouer_resume_directeur', self.directeur.username,
                         stdout=StringIO())
        ligne = self.recues(self.directeur, EventType.STOCK_LOW).get()
        self.assertTrue(ligne.au_resume and ligne.read)
        self.assertIsNone(ligne.programmee_pour)
        self.assertEqual(
            self.recues(self.directeur, EventType.DIGEST).count(), 1)

    def test_une_regle_ou_un_recapitulatif_coupe_fait_sonner(self):
        from apps.notifications.models import (
            NotificationPreference, NotificationRoutingRule)
        NotificationRoutingRule.objects.create(
            company=self.company, event_type=EventType.STOCK_LOW,
            target_user=self.directeur, enabled=True)
        self.prevenir(EventType.STOCK_LOW)
        NotificationPreference.objects.create(
            company=self.company, user=self.directeur,
            event_type=EventType.DIGEST, in_app=False)
        self.prevenir(EventType.DEVIS_OPENED)
        self.assertEqual(
            set(self.cloche(self.directeur)),
            {EventType.STOCK_LOW, EventType.DEVIS_OPENED})


class DroitDeVoirTests(SocleRoles):
    """NT-07 — rien sur un objet que la personne n'a pas le droit de voir."""

    def test_sans_le_droit_ventes_aucun_envoi_de_facture(self):
        from apps.notifications.services import notify
        magasin = self.compte_role('nt-magasin', ['stock_voir'])
        self.assertIsNone(notify(magasin, EventType.FACTURE_OVERDUE, 'F'))
        self.assertIsNotNone(notify(magasin, EventType.STOCK_LOW, 'S'))
        self.assertIsNotNone(
            notify(self.commercial, EventType.FACTURE_OVERDUE, 'F'))

    def test_l_administration_ne_se_regle_que_par_l_encadrement(self):
        """Un technicien qui écrit ses interventions n'est pas l'encadrement :
        « Demande d'accès de l'assistance » ne le concerne pas."""
        from apps.notifications.reglages import types_reglables
        technicien = self.compte_role(
            'nt-tech-ecrit', ['installation_voir', 'installation_gerer'])
        self.assertTrue(technicien.is_responsable)
        self.assertNotIn(
            EventType.IMPERSONATION_REQUESTED, types_reglables(technicien))

    def test_la_demande_d_un_client_sur_un_chantier_atteint_son_technicien(
            self):
        from apps.notifications.services import notify
        technicien = self.compte_role('nt-tech', ['installation_voir'])
        type_ = EventType.CLIENT_CONTACT_REQUEST
        self.assertIsNone(
            notify(technicien, type_, 'D', link='/crm/leads?lead=1'))
        self.assertIsNotNone(
            notify(technicien, type_, 'D', link='/chantiers?id=1'))

    def test_le_recapitulatif_ne_montre_que_les_sections_permises(self):
        from unittest import mock

        from apps.notifications import digests
        from apps.notifications.models import NotificationRoutingRule
        magasin = self.compte_role('nt-magasin', ['stock_voir'])
        sav = self.compte_role('nt-sav', ['sav_voir'], 'Essai SAV')
        for user in (magasin, sav):
            NotificationRoutingRule.objects.create(
                company=self.company, event_type=EventType.DIGEST,
                target_user=user, enabled=True)
        with mock.patch.object(digests, 'is_jour_ouvre', return_value=True):
            digests.weekly_digest()
        corps = self.recues(sav, EventType.DIGEST).get().body
        self.assertIn('SAV ouverts', corps)
        self.assertNotIn('Paiements', corps)
        self.assertFalse(self.recues(magasin).exists())

    def test_le_compte_d_approbations_est_le_sien(self):
        from apps.automation.models import (
            ActionType, AutomationApproval, AutomationRule, TriggerType)
        regle = AutomationRule.objects.create(
            company=self.company, nom='R', requires_approval=True,
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL)
        AutomationApproval.objects.create(
            company=self.company, rule=regle, requested_by=self.responsable)

        def compte(user):
            return self.api(user).get(
                '/api/django/notifications/attention-summary/'
            ).data['approbations']
        self.assertEqual(
            [compte(u) for u in (
                self.directeur, self.responsable, self.commercial)],
            [1, 0, 0])

        # NT-21 — la même demande se lit et se décide depuis la cloche.
        url = '/api/django/notifications/approbations-a-moi/'
        self.assertEqual(self.api(self.commercial).get(url).data, [])
        ligne, = self.api(self.directeur).get(url).data
        self.assertEqual(
            (ligne['source'], ligne['libelle']), ('automation', 'R'))
        rep = self.api(self.directeur).post(
            '/api/django/reporting/approbations-en-attente/decider/',
            {'source': ligne['source'], 'id': ligne['id'],
             'decision': 'refuser', 'motif': 'Doublon'}, format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.assertEqual(self.api(self.directeur).get(url).data, [])

    def test_la_cloche_montre_ce_que_la_boite_laisse_decider(self):
        """Une seule règle : les mêmes demandes dans la cloche et la boîte,
        demandes libres et étapes de circuit comprises."""
        from apps.automation.models import ApprovalRequest, ApprovalRequestType
        ApprovalRequest.objects.create(
            company=self.company, demandeur=self.commercial,
            request_type=ApprovalRequestType.objects.create(
                company=self.company, nom='Note de frais'))
        for compte in (self.directeur, self.responsable, self.commercial):
            cloche = self.api(compte).get(
                '/api/django/notifications/approbations-a-moi/').data
            boite = self.api(compte).get(
                '/api/django/reporting/approbations-en-attente/').data
            self.assertEqual(
                sorted((li['source'], li['id']) for li in cloche),
                sorted((li['source'], li['id']) for li in boite['items']
                       if li['peut_decider']))
            self.assertEqual(len(cloche), int(compte == self.directeur))


# Un « à faire » traité depuis sa fiche quitte la cloche et le push
class TraiteesTests(SocleRoles):
    def setUp(self):
        super().setUp()
        self.lead = Lead.objects.create(company=self.company, nom='Essai')
        Notification.objects.all().delete()

    def prevenir(self, user, event_type, link):
        return notify(user, event_type, 'T', link=link, company=self.company)

    def ouvertes(self, user):
        return set(Notification.objects.filter(
            recipient=user, terminee_le__isnull=True,
        ).values_list('event_type', flat=True))

    def activite(self, kind, user):
        return LeadActivity.objects.create(
            company=self.company, lead=self.lead, kind=kind, user=user,
            body='x')

    def test_un_appel_note_sur_la_fiche_termine_la_ligne_chez_tous(self):
        lien = f'/crm/leads?lead={self.lead.pk}'
        for user in (self.commercial, self.directeur):
            self.prevenir(user, EventType.LEAD_NON_CONTACTE, lien)
        self.prevenir(self.commercial, EventType.CHAT_MENTION, lien)
        autre = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE, f'{lien}0')

        self.activite(LeadActivity.Kind.NOTE, self.directeur)
        self.assertIn(EventType.LEAD_NON_CONTACTE, self.ouvertes(self.directeur))
        self.activite(LeadActivity.Kind.APPEL, self.commercial)
        self.assertEqual(self.ouvertes(self.directeur), set())
        self.assertIn(EventType.CHAT_MENTION, self.ouvertes(self.commercial))
        autre.refresh_from_db()
        self.assertIsNone(autre.terminee_le)

    def test_un_chantier_fini_et_une_facture_annulee_quittent_la_liste(self):
        from apps.installations.models import Installation
        from apps.ventes.models import Facture
        client = Client.objects.create(company=self.company, nom='Essai')
        chantier, annule = [Installation.objects.create(
            company=self.company, reference=f'CH-{n}', client=client)
            for n in (22, 23)]
        facture = Facture.objects.create(
            company=self.company, client=client, reference='FAC-22')
        technicien = self.compte_role(
            'nt-tech', ['installation_voir'], 'Technicien')
        Notification.objects.all().delete()
        pose = {EventType.CHANTIER_ASSIGNE, EventType.CHANTIER_DUE}
        a_facturer = {EventType.TRANCHE_A_FACTURER}
        for dossier, user in ((chantier, self.directeur),
                              (annule, technicien)):
            for type_ in sorted(pose | a_facturer):
                self.prevenir(user, type_, f'/chantiers?id={dossier.pk}')
        self.prevenir(self.directeur, EventType.FACTURE_OVERDUE,
                      f'/ventes/factures?facture={facture.pk}')
        du = {EventType.FACTURE_OVERDUE} | a_facturer

        chantier.save()
        self.assertEqual(self.ouvertes(self.directeur), pose | du)
        chantier.statut = Installation.Statut.EN_COURS
        chantier.save()
        self.assertEqual(
            self.ouvertes(self.directeur), {EventType.CHANTIER_DUE} | du)
        chantier.statut = Installation.Statut.CLOTURE
        chantier.save(update_fields=['statut'])
        self.assertEqual(self.ouvertes(self.directeur), du)
        facture.statut = Facture.Statut.ANNULEE
        facture.save(update_fields=['statut'])
        self.assertEqual(self.ouvertes(self.directeur), a_facturer)

        self.assertTrue(pose <= self.ouvertes(technicien))
        annule.annule = True
        annule.save(update_fields=['annule'])
        self.assertFalse(pose & self.ouvertes(technicien))

    def test_une_intervention_partie_ou_annulee_quitte_la_liste(self):
        """SEM-26 — sept interventions faites restaient « À faire »."""
        from apps.installations.models import Installation, Intervention
        chantier = Installation.objects.create(
            company=self.company, reference='CH-26',
            client=Client.objects.create(company=self.company, nom='Essai'))
        partie, annulee, au_depot, restante = [Intervention.objects.create(
            company=self.company, installation=chantier) for _ in range(4)]
        Notification.objects.all().delete()
        for interv in (partie, annulee, au_depot, restante):
            for type_ in (EventType.INTERVENTION_ASSIGNEE,
                          EventType.INTERVENTION_REPLANIFIEE):
                self.prevenir(
                    self.directeur, type_, f'/interventions?id={interv.pk}')
        siennes = self.recues(self.directeur).filter(
            terminee_le__isnull=True).order_by('pk')
        self.assertEqual(  # la dernière dit la nouvelle date
            set(siennes.values_list('event_type', flat=True)),
            {EventType.INTERVENTION_REPLANIFIEE})
        partie.statut = Intervention.Statut.EN_ROUTE
        partie.save(update_fields=['statut'])
        annulee.annulee = True
        annulee.save()
        # « Départ dépôt » horodate, le statut reste « À préparer ».
        au_depot.depart_depot_le = timezone.now()
        au_depot.save(update_fields=['depart_depot_le'])
        restante.statut = Intervention.Statut.PRETE
        restante.save()
        self.assertEqual(
            [ligne.dossier for ligne in siennes.all()],
            [f'intervention:{restante.pk}'])

    def test_une_visite_suit_son_etat(self):
        from apps.visites.models import VisiteTerrain
        visite = VisiteTerrain.objects.create(
            company=self.company, lead=self.lead)
        Notification.objects.all().delete()
        lien = f'/visites/{visite.pk}'
        statut = VisiteTerrain.Statut
        self.prevenir(
            self.directeur, EventType.VISITE_TERRAIN_ASSIGNEE, lien)
        visite.statut = statut.EN_COURS
        visite.save(update_fields=['statut'])
        self.assertEqual(self.ouvertes(self.directeur), set())
        self.prevenir(
            self.directeur, EventType.VISITE_TERRAIN_A_VALIDER, lien)
        visite.statut = statut.TERMINEE
        visite.save()
        self.assertEqual(self.ouvertes(self.directeur),
                         {EventType.VISITE_TERRAIN_A_VALIDER})
        visite.statut = statut.VALIDEE
        visite.save()
        self.assertEqual(self.ouvertes(self.directeur), set())

    def test_un_prospect_retire_quitte_la_liste_de_son_ancien_responsable(self):
        """SEM-05 — ses lignes ouvraient « lead introuvable »."""
        self.lead.owner = self.commercial
        self.lead.save()
        lien = f'/crm/leads?lead={self.lead.pk}'
        for user in (self.commercial, self.directeur):
            self.prevenir(user, EventType.LEAD_NON_CONTACTE, lien)
        self.lead.owner = None
        self.lead.save()
        self.assertEqual(self.ouvertes(self.commercial), set())
        self.assertEqual(
            self.ouvertes(self.directeur), {EventType.LEAD_NON_CONTACTE})

    def test_une_ligne_retenue_par_la_nuit_et_traitee_ne_part_jamais(self):
        retenue = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE,
            f'/crm/leads?lead={self.lead.pk}')
        heure = retenue.created_at + datetime.timedelta(hours=8)
        Notification.objects.filter(pk=retenue.pk).update(
            programmee_pour=heure)
        self.activite(LeadActivity.Kind.WHATSAPP, self.commercial)
        self.assertEqual(livrer_notifications_differees(
            now=heure + datetime.timedelta(hours=1)), 0)

    def test_une_demande_decidee_quitte_la_cloche_des_autres(self):
        from apps.automation.models import (
            ActionType, AutomationApproval, AutomationRule, TriggerType)
        regle = AutomationRule.objects.create(
            company=self.company, nom='R', requires_approval=True,
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL)
        une, deux = (AutomationApproval.objects.create(
            company=self.company, rule=regle) for _ in range(2))
        lignes = Notification.objects.filter(
            event_type=EventType.APPROVAL_REQUESTED,
            terminee_le__isnull=True)
        self.assertEqual(
            set(lignes.values_list('dossier', flat=True)),
            {f'automation:{une.pk}', f'automation:{deux.pk}'})
        une.status = AutomationApproval.Status.APPROVED
        une.save()
        self.assertEqual(
            set(lignes.values_list('dossier', flat=True)),
            {f'automation:{deux.pk}'})

    def test_l_appareil_apprend_ce_qui_attend_encore(self):
        lien = f'/crm/leads?lead={self.lead.pk}'
        due = self.prevenir(self.commercial, EventType.CHAT_MENTION, lien)
        traitee = self.prevenir(
            self.commercial, EventType.LEAD_NON_CONTACTE, lien)
        d_un_autre = self.prevenir(
            self.directeur, EventType.CHAT_MENTION, lien)
        self.activite(LeadActivity.Kind.APPEL, self.commercial)
        api = APIClient()
        api.force_authenticate(self.commercial)
        rep = api.post(f'{CLOCHE}encore-dues/', {
            'ids': [due.pk, traitee.pk, d_un_autre.pk]}, format='json')
        self.assertEqual(rep.data, {'ids': [due.pk]})


# Ce qui se répète tient en une ligne, et un seul push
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

    def arrivee(self, responsable):
        """Un prospect du site, confié dans le même geste ; ses push."""
        from apps.crm.leads_notifications import notify_new_lead
        with mock.patch('apps.notifications.sweeps.envoyer_apres_retouches'
                        '.apply_async') as plus_tard, mock.patch(
                            'apps.notifications.services._dispatch_webpush'
                        ) as push, mock.patch(
                            'apps.notifications.services._dispatch_email'
                        ) as email, \
                self.captureOnCommitCallbacks(execute=True):
            lead = Lead.objects.create(
                company=self.company, nom='Du site', owner=responsable)
            notify_new_lead(lead)
            siens = Notification.objects.filter(
                recipient=responsable, dossier=f'lead:{lead.pk}')
        for appel in plus_tard.call_args_list:
            with mock.patch('apps.notifications.services._dispatch_webpush',
                            push), mock.patch(
                                'apps.notifications.services._dispatch_email',
                                email):
                regroupement.envoyer(*appel.args[0])
        return siens, [
            a.kwargs['notification'].event_type for a in push.call_args_list
            if a.args[0] == responsable], email

    def test_un_prospect_arrive_et_confie_ne_sonne_qu_une_fois(self):
        """SEM-18 — deux lignes du même dossier, un seul push ; l'e-mail
        d'arrivée (MRY3) part toujours."""
        siens, push, email = self.arrivee(self.commercial)
        self.assertEqual(
            set(siens.values_list('event_type', flat=True)),
            {EventType.LEAD_ASSIGNED, EventType.LEAD_NEW})
        self.assertEqual(push, [EventType.LEAD_NEW])
        self.assertIn(self.commercial, [a.args[0] for a in email.call_args_list])

    def test_sans_push_de_l_arrivee_la_passation_sonne(self):
        NotificationPreference.objects.create(
            company=self.company, user=self.commercial, push=False,
            event_type=EventType.LEAD_NEW)
        self.assertEqual(
            self.arrivee(self.commercial)[1], [EventType.LEAD_ASSIGNED])

    def test_le_resume_du_directeur_ne_recompte_pas_ce_qui_a_sonne(self):
        siens, push, _email = self.arrivee(self.directeur)
        # La demande garde sa ligne et son texte (visites du site comprises).
        demande = siens.get(event_type=EventType.LEAD_NEW)
        self.assertIn('Nouvelle demande', demande.phrase)
        self.assertIn('Du site', demande.body)
        self.assertIsNone(demande.programmee_pour)
        self.assertEqual(push, [EventType.LEAD_ASSIGNED])
        self.assertEqual(
            resume_directeur.en_attente(self.directeur, self.company).count(),
            0)

    def attendent(self, combien, push):
        """``combien`` prospects sans premier contact à la même minute ; les
        objets des e-mails partis."""
        with mock.patch('apps.notifications.services._dispatch_webpush',
                        return_value=push), mock.patch(
                            'apps.notifications.services._dispatch_email',
                            return_value=True) as email, \
                self.captureOnCommitCallbacks(execute=True):
            for n in range(combien):
                notify(self.commercial, EventType.PREMIER_CONTACT_DEPASSE,
                       f'Prospect {n} attend', link=f'/crm/leads?lead={n + 1}',
                       company=self.company)
        return [a.args[1] for a in email.call_args_list]

    def test_le_telephone_a_recu_l_alerte_pas_d_email(self):
        """F2 — « attend depuis 5 min » ; les lignes restent."""
        self.assertEqual(self.attendent(4, push=1), [])
        self.assertEqual(self.recues(
            self.commercial, EventType.PREMIER_CONTACT_DEPASSE).filter(
                terminee_le__isnull=True).count(), 4)

    def test_sans_telephone_chaque_email_part(self):
        self.assertEqual(len(self.attendent(3, push=0)), 3)

    def non_contacte(self, numero):
        """(push, e-mails) de « Lead non contacté » pour ce prospect."""
        with mock.patch('apps.notifications.services._dispatch_webpush') \
                as push, mock.patch(
                    'apps.notifications.services._dispatch_email') as email, \
                self.captureOnCommitCallbacks(execute=True):
            notify(self.commercial, EventType.LEAD_NON_CONTACTE,
                   'Lead non contacté', link=f'/crm/leads?lead={numero}',
                   company=self.company)
        return push.call_count, email.call_count

    def test_lead_non_contacte_ne_sonne_pas_une_seconde_fois(self):
        """F3 — la ligne reste ; un prospect jamais annoncé sonne."""
        self.attendent(1, push=1)
        self.assertEqual(self.non_contacte(1), (0, 0))
        self.assertEqual(self.recues(
            self.commercial, EventType.LEAD_NON_CONTACTE).filter(
                terminee_le__isnull=True).count(), 1)
        self.assertEqual(self.non_contacte(2)[0], 1)

    def relancer_des_devis(self, combien):
        with mock.patch('apps.notifications.sweeps.envoyer_apres_retouches'
                        '.apply_async') as plus_tard, \
                self.captureOnCommitCallbacks(execute=True):
            for n in range(combien):
                notify(self.commercial, EventType.DEVIS_NUDGE_DUE,
                       f'Relance {n}', objet=f'Client {n}',
                       link=f'/ventes/devis?devis={n + 1}',
                       company=self.company)
        with mock.patch('apps.notifications.services._is_webpush_configured',
                        return_value=True), mock.patch(
                            'apps.notifications.services._dispatch_webpush',
                            return_value=1) as push, mock.patch(
                                'apps.notifications.services._dispatch_email',
                                return_value=True) as email:
            for appel in plus_tard.call_args_list:
                regroupement.envoyer(*appel.args[0])
            relayer(timezone.now() + datetime.timedelta(minutes=20))
        return push, email

    def test_les_devis_a_relancer_du_matin_en_un_seul_envoi(self):
        """F4 — trois lignes, une sonnerie, sans nom sur l'écran verrouillé."""
        NotificationPreference.objects.create(
            company=self.company, user=self.commercial, push=True, email=True,
            event_type=EventType.DEVIS_NUDGE_DUE)
        push, email = self.relancer_des_devis(3)
        self.assertEqual(
            [a.args[1:] for a in push.call_args_list],
            [('3 devis à relancer',
              'Ouvrez la notification pour voir le dossier.')])
        (envoi,) = email.call_args_list
        self.assertEqual(envoi.args[1:], (
            '3 devis à relancer', '• Client 0\n• Client 1\n• Client 2'))
        self.assertEqual(self.recues(
            self.commercial, EventType.DEVIS_NUDGE_DUE).filter(
                terminee_le__isnull=True,
                envois__push__etat='parti').count(), 3)

    def test_un_seul_devis_a_relancer_garde_son_message(self):
        push, _email = self.relancer_des_devis(1)
        self.assertEqual(
            [a.args[1] for a in push.call_args_list],
            ['Relance de devis à faire'])

    def test_un_envoi_groupe_rate_se_reprend_en_un_seul_envoi(self):
        """Même si la première ligne a été traitée entre-temps."""
        from apps.notifications.envois import prochaine_reprise
        with mock.patch('apps.notifications.envois.empechement',
                        return_value=''), mock.patch(
                            'apps.notifications.services._dispatch_webpush',
                            return_value=0):
            lignes = [notify(
                self.commercial, EventType.DEVIS_NUDGE_DUE, 'R',
                link=f'/ventes/devis?devis={n}', company=self.company)
                for n in (1, 2, 3)]
            groupe.envoyer(lignes, self.commercial, {'push': True})
            for ligne in lignes:
                ligne.refresh_from_db()
            self.assertEqual(
                [prochaine_reprise(ligne) is None for ligne in lignes],
                [False] * 3)
        gestes.terminer(Notification.objects.filter(pk=lignes[0].pk))
        with mock.patch('apps.notifications.envois.empechement',
                        return_value=''), mock.patch(
                            'apps.notifications.services._dispatch_webpush',
                            return_value=1) as push, mock.patch(
                                'apps.notifications.heures.fenetre_de'):
            for minutes in (20, 25, 90):
                relayer(timezone.now() + datetime.timedelta(minutes=minutes))
        self.assertEqual([a.args[1:] for a in push.call_args_list], [
            ('2 devis à relancer',
             'Ouvrez la notification pour voir le dossier.')])

    def test_un_prospect_neuf_rate_n_entre_pas_dans_les_rappels(self):
        """Même envoi raté, à la même seconde : trois prospects, deux rappels."""
        echec = {c: {'etat': 'echec', 'motif': 'refusé', 'le': 'x'}
                 for c in ('push', 'email')}
        neuf, *rappels = [Notification.objects.create(
            company=self.company, recipient=self.commercial, title='P',
            event_type=EventType.LEAD_ASSIGNED, envois=echec, rappels=r)
            for r in (0, 1, 1)]
        self.assertEqual(groupe.ratees_ensemble(neuf), [])
        self.assertEqual(groupe.ratees_ensemble(rappels[0]), rappels)

    def test_un_groupe_rate_garde_l_email_si_une_ligne_ne_l_a_pas_eu(self):
        """La première avait été reportée, son e-mail était parti."""
        le = (timezone.now() - datetime.timedelta(minutes=30)).isoformat()
        for sans_email in (True, False):
            ligne = Notification.objects.create(
                company=self.company, recipient=self.commercial, title='R',
                event_type=EventType.DEVIS_NUDGE_DUE, sans_email=sans_email,
                envois={c: {'etat': 'echec', 'motif': 'refusé', 'le': le}
                        for c in ('push', 'email')})
            Notification.objects.filter(pk=ligne.pk).update(
                created_at=timezone.now() - datetime.timedelta(minutes=30))
        with mock.patch('apps.notifications.envois.empechement',
                        return_value=''), mock.patch(
                            'apps.notifications.services._dispatch_webpush',
                            return_value=0), mock.patch(
                                'apps.notifications.services._dispatch_email',
                                return_value=True) as email, mock.patch(
                                    'apps.notifications.heures.fenetre_de'):
            relayer(timezone.now())
        self.assertEqual([a.args[1] for a in email.call_args_list],
                         ['2 devis à relancer'])

    def test_aucune_relance_due_n_est_plus_envoye(self):
        """F5 — sauf s'il signale des prospects que personne ne suit."""
        from apps.crm.management.commands.notifier_relances_dues import (
            DIGEST_ZERO_TITRE, _ligne_sans_responsable)
        for corps, sonneries in (
                ('Rien.', 0), (_ligne_sans_responsable(2), 1)):
            with mock.patch('apps.notifications.services._dispatch_webpush') \
                    as push, self.captureOnCommitCallbacks(execute=True):
                ligne = notify(
                    self.commercial, EventType.RELANCE_DUE, DIGEST_ZERO_TITRE,
                    body=corps, link='/crm/cockpit', company=self.company)
            self.assertEqual(push.call_count, sonneries)
            self.assertEqual(ligne.terminee_le is None, bool(sonneries))

    def test_un_push_long_est_coupe_entre_deux_mots(self):
        from apps.notifications.gabarit import (
            PUSH_TEXTE_MAX, PUSH_TITRE_MAX, couper, push_discret)
        for type_ in EventType.values:
            titre, texte = push_discret(
                type_, 'mot ' * 90, 'mot ' * 90, rappel=True)
            self.assertLessEqual(len(titre), PUSH_TITRE_MAX, type_)
            self.assertLessEqual(len(texte), PUSH_TEXTE_MAX, type_)
        self.assertEqual(
            couper('Poser les rails demain', 16), 'Poser les rails…')
        self.assertEqual(couper('Poser les rails demain', 14), 'Poser les…')
        self.assertEqual(couper('Anticonstitutionnel', 8), 'Anticon…')

    def test_le_push_d_un_rappel_se_dit_rappel(self):
        """SEM-22 — jamais « nouveau » deux jours après."""
        from apps.notifications.gabarit import push_discret
        titres = [push_discret(EventType.LEAD_ASSIGNED, 'x', 'y', rappel=r)[0]
                  for r in (False, True)]
        self.assertEqual(
            titres, ['Nouveau lead assigné', 'Rappel : Nouveau lead assigné'])

    def test_une_activite_assignee_garde_son_texte_et_part_tout_de_suite(self):
        lead = Lead.objects.create(
            company=self.company, nom='Essai', owner=self.commercial)
        with mock.patch('apps.notifications.services._dispatch_webpush') \
                as push, self.captureOnCommitCallbacks(execute=True):
            notify(self.commercial, EventType.LEAD_ASSIGNED,
                   'Salma vous a assigné une activité', body='Rappeler',
                   link=f'/crm/leads?lead={lead.pk}', company=self.company)
        self.assertEqual(push.call_args.kwargs['notification'].body, 'Rappeler')
        self.assertEqual(
            sorted(Notification.objects.values_list('title', flat=True)),
            ['Nouveau lead assigné', 'Salma vous a assigné une activité'])


class SansSuiteTests(SocleRoles):
    """NT-41 — rappel, puis le niveau au-dessus ; un acte arrête la suite."""
    LUNDI = datetime.datetime(
        2026, 9, 28, 10, tzinfo=_CASABLANCA)

    def setUp(self):
        super().setUp()
        self.commercial.supervisor = self.responsable
        self.commercial.save()
        with frozen(self.LUNDI):
            self.lead = Lead.objects.create(
                company=self.company, nom='Essai', owner=self.commercial)

    def le(self, jours):
        """Le balayage du ``jours``-ième jour après lundi, rejoué deux fois."""
        instant = self.LUNDI + datetime.timedelta(days=jours)
        with frozen(instant), mock.patch(
                'apps.notifications.services._dispatch_webpush') as push, \
                mock.patch('apps.notifications.sweeps.envoyer_apres_retouches'
                           '.apply_async') as plus_tard:
            with self.captureOnCommitCallbacks(execute=True):
                faits = relancer(self.company, instant)
                self.assertEqual(relancer(self.company, instant), 0)
            for appel in plus_tard.call_args_list:
                regroupement.envoyer(*appel.args[0])
        return faits, [appel.args[0] for appel in push.call_args_list]

    def appeler(self):
        LeadActivity.objects.create(
            company=self.company, lead=self.lead, user=self.commercial,
            kind=LeadActivity.Kind.APPEL, body='x')

    def test_rappel_puis_superieur_puis_plus_rien_apres_l_appel(self):
        Notification.objects.update(read=True)  # lire n'est pas agir
        self.assertEqual(self.le(1), (0, []))
        self.assertEqual(self.le(2), (1, [self.commercial]))
        sienne = self.recues(self.commercial).get()
        self.assertEqual((sienne.rappels, sienne.read), (1, False))
        self.assertEqual(self.le(4), (0, []))
        self.assertEqual(self.le(8)[0], 1)  # quatre jours ouvrés plus tard
        montee = self.recues(self.responsable).get()
        self.assertEqual(
            montee.phrase, 'Sans suite chez nt-commercial, déjà rappelé.')
        self.appeler()
        self.assertFalse(Notification.objects.filter(
            terminee_le__isnull=True).exists())
        self.assertEqual(self.le(30), (0, []))

    def test_les_rappels_du_matin_sonnent_une_fois(self):
        """F7 — trois prospects sans suite : trois lignes, un envoi."""
        with frozen(self.LUNDI + datetime.timedelta(minutes=1)):
            for nom in ('Deux', 'Trois'):
                Lead.objects.create(
                    company=self.company, nom=nom, owner=self.commercial)
        Notification.objects.update(read=True)
        self.assertEqual(self.le(2), (3, [self.commercial]))
        self.assertEqual(self.recues(self.commercial).filter(
            rappels=1, read=False).count(), 3)

    def test_un_appel_note_avant_le_rappel_arrete_tout(self):
        self.appeler()
        self.assertEqual(self.le(8), (0, []))

    def test_ce_qui_a_deja_son_rappel_n_en_recoit_pas_un_second(self):
        with frozen(self.LUNDI + datetime.timedelta(hours=1)):
            notify(self.commercial, EventType.PREMIER_CONTACT_DEPASSE, 'T',
                   link=f'/crm/leads?lead={self.lead.pk}',
                   company=self.company)
        self.assertEqual(self.le(8), (0, []))


class EnMasseTests(SocleRoles):
    def test_reaffecter_cinquante_prospects_une_seule_notification(self):
        """NT-49 — cinquante prospects d'un geste : une ligne, un envoi."""
        from apps.crm.models import RelanceEtape
        autre = self.compte('nt-49-autre')
        leads = [Lead.objects.create(
            company=self.company, nom=f'P{i}', owner=autre)
            for i in range(50)]
        for rang, lead in enumerate(leads[:2]):  # « Dossier repris » aussi
            RelanceEtape.objects.create(
                company=self.company, lead=lead, ordre=90 + rang,
                canal='appel', due_date=timezone.localdate())
        with mock.patch('apps.notifications.services._dispatch_webpush') \
                as push, mock.patch(
                    'apps.notifications.sweeps.envoyer_apres_retouches'
                    '.apply_async') as plus_tard, \
                self.captureOnCommitCallbacks(execute=True):
            rep = self.api(self.directeur).post('/api/django/crm/leads/bulk/', {
                'action': 'reassign', 'ids': [lead.pk for lead in leads],
                'owner': self.commercial.pk}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        ligne = self.recues(self.commercial, EventType.LEAD_ASSIGNED).get()
        self.assertEqual((ligne.objet, ligne.link, ligne.dossier),
                         ('50 prospects', '/crm/leads', ''))
        self.assertIn('ces prospects', ligne.phrase)
        push.assert_not_called()
        self.assertEqual(plus_tard.call_count, 1)
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as push:
            self.assertTrue(regroupement.envoyer(
                *plus_tard.call_args.args[0]))
        self.assertEqual(
            push.call_args.kwargs['notification'].body, '50 prospects')

    def test_un_prospect_et_ses_relances_heritees_une_seule_ligne(self):
        """SEM-06 — « Nouveau lead » puis « Dossier repris » disaient le même
        geste deux fois, à la même personne."""
        from apps.crm.models import RelanceEtape
        lead = Lead.objects.create(
            company=self.company, nom='P', owner=self.compte('sem-6'))
        RelanceEtape.objects.create(
            company=self.company, lead=lead, ordre=90, canal='appel',
            due_date=timezone.localdate())
        rep = self.api(self.directeur).post('/api/django/crm/leads/bulk/', {
            'action': 'reassign', 'ids': [lead.pk],
            'owner': self.commercial.pk}, format='json')
        self.assertEqual(rep.status_code, 200, rep.content)
        ligne = self.recues(self.commercial, EventType.LEAD_ASSIGNED).get()
        self.assertRegex(ligne.phrase, r'vous confie ce prospect\. 1 relance')


class RappelDuJourTests(SocleRoles):
    def test_le_rappel_des_relances_du_jour_remplace_celui_de_la_veille(self):
        """SEM-02 — une seule ligne « relances à faire » reste ouverte ; une
        alerte propre à un prospect, du même type, n'est pas touchée."""
        def dire(titre, link='/crm/cockpit'):
            return notify(self.commercial, EventType.RELANCE_DUE, titre,
                          link=link, company=self.company)
        dire('Visite sans retour', '/crm/leads?lead=7')
        dire('1 relance à faire')
        dire('6 relances à faire')
        self.assertEqual(
            sorted(self.recues(self.commercial).filter(
                terminee_le__isnull=True).values_list('title', flat=True)),
            ['6 relances à faire', 'Visite sans retour'])

    def test_le_rappel_du_jour_ne_survit_pas_au_lendemain(self):
        """SEM-17 — relances faites, aucun rappel neuf : celui de la veille
        se termine ; celui du jour, un report et une alerte propre à un
        prospect restent."""
        maintenant = timezone.now()
        hier = maintenant - datetime.timedelta(days=1)

        def dire(titre, quand, link='/crm/cockpit', **champs):
            Notification.objects.create(
                company=self.company, recipient=self.commercial, title=titre,
                event_type=EventType.RELANCE_DUE, link=link, **champs)
            Notification.objects.filter(title=titre).update(created_at=quand)
        dire('Veille', hier)
        dire('Jour', maintenant)
        dire('Reportée', hier, programmee_pour=maintenant)
        dire('Prospect', hier, '/crm/leads?lead=7', dossier='lead:7')
        self.assertEqual(
            terminer_rappels_perimes(self.company, maintenant), 1)
        self.assertEqual(
            sorted(self.recues(self.commercial).filter(
                terminee_le__isnull=True).values_list('title', flat=True)),
            ['Jour', 'Prospect', 'Reportée'])

    def ouvertes(self, user):
        return sorted(self.recues(user).filter(
            terminee_le__isnull=True).values_list('title', flat=True))

    def test_les_messages_de_taches_du_jour_remplacent_ceux_de_la_veille(self):
        """SEM-24 — le Directeur gardait un « Message de 15 h » par jour."""
        for jour in ('lundi', 'mardi'):
            for type_ in (EventType.TACHES_PLAN_DU_JOUR,
                          EventType.TACHES_RELANCE):
                notify(self.directeur, type_, f'{type_.label} {jour}',
                       company=self.company, link='/taches/aujourdhui',
                       respect_quiet_hours=False)
        self.assertEqual(self.ouvertes(self.directeur), sorted(
            f'{type_.label} mardi' for type_ in (
                EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_RELANCE)))

    def test_un_rappel_dont_l_heure_est_passee_se_termine_le_lendemain(self):
        """SEM-25 — « Une tâche à 11 h » d'hier, « Rappel visite » d'hier ;
        la visite qu'un client vient de réserver reste à traiter."""
        for type_, titre in (
                (EventType.TACHES_RAPPEL, 'Rappel'),
                (EventType.APPOINTMENT_REMINDER, 'Rappel visite — Essai'),
                (EventType.APPOINTMENT_REMINDER, 'Visite réservée — Essai')):
            notify(self.commercial, type_, titre, company=self.company,
                   link='/crm/leads?lead=7')
        maintenant = timezone.now()
        terminer_rappels_perimes(self.company, maintenant)
        self.assertEqual(len(self.ouvertes(self.commercial)), 3)
        terminer_rappels_perimes(
            self.company, maintenant + datetime.timedelta(days=1))
        self.assertEqual(
            self.ouvertes(self.commercial), ['Visite réservée — Essai'])

    def test_un_prospect_sans_contact_n_a_qu_une_alerte_par_personne(self):
        """SEM-11 — 5 minutes, 30 minutes, puis chaque jour : une ligne."""
        for event_type in (EventType.PREMIER_CONTACT_DEPASSE,
                           EventType.LEAD_NON_CONTACTE,
                           EventType.LEAD_NON_CONTACTE):
            for user, lead in ((self.commercial, 7), (self.commercial, 8),
                               (self.responsable, 7)):
                notify(user, event_type, 'T', company=self.company,
                       link=f'/crm/leads?lead={lead}')
        self.assertEqual(
            sorted(Notification.objects.filter(
                terminee_le__isnull=True,
                event_type=EventType.LEAD_NON_CONTACTE,
            ).values_list('recipient__username', 'dossier')),
            sorted([(self.commercial.username, 'lead:7'),
                    (self.commercial.username, 'lead:8'),
                    (self.responsable.username, 'lead:7')]))
        self.assertFalse(Notification.objects.filter(
            terminee_le__isnull=True,
            event_type=EventType.PREMIER_CONTACT_DEPASSE).exists())

    def test_un_devis_a_relancer_n_a_que_sa_derniere_relance(self):
        """SEM-23 — « non ouverte » puis « ouverte mais non signée »."""
        for titre, devis in (('Non ouverte', 7), ('Non ouverte', 8),
                             ('Ouverte, appelez', 7)):
            notify(self.commercial, EventType.DEVIS_NUDGE_DUE, titre,
                   company=self.company, link=f'/ventes/devis?devis={devis}')
        self.assertEqual(
            sorted(self.recues(self.commercial).filter(
                terminee_le__isnull=True).values_list('title', 'dossier')),
            [('Non ouverte', 'devis:8'), ('Ouverte, appelez', 'devis:7')])


class RegroupementTests(SocleRoles):
    def setUp(self):
        super().setUp()
        self.lead = Lead.objects.create(
            company=self.company, nom='Essai', owner=self.commercial)
        Notification.objects.all().delete()
        NotificationPreference.objects.create(
            company=self.company, user=self.commercial, push=True,
            event_type=EventType.DEVIS_OPENED)

    def ouvrir(self, fois=1, reference='DEV-1', reprise=True):
        with mock.patch(
                'apps.notifications.services._dispatch_webpush') as push, \
                self.captureOnCommitCallbacks(execute=True):
            for _ in range(fois):
                notify_devis_opened(reference, self.lead, reprise=reprise)
        return [appel for appel in push.call_args_list
                if appel.args[0] == self.commercial]

    def lignes(self):
        return Notification.objects.filter(
            recipient=self.commercial, event_type=EventType.DEVIS_OPENED)

    def test_cinq_ouvertures_en_une_heure_une_ligne_et_un_push(self):
        self.assertEqual(len(self.ouvrir(reprise=False)), 1)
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


# Les gestes d'une personne sur ses notifications : terminer, rouvrir, reporter
class GestesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Gestes Co')
        self.user = get_user_model().objects.create_user(
            username='gestes', password='pw', company=self.company)
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.notif = Notification.objects.create(
            company=self.company, recipient=self.user,
            event_type=EventType.LEAD_ASSIGNED, title='Lead confié')

    def titres(self):
        data = self.api.get(f'{CLOCHE}?vue=a_faire').data
        lignes = data['results'] if isinstance(data, dict) else data
        return [n['title'] for n in lignes]

    def test_termine_quitte_la_cloche_et_se_rouvre(self):
        url = f'{CLOCHE}{self.notif.pk}/'
        self.assertEqual(self.api.post(f'{url}terminer/').status_code, 200)
        self.assertEqual(self.titres(), [])
        compte = self.api.get(f'{CLOCHE}unread-count/').data
        self.assertEqual((compte['unread'], compte['a_faire']), (0, 0))
        self.api.post(f'{url}rouvrir/')
        self.assertEqual(self.titres(), ['Lead confié'])

    def test_reportee_disparait_puis_revient_a_l_heure_dite(self):
        rep = self.api.post(
            f'{CLOCHE}{self.notif.pk}/reporter/', {'report': 'demain'},
            format='json')
        self.assertEqual(rep.status_code, 200, rep.data)
        self.assertEqual(self.titres(), [])
        retour = rep.data['retour']
        avant = retour - datetime.timedelta(minutes=1)
        livrer_notifications_differees(now=avant)
        self.assertEqual(self.titres(), [])
        livrer_notifications_differees(now=retour)
        self.assertEqual(self.titres(), ['Lead confié'])

    def test_une_ligne_reportee_se_retrouve_avec_son_heure(self):
        """Elle quitte « À faire » mais pas l'application : la vue
        « Reportées » dit quand elle revient. Une retenue de nuit, non."""
        retenue = Notification.objects.create(
            company=self.company, recipient=self.user, title='Nuit',
            event_type=EventType.LEAD_ASSIGNED,
            programmee_pour=timezone.now() + datetime.timedelta(hours=9))
        url = f'{CLOCHE}{self.notif.pk}/'
        retour = self.api.post(
            f'{url}reporter/', {'report': 'demain'}, format='json',
        ).data['retour']

        def reportees():
            data = self.api.get(f'{CLOCHE}?vue=reportees').data
            lignes = data['results'] if isinstance(data, dict) else data
            return [n['id'] for n in lignes]
        self.assertEqual(reportees(), [self.notif.pk])
        lue = self.api.get(url)
        self.assertEqual(
            datetime.datetime.fromisoformat(lue.data['programmee_pour']),
            retour)
        self.assertEqual(
            self.api.get(f'{CLOCHE}{retenue.pk}/').status_code, 404)
        self.api.post(f'{url}rouvrir/')
        self.assertEqual(reportees(), [])
        self.assertEqual(self.titres(), ['Lead confié'])

    def test_une_ligne_du_resume_reportee_revient_aussi(self):
        # Déjà annoncée par le résumé de 7 h 30 : lue, masque levé.
        Notification.objects.filter(pk=self.notif.pk).update(
            au_resume=True, read=True)
        retour = self.api.post(
            f'{CLOCHE}{self.notif.pk}/reporter/', {'report': 'demain'},
            format='json').data['retour']
        self.assertEqual(
            list(resume_directeur.en_attente(self.user, self.company)), [])
        livrer_notifications_differees(now=retour)
        self.assertEqual(self.titres(), ['Lead confié'])
        self.notif.refresh_from_db()
        self.assertFalse(self.notif.read)

    def test_un_report_s_annule_mais_jamais_une_retenue_de_nuit(self):
        url = f'{CLOCHE}{self.notif.pk}/'
        self.api.post(f'{url}reporter/', {'report': 'demain'}, format='json')
        self.assertEqual(self.api.post(f'{url}rouvrir/').status_code, 200)
        self.assertEqual(self.titres(), ['Lead confié'])
        Notification.objects.update(
            programmee_pour=timezone.now() + datetime.timedelta(hours=9))
        self.assertEqual(self.api.post(f'{url}rouvrir/').status_code, 404)

    def test_les_choix_suivent_les_heures_de_la_societe(self):
        def choix(*quand):
            return [(c, q.strftime('%d %H:%M')) for c, _l, q in
                    gestes.choix_de_report(self.company, datetime.datetime(
                        *quand, tzinfo=_CASABLANCA))]
        # Mardi 2 mars 2027, le matin ; puis le soir ; puis vendredi après-midi.
        self.assertEqual(choix(2027, 3, 2, 9, 10), [
            ('plus_tard', '02 14:00'), ('demain', '03 08:30'),
            ('semaine', '08 08:30')])
        self.assertEqual(
            [c for c, _q in choix(2027, 3, 2, 18, 30)], ['demain', 'semaine'])
        self.assertEqual(choix(2027, 3, 5, 14, 20)[0], ('plus_tard', '05 17:00'))

    def test_jamais_la_ligne_d_un_autre(self):
        autre = get_user_model().objects.create_user(
            username='gestes2', password='pw', company=self.company)
        self.api.force_authenticate(autre)
        for geste in ('terminer', 'rouvrir', 'reporter'):
            rep = self.api.post(
                f'{CLOCHE}{self.notif.pk}/{geste}/', {'report': 'demain'},
                format='json')
            self.assertEqual(rep.status_code, 404, geste)

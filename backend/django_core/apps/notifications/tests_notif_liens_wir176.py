"""WIR176 — ~17 liens de notification cassés (404) atterrissent enfin.

Chaque site producteur de ``link=`` dans ``signals.py``/``sweeps.py``/
``apps.adminops.impersonation_service`` pointait vers une route INEXISTANTE
côté front (ex. ``/sav/tickets/<pk>``, ``/leads/<pk>``, ``/factures/<pk>``,
``/gestion-projet/projets/<pk>``, ``/automation/approvals/<pk>``,
``/installations/…``, ``/ged/documents/<pk>``,
``/admin/impersonation/<pk>``). Ce module vérifie, par catégorie (calqué sur
``tests_qx12_devis_links.py``), que le ``link`` posé correspond désormais à
une route RÉELLE :
  - ``/sav?id=<pk>``            — TicketsPage (SAV_TICKET_OPENED/RESOLU,
    SAV_EQUIPEMENT_REMPLACE, SAV_TICKET_BREACHING, SAV_ACTIVITE_DUE) ;
  - ``/crm/leads?lead=<pk>``    — LeadsPage (LEAD_ASSIGNED), format préservé
    pour ``sweeps._lead_id_from_link`` ;
  - ``/ventes/factures?facture=<pk>`` — FactureList (FACTURE_PAYEE,
    FACTURE_OVERDUE) ;
  - ``/ventes/bons-commande?q=<référence>`` — BonCommandeList
    (BON_COMMANDE_CREE : sa recherche ne garde que ce bon) ;
  - ``/projets/<pk>``           — route directe `/projets/:id` (PROJET_STATUT_
    CHANGE) ;
  - ``/approbations?source=…``  — boîte unique XKB1, filtrée par la source
    réelle de l'agrégateur (automation/installations/ged) ;
  - ``/equipements`` / ``/sav/contrats`` / ``/chantiers/demandes-achat`` —
    écrans de liste réels (WARRANTY_EXPIRING/MAINTENANCE_DUE/DA_SOUMISE_STALE,
    pas de deep-link vérifié côté page : jamais un paramètre fabriqué) ;
  - ``/chantiers?id=<pk>``      — InstallationsPage (CHANTIER_DUE) ;
  - ``/admin/impersonation``    — ImpersonationConsentement (pas de
    deep-link par id).

CHT7 ajoute trois sites qui pointaient vers ``/installations`` — une route
qu'AUCUN écran ne sert :
  - ``_notifier_chantier_assigne`` (CHANTIER_ASSIGNE, installations/services.py)
    → ``/chantiers?id=<pk>`` ;
  - ``chantier_card`` (installations/selectors.py, partage messagerie) →
    ``/chantiers?id=<pk>`` (pas un ``Notification`` — sélecteur appelé direct) ;
  - ``_notifier_demandeur_decision`` (DA_DECIDEE, installations/views/
    demande_achat.py) → ``/chantiers/demandes-achat`` SANS paramètre : aucun
    écran ne lit ``?demande=`` (DemandesAchatList.jsx ne lit que ``chantier``/
    ``intervention``) — WIR176 interdit un paramètre que rien ne consomme.

CHT9 retague trois sites qui empruntaient ``CHANTIER_DUE`` par facilité (sa
propre clé désormais, doctrine « un EventType = un fait métier ») + le lien
``/interventions?id=<pk>`` (InterventionsPage, lisible depuis CHT8) :
  - ``_notifier_reassignation`` → INTERVENTION_REPLANIFIEE ;
  - ``_notifier_intervention_annulee`` (``annuler_interventions_ouvertes``) →
    INTERVENTION_ANNULEE ;
  - ``notifier_jalon_a_facturer`` → TRANCHE_A_FACTURER,
    ``/chantiers?id=<pk>``.
"""
import re
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from .models import Notification
from .types_evenements import EventType

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def _make_company(name):
    return Company.objects.create(nom=name)


def _make_user(company, username, role_legacy='normal', **kwargs):
    return User.objects.create_user(
        username=username, password='pw', company=company,
        role_legacy=role_legacy, **kwargs)


# ── LEAD_ASSIGNED ─────────────────────────────────────────────────────────

class LeadAssignedLinkTests(TestCase):
    def test_link_lands_on_crm_leads_and_stays_parsable(self):
        from apps.crm.models import Lead
        from .sweeps import _lead_id_from_link

        company = _make_company('Wir176LeadCo')
        owner = _make_user(company, 'wir176-lead-owner')
        lead = Lead.objects.create(company=company, nom='Bennani', owner=owner)

        notif = Notification.objects.get(
            recipient=owner, event_type=EventType.LEAD_ASSIGNED)
        self.assertEqual(notif.link, f'/crm/leads?lead={lead.pk}')
        self.assertNotIn('/leads/' + str(lead.pk), notif.link)
        # Préservé : le format reste extractible par le sweep d'escalade
        # QX31be (`_lead_id_from_link`).
        self.assertEqual(_lead_id_from_link(notif.link), lead.pk)


# ── SAV_TICKET_OPENED / _RESOLU / _EQUIPEMENT_REMPLACE (signals.py) ────────

class SavSignalLinkTests(TestCase):
    def setUp(self):
        self.company = _make_company('Wir176SavCo')
        self.admin = _make_user(self.company, 'wir176-sav-admin', role_legacy='admin')
        self.client_obj = None

    def _client(self):
        from apps.crm.models import Client
        if self.client_obj is None:
            self.client_obj = Client.objects.create(
                company=self.company, nom='ClientWir176Sav')
        return self.client_obj

    def test_ticket_opened_link_lands_on_sav_with_id(self):
        from apps.sav.models import Ticket
        ticket = Ticket.objects.create(
            company=self.company, client=self._client(),
            reference='SAV-WIR176-1', technicien_responsable=self.admin)
        notif = Notification.objects.get(
            recipient=self.admin, event_type=EventType.SAV_TICKET_OPENED)
        self.assertEqual(notif.link, f'/sav?id={ticket.pk}')
        self.assertNotIn('/sav/tickets/', notif.link)

    def test_ticket_resolu_link_lands_on_sav_with_id(self):
        from apps.installations.models import Installation
        from apps.sav.models import Ticket
        from apps.sav.services import emettre_ticket_resolu

        inst = Installation.objects.create(
            company=self.company, reference='CHT-WIR176-1',
            client=self._client())
        ticket = Ticket.objects.create(
            company=self.company, client=self._client(), installation=inst,
            reference='SAV-WIR176-2', statut=Ticket.Statut.EN_COURS,
            technicien_responsable=self.admin, created_by=self.admin)
        Notification.objects.all().delete()

        # `emettre_ticket_resolu` n'émet QUE sur le franchissement RÉEL vers
        # RESOLU (garde sur `ticket.statut` courant) — poser le nouveau
        # statut avant l'appel, comme le fait le vrai appelant (views.py).
        ticket.statut = Ticket.Statut.RESOLU
        ticket.save(update_fields=['statut'])
        emettre_ticket_resolu(
            ticket, company=self.company, user=self.admin,
            ancien_statut=Ticket.Statut.EN_COURS)

        notif = Notification.objects.get(
            recipient=self.admin, event_type=EventType.SAV_TICKET_RESOLU)
        self.assertEqual(notif.link, f'/sav?id={ticket.pk}')
        self.assertNotIn('/sav/tickets/', notif.link)

    def test_equipement_remplace_link_lands_on_sav_with_ticket_id(self):
        from apps.installations.models import Installation
        from apps.sav.models import Equipement, Ticket
        from apps.sav.services import retirer_piece
        from apps.stock.models import Produit

        inst = Installation.objects.create(
            company=self.company, reference='CHT-WIR176-2',
            client=self._client())
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur WIR176', sku='OND-WIR176',
            prix_achat=1000, prix_vente=2000, quantite_stock=Decimal('2'))
        ticket = Ticket.objects.create(
            company=self.company, client=self._client(), installation=inst,
            reference='SAV-WIR176-3', created_by=self.admin)
        Equipement.objects.create(
            company=self.company, produit=onduleur, installation=inst,
            numero_serie='SN-WIR176-1', created_by=self.admin)
        Notification.objects.all().delete()

        retirer_piece(
            company=self.company, ticket=ticket, produit=onduleur,
            quantite=Decimal('1'), numero_serie='SN-WIR176-1',
            destination='retour_fournisseur', user=self.admin)

        notif = Notification.objects.get(
            event_type=EventType.SAV_EQUIPEMENT_REMPLACE)
        self.assertEqual(notif.link, f'/sav?id={ticket.pk}')
        self.assertNotIn('/sav/tickets/', notif.link)


# ── FACTURE_PAYEE / BON_COMMANDE_CREE ──────────────────────────────────────

class FacturePayeeBonCommandeLinkTests(TestCase):
    def setUp(self):
        self.company = _make_company('Wir176FacBcCo')
        self.vendeur = _make_user(self.company, 'wir176-vendeur')
        self.magasinier = _make_user(
            self.company, 'wir176-magasinier', role_legacy='responsable')

    def test_facture_payee_link_lands_on_ventes_factures(self):
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        from core.events import facture_payee

        cl = Client.objects.create(company=self.company, nom='ClientFacWir176')
        facture = Facture.objects.create(
            company=self.company, reference='FAC-WIR176-1', client=cl,
            statut=Facture.Statut.EMISE, created_by=self.vendeur)

        facture_payee.send(
            sender=Facture, instance=facture, company=self.company)

        notif = Notification.objects.get(
            recipient=self.vendeur, event_type=EventType.FACTURE_PAYEE)
        self.assertEqual(notif.link, f'/ventes/factures?facture={facture.pk}')
        self.assertNotIn(f'/factures/{facture.pk}', notif.link)

    def test_bon_commande_cree_link_lands_on_ventes_bons_commande(self):
        from apps.crm.models import Client
        from apps.ventes.models import BonCommande
        from core.events import bon_commande_cree

        cl = Client.objects.create(company=self.company, nom='ClientBcWir176')
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-WIR176-1', client=cl)

        bon_commande_cree.send(
            sender=BonCommande, instance=bc, company=self.company)

        notif = Notification.objects.get(
            recipient=self.magasinier, event_type=EventType.BON_COMMANDE_CREE)
        self.assertEqual(
            notif.link, '/ventes/bons-commande?q=BC-WIR176-1')
        self.assertNotIn('/bons-commande/', notif.link)

    def test_une_approbation_reportee_revient_dans_sa_file(self):
        from .models import SnoozedItem
        from .sweeps import _sweep_reveiller_snoozes_approbations
        SnoozedItem.objects.create(
            company=self.company, user=self.magasinier, source='ged',
            object_id=7, snoozed_until=date.today())
        _sweep_reveiller_snoozes_approbations(self.company)
        self.assertEqual(Notification.objects.get(
            event_type=EventType.SNOOZE_REVEIL).link,
            '/approbations?source=ged')


# ── PROJET_STATUT_CHANGE : APAR43 — récepteur retiré (gestion_projet parqué),
# plus aucun lien à vérifier ; voir tests_apar43_bus_bidirectionnel.

# ── Approbations : automation / installations / ged → boîte unique XKB1 ────

class ApprobationsSourceLinkTests(TestCase):
    def test_automation_approval_link_uses_approbations_source(self):
        from apps.automation.models import (
            ActionType, AutomationApproval, AutomationRule, TriggerType,
        )
        company = _make_company('Wir176AutoCo')
        approver = _make_user(company, 'wir176-auto-approver', role_legacy='admin')
        requester = _make_user(company, 'wir176-auto-requester')
        rule = AutomationRule.objects.create(
            company=company, nom='Règle WIR176',
            trigger_type=TriggerType.DEVIS_ACCEPTED,
            action_type=ActionType.SEND_EMAIL, requires_approval=True)
        AutomationApproval.objects.create(
            company=company, rule=rule, description='Action WIR176',
            requested_by=requester)

        notif = Notification.objects.get(
            recipient=approver, event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notif.link, '/approbations?source=automation')
        self.assertNotIn('/automation/', notif.link)

    def test_installations_demande_achat_link_uses_approbations_source(self):
        from apps.installations.models import DemandeAchat
        company = _make_company('Wir176DaCo')
        approver = _make_user(company, 'wir176-da-approver', role_legacy='admin')
        requester = _make_user(company, 'wir176-da-requester')
        da = DemandeAchat.objects.create(
            company=company, reference='DA-WIR176-1', objet='Onduleurs',
            created_by=requester)
        Notification.objects.all().delete()

        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()

        notif = Notification.objects.get(
            recipient=approver, event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notif.link, '/approbations?source=installations')
        self.assertNotIn('/installations/demandes-achat/', notif.link)

    def test_ged_demande_approbation_link_uses_approbations_source(self):
        from apps.ged import services as ged_services
        from apps.ged.models import Cabinet, Document, Folder

        company = _make_company('Wir176GedCo')
        approver = _make_user(company, 'wir176-ged-approver', role_legacy='admin')
        requester = _make_user(company, 'wir176-ged-requester')
        cabinet = Cabinet.objects.create(company=company, nom='Admin')
        folder = Folder.objects.create(
            company=company, cabinet=cabinet, nom='Dossier WIR176')
        doc = Document.objects.create(
            company=company, folder=folder, nom='Contrat WIR176')

        ged_services.request_review(doc, user=requester)

        notif = Notification.objects.get(
            recipient=approver, event_type=EventType.APPROVAL_REQUESTED)
        self.assertEqual(notif.link, '/approbations?source=ged')
        self.assertNotIn('/ged/documents/', notif.link)


# ── CHT7 — CHANTIER_ASSIGNE / chantier_card / DA_DECIDEE (installations) ──

class ChantierAssigneLinkTests(TestCase):
    def test_link_lands_on_chantiers_with_id(self):
        from apps.crm.models import Client
        from apps.installations.services import create_installation_from_devis
        from apps.ventes.models import Devis

        company = _make_company('Wir176ChtAssCo')
        tech = _make_user(company, 'wir176-cht-tech', role_legacy='responsable')
        cl = Client.objects.create(
            company=company, nom='ClientChtAssigne',
            email='wir176-cht@example.invalid')
        devis = Devis.objects.create(
            company=company, reference='DEV-WIR176-CHTASS-1', client=cl,
            statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20'),
            mode_installation='residentiel')

        with self.captureOnCommitCallbacks(execute=True):
            inst, created = create_installation_from_devis(devis, tech, company)
        self.assertTrue(created)

        notif = Notification.objects.get(
            recipient=tech, event_type=EventType.CHANTIER_ASSIGNE)
        self.assertEqual(notif.link, f'/chantiers?id={inst.pk}')
        self.assertNotIn(f'/installations?installation={inst.pk}', notif.link)


class ChantierCardLinkTests(TestCase):
    def test_card_url_lands_on_chantiers_with_id(self):
        from apps.installations.models import Installation
        from apps.installations.selectors import chantier_card

        company = _make_company('Wir176ChtCardCo')
        chantier = Installation.objects.create(
            company=company, reference='CHT-WIR176-CARD-1')

        card = chantier_card(chantier.pk, company)
        self.assertEqual(card['url'], f'/chantiers?id={chantier.pk}')
        self.assertNotIn(f'/installations/{chantier.pk}', card['url'])


class DaDecideeLinkTests(TestCase):
    def setUp(self):
        self.company = _make_company('Wir176DaDecideeCo')
        self.demandeur = _make_user(self.company, 'wir176-da-demandeur')
        self.approbateur = _make_user(
            self.company, 'wir176-da-appro', role_legacy='admin')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.approbateur)}')

    def _demande(self):
        from apps.installations.models import DemandeAchat
        return DemandeAchat.objects.create(
            company=self.company, reference='DA-WIR176-DECIDEE-1',
            objet='Câbles WIR176', statut=DemandeAchat.Statut.SOUMISE,
            created_by=self.demandeur)

    def test_approuver_link_ouvre_la_demande(self):
        """SEM-03 — l'écran des demandes lit `?da=` depuis NT-08."""
        da = self._demande()
        r = self.api.post(
            f'/api/django/installations/demandes-achat/{da.id}/approuver/')
        self.assertEqual(r.status_code, 200, r.data)
        notif = Notification.objects.get(
            recipient=self.demandeur, event_type=EventType.DA_DECIDEE)
        self.assertEqual(notif.link, f'/chantiers/demandes-achat?da={da.id}')


# ── CHT9 — INTERVENTION_REPLANIFIEE / _ANNULEE / TRANCHE_A_FACTURER ───────

class InterventionReplanifieeLinkTests(TestCase):
    def test_link_lands_on_interventions_with_id(self):
        from apps.installations.models import Installation, Intervention
        from apps.installations.services import _notifier_reassignation

        company = _make_company('Wir176ReplanCo')
        tech = _make_user(company, 'wir176-replan-tech', role_legacy='responsable')
        inst = Installation.objects.create(
            company=company, reference='CHT-WIR176-REPLAN-1')
        interv = Intervention.objects.create(
            company=company, installation=inst,
            type_intervention=Intervention.Type.CONTROLE, technicien=tech)

        with self.captureOnCommitCallbacks(execute=True):
            _notifier_reassignation(interv, tech)

        notif = Notification.objects.get(
            recipient=tech, event_type=EventType.INTERVENTION_REPLANIFIEE)
        self.assertEqual(notif.link, f'/interventions?id={interv.pk}')
        self.assertNotEqual(notif.event_type, EventType.CHANTIER_DUE)


class InterventionAnnuleeLinkTests(TestCase):
    def test_link_lands_on_interventions_with_id(self):
        from apps.installations.models import Installation, Intervention
        from apps.installations.services import annuler_interventions_ouvertes

        company = _make_company('Wir176AnnuleeCo')
        tech = _make_user(company, 'wir176-annulee-tech', role_legacy='responsable')
        admin = _make_user(company, 'wir176-annulee-admin', role_legacy='admin')
        inst = Installation.objects.create(
            company=company, reference='CHT-WIR176-ANNULEE-1')
        interv = Intervention.objects.create(
            company=company, installation=inst,
            type_intervention=Intervention.Type.CONTROLE, technicien=tech)

        annuler_interventions_ouvertes(inst, admin)

        notif = Notification.objects.get(
            recipient=tech, event_type=EventType.INTERVENTION_ANNULEE)
        self.assertEqual(notif.link, f'/interventions?id={interv.pk}')


class TrancheAFacturerLinkTests(TestCase):
    def test_link_lands_on_chantiers_with_id(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation, JalonProjet
        from apps.installations.services import notifier_jalon_a_facturer
        from apps.ventes.models import Devis

        company = _make_company('Wir176TrancheCo')
        resp = _make_user(company, 'wir176-tranche-resp', role_legacy='responsable')
        cl = Client.objects.create(company=company, nom='ClientTranche')
        devis = Devis.objects.create(
            company=company, reference='DEV-WIR176-TRANCHE-1', client=cl,
            statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'))
        inst = Installation.objects.create(
            company=company, reference='CHT-WIR176-TRANCHE-1', client=cl,
            devis=devis)
        jalon = JalonProjet.objects.create(
            company=company, installation=inst, phase=JalonProjet.Phase.POSE,
            libelle='Pose', tranche_echeancier=JalonProjet.TRANCHE_ACOMPTE,
            atteint=True)

        notifier_jalon_a_facturer(jalon, resp)

        notif = Notification.objects.get(
            recipient=resp, event_type=EventType.TRANCHE_A_FACTURER)
        self.assertEqual(notif.link, f'/chantiers?id={inst.pk}')


# ── Impersonation ────────────────────────────────────────────────────────

class ImpersonationLinkTests(TestCase):
    def test_link_lands_on_admin_impersonation(self):
        from apps.adminops import impersonation_service

        tenant = _make_company('Wir176ImpCo')
        admin = _make_user(tenant, 'wir176-imp-admin', role_legacy='admin')
        cible = _make_user(tenant, 'wir176-imp-cible')
        support = User.objects.create_user(
            username='wir176-imp-support', password='pw',
            is_taqinor_support=True)

        demande = impersonation_service.demander_impersonation(
            utilisateur_cible=cible, initiee_par=support,
            motif='Diagnostic WIR176')

        notif = Notification.objects.get(
            recipient=admin, event_type=EventType.IMPERSONATION_REQUESTED)
        self.assertEqual(notif.link, '/admin/impersonation')
        self.assertNotIn(f'/admin/impersonation/{demande.pk}', notif.link)


# ── Sweeps (sweeps.py) — WARRANTY_EXPIRING / MAINTENANCE_DUE / SAV_TICKET_
#    BREACHING / CHANTIER_DUE / FACTURE_OVERDUE / DA_SOUMISE_STALE /
#    SAV_ACTIVITE_DUE ─────────────────────────────────────────────────────

class SweepLinkTests(TestCase):
    def setUp(self):
        self.company = _make_company('Wir176SweepCo')
        self.manager = _make_user(
            self.company, 'wir176-sweep-mgr', role_legacy='admin')

    def test_warranty_expiring_link_lands_on_equipements_list(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from .sweeps import _sweep_warranty_expiring

        cl = Client.objects.create(company=self.company, nom='ClientWarranty')
        chantier = Installation.objects.create(
            company=self.company, client=cl, reference='CH-WIR176-WARR',
            statut=Installation.Statut.CLOTURE)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur Warranty', prix_vente=0)
        Equipement.objects.create(
            company=self.company, produit=produit, installation=chantier,
            statut=Equipement.Statut.EN_SERVICE,
            date_fin_garantie=date.today() + timedelta(days=30))

        _sweep_warranty_expiring(self.company)
        notif = Notification.objects.get(event_type=EventType.WARRANTY_EXPIRING)
        self.assertEqual(notif.link, '/equipements')
        self.assertNotIn('/sav/equipements/', notif.link)

    def test_maintenance_due_link_lands_on_sav_contrats(self):
        from apps.crm.models import Client
        from apps.sav.models import ContratMaintenance
        from .sweeps import _sweep_maintenance_due

        cl = Client.objects.create(company=self.company, nom='ClientMaint')
        ContratMaintenance.objects.create(
            company=self.company, client=cl,
            date_debut=date.today() - timedelta(days=400), actif=True,
            periodicite='annuel')

        _sweep_maintenance_due(self.company)
        notif = Notification.objects.get(event_type=EventType.MAINTENANCE_DUE)
        self.assertEqual(notif.link, '/sav/contrats')
        self.assertNotIn('/sav/maintenances/', notif.link)

    def test_sav_breaching_link_lands_on_sav_with_id(self):
        from apps.crm.models import Client
        from apps.sav.models import Ticket
        from .sweeps import _sweep_sav_breaching

        from apps.sav.models import SavSlaSettings
        sla = SavSlaSettings.get(self.company)  # ASAV20 — SLA activé requis
        sla.sla_breach_enabled = True
        sla.save()
        cl = Client.objects.create(company=self.company, nom='ClientBreach')
        ticket = Ticket.objects.create(
            company=self.company, client=cl, reference='T-WIR176-BREACH',
            statut=Ticket.Statut.NOUVEAU,
            date_ouverture=date.today() - timedelta(days=10),
            sla_due_at=date.today() - timedelta(days=3))

        _sweep_sav_breaching(self.company)
        notif = Notification.objects.get(
            event_type=EventType.SAV_TICKET_BREACHING)
        self.assertEqual(notif.link, f'/sav?id={ticket.pk}')
        self.assertNotIn('/sav/tickets/', notif.link)

    def test_chantier_due_link_lands_on_chantiers_with_id(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from .sweeps import _sweep_chantier_due

        cl = Client.objects.create(company=self.company, nom='ClientChantierDue')
        chantier = Installation.objects.create(
            company=self.company, client=cl, reference='CH-WIR176-DUE',
            statut=Installation.Statut.SIGNE,
            date_pose_prevue=date.today() + timedelta(days=5))

        _sweep_chantier_due(self.company)
        notif = Notification.objects.get(event_type=EventType.CHANTIER_DUE)
        self.assertEqual(notif.link, f'/chantiers?id={chantier.pk}')
        self.assertNotIn('/installations/', notif.link)

    def test_facture_overdue_link_lands_on_ventes_factures(self):
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        from .sweeps import _sweep_facture_overdue

        cl = Client.objects.create(company=self.company, nom='ClientOverdue')
        facture = Facture.objects.create(
            company=self.company, client=cl, reference='FA-WIR176-OV',
            statut=Facture.Statut.EMISE, montant_ttc=Decimal('1200'),
            date_echeance=date.today() - timedelta(days=10),
            created_by=self.manager)

        _sweep_facture_overdue(self.company)
        notif = Notification.objects.get(event_type=EventType.FACTURE_OVERDUE)
        self.assertEqual(notif.link, f'/ventes/factures?facture={facture.pk}')
        self.assertNotIn(f'/ventes/factures/{facture.pk}', notif.link)

    def test_da_soumise_stale_link_lands_on_chantiers_demandes_achat(self):
        from apps.installations.models import DemandeAchat
        from .sweeps import _sweep_da_soumise_stale

        da = DemandeAchat.objects.create(
            company=self.company, reference=f'DA-{MONTH}-9001',
            objet='câbles WIR176', statut=DemandeAchat.Statut.SOUMISE,
            created_by=self.manager)
        vieux = timezone.now() - timedelta(days=5)
        DemandeAchat.objects.filter(pk=da.pk).update(date_modification=vieux)

        _sweep_da_soumise_stale(self.company)
        notif = Notification.objects.get(event_type=EventType.DA_SOUMISE_STALE)
        self.assertEqual(notif.link, f'/chantiers/demandes-achat?da={da.pk}')
        self.assertNotIn('/installations/demandes-achat', notif.link)

    def test_sav_activite_due_link_lands_on_sav_with_id(self):
        from apps.crm.models import Client
        from apps.sav.models import Ticket, TicketActiviteAFaire
        from .sweeps import _sweep_sav_activite_due

        cl = Client.objects.create(company=self.company, nom='ClientTAFWir176')
        ticket = Ticket.objects.create(
            company=self.company, client=cl, reference='T-WIR176-TAF',
            statut=Ticket.Statut.NOUVEAU, date_ouverture=date.today())
        TicketActiviteAFaire.objects.create(
            company=self.company, ticket=ticket, type='appel',
            titre='Rappeler le client WIR176',
            echeance=date.today() - timedelta(days=1), fait=False)

        _sweep_sav_activite_due(self.company)
        notif = Notification.objects.get(event_type=EventType.SAV_ACTIVITE_DUE)
        self.assertEqual(notif.link, f'/sav?id={ticket.pk}')
        self.assertNotIn('/sav/tickets/', notif.link)


RACINE = Path(__file__).resolve().parents[4]
FRONT = RACINE / 'frontend' / 'src'
BACK = RACINE / 'backend' / 'django_core'
LIEN_EMIS = re.compile(
    r"""\b(?:link|lien|lien_[a-z]+)\s*=\s*\(?\s*f?(['"])(/[^'"]*)""")


def _routes_du_front():
    fichiers = [*FRONT.glob('features/*/module.config.jsx'),
                FRONT / 'router' / 'index.jsx']
    chemins = set()
    for fichier in fichiers:
        chemins.update(re.findall(
            r"""path:\s*['"](/[^'"]*)""", fichier.read_text('utf-8')))
    return [re.compile('^' + re.sub(r':[A-Za-z]+', '[^/]+', chemin) + '/?$')
            for chemin in chemins]


def _liens_emis():
    """{lien type: fichier} de tous les ``link=``/``lien=`` du backend."""
    emis = {}
    for dossier in ('apps', 'core', 'authentication'):
        for fichier in (BACK / dossier).rglob('*.py'):
            if 'migrations' in fichier.parts or 'test' in str(
                    fichier.relative_to(BACK)):
                continue
            for _, lien in LIEN_EMIS.findall(fichier.read_text('utf-8')):
                lien = re.sub(r'\{[^}]*\}?', '1', lien).replace('%d', '1')
                emis[lien] = str(fichier.relative_to(BACK))
    return emis


class LiensVersUnEcranTests(SimpleTestCase):
    """NT-08 / NT-09 — aucun lien ne mène à « Page introuvable »."""

    def setUp(self):
        routes = _routes_du_front()
        self.existe = lambda lien: any(
            route.match(lien.split('?')[0]) for route in routes)

    def test_chaque_lien_emis_a_une_route(self):
        from .liens import normaliser
        emis = _liens_emis()
        self.assertGreater(len(emis), 50)
        morts = {lien: fichier for lien, fichier in emis.items()
                 if normaliser(lien) and not self.existe(normaliser(lien))}
        self.assertEqual(morts, {})

    def test_chaque_type_sans_lien_a_une_destination(self):
        from .liens import DESTINATIONS, SANS_PAGE
        self.assertEqual(
            set(EventType.values) - set(DESTINATIONS) - SANS_PAGE, set())
        self.assertEqual(set(DESTINATIONS) & SANS_PAGE, set())
        self.assertEqual(
            [d for d in DESTINATIONS.values() if not self.existe(d)], [])

    def test_la_fiche_s_ouvre_a_l_onglet_du_geste(self):
        from .liens import lien_a_ouvrir
        cas = {
            (EventType.CHANTIER_MATERIEL_CONFIRME, '/chantiers?id=7'):
                '/chantiers?id=7&onglet=materiel',
            (EventType.DA_DECIDEE, '/chantiers?id=7'):
                '/chantiers?id=7&onglet=materiel',
            (EventType.DA_DECIDEE, '/chantiers/demandes-achat?da=7'):
                '/chantiers/demandes-achat?da=7',
            (EventType.SNOOZE_REVEIL, '/crm/leads?lead=7'):
                '/crm/leads?lead=7&onglet=activites',
            # Une citation se traite depuis la cloche, qui lit ce lien exact.
            (EventType.CHAT_MENTION, '/crm/leads?lead=7'): '/crm/leads?lead=7',
        }
        with mock.patch('apps.notifications.liens.peut_ouvrir',
                        return_value=True):
            self.assertEqual(
                {c: lien_a_ouvrir(None, *c) for c in cas}, cas)

    def test_les_anciens_liens_ouvrent_la_fiche(self):
        from .liens import normaliser
        attendus = {
            '/crm?client=7': '/crm?id=7',
            '/sav/tickets/7': '/sav?id=7',
            '/crm/leads/7': '/crm/leads?lead=7',
            '/approbations/workflow/7': '/approbations?source=workflow',
            '/chantiers/demandes-achat?demande=7':
                '/chantiers/demandes-achat?da=7',
            'stock-relance-bcf-7-2027-01-01':
                '/stock/bons-commande-fournisseur',
            'stock-reappro-1-2027-01-01': '/stock',
            '/crm/leads?lead=7': '/crm/leads?lead=7',
        }
        self.assertEqual({a: normaliser(a) for a in attendus}, attendus)

    def test_un_ancien_lien_nomme_aussi_son_dossier(self):
        """SEM-19 — sans dossier, la ligne restait ouverte après l'appel du
        prospect ou la résolution du ticket."""
        from .traitees import dossier_du_lien
        self.assertEqual(
            [dossier_du_lien(f'{page}/7') for page in (
                '/crm/leads', '/sav/tickets', '/ventes/devis')],
            ['lead:7', 'ticket:7', 'devis:7'])


class LienServiTests(TestCase):
    """NT-08 / NT-09 — ce que la cloche reçoit, droits compris."""

    def setUp(self):
        self.company = Company.objects.create(nom='Liens', slug='nt-liens')
        self.responsable = User.objects.create_user(
            username='nt08-resp', password='x', company=self.company,
            role_legacy='responsable')
        self.limite = User.objects.create_user(
            username='nt08-limite', password='x', company=self.company,
            role_legacy='normal')

    def lien_servi(self, user, event_type, link=''):
        ligne = Notification.objects.create(
            company=self.company, recipient=user, event_type=event_type,
            title='T', link=link)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        rep = api.get(
            f'/api/django/notifications/notifications/{ligne.pk}/')
        self.assertEqual(rep.status_code, 200, rep.content)
        return rep.data['link']

    def test_une_notification_deja_recue_est_reparee(self):
        self.assertEqual(self.lien_servi(
            self.responsable, EventType.SAV_TICKET_OPENED,
            '/sav/tickets/12'), '/sav?id=12')
        self.assertEqual(self.lien_servi(
            self.responsable, EventType.BCF_LATE),
            '/stock/bons-commande-fournisseur')

    def test_ancienne_alerte_d_appareil_devient_lisible(self):
        brut = ('Nouvelle connexion depuis un appareil inconnu : ')
        ligne = Notification.objects.create(
            company=self.company, recipient=self.limite,
            event_type=EventType.SECURITY_ALERT,
            title='Nouvelle connexion depuis un appareil inconnu',
            body=brut + 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
                        'HeadlessChrome/140.0 Safari/537.36')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION='Bearer '
                        + str(AccessToken.for_user(self.limite)))
        rep = api.get(f'/api/django/notifications/notifications/{ligne.pk}/')
        self.assertEqual(rep.data['body'], brut + 'Chrome sur Windows')
        self.assertEqual(rep.data['link'], '/mes-appareils')

    def test_nouvel_appareil_ouvre_mes_appareils_et_dit_quoi_faire(self):
        from authentication.device import note_login_device
        from authentication.models import UserSession
        for user in (self.responsable, self.limite):
            session = UserSession.objects.create(
                user=user, company=self.company, jti=f'nt09-{user.pk}',
                user_agent='Navigateur inconnu')
            self.assertTrue(note_login_device(user, session))
            ligne = Notification.objects.get(
                recipient=user, event_type=EventType.SECURITY_ALERT)
            self.assertIn('prévenez tout de suite', ligne.body)
            self.assertEqual(self.lien_servi(
                user, ligne.event_type, ligne.link), f'/mes-appareils?alerte={session.pk}')


class ChacunOuvreSaPageTests(TestCase):
    """Un lien reçu ne mène jamais à « accès refusé », quel que soit le rôle."""

    @classmethod
    def setUpTestData(cls):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
        cls.company = Company.objects.create(nom='Chacun', slug='nt-chacun')
        cls.comptes = {}
        for rang, (nom, codes) in enumerate(CANONICAL_SYSTEM_ROLES):
            if nom.startswith('Portail'):
                continue
            role, _ = Role.objects.get_or_create(
                company=cls.company, nom=nom,
                defaults={'permissions': list(codes), 'est_systeme': True})
            cls.comptes[nom] = _make_user(
                cls.company, f'nt-page-{rang}', role=role)
        for palier in ('normal', 'responsable'):
            cls.comptes[f'sans rôle, {palier}'] = _make_user(
                cls.company, f'nt-page-{palier}', palier)

    def test_la_regle_dit_ce_que_le_serveur_repond(self):
        from .acces import peut_ouvrir, regles
        ecarts, vus = [], 0
        for nom, user in self.comptes.items():
            api = APIClient()
            api.force_authenticate(user)
            for regle in regles():
                if 'api' not in regle:
                    continue
                vus += 1
                code = api.get(f"/api/django/{regle['api']}").status_code
                self.assertNotEqual(code, 404, regle['api'])
                ouvre = peut_ouvrir(user, regle['chemin'])
                # Le routeur ferme des écrans que le serveur laisserait lire
                # (un palier, un compte sans rôle) : la règle suit le plus
                # strict des deux.
                if code != 403 and not ouvre and (
                        'paliers' in regle
                        or user.role is None and not user.is_responsable):
                    continue
                if (code != 403) != ouvre:
                    ecarts.append((nom, regle['chemin'], code))
        self.assertGreater(vus, 300)
        self.assertEqual(ecarts, [])

    def test_chaque_page_visee_a_sa_regle_ou_est_ouverte_a_tous(self):
        from . import acces
        from .liens import DESTINATIONS, normaliser
        ouverts = acces.ouverts()
        visees = {normaliser(lien) for lien in _liens_emis()}
        visees |= set(DESTINATIONS.values())
        self.assertEqual(sorted(
            lien for lien in visees
            if lien and not acces.regle_de(lien)
            and not lien.startswith(('/api/', '/portail/client', *ouverts))),
            [])

    def test_sans_acces_la_page_du_type_ou_aucun_lien(self):
        from .liens import lien_a_ouvrir
        E = EventType
        attendus = [
            ('Commercial responsable', E.IMPERSONATION_REQUESTED, '', ''),
            ('Directeur', E.IMPERSONATION_REQUESTED, '',
             '/admin/impersonation'),
            ('Technicien', E.CHAT_MENTION, '/crm/leads?lead=3', ''),
            # Le lien de parrainage prêt : cette adresse n'a pas d'écran.
            ('Commercial', E.DEVIS_ACCEPTED, '/ventes/devis/890',
             '/ventes/devis?devis=890'),
            ('Commercial', E.CHAT_MENTION, '/crm/leads?lead=3',
             '/crm/leads?lead=3'),
            ('Technicien', E.CHAT_MENTION, '/calepinage/3', '/calepinage/3'),
            ('Commercial terrain', E.SECURITY_CHANGE, '', '/mes-appareils'),
            ('Commercial terrain', E.VISITE_TERRAIN_ASSIGNEE, '/visites/3',
             '/visites/3'),
            ('Viewer', E.VISITE_TERRAIN_ASSIGNEE, '/visites/3', ''),
            ('Directeur', E.SLA_CREDIT_RECALCULE, '', '/parametres/sla'),
            ('Directeur', E.DOSSIER_ECHEANCE_DEPASSEE, '', ''),
            ('Technicien', E.APPOINTMENT_REMINDER, '/crm/leads?lead=3',
             '/calendrier'),
            ('Technicien responsable', E.PORTAIL_DEMANDE_CLIENT,
             '/portail/administration?onglet=demandes-ticket',
             '/portail/administration?onglet=demandes-ticket'),
            ('Technicien responsable', E.PORTAIL_DEMANDE_CLIENT,
             '/portail/administration?onglet=documents-client', ''),
            # Elle ouvre l'écran, pas l'onglet des demandes de ticket.
            ('Admin Ventes', E.PORTAIL_DEMANDE_CLIENT,
             '/portail/administration?onglet=demandes-ticket', ''),
            ('Admin Ventes', E.ADSENGINE_ALERT, '/publicite/regles', ''),
            ('Commercial responsable', E.INTERVENTION_REPLANIFIEE,
             '/planification/suivi-gps', ''),
        ]
        self.assertEqual(
            [(nom, str(t), lien_a_ouvrir(self.comptes[nom], t, lien))
             for nom, t, lien, _ in attendus],
            [(nom, str(t), voulu) for nom, t, _, voulu in attendus])

    def test_une_file_ne_previent_que_qui_peut_l_ouvrir(self):
        from .services import notify
        tech = self.comptes['Technicien responsable']
        chef = self.comptes['Directeur']
        for event_type, lien in (
                (EventType.BON_COMMANDE_CREE, '/ventes/bons-commande'),
                (EventType.VISITEUR_CONCURRENT_SUSPECTE,
                 '/crm/visiteurs?appareil=a')):
            self.assertIsNone(
                notify(tech, event_type, 'T', link=lien), event_type)
            self.assertIsNotNone(
                notify(chef, event_type, 'T', link=lien), event_type)
        # Ce qui lui est confié lui parvient, même sans page à ouvrir.
        self.assertIsNotNone(notify(
            self.comptes['Commercial terrain'],
            EventType.INTERVENTION_ASSIGNEE, 'T', link='/interventions?id=3'))
        # Une activité sans fiche confiée à un technicien, oui ; un prospect,
        # non.
        self.assertIsNotNone(
            notify(self.comptes['Technicien'], EventType.LEAD_ASSIGNED, 'T'))
        self.assertIsNone(notify(
            self.comptes['Technicien'], EventType.LEAD_ASSIGNED, 'T',
            link='/crm/leads?lead=3'))

    def test_un_rappel_de_produit_suit_le_module_stock(self):
        """Seul le stock l'émet : couper la qualité ne doit pas le taire."""
        from core.models import ModuleToggle

        from .services import notify

        def recu():
            return notify(self.comptes['Directeur'],
                          EventType.INCIDENT_CRITICAL, 'Rappel produit')
        ModuleToggle.objects.create(
            company=self.company, module='qhse', actif=False)
        self.assertIsNotNone(recu())
        ModuleToggle.objects.create(
            company=self.company, module='stock', actif=False)
        self.assertIsNone(recu())

    def test_une_demande_n_est_annoncee_qu_a_qui_peut_la_decider(self):
        from apps.installations.models import DemandeAchat
        da = DemandeAchat.objects.create(
            company=self.company, reference='DA-NT-1', objet='Câble',
            created_by=self.comptes['Technicien'])
        da.statut = DemandeAchat.Statut.SOUMISE
        da.save()
        prevenus = set(Notification.objects.filter(
            event_type=EventType.APPROVAL_REQUESTED).values_list(
                'recipient__role__nom', flat=True))
        self.assertIn('Directeur', prevenus)
        self.assertNotIn('Commercial responsable', prevenus)
        self.assertNotIn('Technicien responsable', prevenus)

    def test_chaque_emetteur_du_stock_atteint_la_bonne_personne(self):
        """Le vrai code d'envoi : qui est prévenu, et la page qui s'ouvre."""
        from apps.stock import services, services_wms
        from apps.stock.models import (
            AlerteRappel, BonCommandeFournisseur, Fournisseur, Produit)

        from .liens import lien_a_ouvrir
        magasinier = self.comptes['Magasinier']
        fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Câbles du Nord')
        services.notify_bcf_annule(BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-NT-1',
            fournisseur=fournisseur, created_by=magasinier))
        services.enregistrer_candidature_fournisseur(
            self.company, {'nom': 'Structures Atlas'})
        services_wms.notifier_rappel(AlerteRappel.objects.create(
            company=self.company, motif='Connecteur défectueux',
            produit=Produit.objects.create(
                company=self.company, nom='Connecteur', prix_vente=1)))

        def recus(event_type):
            lignes = Notification.objects.filter(
                event_type=event_type).select_related('recipient__role')
            return {(ligne.recipient_id,
                     lien_a_ouvrir(ligne.recipient, event_type, ligne.link))
                    for ligne in lignes}
        self.assertEqual(recus(EventType.BCF_CANCELLED), {
            (magasinier.pk, '/stock/bons-commande-fournisseur')})
        self.assertEqual(recus(EventType.FOURNISSEUR_CANDIDATURE), {
            (self.comptes[nom].pk, '/stock/fournisseurs')
            for nom in ('Directeur', 'Administrateur')})
        self.assertIn(
            (self.comptes['sans rôle, responsable'].pk,
             '/stock/entrepot/qualite'), recus(EventType.INCIDENT_CRITICAL))

    def test_un_prospect_meta_rattrape_previent_la_direction(self):
        from django.core.cache import cache

        from apps.adsengine.tasks import _alerter_lead_rattrape
        from apps.crm.models import Lead

        cache.delete(f'adsengine.lead_rattrape.{self.company.pk}')
        lead = Lead.objects.create(company=self.company, nom='Rattrapé')
        _alerter_lead_rattrape(self.company, lead, {
            'created_time': timezone.now().timestamp() - 3600})
        self.assertEqual(
            set(Notification.objects.filter(
                event_type=EventType.LEAD_RATTRAPE).values_list(
                    'recipient__role__nom', 'link')),
            {(nom, f'/crm/leads?lead={lead.pk}')
             for nom in ('Directeur', 'Administrateur')})

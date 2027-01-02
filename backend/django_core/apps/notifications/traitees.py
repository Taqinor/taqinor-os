"""NT-22 — un « à faire » traité depuis sa fiche quitte la cloche et le push.

Chaque ligne porte la clé de son ``dossier`` (``lead:12``, ``ticket:7``,
``automation:3``). Quand le geste attendu est fait sur la fiche, par qui que ce
soit, les lignes de ce dossier se terminent chez tous leurs destinataires ; une
ligne retenue par la nuit n'est alors jamais livrée.
"""
from __future__ import annotations

import logging
import re

from django.db import transaction
from django.db.models.signals import post_save
from django.utils import timezone

from core.events import abonne_best_effort

from .types_evenements import EventType as E

logger = logging.getLogger(__name__)

_CLES = [(re.compile(motif), prefixe) for motif, prefixe in (
    (r'^/crm/(?:leads|visiteurs)\?(?:.*&)?lead=(\d+)', 'lead'),
    (r'^/ventes/devis\?(?:.*&)?devis=(\d+)', 'devis'),
    (r'^/ventes/factures\?(?:.*&)?facture=(\d+)', 'facture'),
    (r'^/sav\?(?:.*&)?id=(\d+)', 'ticket'),
    (r'^/chantiers/demandes-achat\?da=(\d+)', 'installations'),
    (r'^/chantiers\?(?:.*&)?id=(\d+)', 'chantier'),
    (r'^/interventions\?(?:.*&)?id=(\d+)', 'intervention'),
    (r'^/visites/(\d+)', 'visite'),
)]

#: Attendent qu'on joigne le prospect.
CONTACT = frozenset({
    E.LEAD_ASSIGNED, E.LEAD_NEW, E.LEAD_NON_CONTACTE, E.LEAD_RATTRAPE,
    E.PREMIER_CONTACT_DEPASSE, E.COMPTE_A_REACTIVER, E.HOT_LEAD_UNREAD,
    E.CLIENT_CONTACT_REQUEST, E.LEAD_CALLBACK_REQUESTED,
    E.LEAD_CALLBACK_SLA_BREACH, E.DEVIS_REPLY, E.RELANCE_DUE,
    E.DEVIS_NUDGE_DUE, E.DEVIS_EXPIRED,
})
APPROBATION = frozenset({
    E.APPROVAL_REQUESTED, E.APPROVAL_REMINDER, E.APPROVAL_ESCALATED,
    E.DA_SOUMISE_STALE,
})
PRISE_EN_CHARGE = frozenset({E.SAV_TICKET_OPENED, E.SAV_TICKET_ASSIGNE})
RESOLUTION = PRISE_EN_CHARGE | {E.SAV_TICKET_BREACHING, E.SAV_ACTIVITE_DUE}
DEVIS_EN_ATTENTE = frozenset({E.DEVIS_NUDGE_DUE, E.DEVIS_REPLY})
#: SEM-26 — « on vous confie cette intervention », jusqu'au départ.
INTERVENTION_A_VENIR = frozenset({
    E.INTERVENTION_ASSIGNEE, E.INTERVENTION_REPLANIFIEE})
#: NT-22 — plus rien à faire sur un chantier clôturé ou annulé ; la tranche à
#: facturer, elle, reste due.
CHANTIER_FINI = frozenset({
    E.CHANTIER_ASSIGNE, E.CHANTIER_DUE, E.CHANTIER_LIEN_DEMANDE,
    E.CHANTIER_MATERIEL_CONFIRME})
#: SEM-26 — ce qui n'est plus à faire une fois la visite à cet état.
VISITE_COMMENCEE = frozenset({E.VISITE_TERRAIN_ASSIGNEE})
VISITE_RENDUE = VISITE_COMMENCEE | {E.VISITE_TERRAIN_A_REFAIRE}
VISITE_JUGEE = frozenset({E.VISITE_TERRAIN_A_VALIDER})


def dossier_du_lien(link):
    """La clé du dossier qu'ouvre ``link``, ou ``''`` ; un ancien lien
    (``/crm/leads/7``, ``/sav/tickets/7``) compte comme sa page réelle."""
    from .liens import normaliser
    link = normaliser(link)
    for motif, prefixe in _CLES:
        trouve = motif.match(link)
        if trouve:
            return f'{prefixe}:{trouve.group(1)}'
    return ''


def terminer(lignes):
    """Termine ``lignes`` : lues, plus retenues ni reportées."""
    maintenant = timezone.now()
    lignes.filter(read=False).update(read=True, read_at=maintenant)
    return lignes.update(
        terminee_le=maintenant, programmee_pour=None, reportee_le=None)


def classer(company, dossiers, types, destinataire=None):
    """Termine les lignes encore ouvertes de ``dossiers``, sous point de
    sauvegarde : un échec n'empêche jamais le geste qui l'a déclenché."""
    from .models import Notification
    if company is None or not dossiers:
        return 0
    try:
        with transaction.atomic():
            lignes = Notification.objects.filter(
                company=company, dossier__in=dossiers,
                event_type__in=types, terminee_le__isnull=True)
            if destinataire is not None:
                lignes = lignes.filter(recipient_id=destinataire)
            return terminer(lignes)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('NT-22 : lignes non classées (%s)', dossiers)
        return 0


def classer_lien(destinataire, types, link):
    """Termine, chez ``destinataire``, les lignes ouvertes de ``types`` qui
    mènent à ``link`` (une annonce, le cockpit : sans clé de dossier)."""
    from .models import Notification
    with transaction.atomic():
        return terminer(Notification.objects.filter(
            recipient=destinataire, event_type__in=types, link=link,
            terminee_le__isnull=True))


def _statut_intact(update_fields, champ):
    return update_fields is not None and champ not in update_fields


def prospect_contacte(sender, instance, created, **kwargs):
    """Un appel, un e-mail ou un WhatsApp noté sur la fiche ; une simple note
    ne répond qu'à la citation de celui qui l'écrit."""
    if not created or not instance.user_id:
        return
    cles = [f'lead:{instance.lead_id}']
    if instance.kind == sender.Kind.NOTE:
        classer(instance.company, cles, {E.CHAT_MENTION}, instance.user_id)
    elif instance.kind in (
            sender.Kind.APPEL, sender.Kind.EMAIL, sender.Kind.WHATSAPP):
        cles += [f'devis:{pk}' for pk in instance.lead.devis.values_list(
            'pk', flat=True)]
        classer(instance.company, cles, CONTACT)


def ticket_avance(sender, instance, created, update_fields=None, **kwargs):
    statut = sender.Statut
    if (created or instance.statut == statut.NOUVEAU
            or _statut_intact(update_fields, 'statut')):
        return
    fini = instance.statut in (statut.RESOLU, statut.CLOTURE)
    classer(instance.company, [f'ticket:{instance.pk}'],
            RESOLUTION if fini else PRISE_EN_CHARGE)


def devis_tranche(sender, instance, created, update_fields=None, **kwargs):
    statut = sender.Statut
    if created or _statut_intact(update_fields, 'statut'):
        return
    if instance.statut in (statut.ACCEPTE, statut.REFUSE):
        classer(instance.company, [f'devis:{instance.pk}'],
                DEVIS_EN_ATTENTE | {E.DEVIS_EXPIRED})


def intervention_partie(sender, instance, created, update_fields=None,
                        **kwargs):
    """L'équipe est partie, ou l'intervention est annulée. Le départ du dépôt
    et l'arrivée sur site s'horodatent sans changer le statut."""
    statut = sender.Statut
    if created or all(_statut_intact(update_fields, champ) for champ in (
            'statut', 'annulee', 'depart_depot_le', 'arrivee_site_le')):
        return
    if (instance.annulee or instance.depart_depot_le
            or instance.arrivee_site_le or instance.statut not in (
                statut.A_PREPARER, statut.PRETE)):
        classer(instance.company, [f'intervention:{instance.pk}'],
                INTERVENTION_A_VENIR)


def chantier_fini(sender, instance, created, update_fields=None, **kwargs):
    """Clôturé ou annulé ; la pose commencée suffit à « nouveau chantier »."""
    statut = sender.Statut
    if created or all(_statut_intact(update_fields, champ)
                      for champ in ('statut', 'annule')):
        return
    if instance.annule or instance.statut == statut.CLOTURE:
        faits = CHANTIER_FINI
    elif instance.statut in (
            statut.EN_COURS, statut.INSTALLE, statut.RECEPTIONNE):
        faits = {E.CHANTIER_ASSIGNE}
    else:
        return
    classer(instance.company, [f'chantier:{instance.pk}'], faits)


def facture_annulee(sender, instance, created, update_fields=None, **kwargs):
    if (not created and instance.statut == sender.Statut.ANNULEE
            and not _statut_intact(update_fields, 'statut')):
        classer(instance.company, [f'facture:{instance.pk}'],
                {E.FACTURE_OVERDUE})


def visite_avance(sender, instance, created, update_fields=None, **kwargs):
    statut = sender.Statut
    if created or _statut_intact(update_fields, 'statut'):
        return
    faits = {
        statut.EN_COURS: VISITE_COMMENCEE, statut.TERMINEE: VISITE_RENDUE,
        statut.VALIDEE: VISITE_RENDUE | VISITE_JUGEE,
        statut.A_REFAIRE: VISITE_COMMENCEE | VISITE_JUGEE,
        statut.ANNULEE: VISITE_RENDUE | VISITE_JUGEE,
    }.get(instance.statut)
    if faits:
        classer(instance.company, [f'visite:{instance.pk}'], faits)


@abonne_best_effort
def facture_reglee(sender, instance, company, **kwargs):
    classer(company, [f'facture:{instance.pk}'], {E.FACTURE_OVERDUE})


def _decidee(source, champ, attente):
    """Récepteur : une demande de ``source`` qui n'attend plus de décision."""
    def decidee(sender, instance, created, update_fields=None, **kwargs):
        if (created or getattr(instance, champ) in attente
                or _statut_intact(update_fields, champ)):
            return
        classer(instance.company, [f'{source}:{instance.pk}'], APPROBATION)
    return decidee


def connect():
    """Branche les récepteurs (appelé par ``signals.connect``)."""
    from apps.automation.models import AutomationApproval
    from apps.crm.models import LeadActivity
    from apps.ged.models import APPROBATION_EN_ATTENTE, DemandeApprobation
    from apps.installations.models import (
        DemandeAchat, Installation, Intervention)
    from apps.sav.models import Ticket
    from apps.ventes.models import Devis, Facture
    from apps.visites.models import VisiteTerrain
    from core.events import facture_payee
    from core.models import WorkflowStepInstance

    for recepteur, sender, nom in (
            (prospect_contacte, LeadActivity, 'lead'),
            (ticket_avance, Ticket, 'ticket'),
            (devis_tranche, Devis, 'devis'),
            (intervention_partie, Intervention, 'intervention'),
            (visite_avance, VisiteTerrain, 'visite'),
            (chantier_fini, Installation, 'chantier'),
            (facture_annulee, Facture, 'facture_annulee'),
            (_decidee('automation', 'status',
                      {AutomationApproval.Status.PENDING}),
             AutomationApproval, 'automation'),
            (_decidee('ged', 'statut', {APPROBATION_EN_ATTENTE}),
             DemandeApprobation, 'ged'),
            (_decidee('installations', 'statut',
                      {DemandeAchat.Statut.SOUMISE}),
             DemandeAchat, 'installations'),
            (_decidee('workflow', 'statut',
                      {WorkflowStepInstance.STATUT_EN_ATTENTE}),
             WorkflowStepInstance, 'workflow')):
        post_save.connect(recepteur, sender=sender, weak=False,
                          dispatch_uid=f'notifications_traitee_{nom}')
    facture_payee.connect(
        facture_reglee, dispatch_uid='notifications_traitee_facture')

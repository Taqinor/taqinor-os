"""Récepteurs d'événements métier (M6) — YSERV2, YSERV10.

Abonne ``sav`` aux événements du cœur métier exposés par ``core.events``.
Câblé au démarrage par ``SavConfig.ready``.

Contient aussi (XSAV24) le récepteur intra-app qui journalise la CRÉATION
d'un ``Ticket`` dans son ``TicketActivity`` (chatter) — quel que soit le
chemin de création (API, WhatsApp, e-mail, tâche planifiée...), pour que
« sans activité depuis N jours » (auto-clôture) ait toujours un point de
départ fiable, jamais la simple date de dernière sauvegarde du ticket.
"""
import logging

from django.contrib.contenttypes.models import ContentType
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from core.events import (
    abonne_best_effort, chantier_annule, chantier_receptionne,
    devis_acceptation_annulee, devis_accepted, facture_annulee,
    intervention_completed,
)
from .models import SavSlaSettings, Ticket

logger = logging.getLogger(__name__)


@receiver(pre_save, sender=Ticket, dispatch_uid="sav_affecter_technicien_avant_insert")
def _affecter_technicien_avant_insert(sender, instance, raw=False, **kwargs):
    """XSAV9 — affectation automatique pour TOUTE porte de création, posée
    AVANT l'INSERT (la notification de création voit le technicien). Un
    technicien déjà choisi est gardé ; réglage éteint (défaut) = rien."""
    if (raw or not instance._state.adding
            or instance.technicien_responsable_id or not instance.company_id):
        return
    if not SavSlaSettings.objects.filter(
            company_id=instance.company_id, affectation_auto_sav=True).exists():
        return
    from .services import assign_technicien_auto
    instance.technicien_responsable = assign_technicien_auto(
        company=instance.company)


@receiver(post_save, sender=Ticket, dispatch_uid="sav_log_creation_on_ticket_created")
def _log_creation_on_ticket_created(sender, instance, created, **kwargs):
    """XSAV24 — journalise automatiquement la création d'un ``Ticket`` dans
    son historique (une seule fois, à l'INSERT). Remplace les appels
    explicites équivalents (désormais retirés de ``views.py`` /
    ``services.py`` pour éviter une entrée en double) : TOUT chemin de
    création (API, WhatsApp XSAV26, alias e-mail, visite préventive
    planifiée, etc.) obtient désormais la même trace de création — condition
    dont dépend le sweep d'auto-clôture pour calculer une inactivité fiable
    sur un ticket qui n'a jamais reçu d'autre activité."""
    if not created:
        return
    try:
        from . import activity
        activity.log_creation(instance, getattr(instance, 'created_by', None))
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning(
            'sav: échec journalisation création ticket #%s',
            getattr(instance, 'pk', None), exc_info=True)
    try:  # ACSV51 — récidive XFSM15 pour toute porte d'INSERT (best-effort)
        from .services import marquer_recidive
        marquer_recidive(instance)
    except Exception:  # pragma: no cover - défensif
        logger.warning(
            'sav: échec détection de récidive ticket #%s',
            getattr(instance, 'pk', None), exc_info=True)


@receiver(intervention_completed, dispatch_uid="sav_advance_ticket_on_intervention_completed")
@abonne_best_effort
def _avancer_ticket_on_intervention_completed(sender, intervention, company,
                                              user, **kwargs):
    """YSERV2 — quand une Intervention (``apps.installations``) passe à
    TERMINEE/VALIDEE, si elle porte un ticket SAV lié : pose
    ``Ticket.date_resolution`` (si vide) et avance le ticket vers RESOLU —
    JAMAIS en arrière (un ticket déjà RESOLU/CLOTURE, ou annulé, ne bouge
    pas). Idempotent : re-émettre le signal (double clic, retry) ne produit
    aucun second effet — la note chatter n'est posée qu'au changement réel.

    Best-effort (APAR48) : ``@abonne_best_effort`` isole l'abonné dans son
    point de sauvegarde et journalise son erreur — la synchro terrain et la
    clôture de l'intervention, côté installations, passent toujours."""
    ticket = getattr(intervention, 'ticket', None)
    if ticket is None:
        return
    from . import activity
    from .models import Ticket

    if ticket.statut not in Ticket.OPEN_STATUTS or ticket.annule:
        return  # déjà résolu/clôturé/annulé — ne recule jamais.

    # ASAV14 — date_resolution posée par le service (plus ici).
    ancien_statut = ticket.statut
    # ASAV12 — LE service unique de transition (même chaîne d'effets que
    # l'action ``resoudre`` : SLA, immobilisations, notification client,
    # suiveurs, ARC34, ``ticket_resolu``, chatter). Transition SYSTÈME
    # (AUD514 : NOUVEAU/PLANIFIE → RESOLU n'est pas humaine) ; YSERV12 —
    # une intervention terminée = résolution SUR SITE par défaut (jamais
    # écrasé si déjà posé). Un refus laisse le ticket intact, journalisé.
    from . import services as sav_services
    try:
        sav_services.appliquer_transition_ticket(
            ticket, Ticket.Statut.RESOLU, user, systeme=True,
            canal_resolution_defaut=Ticket.CanalResolution.SUR_SITE)
    except sav_services.TransitionTicketRefusee as exc:
        logger.warning(
            'sav: intervention terminée #%s — transition de ticket '
            "refusée par la machine d'états : %s",
            getattr(intervention, 'pk', None), exc)
        return
    saut_systeme = ancien_statut != Ticket.Statut.EN_COURS
    activity.log_note(
        ticket, user,
        f"Intervention {intervention.get_type_intervention_display()} "
        'terminée — ticket avancé automatiquement vers Résolu '
        f'(depuis {ancien_statut}).'
        + (" Transition système : le ticket n'était pas encore en cours, "
           "l'intervention terminée fait foi." if saut_systeme else ''))


@receiver(devis_accepted, dispatch_uid="sav_creer_contrat_on_devis_accepted")
@abonne_best_effort
def _creer_contrat_maintenance_on_devis_accepted(sender, devis, user,
                                                 ancien_statut, **kwargs):
    """XCTR1 — quand un devis contenant une ligne récurrente
    (``stock.Produit.est_recurrent``) passe à accepté, crée idempotent le
    ``ContratMaintenance`` correspondant (jamais deux fois pour le même
    devis, y compris si le signal est ré-émis). Un devis sans ligne
    récurrente ne déclenche rien. Best-effort (ADEV54, APAR48) :
    ``@abonne_best_effort`` l'isole dans son point de sauvegarde — une erreur
    base est annulée seule et journalisée, la signature passe."""
    from core.feature_flags import module_actif
    from .services import creer_contrat_depuis_devis_accepte

    # ASOC2 (D-ASOC-2 rien_creer) — Après-vente désinstallé : aucun contrat.
    if not module_actif(getattr(devis, 'company', None), 'sav'):
        return
    creer_contrat_depuis_devis_accepte(devis=devis, user=user)


@receiver(devis_acceptation_annulee,
          dispatch_uid="sav_desactiver_contrat_on_acceptation_annulee")
def _desactiver_contrat_on_acceptation_annulee(sender, devis, user,
                                               **kwargs):
    """Décision fondateur (08/10/2026) — l'acceptation du devis est annulée
    (lead sorti de « Signé ») : le contrat de maintenance auto-créé par XCTR1
    est désactivé (jamais supprimé ; réactivé à la ré-acceptation). SANS
    filet, à l'inverse de la création : on est dans la transaction de
    dés-acceptation, une erreur doit l'annuler en bloc."""
    from .services import desactiver_contrat_desaccepte

    desactiver_contrat_desaccepte(devis=devis, user=user)


@receiver(facture_annulee, dispatch_uid="sav_liberer_ticket_on_facture_annulee")
@abonne_best_effort
def _liberer_ticket_on_facture_annulee(sender, instance, company, **kwargs):
    """ACSV63 — la facture d'un ticket est annulée : ``facture_id_ext`` est
    vidé (« Facturer » revient, une nouvelle facture se génère), note au chatter."""
    from . import activity
    for ticket in Ticket.objects.filter(company=company, facture_id_ext=instance.pk):
        ticket.facture_id_ext = None
        ticket.save(update_fields=['facture_id_ext'])
        activity.log_note(ticket, None, f'Facture {instance.reference} annulée : le ticket est à refacturer.')


@receiver(chantier_annule, dispatch_uid="sav_desactiver_contrats_on_chantier_annule")
@abonne_best_effort
def _desactiver_contrats_on_chantier_annule(sender, installation, user=None, **kwargs):
    """ACSV64 — chantier annulé : ses contrats de maintenance sont éteints
    (marqueur ``[chantier-annule:<id>]``, rallumés par « Réactiver »)."""
    from .services import desactiver_contrats_chantier
    desactiver_contrats_chantier(installation, user)


@receiver(chantier_receptionne, dispatch_uid="sav_proposer_contrat_on_chantier_receptionne")
def _proposer_contrat_maintenance_on_chantier_receptionne(
        sender, installation, user, ancien_statut, **kwargs):
    """YSERV10 — à la réception d'un chantier, si le client n'a AUCUN
    ``ContratMaintenance`` actif (``selectors.client_a_contrat_actif``),
    crée une ``records.Activity`` « Proposer le contrat d'entretien »
    assignée au commercial du chantier (échéance J+14) + une notification
    ``notifications.notify()``. Idempotent : une SEULE activité par
    chantier (marqueur dans ``note``, même pattern que le rappel détracteur
    NPS de ``apps/compta/services.py``). Client déjà sous contrat -> aucun
    effet. Best-effort : une erreur ici ne doit jamais remonter (la
    réception, côté installations, est déjà actée)."""
    try:
        client = getattr(installation, 'client', None)
        if client is None:
            return

        from .selectors import client_a_contrat_actif

        if client_a_contrat_actif(client, installation.company):
            return  # déjà sous contrat — aucune offre à proposer.

        # Commercial responsable : le créateur du devis à l'origine du
        # chantier (fallback : propriétaire du lead lié) — même chemin que
        # les autres relances commerciales de ce dépôt.
        devis = getattr(installation, 'devis', None)
        assigne = getattr(devis, 'created_by', None) if devis else None
        if assigne is None:
            lead = getattr(installation, 'lead', None)
            assigne = getattr(lead, 'owner', None) if lead else None
        if assigne is None:
            return  # aucun destinataire résolvable — pas d'activité orpheline.

        from apps.records.models import Activity, ActivityType

        marque = f'[yserv10:{installation.id}]'
        ct = ContentType.objects.get_for_model(type(client))
        deja = Activity.objects.filter(
            company=installation.company, content_type=ct,
            object_id=client.id, note__contains=marque).exists()
        if deja:
            return

        atype = ActivityType.objects.filter(
            company=installation.company, nom='Appel').first()
        if atype is None:
            atype = ActivityType.objects.create(
                company=installation.company, nom='Appel', ordre=10)

        Activity.objects.create(
            company=installation.company, content_type=ct,
            object_id=client.id, activity_type=atype,
            summary="Proposer le contrat d'entretien"[:255],
            due_date=timezone.localdate() + timezone.timedelta(days=14),
            assigned_to=assigne,
            note=f'{marque} Chantier réceptionné sans contrat de '
                 "maintenance actif — proposer un contrat d'entretien.",
            created_by=None,
        )

        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType

        note = notify(
            assigne, EventType.SAV_ACTIVITE_DUE,
            "Proposer un contrat d'entretien",
            body=(f'Le chantier #{installation.id} a été réceptionné sans '
                  'contrat de maintenance actif.'),
            link='/crm/clients',
            company=installation.company,
        )
        if note is None:
            logger.warning(
                'yserv10: notify() no-op (module off ou préférence in-app '
                'coupée) pour destinataire=%s event=%s company=%s',
                getattr(assigne, 'username', assigne),
                EventType.SAV_ACTIVITE_DUE, getattr(
                    installation.company, 'pk', None))
    except Exception:  # pragma: no cover - défensif (best-effort)
        logger.warning(
            'sav: échec offre auto de contrat entretien sur chantier '
            'réceptionné #%s', getattr(installation, 'pk', None),
            exc_info=True)

"""Producteurs d'évènements pour le moteur de notifications (ERR50).

Avant : ``notify()`` n'était appelé que par les digests planifiés et les tests —
le moteur était inerte pour les évènements métier. On câble ici les producteurs
DEPUIS l'app notifications (en miroir de ``apps/publicapi/signals.py``), sans
jamais éditer crm/ventes/sav/automation : on connecte simplement des
récepteurs à leurs ``pre_save``/``post_save``.

Producteurs câblés :
- ``LEAD_ASSIGNED``    : quand le ``owner`` d'un Lead passe à un utilisateur
  (création avec owner, ou réassignation).
- ``DEVIS_ACCEPTED``   : quand un Devis passe au statut « accepté » (transition).
- ``SAV_TICKET_OPENED`` (YEVNT4) : à la CRÉATION d'un ``sav.Ticket``.
- ``APPROVAL_REQUESTED``/``APPROVAL_DECIDED`` (YEVNT8) : sur
  ``automation.AutomationApproval`` (création → approbateur ; décision →
  demandeur).
- ``APPROVAL_REQUESTED``/``APPROVAL_DECIDED`` (VX99) : étend le câblage YEVNT8
  aux 2 sources restantes de l'agrégateur ``reporting/approbations.py`` qui
  passent par un ``save()`` ordinaire : ``installations.DemandeAchat``
  (brouillon→soumise → managers ; décision approuvée/refusée →
  ``created_by``) et ``ged.DemandeApprobation`` (création en_attente →
  l'``approbateur`` désigné s'il existe, sinon les managers ; décision →
  ``demandeur``). La 3e source de l'agrégateur, ``contrats.EtapeApprobation``,
  est créée via ``bulk_create()`` dans ``lancer_workflow_approbation`` —
  ``bulk_create`` n'émet JAMAIS de signal ``post_save`` (aucun paramètre ne
  l'active), donc sa notification de CRÉATION ne peut pas être câblée depuis
  ce seul fichier (voir le ``[BLOCKED]`` laissé sur cette sous-tâche).

Tout est best-effort : ``notify()`` isole déjà ses propres exceptions, et les
récepteurs en rajoutent une couche pour ne JAMAIS bloquer le save d'origine.

``FACTURE_OVERDUE`` est temporel (pas une transition de save) ; il est émis par
le balayage quotidien (``sweeps.py``), pas par un signal de save.
"""
import logging

from django.db.models.signals import post_save, pre_save

from core.audit_registry import current_user
from core.events import abonne_best_effort
from core.formats_fr import formater_montant_court
from core.numbering import est_reference_exemple

from . import traitees
from .gabarit import OBJET_MAX, confie, objet_de, prenom_de
from .regroupement import TITRE_LEAD_ASSIGNE
from .types_evenements import EventType
from .services import (
    destinataire_actif, notify, resolve_recipients_reason,
)

logger = logging.getLogger(__name__)

_OLD_OWNER_ATTR = '_notif_old_owner_id'
_OLD_STATUT_ATTR = '_notif_old_statut'
_OLD_DA_STATUT_ATTR = '_notif_old_da_statut'
_OLD_GED_DEMANDE_STATUT_ATTR = '_notif_old_ged_demande_statut'


# ── Lead → LEAD_ASSIGNED ─────────────────────────────────────────────────────
def lead_pre_save(sender, instance, **kwargs):
    old = None
    if instance.pk:
        try:
            # ERR-NOTIF-LEAD-ASSIGNE-CORBEILLE — ``objects`` exclut les leads en
            # corbeille (SoftDeleteManager) : ancien responsable lu « aucun ».
            mgr = getattr(sender, 'all_objects', None) or sender._base_manager
            old = mgr.filter(pk=instance.pk).values_list(
                'owner_id', flat=True).first()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("lead pre save : échec ignoré, comportement dégradé", exc_info=True)
            old = None
    setattr(instance, _OLD_OWNER_ATTR, old)


def textes_du_lead(lead):
    """Ce qui nomme le prospect dans sa ligne « Nouveau lead assigné »."""
    ville = getattr(lead, 'ville', '') or ''
    return {'body': (lead.nom or '') + (f' — {ville}' if ville else ''),
            'objet': objet_de(lead)[:OBJET_MAX]}


def lead_post_save(sender, instance, created, **kwargs):
    old_owner = getattr(instance, _OLD_OWNER_ATTR, None)
    new_owner = instance.owner_id
    if new_owner == old_owner:
        return
    if old_owner:  # SEM-05 — retiré ou passé à un autre : plus rien ne
        # l'attend, et sa fiche peut ne plus s'ouvrir pour lui.
        traitees.classer(instance.company, [f'lead:{instance.pk}'],
                         traitees.CONTACT, old_owner)
    if not new_owner or instance.exemple:  # PEM21 — l'exemple n'est pas reçu
        return
    if getattr(instance, 'is_deleted', False):
        return  # jamais « Nouveau lead assigné » pour un lead en corbeille
    try:
        notify(
            user=instance.owner,
            event_type=EventType.LEAD_ASSIGNED,
            title=TITRE_LEAD_ASSIGNE,
            # WIR176 — `/leads/<pk>` n'existe pas côté front ; LeadsPage
            # consomme `?lead=<pk>` (même format que `_lead_id_from_link`
            # dans sweeps.py, à préserver).
            link=f'/crm/leads?lead={instance.pk}',
            reason='assigne_a_vous',  # VX212(a)
            **textes_du_lead(instance), phrase=confie('ce prospect', current_user()),
        )
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('notify LEAD_ASSIGNED failed (lead %s)', instance.pk)


# ── Devis → DEVIS_ACCEPTED ───────────────────────────────────────────────────
def devis_pre_save(sender, instance, **kwargs):
    old = None
    if instance.pk:
        try:
            old = sender.objects.filter(pk=instance.pk).values_list(
                'statut', flat=True).first()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("devis pre save : échec ignoré, comportement dégradé", exc_info=True)
            old = None
    setattr(instance, _OLD_STATUT_ATTR, old)


def devis_post_save(sender, instance, created, **kwargs):
    from apps.ventes.models import Devis
    old = getattr(instance, _OLD_STATUT_ATTR, None)
    if instance.statut != Devis.Statut.ACCEPTE or old == Devis.Statut.ACCEPTE:
        return
    if est_reference_exemple(instance.reference):  # PEM23
        return
    # VNT53 — un AVENANT n'est pas une nouvelle vente : aucune notification.
    from apps.ventes.selectors import predecesseur_accepte
    if predecesseur_accepte(instance) is not None:
        return
    # NTPLT11 — l'envoi est un effet DURABLE de l'outbox : livré tout de suite
    # (dans la transaction, comme avant) et, si la livraison échoue (Redis
    # coupé, panne), REJOUÉ par le worker au redémarrage — jamais perdu.
    # NT-05 — l'auteur voyage avec l'effet : rejoué plus tard, hors de toute
    # requête, l'envoi sait encore qui ne pas prévenir.
    _confier_a_l_outbox(EFFET_DEVIS_ACCEPTE, instance,
                        auteur_id=getattr(current_user(), 'pk', None))


# ── NTPLT11 — effets durables (outbox) des notifications de devis ───────────
# Les récepteurs SYNCHRONES ne font plus que DÉCIDER (transition réelle,
# avenant, destinataire) puis CONFIER l'envoi à l'outbox
# (``core.events.enqueue_durable``) ; les handlers ``subscribe_durable``
# ci-dessous font l'envoi, IDEMPOTENTS (dédup ``ProcessedEvent`` par
# événement : une notification, jamais deux, même rejouée).
EFFET_DEVIS_ACCEPTE = 'notifications.devis_accepted'
EFFET_DEVIS_EXPIRE = 'notifications.devis_expired'


def _confier_a_l_outbox(effet, devis, **extra):
    """Écrit l'effet dans l'outbox et le livre tout de suite (point de
    sauvegarde) — jamais bloquant pour le save d'origine."""
    from django.db import transaction

    from core.events import IMMEDIAT_TRANSACTION, enqueue_durable
    try:
        with transaction.atomic():
            enqueue_durable(effet, {'devis_id': devis.pk, **extra},
                            company=devis.company_id,
                            immediat=IMMEDIAT_TRANSACTION)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception("NTPLT11 : %s non confié à l'outbox (devis %s)",
                         effet, devis.pk)


def _devis_de(outbox_event):
    """Le devis de l'effet, borné à SA société (jamais un autre tenant)."""
    from apps.ventes.models import Devis
    devis_id = (outbox_event.payload or {}).get('devis_id')
    if not devis_id:
        return None
    return (Devis.objects.select_related('created_by', 'lead', 'company')
            .filter(pk=devis_id, company_id=outbox_event.company_id).first())


def livrer_devis_accepte(outbox_event):
    """Handler durable de ``EFFET_DEVIS_ACCEPTE`` : NT-05, prévient les
    personnes liées au dossier, jamais celle qui vient d'accepter."""
    from .destinataires import personnes_du_devis
    devis = _devis_de(outbox_event)
    if devis is None:
        return
    for personne in personnes_du_devis(devis):
        notify(
            user=personne,
            event_type=EventType.DEVIS_ACCEPTED,
            title='Devis accepté',
            body=f'Le devis {devis.reference} a été accepté.',
            # QX12be — deep-link qui ATTERRIT : /devis/<pk> n'existe pas côté
            # front ; DevisList consomme le param ?devis=<pk>.
            link=f'/ventes/devis?devis={devis.pk}',
            company=devis.company,
            auteur=(outbox_event.payload or {}).get('auteur_id'),
            objet=objet_de(devis.lead or devis.client),
            phrase=f'Le devis {devis.reference} est accepté.',
        )


def livrer_devis_expire(outbox_event):
    """Handler durable de ``EFFET_DEVIS_EXPIRE`` (YEVNT2 / ASOC1)."""
    devis = _devis_de(outbox_event)
    if devis is None or getattr(devis, 'created_by', None) is None:
        return
    from .services import destinataire_actif
    from .sweeps import _notify_user_or_managers
    # ASOC1 — auteur inactif ⇒ responsable actif du lead, sinon managers.
    _notify_user_or_managers(
        destinataire_actif(devis.created_by, lead=devis.lead),
        devis.company, EventType.DEVIS_EXPIRED, 'Devis expiré',
        (f'Le devis {devis.reference} a expiré : sa date de validité est '
         'passée. Pensez à relancer le client.'),
        # QX12be — deep-link qui atterrit (voir livrer_devis_accepte).
        link=f'/ventes/devis?devis={devis.pk}',
        objet=objet_de(devis.lead or devis.client),
        phrase=f'Devis {devis.reference} expiré : client à relancer.')


# ── Devis → DEVIS_EXPIRED (YEVNT2) ──────────────────────────────────────────
# Contrairement aux autres producteurs de ce module (qui diffent pre/post_save
# sur le modèle), YEVNT2 s'abonne DIRECTEMENT à ``core.events.devis_expired`` —
# le signal domain-event posé par ``ventes.services.expire_stale_devis``
# (M6) : plus simple ici (le sweep ne pose l'événement QU'à la transition
# réelle envoyé→expiré, donc aucune diffing pre/post_save n'est nécessaire).
# NTPLT11 — l'envoi est confié à l'outbox (``livrer_devis_expire``).
def devis_expired_receiver(sender, devis, ancien_statut, **kwargs):
    if getattr(devis, 'created_by', None) is None:
        return
    _confier_a_l_outbox(EFFET_DEVIS_EXPIRE, devis)


# ── Facture soldée → FACTURE_PAYEE (ARC36) ───────────────────────────────────
# S'abonne à ``core.events.facture_payee`` (YEVNT6 — émis SYNCHRONE au passage
# résiduel→0, tous chemins d'encaissement confondus) pour notifier le VENDEUR
# (créateur de la facture, repli créateur du devis lié). Le signal frère
# ``facture_paid`` (YDOCF4) porte le même fait métier — il est DÉPRÉCIÉ pour
# l'abonnement (documenté dans la docstring du bus) : on n'écoute que
# ``facture_payee`` pour ne jamais notifier deux fois.
# APAR48 — ``@abonne_best_effort`` : point de sauvegarde + journal, une
# panne ici n'empêche jamais l'encaissement.
@abonne_best_effort
def facture_payee_receiver(sender, instance, company, **kwargs):
    recipient = getattr(instance, 'created_by', None)
    if recipient is None:
        devis = getattr(instance, 'devis', None)
        recipient = getattr(devis, 'created_by', None)
    if recipient is None:
        return
    notify(
        user=recipient,
        event_type=EventType.FACTURE_PAYEE,
        title='Facture intégralement réglée',
        body=f'La facture {instance.reference} est réglée en entier.',
        objet=objet_de(getattr(instance, 'client', None)),
        phrase=f'Facture {instance.reference} réglée en entier.',
        # WIR176 — `/factures/<pk>` n'existe pas côté front ; FactureList
        # consomme `?facture=<pk>` (même patron que QX12/`/ventes/devis`).
        link=f'/ventes/factures?facture={instance.pk}',
        company=company,
    )


# ── Bon de commande créé → BON_COMMANDE_CREE (ARC36) ────────────────────────
# S'abonne à ``core.events.bon_commande_cree`` (YEVNT6 — émis à la conversion
# d'un devis accepté en BC). Notifie le « magasinier » : il n'existe pas de
# rôle legacy dédié — la résolution passe par ``resolve_recipients`` (FG4) :
# une ``NotificationRoutingRule`` route l'événement vers l'utilisateur/rôle
# entrepôt ; sans règle, repli managers (admin/responsable), comme les autres
# événements routables.
def bon_commande_cree_receiver(sender, instance, company, **kwargs):
    try:
        from .services import (
            notify_many, resolve_recipients, resolve_recipients_reason,
        )
        recipients = resolve_recipients(company, EventType.BON_COMMANDE_CREE)
        # VX212(a) — « pourquoi je reçois ça » : règle de routage explicite,
        # ou repli manager historique.
        reason = resolve_recipients_reason(company, EventType.BON_COMMANDE_CREE)
        notify_many(
            recipients, EventType.BON_COMMANDE_CREE,
            'Bon de commande créé',
            body=(f'Le bon de commande {instance.reference} est créé : '
                  'le matériel est à préparer.'),
            objet=objet_de(getattr(instance, 'client', None)),
            phrase=(f'Bon de commande {instance.reference} : '
                    'matériel à préparer.'),
            # WIR176 — `/bons-commande/<pk>` n'existe pas côté front (route
            # réelle : `/ventes/bons-commande`, sans deep-link par id — la
            # liste reste le seul écran cible, jamais un id fabriqué).
            link='/ventes/bons-commande',
            company=company,
            reason=reason,
        )
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify BON_COMMANDE_CREE failed (bc %s)', instance.pk)


# ── Étape BPM activée → APPROVAL_REQUESTED (NTWFL5, comble YEVNT8 pour FG366) ─
# S'abonne à ``core.events.workflow_etape_activee`` (émis par
# ``core.workflow.avancer`` quand une ``WorkflowStepInstance`` devient la
# nouvelle étape active). ``core`` n'a aucune notion d'assignation par
# utilisateur (seulement ``step_def.role_requis``, un libellé libre sans
# lien vers un compte réel) : on notifie les MANAGERS de la société, même
# repli que ``automation_approval_post_save`` ci-dessus.
# APAR48 — abonné best-effort (point de sauvegarde + journal).
@abonne_best_effort
def workflow_etape_activee_receiver(sender, step, company, **kwargs):
    from core.workflow import peut_decider_etape

    from .droits import a_prevenir
    title = "Approbation demandée"
    body = f"L'étape « {step.step_def.nom} » attend votre décision."
    link = '/approbations?source=workflow'
    approbateurs = a_prevenir('workflow', step, company)
    for approver in approbateurs:
        notify(
            approver, EventType.APPROVAL_REQUESTED, title, body=body,
            link=link, company=company, dossier=f'workflow:{step.pk}',
            reason=resolve_recipients_reason(
                company, EventType.APPROVAL_REQUESTED))
    from apps.automation.services import prevenir_suppleants_palier
    prevenir_suppleants_palier(
        approbateurs, title, body, company=company, link=link,
        demandeur_id=step.instance.demandeur_id,
        peut=lambda compte: peut_decider_etape(compte, step))


# ── Ticket SAV résolu → SAV_TICKET_RESOLU (ARC37) ───────────────────────────
# S'abonne à ``core.events.ticket_resolu`` (nouveau signal, sav devient
# émetteur du bus). Notifie le technicien assigné, repli managers.
def ticket_resolu_receiver(sender, ticket, company, user, ancien_statut,
                           **kwargs):
    try:
        from .sweeps import _notify_user_or_managers
        technicien = getattr(ticket, 'technicien_responsable', None)
        _notify_user_or_managers(
            technicien, company, EventType.SAV_TICKET_RESOLU,
            'Ticket SAV résolu',
            body=f'Le ticket {ticket.reference} est résolu.',
            objet=objet_de(getattr(ticket, 'client', None)),
            phrase=f'Ticket {ticket.reference} résolu.',
            # WIR176 — `/sav/tickets/<pk>` n'existe pas côté front ;
            # TicketsPage (`/sav`) consomme `?id=<pk>`.
            link=f'/sav?id={ticket.pk}',
        )
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify SAV_TICKET_RESOLU failed (ticket %s)', ticket.pk)


# ── Équipement SAV remplacé → SAV_EQUIPEMENT_REMPLACE (ARC37) ──────────────
# S'abonne à ``core.events.equipement_remplace`` (nouveau signal, sav devient
# émetteur du bus). Notifie les managers de la société (pas d'owner dédié sur
# un équipement du parc).
def equipement_remplace_receiver(sender, equipement, ticket, company, user,
                                 **kwargs):
    try:
        from .sweeps import _managers
        numero = getattr(equipement, 'numero_serie', '') \
            or 'sans numéro de série'
        for mgr in _managers(company, EventType.SAV_EQUIPEMENT_REMPLACE):
            notify(
                mgr, EventType.SAV_EQUIPEMENT_REMPLACE,
                'Équipement SAV remplacé',
                body=(f'Équipement {numero} remplacé (ticket '
                      f'{getattr(ticket, "reference", ticket.pk)}).'),
                # WIR176 — `/sav/tickets/<pk>` n'existe pas côté front ;
                # TicketsPage (`/sav`) consomme `?id=<pk>`.
                link=f'/sav?id={ticket.pk}',
                company=company,
            )
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify SAV_EQUIPEMENT_REMPLACE failed (equipement %s)',
            getattr(equipement, 'pk', '?'))


# ── Projet — changement de statut (ARC37) : APAR43 — récepteur RETIRÉ ──────
# ``core.events.projet_status_change`` n'a plus d'émetteur vivant (module
# ``gestion_projet`` parqué) : un abonné que rien ne déclenche faisait croire
# à une notification qui n'arrivait jamais. Signal réservé dans
# ``core.event_coverage.ALLOWED_UNCONSUMED`` ; à recâbler au retour du module.


# ── SAV Ticket → SAV_TICKET_OPENED (YEVNT4) ─────────────────────────────────
def sav_ticket_post_save(sender, instance, created, **kwargs):
    """À la CRÉATION d'un ticket SAV → notifie le technicien assigné, sinon
    les managers de la société. Best-effort, ne casse jamais la création."""
    if not created:
        return
    try:
        from .sweeps import _notify_user_or_managers
        company = getattr(instance, 'company', None)
        technicien = getattr(instance, 'technicien_responsable', None)
        client_nom = ''
        try:
            client_nom = getattr(instance.client, 'nom', '') or ''
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("sav ticket post save : échec ignoré, comportement dégradé", exc_info=True)
            client_nom = ''
        title = 'Ticket SAV ouvert'
        body = (
            f"Le ticket SAV « {instance.reference} » "
            + (f'({client_nom}) ' if client_nom else '')
            + f'a été ouvert (priorité : {instance.get_priorite_display()}).'
        )
        # WIR176 — `/sav/tickets/<pk>` n'existe pas côté front ; TicketsPage
        # (`/sav`) consomme `?id=<pk>`.
        link = f'/sav?id={instance.pk}'
        # `_notify_user_or_managers` retombe déjà sur les managers si
        # `technicien` est None — un seul appel couvre les deux cas.
        # SEM-08 — la ligne nomme le client et dit que le ticket est à lui.
        priorite = f'(priorité : {instance.get_priorite_display()})'
        ticket = f'icket {instance.reference} {priorite}'
        _notify_user_or_managers(
            technicien, company, EventType.SAV_TICKET_OPENED, title, body, link,
            objet=objet_de(instance.client, f'Ticket {instance.reference}'),
            phrase=confie(f'le t{ticket}', current_user())
            if destinataire_actif(technicien) else
            f'T{ticket} ouvert, à confier à un technicien.')
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify SAV_TICKET_OPENED failed (ticket %s)', instance.pk)


# ── automation.AutomationApproval → APPROVAL_REQUESTED / APPROVAL_DECIDED ───
# (YEVNT8)

def automation_approval_pre_save(sender, instance, **kwargs):
    old = None
    if instance.pk:
        try:
            old = sender.objects.filter(pk=instance.pk).values_list(
                'status', flat=True).first()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("automation approval pre save : échec ignoré, comportement dégradé", exc_info=True)
            old = None
    setattr(instance, _OLD_STATUT_ATTR, old)


def automation_approval_post_save(sender, instance, created, **kwargs):
    from apps.automation.models import AutomationApproval
    try:
        from .droits import a_prevenir
        company = instance.company
        # WIR176 — `/automation/approvals/<pk>` n'existe pas côté front (aucun
        # module `automation` déposé) ; `automation` est une des 5 sources
        # réelles de l'agrégateur XKB1 (`reporting/approbations.py`) — la
        # boîte unique `/approbations` filtrée par sa source.
        link = '/approbations?source=automation'
        if created:
            title = "Approbation demandée"
            body = instance.description or 'Une action attend votre approbation.'
            approbateurs = a_prevenir('automation', instance, company)
            for approver in approbateurs:
                notify(
                    approver, EventType.APPROVAL_REQUESTED, title, body=body,
                    link=link, company=company,
                    dossier=f'automation:{instance.pk}', reason=resolve_recipients_reason(
                        company, EventType.APPROVAL_REQUESTED))
            from apps.automation.services import prevenir_suppleants_palier
            prevenir_suppleants_palier(
                approbateurs, title, body, company=company, link=link,
                demandeur_id=instance.requested_by_id)
            return

        old = getattr(instance, _OLD_STATUT_ATTR, None)
        if instance.status == old or instance.status == AutomationApproval.Status.PENDING:
            return  # pas une décision (toujours en attente, ou pas de transition).
        requester = getattr(instance, 'requested_by', None)
        if requester is None:
            return
        decided_label = (
            'approuvée' if instance.status == AutomationApproval.Status.APPROVED
            else 'refusée')
        objet = instance.description and f' « {instance.description} »'
        body = f'Votre demande{objet or ""} a été {decided_label}.'
        if instance.decision_note:  # H11 — le motif suit la décision.
            body = f'{body} Motif : {instance.decision_note}'
        notify(
            requester, EventType.APPROVAL_DECIDED, f'Demande {decided_label}',
            body=body, link=link, company=company)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify APPROVAL_* failed (automation approval %s)', instance.pk)


# ── installations.DemandeAchat → APPROVAL_REQUESTED / APPROVAL_DECIDED ──────
# (VX99 — 2e des 3 sources muettes de l'agrégateur reporting/approbations.py)
#
# ``DemandeAchat`` passe brouillon → SOUMISE via un ``save(update_fields=…)``
# ordinaire (``DemandeAchatViewSet.soumettre`` / la vue reste inchangée) : le
# ``post_save`` observe donc la transition normalement, contrairement à
# ``contrats.EtapeApprobation`` (bulk_create, cf. docstring de tête). La
# demande n'a pas d'approbateur dédié (rôle responsable/admin, cf. FG310) :
# on notifie les managers, comme pour ``AutomationApproval``. La décision
# (approuvée/refusée) notifie ``created_by``.
def demande_achat_pre_save(sender, instance, **kwargs):
    old = None
    if instance.pk:
        try:
            old = sender.objects.filter(pk=instance.pk).values_list(
                'statut', flat=True).first()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("demande achat pre save : échec ignoré, comportement dégradé", exc_info=True)
            old = None
    setattr(instance, _OLD_DA_STATUT_ATTR, old)


def _dire_decision_achat(da, approuvee):
    """SEM-03 — la décision dite UNE fois au demandeur. L'écran des demandes
    la dit aussi, sous ce même titre : ``regrouper`` ne garde que la première
    (la boîte d'approbations, elle, ne passe que par ici)."""
    if da.created_by is None:
        return
    mot = 'approuvée' if approuvee else 'refusée'
    motif = f' Motif : {da.motif_refus}' if da.motif_refus else ''
    par = prenom_de(current_user())
    notify(
        da.created_by, EventType.DA_DECIDEE,
        f"Demande d'achat {mot} — {da.reference}",
        body=(f'Votre demande « {da.objet} » ({da.reference}) a été {mot}.'
              f'{motif}'),
        link=f'/chantiers/demandes-achat?da={da.pk}', company=da.company,
        objet=f"Demande d'achat {da.reference}",
        phrase=(f'« {da.objet} » {mot}' + (f' par {par}' if par else '')
                + f'.{motif}'))


def demande_achat_post_save(sender, instance, created, **kwargs):
    from apps.installations.models import DemandeAchat
    try:
        from .droits import a_prevenir
        old = getattr(instance, _OLD_DA_STATUT_ATTR, None)
        company = instance.company
        # WIR176 — `/installations/demandes-achat/<pk>` n'existe pas côté
        # front ; `installations` est une des 5 sources réelles de
        # l'agrégateur XKB1 — la boîte unique `/approbations` filtrée par sa
        # source.
        link = '/approbations?source=installations'

        if instance.statut == DemandeAchat.Statut.SOUMISE and old != instance.statut:
            title = "Demande d'achat à approuver"
            # VX212(b) — contexte décisionnel dans le corps (email ET in-app) :
            # montant estimé (client-safe, `montant_estime`, JAMAIS
            # `prix_achat`) + objet — pour ne plus approuver « à l'aveugle »
            # depuis l'email seul (jamais de bouton « Approuver » par lien
            # email — pas de mutation non-authentifiée).
            montant = ('\nMontant estimé : '
                       f'{formater_montant_court(instance.montant_estime)}.')
            for approver in a_prevenir('installations', instance, company):
                # ALEC13 — le montant (prix d'achat estimés) aux seuls
                # destinataires qui voient les prix d'achat (règle d'ACHT16).
                voit = getattr(approver, 'can_view_buy_prices', False)
                body = (f"La demande d'achat {instance.reference} attend votre approbation."
                        f'{montant if voit else ""}\nObjet : {instance.objet}')
                notify(
                    approver, EventType.APPROVAL_REQUESTED, title, body=body,
                    link=link, company=company,
                    dossier=f'installations:{instance.pk}', reason=resolve_recipients_reason(
                        company, EventType.APPROVAL_REQUESTED))
            return

        if old == instance.statut or old is None:
            return
        if instance.statut not in (
                DemandeAchat.Statut.APPROUVEE, DemandeAchat.Statut.REFUSEE):
            return
        _dire_decision_achat(
            instance, instance.statut == DemandeAchat.Statut.APPROUVEE)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify APPROVAL_* failed (demande achat %s)', instance.pk)


# ── ged.DemandeApprobation → APPROVAL_REQUESTED / APPROVAL_DECIDED ─────────
# (VX99 — 3e des 3 sources muettes de l'agrégateur reporting/approbations.py)
#
# Créée par ``demander_revue``/``request_review(_avec_routage)`` via un
# ``save()`` ordinaire (jamais de bulk_create ici) : le ``post_save`` observe
# la création normalement. ``approbateur`` peut être posé dès la création
# (choix manuel ou routage XGED20) — s'il existe, on le notifie directement ;
# sinon repli managers (même patron que les autres producteurs de ce module).
# La décision (approuve/rejete, ``approve_demande``/``reject_demande``)
# notifie le ``demandeur``.
def ged_demande_approbation_pre_save(sender, instance, **kwargs):
    old = None
    if instance.pk:
        try:
            old = sender.objects.filter(pk=instance.pk).values_list(
                'statut', flat=True).first()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("ged demande approbation pre save : échec ignoré, comportement dégradé", exc_info=True)
            old = None
    setattr(instance, _OLD_GED_DEMANDE_STATUT_ATTR, old)


def ged_demande_approbation_post_save(sender, instance, created, **kwargs):
    from apps.ged.models import APPROBATION_APPROUVE, APPROBATION_EN_ATTENTE
    try:
        from .droits import a_prevenir
        from .sweeps import _notify_user_or_managers
        company = instance.company
        doc_label = getattr(instance.document, 'nom', None) or 'sans nom'
        # WIR176 — `/ged/documents/<pk>` n'existe pas côté front (aucune
        # route détail document) ; `ged` est une des 5 sources réelles de
        # l'agrégateur XKB1 — la boîte unique `/approbations` filtrée par sa
        # source.
        link = '/approbations?source=ged'

        if created:
            title = 'Approbation demandée'
            body = f'Votre avis est demandé sur le document « {doc_label} ».'
            approbateur = getattr(instance, 'approbateur', None)
            if approbateur is not None:
                notify(
                    approbateur, EventType.APPROVAL_REQUESTED, title,
                    body=body, link=link, company=company,
                    dossier=f'ged:{instance.pk}', reason='assigne_a_vous')
            else:
                for approver in a_prevenir('ged', instance, company):
                    notify(
                        approver, EventType.APPROVAL_REQUESTED, title,
                        body=body, link=link, company=company,
                        dossier=f'ged:{instance.pk}',
                        reason=resolve_recipients_reason(
                            company, EventType.APPROVAL_REQUESTED))
            return

        old = getattr(instance, _OLD_GED_DEMANDE_STATUT_ATTR, None)
        if instance.statut == old or instance.statut == APPROBATION_EN_ATTENTE:
            return  # pas une décision.
        requester = getattr(instance, 'demandeur', None)
        decided_label = (
            'approuvée' if instance.statut == APPROBATION_APPROUVE
            else 'refusée')
        body = f"Votre demande d'avis sur « {doc_label} » a été {decided_label}."
        if instance.commentaire:
            body += f' Commentaire : {instance.commentaire}'
        _notify_user_or_managers(
            requester, company, EventType.APPROVAL_DECIDED,
            f'Demande {decided_label}', body, link)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify APPROVAL_* failed (ged demande approbation %s)',
            instance.pk)


# ── Contrat signé (ARC35) : APAR43 — récepteur RETIRÉ ───────────────────────
# ``core.events.contrat_signe`` n'a plus d'émetteur vivant (module ``contrats``
# parqué). Signal réservé dans ``core.event_coverage.ALLOWED_UNCONSUMED``.


# ── Dossier transverse en retard → DOSSIER_ECHEANCE_DEPASSEE (NTWFL18) ─────
# S'abonne à ``core.events.dossier_echeance_depassee`` (émis par le balayage
# quotidien ``core.dossiers.notifier_echeances_depassees``, dédupliqué à la
# source par ``Dossier.dernier_rappel_echeance_le`` — un re-run le même jour
# ne réémet rien). Notifie le PROPRIÉTAIRE du dossier ; un dossier sans
# propriétaire désigné n'a personne à notifier (pas de repli manager, le
# signal documente ``proprietaire`` comme pouvant être ``None``).
def dossier_echeance_depassee_receiver(
        sender, dossier, company, proprietaire, **kwargs):
    if proprietaire is None:
        return
    try:
        notify(
            proprietaire, EventType.DOSSIER_ECHEANCE_DEPASSEE,
            'Dossier en retard',
            body=(f'Le dossier « {dossier.titre} » a dépassé son échéance '
                  f'du {dossier.echeance:%d/%m/%Y}.'),
            company=company,
        )
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception(
            'notify DOSSIER_ECHEANCE_DEPASSEE failed (dossier %s)',
            getattr(dossier, 'pk', '?'))


def connect():
    """Branche les récepteurs. Appelé depuis ``AppConfig.ready()``."""
    from apps.automation.models import AutomationApproval
    from apps.crm.models import Lead
    from apps.ged.models import DemandeApprobation as GedDemandeApprobation
    from apps.installations.models import DemandeAchat
    from apps.sav.models import Ticket
    from apps.ventes.models import Devis
    from core.events import (
        bon_commande_cree, devis_expired,
        dossier_echeance_depassee, equipement_remplace, facture_payee,
        ticket_resolu, workflow_etape_activee,
    )

    pre_save.connect(lead_pre_save, sender=Lead,
                     dispatch_uid='notifications_lead_pre')
    post_save.connect(lead_post_save, sender=Lead,
                      dispatch_uid='notifications_lead_assigned')
    pre_save.connect(devis_pre_save, sender=Devis,
                     dispatch_uid='notifications_devis_pre')
    post_save.connect(devis_post_save, sender=Devis,
                      dispatch_uid='notifications_devis_accepted')
    devis_expired.connect(devis_expired_receiver,
                          dispatch_uid='notifications_devis_expired')
    # NTPLT11 — handlers DURABLES (outbox) des notifications de devis.
    from core.events import subscribe_durable
    subscribe_durable(EFFET_DEVIS_ACCEPTE, livrer_devis_accepte,
                      handler_name=EFFET_DEVIS_ACCEPTE)
    subscribe_durable(EFFET_DEVIS_EXPIRE, livrer_devis_expire,
                      handler_name=EFFET_DEVIS_EXPIRE)
    # ARC36 — événements documentaires YEVNT6 désormais consommés.
    facture_payee.connect(facture_payee_receiver,
                          dispatch_uid='notifications_facture_payee')
    bon_commande_cree.connect(bon_commande_cree_receiver,
                              dispatch_uid='notifications_bon_commande_cree')
    # NTWFL5 — comble YEVNT8 pour FG366 (moteur BPM core.workflow).
    workflow_etape_activee.connect(
        workflow_etape_activee_receiver,
        dispatch_uid='notifications_workflow_etape_activee')
    # NTWFL18 — dossier transverse en retard (core.dossiers, balayage beat).
    dossier_echeance_depassee.connect(
        dossier_echeance_depassee_receiver,
        dispatch_uid='notifications_dossier_echeance_depassee')
    ticket_resolu.connect(ticket_resolu_receiver,
                          dispatch_uid='notifications_ticket_resolu')
    equipement_remplace.connect(
        equipement_remplace_receiver,
        dispatch_uid='notifications_equipement_remplace')
    post_save.connect(sav_ticket_post_save, sender=Ticket,
                      dispatch_uid='notifications_sav_ticket_opened')
    pre_save.connect(automation_approval_pre_save, sender=AutomationApproval,
                     dispatch_uid='notifications_automation_approval_pre')
    post_save.connect(
        automation_approval_post_save, sender=AutomationApproval,
        dispatch_uid='notifications_automation_approval_events')
    # VX99 — installations.DemandeAchat et ged.DemandeApprobation, les 2
    # sources de l'agrégateur reporting/approbations.py qui passent par un
    # save() ordinaire (contrats.EtapeApprobation reste [BLOCKED], bulk_create).
    pre_save.connect(
        demande_achat_pre_save, sender=DemandeAchat,
        dispatch_uid='notifications_demande_achat_pre')
    post_save.connect(
        demande_achat_post_save, sender=DemandeAchat,
        dispatch_uid='notifications_demande_achat_events')
    pre_save.connect(
        ged_demande_approbation_pre_save, sender=GedDemandeApprobation,
        dispatch_uid='notifications_ged_demande_approbation_pre')
    post_save.connect(
        ged_demande_approbation_post_save, sender=GedDemandeApprobation,
        dispatch_uid='notifications_ged_demande_approbation_events')
    # NT-01 / NT-03 — passations : ticket confié, collègue cité dans une note.
    from . import passations
    passations.connect()
    traitees.connect()

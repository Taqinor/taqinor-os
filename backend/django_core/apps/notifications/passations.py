"""Passations — ce qu'on confie à quelqu'un le prévient.

NT-01 : un ticket SAV change de technicien responsable → la personne à qui on
le confie reçoit ``sav_ticket_assigne``. Branché DEPUIS notifications (comme
``signals.py``) : ``apps/sav`` n'est jamais modifié, et tous ses chemins
d'affectation (fiche, action groupée, service) passent par ``save()``.

NT-03 : un collègue cité (« @identifiant ») dans une note de lead est prévenu.
Il ne l'est que s'il peut OUVRIR ce lead (``_peut_ouvrir_lead``) ; la
saisie ne propose que ces collègues-là.

Best-effort partout : une panne ici n'empêche jamais l'enregistrement.
"""
import logging
import re

from django.db.models.signals import post_save, pre_save

from core.audit_registry import current_user

from .gabarit import confie, objet_de, prenom_de
from .models import NotificationReason
from .services import notify
from .traitees import PRISE_EN_CHARGE, classer
from .types_evenements import EventType

logger = logging.getLogger(__name__)

#: « @identifiant » en début de mot : l'arobase d'une adresse de courriel
#: (« client@exemple.ma ») n'est pas une citation.
_CITATION = re.compile(r'(?<![\w.+@-])@(\w[\w.+-]*)')
_ANCIEN_TECHNICIEN = '_notif_ancien_technicien_id'


def ticket_pre_save(sender, instance, **kwargs):
    """Retient le technicien d'AVANT l'enregistrement (``None`` si création)."""
    ancien = None
    if instance.pk:
        try:
            ancien = sender._base_manager.filter(pk=instance.pk).values_list(
                'technicien_responsable_id', flat=True).first()
        except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
            logger.warning('NT-01 : ancien technicien illisible (ticket %s)',
                           instance.pk, exc_info=True)
            ancien = instance.technicien_responsable_id
    setattr(instance, _ANCIEN_TECHNICIEN, ancien)


def ticket_confie(sender, instance, created, **kwargs):
    """NT-01 — prévient le nouveau technicien responsable d'un ticket existant
    (à la création, ``sav_ticket_opened`` s'en charge déjà)."""
    nouveau = instance.technicien_responsable_id
    if created or not nouveau or nouveau == getattr(
            instance, _ANCIEN_TECHNICIEN, None):
        return
    if getattr(instance, _ANCIEN_TECHNICIEN, None):  # NT-22
        classer(instance.company, [f'ticket:{instance.pk}'], PRISE_EN_CHARGE,
                getattr(instance, _ANCIEN_TECHNICIEN))
    try:
        client = getattr(getattr(instance, 'client', None), 'nom', '') or ''
        notify(
            instance.technicien_responsable, EventType.SAV_TICKET_ASSIGNE,
            f'Ticket {instance.reference} confié',
            body=(f'Le ticket {instance.reference}'
                  + (f' ({client})' if client else '')
                  + ' vous est confié (priorité : '
                  + f'{instance.get_priorite_display()}).'),
            link=f'/sav?id={instance.pk}', company=instance.company,
            objet=objet_de(instance.client, f'Ticket {instance.reference}'),
            phrase=confie(f'le ticket {instance.reference}', current_user()),
            reason=NotificationReason.ASSIGNE)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('NT-01 : ticket confié non notifié (ticket %s)',
                         instance.pk)


def personnes_citees(texte, company):
    """NT-03 — les comptes internes ACTIFS de ``company`` cités dans ``texte``.
    La ponctuation qui suit le nom (« @sara. ») n'en fait pas partie."""
    from django.db.models import Q

    from .selectors import utilisateurs_internes_actifs

    noms = set()
    for brut in _CITATION.findall(texte or ''):
        noms.update({brut, brut.rstrip('.+-')})
    if not noms or company is None:
        return []
    filtre = Q()
    for nom in noms:
        filtre |= Q(username__iexact=nom)
    return list(utilisateurs_internes_actifs(company).filter(filtre))


def _peut_ouvrir_lead(user, lead_id, company):
    """Le droit de lire le CRM ET ce lead dans la portée de son rôle."""
    from apps.crm.selectors import leads_visibles
    from core.permissions import _user_has_or_legacy
    return _user_has_or_legacy(user, 'crm_voir') and leads_visibles(
        user, company).filter(pk=lead_id).exists()


def note_lead_citations(sender, instance, created, **kwargs):
    """NT-03 — prévient chaque collègue cité dans une note de lead."""
    if (not created or instance.kind != sender.Kind.NOTE
            or not instance.user_id or '@' not in (instance.body or '')):
        return
    try:
        from core.texte_libre import extrait, sans_montant

        auteur = instance.user
        for cite in personnes_citees(instance.body, instance.company):
            if cite.pk == auteur.pk or not _peut_ouvrir_lead(
                    cite, instance.lead_id, instance.company):
                continue
            # Masqué pour le DESTINATAIRE avant la coupe (montants).
            texte = extrait(sans_montant(instance.body, user=cite), 200)
            notify(
                cite, EventType.CHAT_MENTION,
                f'{auteur.get_full_name() or auteur.username} vous a cité '
                f'— {instance.lead.nom or "lead"}',
                body=texte, auteur=auteur,
                objet=objet_de(instance.lead, 'Lead'),
                phrase=f'{prenom_de(auteur)} vous cite : « {texte} »',
                link=f'/crm/leads?lead={instance.lead_id}',
                company=instance.company)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('NT-03 : citation non notifiée (note %s)', instance.pk)


def connect():
    """Branche les récepteurs (appelé par ``signals.connect``)."""
    from apps.crm.models import LeadActivity
    from apps.sav.models import Ticket
    pre_save.connect(ticket_pre_save, sender=Ticket,
                     dispatch_uid='notifications_ticket_confie_pre')
    post_save.connect(ticket_confie, sender=Ticket,
                      dispatch_uid='notifications_ticket_confie')
    post_save.connect(note_lead_citations, sender=LeadActivity,
                      dispatch_uid='notifications_note_lead_citations')

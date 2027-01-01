"""Passations — ce qu'on confie à quelqu'un le prévient.

NT-01 : un ticket SAV change de technicien responsable → la personne à qui on
le confie reçoit ``sav_ticket_assigne``. Branché DEPUIS notifications (comme
``signals.py``) : ``apps/sav`` n'est jamais modifié, et tous ses chemins
d'affectation (fiche, action groupée, service) passent par ``save()``.
"""
import logging

from django.db.models.signals import post_save, pre_save

from .models import NotificationReason
from .services import notify
from .types_evenements import EventType

logger = logging.getLogger(__name__)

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
            reason=NotificationReason.ASSIGNE)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.exception('NT-01 : ticket confié non notifié (ticket %s)',
                         instance.pk)


def connect():
    """Branche les récepteurs (appelé par ``signals.connect``)."""
    from apps.sav.models import Ticket
    pre_save.connect(ticket_pre_save, sender=Ticket,
                     dispatch_uid='notifications_ticket_confie_pre')
    post_save.connect(ticket_confie, sender=Ticket,
                      dispatch_uid='notifications_ticket_confie')

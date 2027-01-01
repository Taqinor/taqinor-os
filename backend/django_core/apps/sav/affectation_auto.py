"""D16 / XS-F17 — affectation automatique, pour toute porte d'une demande CLIENT.

Le réglage ``affectation_auto_sav`` (éteint par défaut) s'applique avant
l'INSERT, quand personne n'a choisi de technicien. Deux signaux disent qu'un
ticket vient d'un client :

* son canal d'ouverture (e-mail, QR et portail, WhatsApp, téléphone), posé par
  la porte elle-même ;
* la saisie au bureau, que l'appelant déclare avec ``demande_client()`` (son
  canal reste « manuel », comme celui des tickets nés d'un système).

Tout le reste (alarme, supervision, visite de contrat, chantier, projet,
automatisation) reste « manuel » sans déclaration : jamais affecté.
"""
from contextlib import contextmanager
from contextvars import ContextVar

from django.db.models.signals import pre_save
from django.dispatch import receiver

from .models import SavSlaSettings, Ticket

CANAUX_CLIENT = frozenset({
    Ticket.CanalOuverture.EMAIL, Ticket.CanalOuverture.PORTAIL,
    Ticket.CanalOuverture.WHATSAPP, Ticket.CanalOuverture.TELEPHONE,
})

_demande_client = ContextVar('sav_demande_client', default=False)


@contextmanager
def demande_client():
    """Les tickets créés dans ce bloc sont des demandes d'un client."""
    jeton = _demande_client.set(True)
    try:
        yield
    finally:
        _demande_client.reset(jeton)


@receiver(pre_save, sender=Ticket, dispatch_uid='sav_affectation_auto')
def _affecter_la_demande_client(sender, instance, raw=False, **kwargs):
    if (raw or not instance._state.adding or instance.technicien_responsable_id
            or not instance.company_id):
        return
    if not (_demande_client.get() or instance.canal_ouverture in CANAUX_CLIENT):
        return
    if not SavSlaSettings.get(instance.company).affectation_auto_sav:
        return
    from .services import assign_technicien_auto
    instance.technicien_responsable = assign_technicien_auto(
        company=instance.company)

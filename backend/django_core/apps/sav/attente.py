"""D5 / XS-F3 — mettre un ticket en attente, puis le reprendre.

Deux natures d'attente :

* ``client`` : la pause XSAV5 (``Ticket.mettre_en_attente_client``), le délai
  de résolution s'arrête ;
* ``piece``, ``fabricant``, ``retour`` : le motif et la date « à revoir le »
  sont posés SANS ``en_attente_client`` — le délai continue de courir.

Rien n'est envoyé au client. Résoudre, clôturer ou annuler un ticket met fin
à l'attente (``terminer_si_ticket_fini``, branché dans ``receivers.py``).
"""
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import DateStricte
from core.conflit_etat import ConflitEtat
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE

from . import activity
from .models import Ticket

CHAMPS = (
    'en_attente_client', 'attente_depuis', 'jours_pause',
    'attente_motif', 'attente_retour_le',
)
_CLIENT = Ticket.AttenteMotif.CLIENT


# Motif au schéma, pas ``enum`` : la liste fermée y porte déjà le nom du champ du
# modèle. Sans lui, le schéma promettait un texte libre que la vue refuse (400).
@extend_schema_field({'type': 'string', 'pattern': (
    '^(%s)$' % '|'.join(Ticket.AttenteMotif.values))})
class _Motif(serializers.ChoiceField):
    pass


#: Un motif exige sa date ; un corps vide reste l'ancien appel « client ».
CORPS_ATTENTE = {EXTENSION_CORPS_RESSERRE: {'anyOf': [
    {'required': ['retour_le']}, {'maxProperties': 0}]}}


class MiseEnAttenteRequete(serializers.Serializer):
    """Corps de ``attente-client``. Vide : attente client (ancien appel)."""

    motif = _Motif(
        choices=Ticket.AttenteMotif.choices, required=False,
        error_messages={'invalid_choice': "Motif d'attente inconnu."})
    retour_le = DateStricte(required=False, error_messages={
        'invalid': 'La date « à revoir le » doit être au format AAAA-MM-JJ.',
        'null': 'Indiquez la date « à revoir le ».'})

    def validate(self, attrs):
        retour = attrs.get('retour_le')
        if 'motif' in attrs and retour is None:
            raise serializers.ValidationError(
                {'retour_le': ['Indiquez la date « à revoir le ».']})
        if retour is not None and retour < timezone.localdate():
            # Dépend du jour, inexprimable au schéma : 409 (ENF11).
            raise ConflitEtat({'retour_le': [
                'La date « à revoir le » ne peut pas être dans le passé.']})
        return attrs


def _relire(ticket):
    """Après le verrou : la seconde personne juge l'état À JOUR."""
    ticket.refresh_from_db(fields=['statut', 'annule', *CHAMPS])


def _tracer(ticket, user, motif, retour):
    if retour is None:
        texte = 'Mis en attente client'
    else:
        texte = (f'Mis en attente : {Ticket.AttenteMotif(motif).label}. '
                 f'À revoir le {retour:%d/%m/%Y}.')
    activity.log_note(ticket, user, texte)


def mettre_en_attente(ticket, user, data):
    """Met ``ticket`` en attente (ou change son attente) et trace le geste."""
    requete = MiseEnAttenteRequete(data=data)
    requete.is_valid(raise_exception=True)
    _appliquer(ticket, user, requete.validated_data)


@transaction.atomic
def _appliquer(ticket, user, saisie):
    Ticket.objects.select_for_update().get(pk=ticket.pk)
    _relire(ticket)
    if ticket.statut not in Ticket.OPEN_STATUTS or ticket.annule:  # ASAV110
        raise ConflitEtat('Seul un ticket ouvert non annulé se met en attente.')
    motif = saisie.get('motif')
    retour = saisie.get('retour_le')
    if motif is None and retour is None and ticket.en_attente_client:
        return  # ancien appel répété : rien à changer
    motif = motif or _CLIENT
    avant = (ticket.en_attente_client, ticket.attente_motif,
             ticket.attente_retour_le)
    if avant == (motif == _CLIENT, motif, retour):
        return
    pause_close = motif != _CLIENT and ticket.en_attente_client
    if motif == _CLIENT:
        ticket.mettre_en_attente_client()
    else:
        ticket.reprendre_apres_attente()  # client -> autre : la pause se clôt
        ticket.attente_depuis = ticket.attente_depuis or timezone.localdate()
    ticket.attente_motif, ticket.attente_retour_le = motif, retour
    ticket.save(update_fields=list(CHAMPS))
    if pause_close:
        ticket.recompute_sla_breach()
        ticket.save(update_fields=['sla_breach'])
    _tracer(ticket, user, motif, retour)


def _vider(ticket):
    """Vide l'attente en mémoire ; ne cumule la pause que pour le client."""
    ticket.reprendre_apres_attente()
    ticket.attente_motif = None
    ticket.attente_retour_le = None
    ticket.attente_depuis = None


def _en_attente(ticket):
    return bool(ticket.en_attente_client or ticket.attente_motif
                or ticket.attente_retour_le or ticket.attente_depuis)


@transaction.atomic
def reprendre(ticket, user):
    """Met fin à l'attente en cours (sans attente : ne fait rien)."""
    Ticket.objects.select_for_update().get(pk=ticket.pk)
    _relire(ticket)
    if not (ticket.en_attente_client or ticket.attente_motif
            or ticket.attente_retour_le):
        return
    motif = ticket.attente_motif
    client = ticket.en_attente_client
    _vider(ticket)
    ticket.save(update_fields=list(CHAMPS))
    ticket.recompute_sla_breach()
    ticket.save(update_fields=['sla_breach'])
    activity.log_note(
        ticket, user,
        'Reprise après attente client' if client or not motif
        else f'Reprise après attente : {Ticket.AttenteMotif(motif).label}')


def terminer_si_ticket_fini(ticket):
    """Un ticket résolu, clôturé ou annulé n'attend plus rien."""
    if ticket.statut in Ticket.OPEN_STATUTS and not ticket.annule:
        return
    if not _en_attente(ticket):
        return
    with transaction.atomic():  # le cumul de pause part de l'état à jour
        Ticket.objects.select_for_update().get(pk=ticket.pk)
        _relire(ticket)
        if not _en_attente(ticket):
            return
        _vider(ticket)
        Ticket.objects.filter(pk=ticket.pk).update(
            **{champ: getattr(ticket, champ) for champ in CHAMPS})

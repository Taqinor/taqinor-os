"""ZSAV10 / XS-S11 — corps déclaré des actions groupées et écritures de lot
sorties de ``views.py`` (fichier au plafond de taille)."""
from django.contrib.auth import get_user_model
from drf_spectacular.utils import inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import NotFound, ValidationError

from core.champs_stricts import ChaineStricte

from . import activity
from .models import Ticket
from .query_params import ID_MAX

_MOTIF_STATUT = '^(' + '|'.join(c for c, _ in Ticket.Statut.choices) + ')$'
_MOTIF_PRIORITE = '^(' + '|'.join(c for c, _ in Ticket.Priorite.choices) + ')$'

# Corps de ``actions-groupees`` : déclaré ET appliqué (CI #997 api-fuzz, 2e passe :
# ``technicien: {}`` était lu faux, donc « désassigner », au lieu d'être refusé).
SCHEMA_ACTIONS_GROUPEES = inline_serializer('SavActionsGroupeesRequete', {
    'ids': serializers.ListField(child=serializers.IntegerField(
        min_value=1, max_value=ID_MAX), min_length=1),
    'operation': serializers.RegexField(
        r'^(technicien|priorite|statut|annuler|date_tournee)$'),
    'statut': serializers.RegexField(_MOTIF_STATUT, required=False),
    'technicien': serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=ID_MAX),
    'priorite': serializers.RegexField(_MOTIF_PRIORITE, required=False),
    'motif': ChaineStricte(required=False, allow_blank=True),
    # XS-S11 — ``null`` retire la date.
    'date_tournee': serializers.DateField(required=False, allow_null=True),
})


def phrase(exc):
    """La phrase d'un refus, telle qu'un écran la montre. Un refus par champ est un
    dictionnaire : ``str()`` en rendait le code interne."""
    detail = getattr(exc, 'detail', None)
    while isinstance(detail, (dict, list)) and detail:
        detail = (detail.get('detail') or next(iter(detail.values()))
                  if isinstance(detail, dict) else detail[0])
    return str(detail or exc)


def replanifier(ticket, jour):
    """ZMFG3 — pose (ou retire) la ``date_tournee`` d'UN ticket, sans toucher
    ni le statut ni le technicien. Action unitaire et lot."""
    ticket.date_tournee = jour
    ticket.save(update_fields=['date_tournee'])


def dater(tickets, corps):
    """XS-S11 — ``date_tournee`` sur un lot ; ``corps`` = corps validé. La clé
    est exigée : l'oublier ne doit pas retirer les dates."""
    if 'date_tournee' not in corps:
        raise ValidationError(
            {'date_tournee': 'Date attendue (vide pour la retirer).'})
    for ticket in tickets:
        replanifier(ticket, corps['date_tournee'])
    return [ticket.id for ticket in tickets]


def affecter_technicien(tickets, technicien_id, request):
    """ZSAV10 — affecte (ou retire) le technicien d'un lot, journalisé."""
    technicien = None
    if technicien_id:
        compte = get_user_model()
        technicien = compte.objects.filter(
            id=technicien_id, company=request.user.company,
            portee=compte.PORTEE_INTERNE).first()
        if technicien is None:
            raise NotFound({'technicien': 'Technicien inconnu.'})
    for ticket in tickets:
        old = Ticket.objects.get(pk=ticket.pk)
        ticket.technicien_responsable = technicien
        ticket.save(update_fields=['technicien_responsable'])
        activity.log_changes(old, ticket, request.user)
    return [ticket.id for ticket in tickets]

"""D1 + D18 (L5 SAV) — messages au client, écrits par la société.

Rien ne part tout seul : un message est un BROUILLON ``wa.me`` qu'une personne
ouvre d'un clic. Les textes vivent dans ``SavSlaSettings.textes_client`` ; les
cinq ont un texte par défaut, approuvé par le fondateur.

Pas de message la nuit : la fenêtre est celle des messages de la société
(``notifications.selectors.fenetre_notifications`` : jours ouvrés, jours fériés
et Ramadan compris).

Ancien mécanisme ``notifications_client`` (XSAV4, éteint par défaut) : un seul
des deux propose le brouillon. Tant que le texte du cas n'est pas vide, c'est CE
module qui propose ; l'ancien ne prépare plus son brouillon WhatsApp pour ce
cas (``remplace``). On choisit ce sens parce que l'ancien ne se déclenche ni à
la création ni à la pose d'une date : le faire gagner laisserait ces moments
sans message. Son e-mail et la cloche du portail ne changent pas.

Fichier à part : ``views.py`` dépasse 2 000 lignes et ne grossit plus.
"""
import re

from django.db import transaction
from django.utils import timezone, translation
from django.utils.formats import date_format
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, inline_serializer,
)
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy
from authentication.scoping import scope_queryset
from core.parseurs import PARSEURS_JSON

from . import activity
from .champs_corps import TexteSansSubstitut, sans_substituts
from .models import SavSlaSettings, Ticket
from .notifications_client import client_oppose

CAS = ('recue', 'rouverte', 'rdv_pose', 'rdv_deplace', 'rdv_annule')
CAS_LIBELLES = {
    'recue': 'demande reçue', 'rouverte': 'demande rouverte',
    'rdv_pose': 'rendez-vous posé', 'rdv_deplace': 'rendez-vous déplacé',
    'rdv_annule': 'rendez-vous annulé',
}
VARIABLES = ('reference', 'date', 'ancienne_date', 'societe', 'lien')
LONGUEUR_MAX = 1000
#: Textes approuvés par le fondateur (D1, D18, 02/01/2027) ; aucun délai, aucun
#: prix. Valent tant que la société n'a rien écrit ; un texte vidé à la main
#: éteint le message.
TEXTES_PAR_DEFAUT = {
    'recue': (
        'Bonjour, nous avons bien reçu votre demande. Votre numéro de suivi : '
        '{reference}. Vous pouvez suivre son avancement ici : {lien}. {societe}'),
    'rouverte': (
        'Bonjour, nous avons rouvert votre demande. Votre numéro de suivi : '
        '{reference}. Vous pouvez suivre son avancement ici : {lien}. {societe}'),
    'rdv_pose': (
        'Bonjour, notre visite est prévue le {date}. Votre numéro de suivi : '
        '{reference}. Si cette date ne vous convient pas, répondez à ce '
        'message. {societe}'),
    'rdv_deplace': (
        'Bonjour, notre visite prévue le {ancienne_date} est déplacée au '
        '{date}. Votre numéro de suivi : {reference}. Si cette date ne vous '
        'convient pas, répondez à ce message. {societe}'),
    'rdv_annule': (
        'Bonjour, notre visite prévue le {ancienne_date} est annulée. Votre '
        'numéro de suivi : {reference}. Pour toute question, répondez à ce '
        'message. {societe}'),
}
#: Ancien modèle XSAV4 → cas qui le remplace.
_ANCIENNES_CLES = {'ticket_recu': 'rouverte', 'ticket_planifie': 'rdv_pose'}
#: Marque de la trace dans l'historique (``TicketActivity.field``).
CHAMP_TRACE = 'message_client'
_VARIABLE = re.compile(r'\{([^{}]*)\}')

RAISONS = {
    'texte_vide': 'Aucun texte réglé pour ce message.',
    'client_oppose': 'Ce client ne souhaite plus recevoir de messages.',
    'sans_telephone': "Ce client n'a pas de numéro de téléphone utilisable.",
    'coordonnees_masquees': 'Votre rôle ne permet pas de voir le numéro du client.',
    'nuit': "Aucun message n'est proposé à cette heure (nuit ou jour non ouvré).",
    'deja_envoye': 'Ce message a déjà été ouvert dans WhatsApp.',
    'variable_sans_valeur': 'Le texte demande une information absente ici.',
    'sans_objet': 'Ce message ne correspond pas à la situation du ticket.',
}


# ── Réglage ───────────────────────────────────────────────────────────────────

def _verifier_texte(cle, texte):
    if not isinstance(texte, str):
        raise serializers.ValidationError(f'« {cle} » : texte attendu.')
    texte = sans_substituts(texte).replace('\x00', '').strip()
    if len(texte) > LONGUEUR_MAX:
        raise serializers.ValidationError(
            f'« {cle} » : {LONGUEUR_MAX} caractères au plus.')
    inconnues = [v for v in _VARIABLE.findall(texte) if v not in VARIABLES]
    if inconnues:
        raise serializers.ValidationError(
            f'« {cle} » : variable inconnue {{{inconnues[0]}}}.')
    if set(_VARIABLE.sub('', texte)) & {'{', '}'}:
        raise serializers.ValidationError(f'« {cle} » : accolade non fermée.')
    return texte


@extend_schema_field({
    'type': 'object', 'nullable': True, 'additionalProperties': False,
    'properties': {c: {'type': 'string', 'maxLength': LONGUEUR_MAX}
                   for c in CAS}})
class TextesClientField(serializers.JSONField):
    """Les cinq textes ; une variable inconnue est refusée et nommée."""

    def get_attribute(self, instance):
        return textes_effectifs(instance)

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError('Objet de textes attendu.')
        inconnues = [k for k in data if k not in CAS]
        if inconnues:
            raise serializers.ValidationError(
                f'Message inconnu : « {sans_substituts(inconnues[0])} ».')
        return {cle: _verifier_texte(cle, texte) for cle, texte in data.items()}


def textes_effectifs(sla):
    saisis = sla.textes_client if isinstance(sla.textes_client, dict) else {}
    return {**TEXTES_PAR_DEFAUT, **saisis}


def texte_regle(sla, cas):
    texte = textes_effectifs(sla).get(cas)
    return texte.strip() if isinstance(texte, str) else ''


def remplace(sla, ancienne_cle):
    """Vrai quand un texte écrit ici remplace le brouillon de l'ancien modèle."""
    return bool(texte_regle(sla, _ANCIENNES_CLES.get(ancienne_cle)))


# ── Brouillon ─────────────────────────────────────────────────────────────────

def _date_client(jour):
    if jour is None:
        return ''
    with translation.override('fr'):
        return date_format(jour, 'l j F Y')


def _sans_objet(ticket, cas, ancienne):
    """Le cas demandé ne correspond pas à l'état du ticket."""
    if cas == 'rdv_annule':
        return not (ticket.annule or ticket.date_tournee is None) or not (
            ancienne or ticket.date_tournee)
    if ticket.annule or ticket.statut not in Ticket.OPEN_STATUTS:
        return True  # résolu / clôturé : plus de demande ni de rendez-vous
    if cas == 'rouverte':
        return not ticket.reopen_count
    if cas == 'recue':  # visite préventive : le client n'a rien demandé
        return ticket.type == Ticket.Type.PREVENTIF
    jour = ticket.date_tournee
    if jour is None or jour < timezone.localdate():
        return True
    return cas == 'rdv_deplace' and ancienne == jour


def _marque(ticket, cas, ancienne):
    """Clé d'anti-doublon : par ticket, par réouverture ou par date."""
    if cas == 'recue':
        return cas
    if cas == 'rouverte':
        return f'{cas}:{ticket.reopen_count}'
    jour = (ancienne or ticket.date_tournee) if cas == 'rdv_annule' \
        else ticket.date_tournee
    return f'{cas}:{jour.isoformat() if jour else ""}'


def _deja_dit(ticket, marque):
    """Rendez-vous : seule la DERNIÈRE trace ``rdv_*`` compte (ce que le client
    sait aujourd'hui) ; « posé » et « déplacé » au même jour disent pareil."""
    traces = ticket.activites.filter(field=CHAMP_TRACE)
    if not marque.startswith('rdv_'):
        return traces.filter(new_value=marque).exists()
    derniere = (traces.filter(new_value__startswith='rdv_').order_by('-pk')
                .values_list('new_value', flat=True).first())
    dit = ('rdv_deplace:', 'rdv_pose:')
    return bool(derniere) and derniere.replace(*dit) == marque.replace(*dit)


def _valeurs(ticket, cas, ancienne, gabarit, request):
    from apps.parametres.selectors import company_identity

    jour = ticket.date_tournee
    if cas == 'rdv_annule':  # la date dont on parle est celle qui tombe
        ancienne = jour = ancienne or ticket.date_tournee
    elif cas != 'rdv_deplace':
        ancienne = None
    valeurs = {
        'reference': ticket.reference or '',
        'date': _date_client(jour),
        'ancienne_date': _date_client(ancienne),
        'societe': company_identity(ticket.company).get('nom') or '',
        'lien': '',
    }
    if '{lien}' in gabarit:  # le jeton n'est créé que si le texte le demande
        from apps.ventes.services import public_url

        valeurs['lien'] = public_url(
            f'/suivi/{ticket.ensure_share_token()}', request) or ''
    return valeurs


def _refus(code, detail=None):
    return {'code': code, 'raison': detail or RAISONS[code]}


def brouillon(ticket, cas, *, ancienne=None, request=None):
    """``{texte, lien_wa}``, ou ``{code, raison}`` quand rien n'est proposé."""
    from apps.notifications.selectors import fenetre_notifications

    gabarit = texte_regle(SavSlaSettings.get(ticket.company), cas)
    if not gabarit:
        return _refus('texte_vide')
    if _sans_objet(ticket, cas, ancienne):
        return _refus('sans_objet')
    if client_oppose(ticket):
        return _refus('client_oppose')
    # Même règle que la fiche (APFS27) : le lien wa.me porte le numéro.
    if not getattr(getattr(request, 'user', None), 'can_view_client_pii', True):
        return _refus('coordonnees_masquees')
    if _deja_dit(ticket, _marque(ticket, cas, ancienne)):
        return _refus('deja_envoye')
    if not fenetre_notifications(ticket.company, timezone.now()).ouverte:
        # Rendez-vous retiré : la date n'est plus sur le ticket, rien à reprendre.
        perdu = cas == 'rdv_annule' and not ticket.annule
        return _refus('nuit', RAISONS['nuit'] + (
            ' Prévenez le client autrement.' if perdu
            else ' Il se reprend plus tard dans « Suivi client ».'))
    valeurs = _valeurs(ticket, cas, ancienne, gabarit, request)
    manquantes = [v for v in _VARIABLE.findall(gabarit) if not valeurs.get(v)]
    if manquantes:
        return _refus('variable_sans_valeur',
                      f'Le texte demande {{{manquantes[0]}}}, sans valeur ici.')
    texte = _VARIABLE.sub(lambda m: valeurs[m.group(1)], gabarit)
    from apps.ventes.services import _build_wa_draft_url

    telephone = getattr(ticket.client, 'telephone', None) if ticket.client else None
    lien = _build_wa_draft_url(telephone, texte) if telephone else None
    if not lien:
        return _refus('sans_telephone')
    return {'texte': texte, 'lien_wa': lien}


def tracer_ouverture(ticket, user, cas, texte, *, ancienne=None):
    """Trace le texte réellement ouvert. ``False`` si déjà tracé. On ne sait
    pas s'il est parti : la trace dit « ouvert dans WhatsApp », jamais plus."""
    marque = _marque(ticket, cas, ancienne)
    nom = user.get_full_name().strip() or user.get_username()
    with transaction.atomic():  # double clic : une seule trace
        Ticket.objects.select_for_update().filter(pk=ticket.pk).values('pk').first()
        if _deja_dit(ticket, marque):
            return False
        entree = activity.log_whatsapp(
            ticket, user,
            f'Message « {CAS_LIBELLES[cas]} » ouvert dans WhatsApp par {nom} :\n{texte}')
        entree.field, entree.new_value = CHAMP_TRACE, marque
        entree.save(update_fields=['field', 'new_value'])
    return True


# ── Routes ────────────────────────────────────────────────────────────────────

class _Demande(serializers.Serializer):
    cas = serializers.ChoiceField(choices=CAS)
    ancienne_date = serializers.DateField(required=False, allow_null=True)


class _Ouverture(_Demande):
    texte = TexteSansSubstitut(max_length=4000)


_MESSAGE = inline_serializer('SavMessageClient', {
    'texte': serializers.CharField(required=False),
    'lien_wa': serializers.CharField(required=False),
    'code': serializers.CharField(required=False),
    'raison': serializers.CharField(required=False)})
_TRACE = inline_serializer('SavMessageClientTrace', {
    'trace': serializers.BooleanField()})


def _ticket_visible(request, pk):
    """Même société et même portée que ``TicketViewSet.get_queryset``."""
    qs = Ticket.objects.select_related('company', 'client').filter(
        company=request.user.company)
    qs = scope_queryset(qs, request.user, ['technicien_responsable', 'created_by'])
    ticket = qs.filter(pk=pk).first() if pk < 2 ** 63 else None
    if ticket is None:
        raise NotFound('Ticket introuvable.')
    return ticket


@extend_schema(
    parameters=[
        OpenApiParameter('cas', {'type': 'string', 'enum': list(CAS)},
                         OpenApiParameter.QUERY, required=True),
        OpenApiParameter('ancienne_date', {'type': 'string', 'format': 'date'},
                         OpenApiParameter.QUERY, required=False),
    ],
    responses={200: _MESSAGE})
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_gerer')])  # crée le lien public
def message_client(request, pk):
    """D1 / D18 — le brouillon d'un cas, ou pourquoi il n'y en a pas."""
    ticket = _ticket_visible(request, pk)
    entree = _Demande(data=request.query_params)
    entree.is_valid(raise_exception=True)
    return Response(brouillon(
        ticket, entree.validated_data['cas'],
        ancienne=entree.validated_data.get('ancienne_date'), request=request))


@extend_schema(request=_Ouverture, responses={200: _TRACE, 201: _TRACE})
@api_view(['POST'])
@permission_classes([HasPermissionOrLegacy('sav_gerer')])
@parser_classes(PARSEURS_JSON)
def message_client_envoye(request, pk):
    """D1 / D18 — trace « ouvert dans WhatsApp par … » (auteur : le serveur)."""
    ticket = _ticket_visible(request, pk)
    entree = _Ouverture(data=request.data)
    entree.is_valid(raise_exception=True)
    donnees = entree.validated_data
    cree = tracer_ouverture(
        ticket, request.user, donnees['cas'], donnees['texte'],
        ancienne=donnees.get('ancienne_date'))
    return Response({'trace': True}, status=201 if cree else 200)

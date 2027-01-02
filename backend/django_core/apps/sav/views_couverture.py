"""Routes « Garantie : qui paie ? » (D3) et des deux garanties (D17) —
module à part : ``views.py`` est un fichier mur. Même portée de visibilité que les listes tickets et équipements ;
l'objet d'une autre société répond 404."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes)
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from authentication.models import CustomUser
from authentication.permissions import HasPermissionOrLegacy
from authentication.scoping import scope_queryset, visible_user_ids
from core.champs_stricts import ChaineStricte
from core.conflit_etat import ConflitEtat
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE
from core.parseurs import PARSEURS_JSON
from core.texte_libre import ecrire, lecture

from .couverture import (
    A_CONFIRMER, COUVERT, LIGNES, PAYANT, avertissement_facture,
    couverture_equipement, couverture_ticket)
from .couverture_journal import ajouter_decision
from .garantie_fabricant import deux_garanties, saisir_garantie_fabricant
from .models import Equipement, Ticket
from .regles_vues import portee_du_parc

_LIGNE = inline_serializer('CouvertureLigne', {
    'ligne': serializers.ChoiceField(choices=LIGNES),
    # Texte et non liste fermée : le schéma garde son « VerdictEnum ».
    'verdict': serializers.CharField(
        help_text=f'{COUVERT}, {PAYANT} ou {A_CONFIRMER}'),
    'fin': serializers.DateField(allow_null=True),
    'source': serializers.CharField(),
    'decide_par': serializers.CharField(allow_null=True),
    'decide_le': serializers.DateField(allow_null=True),
    'motif': serializers.CharField(allow_blank=True),
}, many=True)
_REPONSE = inline_serializer('Couverture', {
    'date_reference': serializers.DateField(),
    'ticket': inline_serializer('CouvertureTicket', {
        'id': serializers.IntegerField(),
        'reference': serializers.CharField(),
    }, allow_null=True),
    'lignes': _LIGNE,
    'peut_decider': serializers.BooleanField(),
    'avertissement': serializers.CharField(
        allow_blank=True, help_text='Après une décision : la facture du '
        'ticket existe déjà et dit le contraire. Vide sinon.'),
})


#: Le verdict accepté, dit sur l'opération : le champ garde son type texte
#: (une liste fermée renommerait le « VerdictEnum » d'un autre module).
#: Une date impossible dépend du ticket ou de l'autre champ : 409 (ENF11).
_CORPS_DECISION = {EXTENSION_CORPS_RESSERRE: {
    'properties': {'verdict': {'enum': [COUVERT, PAYANT]}}}}


class _DecisionSerializer(serializers.Serializer):
    ligne = serializers.ChoiceField(choices=LIGNES)
    verdict = serializers.CharField(help_text=f'{COUVERT} ou {PAYANT}')
    motif = ChaineStricte(max_length=500, error_messages={
        'blank': 'Le motif est obligatoire.',
        'required': 'Le motif est obligatoire.'})
    fin = serializers.DateField(required=False, allow_null=True)

    def validate_verdict(self, value):
        if value not in (COUVERT, PAYANT):
            raise serializers.ValidationError(
                'Choisissez « couvert » ou « payant ».')
        return value

    def validate(self, attrs):
        fin = attrs.get('fin')
        if fin and attrs['verdict'] != COUVERT:
            raise ConflitEtat({
                'fin': 'La date de fin ne vaut que pour « couvert ».'})
        if fin and fin < self.context['date_reference']:
            raise ConflitEtat({
                'fin': 'La fin précède le jour où la garantie est jugée.'})
        return attrs


def _ticket_ou_404(request, pk):
    qs = scope_queryset(
        Ticket.objects.filter(company=request.user.company).select_related(
            'equipement', 'company'),
        request.user, ['technicien_responsable', 'created_by'])
    return get_object_or_404(qs, pk=pk)


def _parc(request, action):
    """Portée d'``EquipementViewSet`` pour cette action (lecture D22
    comprise ; ``None`` = portée d'écriture)."""
    qs = Equipement.objects.filter(
        company=request.user.company).select_related('company')
    ids = visible_user_ids(request.user)
    if ids is not None:
        qs = qs.filter(portee_du_parc(request.user, ids, action))
    return qs


def _equipement_ou_404(request, pk, action=None):
    return get_object_or_404(_parc(request, action), pk=pk)


def _ecrivable(request, equipement):
    """Un appareil lu seulement par D22 n'offre aucune écriture à l'écran."""
    return _parc(request, None).filter(pk=equipement.pk).exists()


def _palier_responsable(user):
    """Même règle que ``TicketSerializer.validate_couverture`` (ACSV54)."""
    return getattr(user, 'menu_tier', None) in (
        CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)


class _PalierResponsable(BasePermission):
    message = 'Seul un responsable ou un administrateur change la couverture.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated
                    and _palier_responsable(request.user))


def _enregistrer(request, objet, date_reference):
    saisie = _DecisionSerializer(
        data=request.data, context={'date_reference': date_reference})
    saisie.is_valid(raise_exception=True)
    ajouter_decision(objet, request.user, **saisie.validated_data)
    objet.refresh_from_db()
    return saisie.validated_data


def _reponse(request, donnees, code, ecrivable=True, avertissement=''):
    """``peut_decider`` dit ce que la route d'écriture acceptera."""
    droit = HasPermissionOrLegacy(code)().has_permission(request, None)
    return Response(lecture({
        **donnees, 'avertissement': avertissement,
        'peut_decider': bool(
            ecrivable and droit and _palier_responsable(request.user))},
        request.user))


def _reponse_equipement(request, equipement):
    """La fiche décide sur le ticket retenu, sinon sur l'équipement."""
    donnees = couverture_equipement(equipement, request.user)
    if donnees['ticket']:
        return _reponse(request, donnees, 'sav_gerer')
    return _reponse(request, donnees, 'equipement_gerer',
                    _ecrivable(request, equipement))


@extend_schema(responses=_REPONSE)
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_voir')])
def couverture_du_ticket(request, pk):
    return _reponse(request, couverture_ticket(_ticket_ou_404(request, pk)),
                    'sav_gerer')


@extend_schema(responses=_REPONSE)
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('equipement_voir')])
def couverture_de_l_equipement(request, pk):
    return _reponse_equipement(
        request, _equipement_ou_404(request, pk, 'retrieve'))


@extend_schema(request=_DecisionSerializer, responses=_REPONSE,
               extensions=_CORPS_DECISION)
@api_view(['POST'])
@parser_classes(PARSEURS_JSON)
@permission_classes([_PalierResponsable, HasPermissionOrLegacy('sav_gerer')])
def decider_couverture_du_ticket(request, pk):
    ticket = _ticket_ou_404(request, pk)
    decision = _enregistrer(request, ticket, ticket.date_reference_couverture)
    return _reponse(
        request, couverture_ticket(ticket), 'sav_gerer',
        avertissement=avertissement_facture(
            ticket, decision['ligne'], decision['verdict']))


@extend_schema(request=_DecisionSerializer, responses=_REPONSE,
               extensions=_CORPS_DECISION)
@api_view(['POST'])
@parser_classes(PARSEURS_JSON)
@permission_classes(
    [_PalierResponsable, HasPermissionOrLegacy('equipement_gerer')])
def decider_couverture_de_l_equipement(request, pk):
    equipement = _equipement_ou_404(request, pk)
    _enregistrer(request, equipement, timezone.localdate())
    return _reponse_equipement(request, equipement)


_DEUX = inline_serializer('DeuxGaranties', {
    'client_fin': serializers.DateField(allow_null=True),
    'fabricant_debut': serializers.DateField(allow_null=True),
    'fabricant_fin': serializers.DateField(allow_null=True),
    'fabricant_source': serializers.CharField(allow_blank=True),
    'fabricant_plus_court': serializers.BooleanField(),
    'fabricant_fini_client_couvert': serializers.BooleanField(),
    'peut_modifier': serializers.BooleanField(),
})


class _FabricantSerializer(serializers.Serializer):
    debut = serializers.DateField(required=False, allow_null=True)
    fin = serializers.DateField(error_messages={
        'null': 'La date de fin est obligatoire.',
        'required': 'La date de fin est obligatoire.'})
    source = ChaineStricte(max_length=160, error_messages={
        'blank': 'La source est obligatoire.',
        'required': 'La source est obligatoire.'})

    def validate(self, attrs):
        debut = attrs.get('debut')
        if debut and attrs['fin'] < debut:
            raise ConflitEtat({
                'fin': 'La fin précède le départ.'})
        return attrs


def _reponse_deux(request, equipement):
    droit = HasPermissionOrLegacy('equipement_gerer')()
    return Response(lecture(
        {**deux_garanties(equipement),
         'peut_modifier': bool(droit.has_permission(request, None)
                               and _ecrivable(request, equipement))},
        request.user))


@extend_schema(responses=_DEUX)
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('equipement_voir')])
def deux_garanties_de_l_equipement(request, pk):
    return _reponse_deux(
        request, _equipement_ou_404(request, pk, 'retrieve'))


@extend_schema(request=_FabricantSerializer, responses=_DEUX)
@api_view(['POST'])
@parser_classes(PARSEURS_JSON)
@permission_classes([HasPermissionOrLegacy('equipement_gerer')])
def saisir_la_garantie_fabricant(request, pk):
    equipement = _equipement_ou_404(request, pk)
    saisie = _FabricantSerializer(data=request.data)
    saisie.is_valid(raise_exception=True)
    valeurs = dict(saisie.validated_data)
    # La source relue masquée (ou à montant, d'un autre) n'écrase rien.
    if not ecrire(equipement, 'garantie_fabricant_source', valeurs['source'],
                  request.user, request):
        valeurs['source'] = equipement.garantie_fabricant_source
    return _reponse_deux(request, saisir_garantie_fabricant(
        equipement, request.user, **valeurs))

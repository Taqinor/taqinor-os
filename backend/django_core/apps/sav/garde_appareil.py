"""D19 / XS-F22 — appareil du client emporté puis rendu.

Le journal vit dans ``Ticket.gardes_appareil`` : une liste où l'on AJOUTE
seulement. Chaque ligne (« prise » ou « retour ») porte qui et quand, posés par
le serveur. Deux reçus PDF datés, sans prix, sans note interne, avec la place
de deux signatures. Fichier à part : ``views.py`` ne grossit plus.
"""
from datetime import datetime

from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from django.utils.html import format_html
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.response import Response

from apps.ventes.utils.pdf import _company_context, _html_to_pdf
from authentication.permissions import HasPermissionOrLegacy
from core.champs_stricts import ChaineStricte
from core.conflit_etat import ConflitEtat
from core.texte_libre import pour_document, sans_montant

from . import activity, selectors_assistant as lectures
from .models import Ticket

PRISE = 'prise'
RETOUR = 'retour'


class _Prise(serializers.Serializer):
    etat = serializers.CharField(
        required=False, allow_blank=True, max_length=500)
    designation = serializers.CharField(
        required=False, allow_blank=True, max_length=200)
    serie = serializers.CharField(
        required=False, allow_blank=True, max_length=100)


class _Retour(serializers.Serializer):
    etat = ChaineStricte(max_length=500, error_messages={
        'blank': "Écrivez l'état de l'appareil au retour.",
        'required': "Écrivez l'état de l'appareil au retour."})


_APPAREIL = inline_serializer('SavGardeAppareilLie', {
    'designation': serializers.CharField(),
    'serie': serializers.CharField()}, allow_null=True)
_GARDE = inline_serializer('SavGardeLigne', {
    'numero': serializers.IntegerField(),
    'designation': serializers.CharField(),
    'serie': serializers.CharField(),
    'etat': serializers.CharField(),
    'pris_le': serializers.DateTimeField(),
    'pris_par': serializers.CharField(),
    'rendu_le': serializers.DateTimeField(allow_null=True),
    'rendu_par': serializers.CharField(),
    'etat_retour': serializers.CharField(),
    'jours': serializers.IntegerField()}, many=True)
_ETAT = inline_serializer('SavGardesAppareil', {
    'chez_nous': serializers.BooleanField(),
    'appareil': _APPAREIL,
    'gardes': _GARDE})


def _appareil_lie(ticket):
    """Désignation et série de l'équipement lié, sinon ``None``."""
    equipement = ticket.equipement
    if equipement is None:
        return None
    produit = equipement.produit
    return {'designation': produit.nom if produit else '',
            'serie': equipement.numero_serie or ''}


def _jour(iso):
    return timezone.localtime(datetime.fromisoformat(iso)).date()


def gardes(ticket):
    """Les gardes lues du journal, dans l'ordre ; ``jours`` court jusqu'à
    aujourd'hui tant que l'appareil n'est pas rendu."""
    lignes = []
    for entree in ticket.gardes_appareil or []:
        if entree.get('action') == PRISE:
            lignes.append({
                'numero': len(lignes) + 1,
                'designation': entree.get('designation', ''),
                'serie': entree.get('serie', ''),
                'etat': entree.get('etat', ''),
                'pris_le': entree['le'],
                'pris_par': entree.get('par_nom', ''),
                'rendu_le': None, 'rendu_par': '', 'etat_retour': ''})
        elif lignes:
            lignes[-1].update(
                rendu_le=entree['le'], rendu_par=entree.get('par_nom', ''),
                etat_retour=entree.get('etat', ''))
    for ligne in lignes:
        fin = (_jour(ligne['rendu_le']) if ligne['rendu_le']
               else timezone.localdate())
        ligne['jours'] = (fin - _jour(ligne['pris_le'])).days
    return lignes


def _chez_nous(lignes):
    return bool(lignes) and lignes[-1]['rendu_le'] is None


def _etat(ticket):
    lignes = gardes(ticket)
    appareil = _appareil_lie(ticket)
    if appareil:
        appareil = {cle: sans_montant(valeur) for cle, valeur in appareil.items()}
    return {'chez_nous': _chez_nous(lignes), 'appareil': appareil,
            'gardes': [dict(ligne, etat=sans_montant(ligne['etat']),
                            etat_retour=sans_montant(ligne['etat_retour']),
                            designation=sans_montant(ligne['designation']),
                            serie=sans_montant(ligne['serie'])) for ligne in lignes]}


def _ticket(request, pk):
    ticket = lectures.ticket_pour_fiche(request.user, pk)
    if ticket is None:
        raise NotFound('Ticket introuvable.')
    return ticket


def _saisie_prise(ticket, data):
    """Ce qui est écrit à la prise : l'équipement lié fait foi, la saisie ne
    sert que sans lui."""
    saisie = _Prise(data=data)
    saisie.is_valid(raise_exception=True)
    valeurs = saisie.validated_data
    appareil = _appareil_lie(ticket) or {
        'designation': valeurs.get('designation', ''),
        'serie': valeurs.get('serie', '')}
    if not appareil['designation']:
        # Dépend du ticket (appareil lié ou non), inexprimable au schéma : 409.
        raise ConflitEtat({'designation': [
            'Écrivez quel appareil vous emportez.']})
    return dict(appareil, etat=valeurs.get('etat', ''))


@transaction.atomic
def _inscrire(ticket, user, action, data=None):
    """Ajoute une ligne sous verrou : un double clic ne l'écrit pas deux
    fois."""
    frais = Ticket.objects.select_for_update().get(pk=ticket.pk)
    chez_nous = _chez_nous(gardes(frais))
    ligne = {'action': action, 'par': user.pk,
             'par_nom': activity.nom_a_l_ecran(user),
             'le': timezone.now().isoformat()}
    if action == PRISE:
        if frais.annule:
            raise ConflitEtat({'detail': 'Ticket annulé : rien à emporter.'})
        if chez_nous:
            raise ConflitEtat({'detail': 'Cet appareil est déjà chez nous.'})
        ligne.update(_saisie_prise(frais, data))
    elif not chez_nous:
        raise ConflitEtat({'detail': "Cet appareil n'est pas chez nous."})
    else:
        saisie = _Retour(data=data)
        saisie.is_valid(raise_exception=True)
        ligne['etat'] = saisie.validated_data['etat']
    frais.gardes_appareil = [*(frais.gardes_appareil or []), ligne]
    frais.save(update_fields=['gardes_appareil', 'date_modification'])
    activity.log_note(frais, user, (
        'Appareil du client emporté.' if action == PRISE
        else 'Appareil du client rendu.'))
    return frais


def _ligne(libelle, valeur):
    return format_html('<tr><th>{}</th><td>{}</td></tr>', libelle, valeur)


def html_recu(ticket, garde, sens):
    """HTML d'un reçu de prise ou de retour : rien d'autre que les faits."""
    societe = _company_context(company=ticket.company)
    client = ticket.client
    nom = f"{client.nom} {client.prenom or ''}".strip() if client else ''

    def le(iso):
        return timezone.localtime(
            datetime.fromisoformat(iso)).strftime('%d/%m/%Y à %H:%M')

    lignes = [_ligne('Ticket', ticket.reference), _ligne('Client', nom),
              _ligne('Appareil', garde['designation'])]
    if garde['serie']:
        lignes.append(_ligne('N° de série', garde['serie']))
    # Papier signé : chaque reçu ne dit que l'état constaté CE jour-là.
    etat = garde['etat'] if sens == PRISE else garde['etat_retour']
    if etat:
        lignes.append(_ligne(
            'État constaté' if sens == PRISE else 'État au retour',
            pour_document(etat)))
    lignes.append(_ligne('Emporté le', le(garde['pris_le'])))
    if sens == RETOUR:
        lignes.append(_ligne('Rendu le', le(garde['rendu_le'])))
        s = 's' if garde['jours'] > 1 else ''
        lignes.append(_ligne('Gardé', f"{garde['jours']} jour{s}"))
    logo = (format_html('<img class="logo" src="{}">', societe['logo_uri'])
            if societe['logo_uri'] else '')
    coordonnees = ' · '.join(filter(None, (
        societe['entreprise_adresse'], societe['entreprise_telephone'],
        societe['entreprise_email'])))
    return format_html(
        '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>'
        'body{{font-family:Helvetica,Arial,sans-serif;font-size:12px;'
        'color:#222}} h1{{font-size:20px;color:{}}} .logo{{max-height:60px}} '
        'table{{width:100%;border-collapse:collapse;margin:18px 0}} '
        'th,td{{text-align:left;padding:7px;border-bottom:1px solid #ddd}} '
        'th{{width:35%}} .signatures td{{height:90px;vertical-align:top;'
        'border:1px solid #999;width:50%}}</style></head><body>'
        '{}<p><strong>{}</strong><br>{}</p><h1>{}</h1><table>{}</table>'
        '<table class="signatures"><tr><td>Signature du client</td>'
        '<td>Signature pour {}</td></tr></table></body></html>',
        societe['couleur_principale'], logo, societe['entreprise_nom'],
        coordonnees,
        'Reçu de prise' if sens == PRISE else 'Reçu de retour',
        format_html('{}' * len(lignes), *lignes),
        societe['entreprise_nom'])


@extend_schema(responses={200: _ETAT})
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_voir')])
def etat_garde(request, pk):
    """``GET /api/django/sav/tickets/<pk>/garde-appareil/``."""
    return Response(_etat(_ticket(request, pk)))


@extend_schema(request=_Prise, responses={200: _ETAT})
@api_view(['POST'])
@permission_classes([HasPermissionOrLegacy('sav_gerer')])
def prendre_appareil(request, pk):
    """``POST …/garde-appareil/prendre/``."""
    ticket = _inscrire(
        _ticket(request, pk), request.user, PRISE, request.data)
    return Response(_etat(ticket))


@extend_schema(request=_Retour, responses={200: _ETAT})
@api_view(['POST'])
@permission_classes([HasPermissionOrLegacy('sav_gerer')])
def rendre_appareil(request, pk):
    """``POST …/garde-appareil/rendre/``."""
    return Response(_etat(_inscrire(
        _ticket(request, pk), request.user, RETOUR, request.data)))


@extend_schema(
    responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([HasPermissionOrLegacy('sav_voir')])
def recu_garde(request, pk, numero, sens):
    """``GET …/garde-appareil/<numero>/recu/<prise|retour>/`` — le reçu PDF."""
    ticket = _ticket(request, pk)
    garde = next(
        (g for g in gardes(ticket) if g['numero'] == numero), None)
    if (garde is None or sens not in (PRISE, RETOUR)
            or (sens == RETOUR and not garde['rendu_le'])):
        raise NotFound('Reçu introuvable.')
    reponse = HttpResponse(
        _html_to_pdf(html_recu(ticket, garde, sens)),
        content_type='application/pdf')
    reponse['Content-Disposition'] = (
        f'inline; filename="recu-{sens}-{ticket.reference}.pdf"')
    return reponse

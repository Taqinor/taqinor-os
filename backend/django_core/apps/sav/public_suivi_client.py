"""PT-35 — ``POST ticket/<token>/repondre/`` (contrat ``ticket_suivi_public.json``) :
le client répond dans le fil de SON ticket, photo facultative, sans compte."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view, authentication_classes, permission_classes, throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import signalement_client
from .models import Ticket
from .public_views import SavPublicThrottle, _noindex, _not_found


class SavReponsePubliqueThrottle(SavPublicThrottle):
    """Une écriture sans compte : plafond propre et bas."""
    scope = 'sav_public_reponse'
    rate = '10/minute'


_MessagePublic = inline_serializer('SavMessagePublic', {
    'texte': serializers.CharField(),
    'le': serializers.DateTimeField(),
    'du_client': serializers.BooleanField(),
    'auteur': serializers.CharField(allow_null=True),
}, many=True)


class ReponsePubliqueRequete(serializers.Serializer):
    texte = serializers.CharField(max_length=signalement_client.LONGUEUR_MAX)
    photo = serializers.FileField(required=False, allow_null=True)


@extend_schema(request=ReponsePubliqueRequete, responses={201: inline_serializer(
    'SavReponsePubliqueEnregistree', {'messages': _MessagePublic})})
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([SavReponsePubliqueThrottle])
def ticket_public_repondre(request, token):
    """Le ticket vient du jeton, jamais du corps. Ticket clos ou annulé : 409."""
    ticket = Ticket.objects.select_related(
        'company', 'technicien_responsable').filter(share_token=token).first() if token else None
    if ticket is None:
        return _not_found()
    if not signalement_client.peut_repondre(ticket):
        return _noindex(Response(
            {'detail': 'Cette demande est fermée : contactez-nous pour en ouvrir une autre.'},
            status=status.HTTP_409_CONFLICT))
    corps = ReponsePubliqueRequete(data=request.data)
    if not corps.is_valid():
        return _noindex(Response(corps.errors, status=status.HTTP_400_BAD_REQUEST))
    try:
        signalement_client.repondre(
            ticket, corps.validated_data['texte'], corps.validated_data.get('photo'))
    except signalement_client.PhotoRefusee as refus:
        return _noindex(Response({'photo': [str(refus)]}, status=status.HTTP_400_BAD_REQUEST))
    return _noindex(Response({'messages': signalement_client.fil_public(ticket)},
                             status=status.HTTP_201_CREATED))

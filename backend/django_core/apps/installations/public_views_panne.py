"""PT-35 (D-PP-24) — ``POST intervention/<token>/panne/`` : depuis son lien de
suivi, le client signale une panne avec une photo facultative. Mauvais jeton :
le 404 neutre des autres pages. Le ticket est créé par le SAV
(``sav.signalement_client``)."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .public_views import (
    PublicTokenThrottle, _EntetesPublicsMixin, _intervention_du_lien_client,
)
from .suivi_client import panne_signalable


class PublicPanneThrottle(PublicTokenThrottle):
    """Une écriture sans compte : plafond propre et bas."""
    scope = 'installations_public_panne'

    def get_rate(self):
        return '5/min'


class PanneRequete(serializers.Serializer):
    description = serializers.CharField(max_length=4000)
    photo = serializers.FileField(required=False, allow_null=True)


class PannePubliqueView(_EntetesPublicsMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicPanneThrottle]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @extend_schema(request=PanneRequete, responses={201: inline_serializer(
        'PannePubliqueEnregistree', {
            'reference': serializers.CharField(), 'jeton': serializers.CharField()})})
    def post(self, request, token):
        from apps.sav.signalement_client import PhotoRefusee, signaler_panne
        interv = _intervention_du_lien_client(token)
        if interv is None:
            return Response({'detail': 'Lien invalide ou expiré.'},
                            status=status.HTTP_404_NOT_FOUND)
        if not panne_signalable(interv.installation):
            return Response(
                {'detail': "Votre installation n'est pas encore en service : "
                           'contactez la personne qui suit votre dossier.'},
                status=status.HTTP_409_CONFLICT)
        corps = PanneRequete(data=request.data)
        if not corps.is_valid():
            return Response(corps.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            ticket = signaler_panne(interv.installation, corps.validated_data['description'],
                                    corps.validated_data.get('photo'))
        except PhotoRefusee as refus:
            return Response({'photo': [str(refus)]}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'reference': ticket.reference, 'jeton': ticket.share_token},
                        status=status.HTTP_201_CREATED)

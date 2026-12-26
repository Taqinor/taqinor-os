"""PATCH /api/django/auth/me/telephone/ — le numéro de l'utilisateur courant.

En libre service, comme la langue d'interface : sa propre ligne et elle seule,
rien d'autre n'est lu du corps."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import permissions
from rest_framework import serializers as drf_serializers
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .telephone import SCHEMA_PATCH_TELEPHONE, TelephoneRequete


class MonTelephoneView(APIView):  # ENF15 : toujours LA ligne de l'appelant
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=SCHEMA_PATCH_TELEPHONE,
        responses=inline_serializer('MonTelephoneReponse', {
            'phone_number': drf_serializers.CharField(allow_null=True)}))
    def patch(self, request):
        entree = TelephoneRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        request.user.phone_number = entree.validated_data['phone_number']
        request.user.save(update_fields=['phone_number'])
        return Response({'phone_number': request.user.phone_number})

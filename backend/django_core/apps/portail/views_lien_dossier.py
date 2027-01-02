"""PT-24 — ``GET|POST|DELETE portail/clients/<id>/lien-dossier/`` : le bureau
relit, ouvre ou ferme le lien « Votre dossier ». La page montre des montants :
réservé aux responsables et au Directeur, comme les autres partages (D-PP-20)."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy, IsResponsableOrAdmin

from . import lien_dossier

_LIEN = inline_serializer('LienDossierClient', {
    'url': serializers.CharField(allow_null=True),
    'expire_le': serializers.DateTimeField(allow_null=True)})


class LienDossierClientView(APIView):
    permission_classes = [IsResponsableOrAdmin, HasPermissionOrLegacy('ventes_voir')]
    permission_module = 'ventes'

    @staticmethod
    def _client(request, client_id):
        from apps.crm.selectors import client_base_qs
        from core.scoping import scope_client_queryset
        client = scope_client_queryset(
            client_base_qs(request.user.company), request.user).filter(pk=client_id).first()
        if client is None:
            raise NotFound('Client introuvable.')
        return client

    @staticmethod
    def _servi(request, lien):
        from apps.ventes.services import public_url
        return {'url': public_url(f'/dossier/{lien.token}', request) if lien else None,
                'expire_le': lien.expire_le if lien else None}

    @extend_schema(responses=_LIEN)
    def get(self, request, client_id):
        client = self._client(request, client_id)
        return Response(self._servi(request, lien_dossier.lien_ouvert(client.company, client.pk)))

    @extend_schema(request=None, responses={201: _LIEN})
    def post(self, request, client_id):
        from apps.audit.models import AuditLog

        from .views_client import _auditer_portail
        client = self._client(request, client_id)
        lien = lien_dossier.ouvrir(client.company, client, request.user)
        _auditer_portail(AuditLog.Action.CREATE, request, instance=lien,
                         detail=f'Lien « Votre dossier » ouvert pour le client #{client.pk}')
        return Response(self._servi(request, lien), status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request, client_id):
        client = self._client(request, client_id)
        lien_dossier.fermer(client.company, client.pk)
        return Response(status=status.HTTP_204_NO_CONTENT)

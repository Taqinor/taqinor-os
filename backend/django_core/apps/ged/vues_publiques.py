"""DT-16 — ce que dit un lien de partage avant d'ouvrir le fichier (sans login)."""
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import (
    api_view, authentication_classes, permission_classes, throttle_classes,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from . import openapi as oa
from . import services
from .infos_publiques import infos_partage
from .views import PublicPartageRateThrottle, _ged_noindex


class InfosPartageRateThrottle(PublicPartageRateThrottle):
    """Son propre compteur : lire la page n'use pas les essais du fichier."""
    scope = 'public_ged_partage_infos'


@extend_schema(responses={200: oa.PUBLIC_PARTAGE_INFO, 410: oa.PUBLIC_ERREUR})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([InfosPartageRateThrottle])
def public_partage_infos(request, token):
    """Société, nom du document, date de fin. Mêmes refus que le fichier :
    404 (inconnu, coupé, en corbeille), 410 (terminé). Sans mot de passe, la
    réponse dit seulement qu'il en faut un."""
    statut, partage = services.resolve_partage_public(token)
    if statut == services.PARTAGE_INTROUVABLE:
        return _ged_noindex(Response(
            {'detail': "Ce lien de partage est introuvable ou a été révoqué."},
            status=status.HTTP_404_NOT_FOUND))
    if statut == services.PARTAGE_EXPIRE:
        return _ged_noindex(Response(
            {'detail': "Ce lien de partage a expiré ou n'est plus disponible."},
            status=status.HTTP_410_GONE))
    return _ged_noindex(Response(infos_partage(partage)))

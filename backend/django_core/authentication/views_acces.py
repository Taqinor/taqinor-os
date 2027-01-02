"""GET /api/django/auth/qui-ouvre/ — à qui demander un droit (TR-59).

La page de refus nomme les administrateurs actifs de la société du lecteur :
leur nom et leur rôle, rien d'autre. Comptes internes seulement."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .cookie_auth import refuser_societe_suspendue
from .models import CustomUser
from .permissions import IsAuthenticatedInterne

PERSONNE = inline_serializer('QuiOuvreUnDroit', {
    'nom': drf_serializers.CharField(),
    'role': drf_serializers.CharField()}, many=True)


class QuiOuvreView(APIView):
    permission_classes = [IsAuthenticatedInterne]

    @extend_schema(responses=PERSONNE)
    def get(self, request):
        refuser_societe_suspendue(request.user)  # /auth/ est exempté ailleurs
        if request.user.company_id is None:
            return Response([])
        comptes = (CustomUser.admins_actifs_qs(request.user.company)
                   .exclude(pk=request.user.pk).select_related('role')
                   .order_by('first_name', 'username'))
        return Response([
            {'nom': c.get_full_name() or c.username,
             'role': c.role.nom if c.role else 'Administrateur'}
            for c in comptes if not c.acces_termine])

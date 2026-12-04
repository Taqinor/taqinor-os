"""Lien public du PDF d'un acte du dossier contractuel — sans compte.

Le client ouvre le lien reçu par WhatsApp (``views_contrats.ActeWhatsappView``)
et lit son acte. Le jeton est signé par ce serveur pour UN acte et une langue
(``contrats/liens.py``) ; tout le reste répond le même 404, sans rien révéler :
jeton altéré ou expiré, acte rouvert ou annulé, chantier annulé.

Lecture pure : rien n'est écrit (``pdf_de_l_acte(deposer=False)``).
"""
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ventes.public.noyau import (
    LINK_EXPIRED_MESSAGE, PublicLinkRateThrottle,
)

from .contrats import liens, selectors, services


class ActePublicPdfView(APIView):
    """Le PDF en vigueur d'un acte émis ou signé, derrière son jeton."""
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PublicLinkRateThrottle]

    def finalize_response(self, request, response, *args, **kwargs):
        # Réponse publique (200 comme 404) : jamais indexée, jamais gardée en
        # cache partagé, type de contenu jamais deviné.
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        return response

    @extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    def get(self, request, token):
        lu = liens.lire_jeton(token)
        acte = selectors.acte_du_lien_public(lu[0]) if lu else None
        if acte is None:
            return Response({'detail': LINK_EXPIRED_MESSAGE},
                            status=status.HTTP_404_NOT_FOUND)
        langue = lu[1]
        pdf = services.pdf_de_l_acte(acte, langue, deposer=False)
        nom = (acte.reference or f'acte-{acte.pk}') + (
            '-ar' if langue == 'ar' else '')
        reponse = HttpResponse(pdf, content_type='application/pdf')
        reponse['Content-Disposition'] = f'inline; filename="{nom}.pdf"'
        return reponse

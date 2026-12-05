"""AVIS150 — pré-visite à distance : la page PUBLIQUE (sans login).

Montée sous ``/api/django/public/visites/`` (``public_urls.py``). Patron des
pages publiques tokenisées du dépôt (``apps/installations/public_views.py``,
``ventes.ShareLink``) :

* jeton inconnu, révoqué, expiré, ou visite close → 404 « Lien invalide ou
  expiré », jamais 403 (on ne confirme rien à un tiers) ;
* débit limité par (IP, jeton) — lecture, dépôt de photo et réponses ont
  chacun leur compteur ;
* ``noindex`` + ``no-store`` + ``nosniff`` sur toute réponse ;
* aucune donnée hors de la visite du jeton : prénom, nom de la société
  émettrice, date prévue — jamais d'adresse, de téléphone, de prix ni d'id
  interne. Toute écriture prend la société de la visite du lien.
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from . import pre_visite


class PreVisiteThrottle(SimpleRateThrottle):
    """Anti-brute-force du jeton : clé (IP, jeton), 30 lectures / min."""
    scope = 'visites_pre_visite'
    rate = '30/min'

    def get_cache_key(self, request, view):
        kwargs = getattr(view, 'kwargs', None) or {}
        ident = f"{self.get_ident(request)}:{kwargs.get('token', '')}"
        return self.cache_format % {'scope': self.scope, 'ident': ident}

    def get_rate(self):
        return self.rate


class PreVisitePhotoThrottle(PreVisiteThrottle):
    """Les photos partent une par une : 40 dépôts / heure par (IP, jeton) —
    au-delà du plafond de photos d'un lien, jamais une rafale de 10 Mo."""
    scope = 'visites_pre_visite_photo'
    rate = '40/hour'


class PreVisiteReponsesThrottle(PreVisiteThrottle):
    scope = 'visites_pre_visite_reponses'
    rate = '20/hour'


_INVALIDE = {'detail': 'Lien invalide ou expiré.'}

_PAYLOAD = inline_serializer('PreVisitePublique', {
    'societe': serializers.CharField(),
    'prenom': serializers.CharField(),
    'date_prevue': serializers.CharField(allow_null=True),
    'expires_at': serializers.CharField(),
    'demandes': serializers.ListField(child=serializers.DictField()),
    'questions': serializers.ListField(child=serializers.DictField()),
    'reponses': serializers.DictField(),
    'reponses_envoyees': serializers.BooleanField(),
})
_ERREURS = inline_serializer('PreVisitePubliqueErreur', {
    'erreurs': serializers.DictField()})


class _PublicBase(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [PreVisiteThrottle]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Robots-Tag'] = 'noindex, nofollow, noarchive'
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        response['Referrer-Policy'] = 'no-referrer'
        return response

    @staticmethod
    def _invalide():
        return Response(_INVALIDE, status=status.HTTP_404_NOT_FOUND)


class PreVisitePubliqueView(_PublicBase):
    """La page du client : ce qu'on lui demande et où il en est."""

    @extend_schema(responses={200: _PAYLOAD, 404: None})
    def get(self, request, token):
        lien = pre_visite.lien_public(token)
        if lien is None:
            return self._invalide()
        pre_visite.marquer_ouvert(lien)
        return Response(pre_visite.payload_public(lien))


class PreVisitePhotoPubliqueView(_PublicBase):
    """Une photo, champ ``demande`` (compteur / tableau / toiture) + ``fichier``."""
    throttle_classes = [PreVisitePhotoThrottle]
    parser_classes = [MultiPartParser]

    @extend_schema(
        request={'multipart/form-data': inline_serializer('PreVisitePhotoCorps', {
            'demande': serializers.ChoiceField(choices=pre_visite.CODES_DEMANDES),
            'fichier': serializers.ImageField()})},
        responses={201: _PAYLOAD, 400: _ERREURS, 404: None})
    def post(self, request, token):
        lien = pre_visite.lien_public(token)
        if lien is None:
            return self._invalide()
        demande = request.data.get('demande') if hasattr(request.data, 'get') else None
        champ, message = pre_visite.deposer_photo(
            lien, demande, request.FILES.get('fichier'))
        if champ:
            return Response({'erreurs': {champ: message}},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(pre_visite.payload_public(lien),
                        status=status.HTTP_201_CREATED)


class PreVisiteReponsesPubliqueView(_PublicBase):
    """Les réponses aux questions, ``{reponses: {code: valeur}}`` (fusion)."""
    throttle_classes = [PreVisiteReponsesThrottle]
    parser_classes = [JSONParser]

    @extend_schema(
        request=inline_serializer('PreVisiteReponsesCorps', {
            'reponses': serializers.DictField()}),
        responses={200: _PAYLOAD, 400: _ERREURS, 404: None})
    def post(self, request, token):
        lien = pre_visite.lien_public(token)
        if lien is None:
            return self._invalide()
        corps = request.data if isinstance(request.data, dict) else None
        erreurs = pre_visite.enregistrer_reponses(lien, corps)
        if erreurs:
            return Response({'erreurs': erreurs},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(pre_visite.payload_public(lien))

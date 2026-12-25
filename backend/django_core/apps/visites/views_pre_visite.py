"""AVIS150 — pré-visite à distance : le côté ERP (utilisateur connecté).

Une ``APIView`` à part, montée AVANT le routeur sur
``visites/<id>/pre-visite/`` — et non une ``@action`` du viewset : la table
``VisiteTerrainViewSet.PERMISSIONS_ECRITURE`` est figée par le gel L5 (K10).
Même portée que le détail de la visite : ``selectors.visites_visibles`` sur
les visites de LA société de l'appelant, donc la visite d'un collègue hors
portée ou d'une autre société répond 404, jamais 403.

* ``GET``    — l'état : lien vivant (URL, expiration, ouvert / répondu),
  photos et réponses reçues du client, message WhatsApp FR + darija ;
* ``POST``   — crée le lien (ou rend l'actif ; ``{regenerer: true}`` en émet
  un neuf et révoque l'ancien) ; 409 si la visite n'est plus ouverte ;
* ``DELETE`` — révoque le lien (le client voit « lien expiré ») ;
* ``POST journaliser/`` — le message a été ouvert dans WhatsApp (chatter).
"""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import ScopedPermission
from core.texte_libre import EcritureSansMentionMixin

from . import pre_visite, selectors

_LIEN = inline_serializer('PreVisiteLienEtat', {
    'url': serializers.CharField(),
    'expires_at': serializers.CharField(),
    'ouvert_le': serializers.CharField(allow_null=True),
    'reponses_le': serializers.CharField(allow_null=True),
}, allow_null=True)
_ETAT = inline_serializer('VisitePreVisite', {
    'lien': _LIEN,
    'photos': serializers.ListField(child=inline_serializer('PreVisitePhoto', {
        'id': serializers.IntegerField(),
        'demande': serializers.CharField(allow_null=True),
        'slot_code': serializers.CharField(),
        'url': serializers.CharField(),
        'recue_le': serializers.CharField(),
    })),
    'reponses': serializers.ListField(child=inline_serializer('PreVisiteReponse', {
        'code': serializers.CharField(),
        'question': serializers.CharField(),
        'reponse': serializers.CharField(),
    })),
    'message': inline_serializer('PreVisiteMessage', {
        'corps_fr': serializers.CharField(),
        'corps_darija': serializers.CharField(),
        'wa_url_fr': serializers.CharField(allow_null=True),
        'wa_url_darija': serializers.CharField(allow_null=True),
    }, allow_null=True),
})
_ERREURS = inline_serializer('PreVisiteErreur', {'erreurs': serializers.DictField()})


class _PreVisiteBase(EcritureSansMentionMixin, APIView):
    permission_classes = [ScopedPermission]
    read_permission = 'visites_voir'
    write_permission = 'visites_modifier'

    def _visite(self, request, pk):
        from core.mixins import company_qs

        from .models import VisiteTerrain

        base = company_qs(
            VisiteTerrain.objects.select_related('lead', 'commercial'),
            request.user)
        return selectors.visites_visibles(request.user, base=base).filter(
            pk=pk).first()

    @staticmethod
    def _introuvable():
        return Response({'detail': 'Visite introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)


class PreVisiteView(_PreVisiteBase):

    def _etat(self, request, visite):
        from apps.ventes.services import public_url

        lien = pre_visite.lien_actif(visite)
        url = None if lien is None else public_url(
            pre_visite.chemin_public(lien), request)
        etat = pre_visite.etat_bureau(visite, lien, url)
        masquer = not getattr(request.user, 'can_view_client_pii', True)
        etat['message'] = None if lien is None else pre_visite.messages_whatsapp(
            lien, request.user, url, masquer_numero=masquer)
        return etat

    @extend_schema(responses={200: _ETAT, 404: None})
    def get(self, request, pk):
        visite = self._visite(request, pk)
        if visite is None:
            return self._introuvable()
        return Response(self._etat(request, visite))

    @extend_schema(
        request=inline_serializer('PreVisiteCreer', {
            'regenerer': serializers.BooleanField(required=False)}),
        responses={201: _ETAT, 200: _ETAT, 404: None, 409: _ERREURS})
    def post(self, request, pk):
        visite = self._visite(request, pk)
        if visite is None:
            return self._introuvable()
        if visite.statut not in pre_visite.STATUTS_OUVERTS:
            return Response({'erreurs': {'statut': (
                'La visite n’est plus ouverte : une pré-visite ne sert '
                'qu’avant ou pendant la visite.')}},
                status=status.HTTP_409_CONFLICT)
        corps = request.data if isinstance(request.data, dict) else {}
        regenerer = corps.get('regenerer') in (True, 'true', '1', 1)
        avant = pre_visite.lien_actif(visite)
        lien = pre_visite.creer_lien(visite, request.user, regenerer=regenerer)
        code = status.HTTP_200_OK if avant is not None and avant.pk == lien.pk \
            else status.HTTP_201_CREATED
        return Response(self._etat(request, visite), status=code)

    @extend_schema(responses={200: _ETAT, 404: None})
    def delete(self, request, pk):
        visite = self._visite(request, pk)
        if visite is None:
            return self._introuvable()
        pre_visite.revoquer(visite)
        return Response(self._etat(request, visite))


class PreVisiteJournaliserView(_PreVisiteBase):

    @extend_schema(
        request=inline_serializer('PreVisiteJournaliserCorps', {
            # Motif plutôt qu'énumération : un enum « langue » entre en
            # collision de nom avec ceux d'autres apps (drf-spectacular).
            'langue': serializers.RegexField(
                r'^(fr|darija)$', required=False,
                help_text='fr (défaut) ou darija')}),
        responses={201: inline_serializer('PreVisiteJournalise', {
            'langue': serializers.CharField(),
            'activite': serializers.IntegerField()}),
            400: _ERREURS, 404: None})
    def post(self, request, pk):
        visite = self._visite(request, pk)
        if visite is None:
            return self._introuvable()
        corps = request.data if isinstance(request.data, dict) else {}
        langue = corps.get('langue') or 'fr'
        if langue not in pre_visite.LANGUES:
            return Response({'erreurs': {'langue': 'Langue inconnue : fr ou darija.'}},
                            status=status.HTTP_400_BAD_REQUEST)
        activite = pre_visite.journaliser_ouverture(visite, request.user, langue)
        return Response({'langue': langue, 'activite': activite.id},
                        status=status.HTTP_201_CREATED)

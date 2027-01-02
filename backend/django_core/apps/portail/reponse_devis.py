"""PT-33 — « Demander une modification » d'un devis, ou le refuser, avec ses mots : la même règle
depuis « Votre dossier » et depuis l'espace client. La réponse est notée et le responsable
prévenu ; aucun statut ne change."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.roles.permissions import IsPortalClientUser
from core.conflit_etat import ConflitEtat

from . import services


class ReponseDevisRequete(serializers.Serializer):
    type = serializers.ChoiceField(choices=('modifier', 'refuser'))
    # Seulement pour un refus : les motifs de la page de la proposition.
    motif = serializers.CharField(required=False, allow_blank=True, default='')
    texte = serializers.CharField(required=False, allow_blank=True, default='', max_length=2000)


REPONSE_DEVIS = inline_serializer('DossierReponseDevis', {
    'reponse': serializers.JSONField(allow_null=True)})


def repondre(company, client_id, devis_id, corps):
    """La réponse relue ; 404 devis d'un autre client, 409 déjà répondu ou clos, 400 mots manquants."""
    from apps.ventes.selectors import devis_du_client_portail_obj
    from apps.ventes.selectors_portail import devis_du_dossier_client
    from apps.ventes.services import reponse_devis_deja_recue, repondre_devis_client

    def ligne():
        return next((d for d in devis_du_dossier_client(company, client_id)
                     if str(d['id']) == str(devis_id)), None)
    avant = ligne()
    if avant is None:
        raise NotFound('Introuvable.')
    demande = ReponseDevisRequete(data=corps)
    demande.is_valid(raise_exception=True)
    demande = demande.validated_data
    if not avant['repondable']:
        raise ConflitEtat({'detail': "Ce devis n'attend plus de réponse."})
    devis = devis_du_client_portail_obj(company, client_id, devis_id)
    mots = {'type_reponse': demande['type'], 'motif': demande['motif'], 'texte': demande['texte'].strip()}
    if avant['reponse'] and avant['reponse']['type'] == demande['type']:
        if reponse_devis_deja_recue(devis, **mots):  # RES-4 — le même envoi, réponse perdue
            return avant['reponse']
        raise ConflitEtat({'detail': 'Votre réponse nous est déjà parvenue.'})
    erreur = repondre_devis_client(devis, **mots)
    if erreur:
        raise ValidationError(erreur)
    return ligne()['reponse']


class ReponseDevisMixin:
    """Greffée sur ``MesDevisPortailViewSet``."""

    @staticmethod
    def _lignes(request):
        from apps.ventes.selectors import devis_du_client_portail
        from apps.ventes.selectors_portail import devis_du_dossier_client

        from .views_client import _scope
        company, client_id = _scope(request)
        lus = {d['id']: d for d in devis_du_dossier_client(company, client_id)}
        ecrit = services.peut_ecrire_portail_client(request.user)  # en lecture seule, aucun bouton voué au refus
        return [{**d, 'repondable': bool(ecrit and lus.get(d['id'], {}).get('repondable')),
                 'reponse': lus.get(d['id'], {}).get('reponse')}
                for d in devis_du_client_portail(company, client_id)]

    @extend_schema(parameters=[OpenApiParameter('id', OpenApiTypes.INT, OpenApiParameter.PATH)],
                   request=ReponseDevisRequete, responses={201: REPONSE_DEVIS})
    @action(detail=True, methods=['post'], url_path='reponse', permission_classes=[IsPortalClientUser])
    def reponse(self, request, pk=None):
        from .views_client import _scope
        if not services.peut_ecrire_portail_client(request.user):
            raise PermissionDenied('Votre accès est en lecture seule : vous ne pouvez pas répondre à un devis.')
        return Response({'reponse': repondre(*_scope(request), pk, request.data)},
                        status=status.HTTP_201_CREATED)

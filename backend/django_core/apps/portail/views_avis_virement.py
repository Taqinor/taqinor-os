"""PT-25 — ``POST mes-factures/<id>/virement-effectue/`` (contrat
``contract_samples/mes_factures_virement.json``), greffée sur
``MesFacturesPortailViewSet``."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.roles.permissions import IsPortalClientUser
from core.conflit_etat import ConflitEtat

from . import avis_virement, services
from .serializers import VirementAnnonceSerializer


class VirementEffectueRequete(serializers.Serializer):
    date = serializers.DateField()
    montant = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=1)
    recu = serializers.FileField(required=False, allow_null=True)
    #: Question P — vrai : remplace l'annonce que le bureau n'a pas encore vérifiée.
    corrige = serializers.BooleanField(required=False, default=False)


class VirementEffectueReponse(serializers.Serializer):
    virement_annonce = VirementAnnonceSerializer()


class AvisVirementMixin:
    @staticmethod
    def _lignes(request):
        """Les factures du client, chacune avec son virement annoncé et pas
        encore vérifié par le bureau (``null`` sinon)."""
        from apps.ventes.selectors import factures_du_client_portail

        from .views_client import _scope
        company, client_id = _scope(request)
        lignes = factures_du_client_portail(company, client_id)
        annonces = avis_virement.avis_en_cours(
            company, [(f['id'], f['montant_du']) for f in lignes if f['payable']])
        return [{**f, 'virement_annonce': avis_virement.servi(annonces.get(f['id']))}
                for f in lignes]

    @extend_schema(
        parameters=[OpenApiParameter('id', OpenApiTypes.INT, OpenApiParameter.PATH)],
        responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'], url_path='pdf', permission_classes=[IsPortalClientUser])
    def pdf(self, request, pk=None):
        """La facture à lire, le même document que dans « Votre dossier »."""
        from apps.ventes.selectors import facture_du_client_portail
        from apps.ventes.selectors_portail import pdf_facture_portail

        from .public_views_dossier import _pdf
        from .views_client import _scope
        facture = facture_du_client_portail(*_scope(request), pk)
        if facture is None or facture.statut == 'annulee':
            raise NotFound('Introuvable.')
        return _pdf(lambda: pdf_facture_portail(facture))

    @extend_schema(
        parameters=[OpenApiParameter('id', OpenApiTypes.INT, OpenApiParameter.PATH)],
        request=VirementEffectueRequete,
        responses={201: VirementEffectueReponse})
    @action(detail=True, methods=['post'], url_path='virement-effectue',
            permission_classes=[IsPortalClientUser],
            parser_classes=[MultiPartParser, FormParser, JSONParser])
    def virement_effectue(self, request, pk=None):
        """Le client annonce son virement : le bureau est prévenu, la facture
        reste due et aucun paiement n'est créé."""
        from apps.audit.models import AuditLog
        from apps.ventes.selectors import facture_du_client_portail, facture_est_payable_portail

        from .views_client import _auditer_portail, _scope
        if not services.peut_ecrire_portail_client(request.user):
            raise PermissionDenied('Votre accès est en lecture seule : vous ne pouvez pas '
                                   'annoncer de virement.')
        company, client_id = _scope(request)
        facture = facture_du_client_portail(company, client_id, pk)
        if facture is None:
            raise NotFound('Introuvable.')
        if not facture_est_payable_portail(facture):
            raise ConflitEtat({'detail': "Cette facture n'est plus à régler."})
        corps = VirementEffectueRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        try:
            avis = avis_virement.annoncer(
                facture, corps.validated_data['date'], corps.validated_data['montant'],
                corps.validated_data.get('recu'), corps.validated_data['corrige'])
        except avis_virement.AvisRefuse as refus:
            if refus.champ:
                raise ValidationError({refus.champ: str(refus)})
            raise ConflitEtat({'detail': str(refus)})
        reponse = Response({'virement_annonce': avis_virement.servi(avis)},
                           status=status.HTTP_201_CREATED)
        if getattr(avis, 'rejoue', False):  # RES-3 — déjà noté, le bureau déjà prévenu
            return reponse
        corrige = getattr(avis, 'corrige', False)
        _auditer_portail(AuditLog.Action.UPDATE if corrige else AuditLog.Action.CREATE, request, instance=avis,
                         detail=f'Virement {"corrigé" if corrige else "annoncé"} pour la facture {facture.reference}')
        avis_virement.prevenir(avis, company, client_id)
        return reponse

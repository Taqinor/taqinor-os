"""
Endpoints de génération de PDF après-vente, à partir d'un chantier
(installations.Installation). Tout est scopé à la société de l'utilisateur :
un id de chantier d'une autre société renvoie 404.

Aucun de ces documents n'expose de prix d'achat / marge.
"""
from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from apps.installations.models import Installation
from core.selectors import get_company_object

from . import builders, dossier_remise
from .selectors import motif_du_refus
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer)
from rest_framework import serializers as drf_serializers


def _scope_chantier(qs, user):
    """ADOC69/ADOC196 — portée de LECTURE de la fiche chantier (retrieve de
    ``InstallationViewSet``), à sa source : ``chantiers_du_compte``. Un document
    de chantier ne sort jamais vers un rôle qui ne voit pas la fiche, et sort
    vers tout rôle qui la voit."""
    from apps.installations.selectors_portee import chantiers_du_compte
    return chantiers_du_compte(qs, user)


def _get_chantier_or_404(request, pk):
    """Récupère un chantier scopé à la société ET à la portée du rôle de
    l'utilisateur, sinon 404.

    YRBAC11 — délègue au helper canonique ``core.selectors.get_company_object``
    (même comportement : 404 indistinct d'un id inexistant), sur un queryset
    pré-optimisé (select_related/prefetch_related préservés).

    ADOC69 — ``extra_scope`` applique la portée de la fiche chantier : un rôle
    restreint qui n'est ni technicien ni créateur reçoit 404, comme
    ``GET /api/django/installations/chantiers/<id>/``."""
    qs = Installation.objects.select_related(
        'client', 'devis', 'company', 'technicien_responsable',
    ).prefetch_related('devis__lignes__produit')
    return get_company_object(qs, pk, request.user, extra_scope=_scope_chantier)


def _refus_etat(chantier, attestation_type=None):
    """ADOC72 — garde d'état serveur des documents de chantier (la règle N6 ne
    vit plus seulement dans l'écran). Renvoie une ``Response`` 409 nommée, ou
    ``None`` si le document peut être émis :

    * chantier annulé → 409 « Chantier annulé » (les quatre documents) ;
    * chantier pas encore installé → 409 (les quatre documents) ;
    * attestation « fin de travaux » d'un chantier à recette NON conforme →
      409 (le PV, qui constate les réserves, reste autorisé).
    """
    motif = motif_du_refus(chantier, attestation_type)
    if motif is None:
        return None
    return Response({'detail': motif}, status=status.HTTP_409_CONFLICT)


def _pdf_response(pdf_bytes, filename):
    resp = HttpResponse(pdf_bytes, content_type='application/pdf')
    resp['Content-Disposition'] = f'attachment; filename="{filename}"'
    return resp


# ADOC72 — refus d'état documenté (409 {detail}) en plus du PDF.
_Refus409 = inline_serializer('DocumentChantierRefusEtat', {
    'detail': drf_serializers.CharField()})
_PDF = {(200, 'application/pdf'): OpenApiTypes.BINARY, 409: _Refus409}


class LectureChantiersOuVentes(LectureDuModule):
    """ALEC19 (patron APFS108) — un code ``installations`` OU ``ventes``."""

    def has_permission(self, request, view):
        for self.module_fige in ('installations', 'ventes'):
            if super().has_permission(request, view):
                return True
        return False


class _BaseDocumentView(APIView):
    permission_classes = [LectureChantiersOuVentes]


class PVReceptionView(_BaseDocumentView):
    """N21 — PV de réception des travaux (ADOC70 : figé en GED une fois
    signé, servi tel quel ensuite)."""

    @extend_schema(
        parameters=[OpenApiParameter('definitive', OpenApiTypes.STR,
                                     required=False,
                                     enum=['1', 'true', 'oui', '0', 'false'])],
        responses=_PDF)
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        refus = _refus_etat(chantier)
        if refus is not None:
            return refus
        if str(request.query_params.get('definitive', '')).lower() in (
                '1', 'true', 'oui'):  # ACSV32 : PV de réception définitive
            if not chantier.date_reception_definitive:
                return Response({'detail': 'Réception définitive non prononcée'},
                                status=status.HTTP_409_CONFLICT)
            pdf = builders.pv_reception_definitive_pour_client(chantier)
            return _pdf_response(
                pdf, f'pv-reception-definitive-{chantier.reference}.pdf')
        pdf = builders.pv_reception_pour_client(chantier)
        return _pdf_response(pdf, f'pv-reception-{chantier.reference}.pdf')


class BonLivraisonView(_BaseDocumentView):
    """N22 — Bon de livraison (ADOC70 : figé en GED une fois signé)."""

    @extend_schema(responses=_PDF)
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        refus = _refus_etat(chantier)
        if refus is not None:
            return refus
        pdf = builders.bon_livraison_pour_client(chantier)
        return _pdf_response(pdf, f'bon-livraison-{chantier.reference}.pdf')


def _peut_attester(request, chantier):
    """Les attestations : aux responsables DU chantier (ADOC69, ADOC202)."""
    from apps.installations.selectors import scoper_chantiers  # portée propriétaire seule (D-ADOC-VER4-1)
    return IsResponsableOrAdmin().has_permission(request, None) and scoper_chantiers(
        Installation.objects.filter(pk=chantier.pk), request.user).exists()


_PieceDuDossier = inline_serializer('PieceDuDossierDeRemise', {
    'cle': drf_serializers.CharField(), 'libelle': drf_serializers.CharField()}, many=True)


class PiecesDossierRemiseView(_BaseDocumentView):
    """DT-53 — ce que le dossier de remise peut contenir aujourd'hui."""

    @extend_schema(responses={200: _PieceDuDossier, 409: _Refus409})
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        return _refus_etat(chantier) or Response(
            dossier_remise.pieces_du_dossier(chantier, _peut_attester(request, chantier)))


class DossierRemiseView(_BaseDocumentView):
    """N23 — Dossier de remise (handover pack). DT-53 — ``?pieces=`` : les
    clés gardées, séparées par des virgules ; sans lui, la fiche seule."""

    @extend_schema(
        parameters=[OpenApiParameter('pieces', OpenApiTypes.STR, required=False)],
        responses=_PDF)
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        refus = _refus_etat(chantier)
        if refus is not None:
            return refus
        if 'pieces' not in request.query_params:
            pdf = builders.generate_dossier_remise(chantier)
        else:
            attester = _peut_attester(request, chantier)
            gardees = set(filter(None, request.query_params['pieces'].split(',')))
            if gardees - {p['cle'] for p in dossier_remise.pieces_du_dossier(chantier, attester)}:
                return Response({'pieces': ["Une pièce demandée n'existe pas pour ce chantier."]},
                                status=status.HTTP_400_BAD_REQUEST)
            pdf = dossier_remise.composer(chantier, gardees, attester)
        return _pdf_response(pdf, f'dossier-remise-{chantier.reference}.pdf')


class AttestationView(_BaseDocumentView):
    """N24 — Attestation (type via ?type=installation|fin_travaux).

    ADOC69 — l'attestation porte la signature de la société : réservée aux
    responsables et admins (``IsResponsableOrAdmin``), un compte portail reste
    refusé (``IsAnyRole``)."""
    permission_classes = [LectureChantiersOuVentes, IsResponsableOrAdmin]

    @extend_schema(
        parameters=[
            OpenApiParameter('type', OpenApiTypes.STR, required=False,
                             enum=list(builders.ATTESTATION_TYPES)),
            OpenApiParameter('regenerer', OpenApiTypes.STR, required=False,
                             enum=['1', 'true', 'oui', '0', 'false']),
        ],
        responses=_PDF)
    def get(self, request, pk):
        chantier = _get_chantier_or_404(request, pk)
        if not _peut_attester(request, chantier):
            return Response({'detail': 'Attestation réservée aux responsables du chantier.'},
                            status=status.HTTP_403_FORBIDDEN)
        attestation_type = request.query_params.get('type', 'installation')
        if attestation_type not in builders.ATTESTATION_TYPES:
            return Response(
                {'detail': "Type d'attestation inconnu.",
                 'types': list(builders.ATTESTATION_TYPES.keys())},
                status=status.HTTP_400_BAD_REQUEST,
            )
        refus = _refus_etat(chantier, attestation_type)
        if refus is not None:
            return refus
        # ADOC70 — figée à la première émission ; ?regenerer=1 = nouvelle
        # version datée du jour (la vue est déjà réservée aux responsables).
        regenerer = str(request.query_params.get('regenerer', '')).lower() \
            in ('1', 'true', 'oui')
        pdf = builders.attestation_pour_client(
            chantier, attestation_type, regenerer=regenerer)
        return _pdf_response(
            pdf, f'attestation-{attestation_type}-{chantier.reference}.pdf')

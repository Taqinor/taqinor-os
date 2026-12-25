"""Les FICHIERS que montrent une réserve et un relevé de n° de série, servis
dans la portée de la fiche qui les montre (même patron que
``photos_client.SonMemoInterventionView``) : qui la lit lit le fichier, personne
d'autre. L'adresse générique ``records/attachments/<id>/download/`` rend 404 au
Technicien.

* ``GET chantiers/<id>/reserves/<rid>/photo/fichier/`` et
  ``GET chantiers/<id>/reserves/<rid>/memos/<memo_id>/fichier/`` — portée de la
  réception du chantier (``selectors_portee.chantiers_du_compte``) ;
* ``GET interventions/<id>/reserves/<rid>/photo/fichier/`` et
  ``GET interventions/<id>/serials/<sid>/plaque/fichier/`` — portée de
  l'intervention (``selectors_portee.interventions_de_terrain``).

Hors portée, autre société, réserve ou relevé d'ailleurs, fichier absent : 404."""
from django.http import Http404
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.views import APIView

from authentication.permissions import LectureDuModule

from .. import field_services
from ..droits_intervention import refus_de_role
from ..permissions import LectureDeLEtatSeulement
from . import _openapi as oa
from .commissioning import ReserveDuChantierMixin
from .photos_client import PhotosClientInterventionView, _fichier

MESSAGE_FICHIER_INTROUVABLE = 'Fichier introuvable.'


def _ligne(lignes, pk):
    """La ligne ``pk`` de ``lignes`` ; inconnue ou id hors borne : 404."""
    ligne = lignes.filter(pk=pk).first() if 1 <= int(pk) <= oa.ID_MAX else None
    if ligne is None:
        raise NotFound(MESSAGE_FICHIER_INTROUVABLE)
    return ligne


def _servir(piece):
    from apps.records.storage import fetch_attachment
    data = fetch_attachment(piece.file_key)[0] if piece is not None else None
    if not data:
        raise NotFound(MESSAGE_FICHIER_INTROUVABLE)
    return _fichier(data, piece.mime)


def _servir_image(piece_id, chantier):
    """La pièce ``piece_id`` si c'est une IMAGE de ce chantier ou d'une de ses
    interventions ; 404 sinon. Une réserve peut désigner n'importe quelle pièce
    de la société : cette route n'en sert pas une que la fiche ne porte pas
    (document d'un autre dossier, son d'un mémo réservé)."""
    from django.contrib.contenttypes.models import ContentType
    from django.db.models import Q

    from apps.records.models import Attachment

    from ..models import Installation, Intervention
    types = ContentType.objects.get_for_models(Installation, Intervention)
    return _servir(Attachment.objects.filter(
        Q(content_type=types[Installation], object_id=chantier.pk)
        | Q(content_type=types[Intervention],
            object_id__in=chantier.interventions.values('pk')),
        pk=piece_id, company_id=chantier.company_id, mime__startswith='image/').first())


class _ReserveDuChantierLue(ReserveDuChantierMixin):
    def _chantier(self, request, pk):
        """La portée de LECTURE : l'équipier qui lit la réception ouvre ses fichiers."""
        from ..models import Installation
        from ..selectors_portee import chantiers_du_compte
        chantier = chantiers_du_compte(
            Installation.objects.filter(company=request.user.company), request.user
        ).filter(pk=pk).first() if pk <= oa.ID_MAX else None
        if chantier is None:
            raise Http404
        return chantier

    def _reserve(self, request, pk, rid):
        from ..services import reserves_chantier_qs
        chantier = self._chantier(request, pk)
        return chantier, _ligne(reserves_chantier_qs(chantier), rid)


class PhotoReserveChantierView(_ReserveDuChantierLue, APIView):
    """La photo d'une réserve, à qui lit la réception du chantier."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, rid):
        chantier, reserve = self._reserve(request, pk, rid)
        return _servir_image(reserve.photo_id, chantier)


class SonReserveChantierView(_ReserveDuChantierLue, APIView):
    """Le SON de la note dictée d'une réserve, à qui lit la réception du
    chantier, même hors de la portée de l'intervention. Texte réservé au bureau
    pour ce compte (``field_services.son_reserve``) : 403."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, rid, memo_id):
        chantier, reserve = self._reserve(request, pk, rid)
        memo = reserve.memo
        if (memo is None or memo.pk != memo_id
                or memo.intervention.installation_id != chantier.pk):
            raise NotFound(MESSAGE_FICHIER_INTROUVABLE)
        if field_services.son_reserve(memo, request.user):
            raise PermissionDenied(refus_de_role(field_services.MESSAGE_SON_RESERVE))
        return _servir(memo.audio)


class PhotoReserveInterventionView(oa.JsonOnlyMixin, APIView):
    """La photo d'une réserve, à qui lit les réserves de l'intervention."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, rid):
        intervention = PhotosClientInterventionView._intervention(self, request, pk)
        return _servir_image(
            _ligne(intervention.reserves, rid).photo_id, intervention.installation)


class PlaqueSerieView(oa.JsonOnlyMixin, APIView):
    """La photo de plaque d'un relevé, à qui lit les relevés de l'intervention."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, sid):
        intervention = PhotosClientInterventionView._intervention(self, request, pk)
        return _servir_image(
            _ligne(intervention.serials, sid).plaque_attachment_id, intervention.installation)

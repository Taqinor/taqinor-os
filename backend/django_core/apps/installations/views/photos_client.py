"""ACHT1903 — routes des photos pour le client (contrat
``contract_samples/intervention_photos_client.json``) :

* ``GET|POST interventions/<id>/photos-client/`` — le technicien de
  l'intervention (ou un membre de son équipe, ou le bureau) choisit au plus 3
  photos du jour ;
* ``GET chantiers/<id>/photos-client/`` — le bureau lit les photos proposées ;
* ``GET chantiers/<id>/photos-client/<photo_id>/fichier/`` — l'image d'une
  photo acceptée, pour l'aperçu « Ce que voit le client » du bureau ;
* ``POST chantiers/<id>/photos-client/<photo_id>/relire/`` — le bureau accepte
  ou retire.

Société et portée par ``selectors_portee.interventions_de_terrain`` /
``chantiers_visibles`` (sinon 404). Aucun envoi vers l'extérieur.
"""
from rest_framework import serializers
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from core.conflit_etat import ConflitEtat

from .. import field_services, photos_client
from ..droits_intervention import refus_de_role
from ..permissions import (
    LectureDeLEtatSeulement,
    FicheReserveeAuBureau, REFUS_VUE_ETAT, la_route_ouvre, lit_seulement_l_etat,
    peut_modifier_la_fiche,
)
from . import _openapi as oa

MESSAGE_CHOIX_RESERVE = (
    "Seule l'équipe de l'intervention choisit les photos pour le client.")
MESSAGE_DOCUMENT_RESERVE = "Document réservé au bureau : son nom porte un montant."


class ChoixPhotosRequete(serializers.Serializer):
    photos = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=oa.ID_MAX),
        allow_empty=True, max_length=photos_client.MAX)

    def validate_photos(self, valeur):
        # Une photo citée deux fois compte une fois (aucun refus : un corps
        # conforme au schéma ne reçoit jamais 400).
        return list(dict.fromkeys(valeur))


class RelirePhotoRequete(serializers.Serializer):
    decision = serializers.ChoiceField(choices=['accepter', 'retirer'])


def _ecrit_au_bureau(request, view):
    """Le compte écrit la fiche du chantier au bureau (jamais le Technicien)."""
    user = request.user
    return (peut_modifier_la_fiche(user) and bool(getattr(user, 'is_responsable', False))
            and DroitDeLaGrille('installation_gerer')().has_permission(request, view))


def _interventions_ouvertes(request):
    """Les interventions dont CE compte lit les fichiers (hors : 404)."""
    from ..models import Intervention
    from ..selectors_portee import interventions_de_terrain
    return interventions_de_terrain(
        Intervention.objects.filter(company=request.user.company), request.user)


class PhotosClientInterventionView(oa.JsonOnlyMixin, APIView):
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    def _intervention(self, request, pk):
        if lit_seulement_l_etat(request.user):
            raise PermissionDenied(REFUS_VUE_ETAT)
        if not 1 <= int(pk) <= oa.ID_MAX:  # id hors borne : 404, jamais un 500 ORM
            raise NotFound('Intervention introuvable.')
        intervention = _interventions_ouvertes(request).filter(pk=pk).first()
        if intervention is None:
            raise NotFound('Intervention introuvable.')
        return intervention

    def _peut_choisir(self, request, intervention):
        from ..gps_tracking_service import membre_de_l_intervention
        return (membre_de_l_intervention(intervention, request.user)
                or _ecrit_au_bureau(request, self))

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request, pk):
        intervention = self._intervention(request, pk)
        return Response(photos_client.photos_de_l_intervention(
            intervention, self._peut_choisir(request, intervention)))

    @oa.extend_schema(request=ChoixPhotosRequete,
                      responses={200: oa.OBJ, 400: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        intervention = self._intervention(request, pk)
        if not self._peut_choisir(request, intervention):
            raise PermissionDenied({'detail': MESSAGE_CHOIX_RESERVE, 'code': 'droit_manquant'})
        ids = oa.corps_valide(ChoixPhotosRequete, request)['photos']
        try:
            photos_client.choisir(intervention, ids, request.user)
        except photos_client.ChoixRefuse as exc:
            raise ConflitEtat({'detail': str(exc)})
        return Response(photos_client.photos_de_l_intervention(intervention, True))


def _fichier(data, mime):
    from django.http import HttpResponse
    reponse = HttpResponse(data, content_type=mime or 'application/octet-stream')
    reponse['Content-Disposition'] = 'inline'
    reponse['X-Content-Type-Options'] = 'nosniff'
    return reponse


def _refuser_son_reserve(intervention, piece, request):
    """Le son d'un mémo dont le texte porte un montant réservé au bureau
    (``field_services.son_reserve``) : 403, quelle que soit l'adresse."""
    if piece is not None and piece.pk in field_services.sons_reserves(intervention, request.user):
        raise PermissionDenied(refus_de_role(field_services.MESSAGE_SON_RESERVE))


class PhotoInterventionView(oa.JsonOnlyMixin, APIView):
    """Rejeu P4 n° 1, défaut 1 — le FICHIER d'une photo d'intervention, servi
    dans la portée de l'intervention (``interventions_de_terrain``). Un compte au
    rôle Technicien ne lit que les photos des interventions dont il est le
    technicien ou un membre de l'équipe. Hors portée, autre société, pièce
    d'une autre intervention ou fichier absent : 404. Le son d'un mémo réservé
    au bureau : 403, comme sur sa propre route."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, photo_id):
        from apps.records.selectors import document_reserve_au_bureau
        from apps.records.storage import fetch_attachment

        from ..gps_tracking_service import membre_de_l_intervention
        intervention = PhotosClientInterventionView._intervention(self, request, pk)
        if (not peut_modifier_la_fiche(request.user)
                and not membre_de_l_intervention(intervention, request.user)):
            raise NotFound('Intervention introuvable.')
        att = (photos_client.photo_de_l_intervention(intervention, photo_id)
               if 1 <= int(photo_id) <= oa.ID_MAX else None)
        _refuser_son_reserve(intervention, att, request)
        if att is not None and document_reserve_au_bureau(att, request.user):
            raise PermissionDenied(refus_de_role(MESSAGE_DOCUMENT_RESERVE))
        data = fetch_attachment(att.file_key)[0] if att is not None else None
        if not data:
            raise NotFound('Photo introuvable.')
        return _fichier(data, att.mime)


class SonMemoInterventionView(oa.JsonOnlyMixin, APIView):
    """P49-01 — le SON d'un mémo vocal : qui lit les mémos de l'intervention
    (``memos/`` : ``interventions_de_terrain``) les entend. Hors portée, mémo
    d'une autre intervention, sans son ou fichier absent : 404. Texte réservé
    au bureau pour ce compte : 403, le son ne se masque pas en partie."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, memo_id):
        from apps.records.storage import fetch_attachment
        intervention = PhotosClientInterventionView._intervention(self, request, pk)
        memo = (intervention.voice_memos.select_related('audio').filter(pk=memo_id).first()
                if 1 <= int(memo_id) <= oa.ID_MAX else None)
        son = memo.audio if memo is not None else None
        _refuser_son_reserve(intervention, son, request)
        data = fetch_attachment(son.file_key)[0] if son is not None else None
        if not data:
            raise NotFound('Mémo introuvable.')
        return _fichier(data, son.mime)


class _ChantierMixin:
    def get_queryset(self):
        # Portée de la requête en cours : large en lecture, stricte en écriture.
        from ..confirmation_pose import chantiers_lisibles
        return chantiers_lisibles(self.request)

    def _chantier(self, request, pk):
        if lit_seulement_l_etat(request.user):
            raise PermissionDenied(REFUS_VUE_ETAT)
        if not 1 <= int(pk) <= oa.ID_MAX:
            raise NotFound('Chantier introuvable.')
        installation = self.get_queryset().filter(pk=pk).first()
        if installation is None:
            raise NotFound('Chantier introuvable.')
        return installation


class PhotosClientChantierView(_ChantierMixin, oa.JsonOnlyMixin, APIView):
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request, pk):
        installation = self._chantier(request, pk)
        return Response(photos_client.photos_du_chantier(
            installation, la_route_ouvre(
                RelirePhotoClientView, 'post', request.user, installation)))


class PhotoApercuClientView(_ChantierMixin, oa.JsonOnlyMixin, APIView):
    """Le FICHIER d'une photo acceptée, lu par la session de l'employé dans la
    portée de la fiche. Autre société, hors portée, photo d'un autre chantier,
    non acceptée ou fichier absent : 404."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses={(200, '*/*'): oa.OpenApiTypes.BINARY})
    def get(self, request, pk, photo_id):
        from apps.records.storage import fetch_attachment
        installation = self._chantier(request, pk)
        att = (photos_client.photo_de_l_apercu(installation, photo_id)
               if 1 <= int(photo_id) <= oa.ID_MAX else None)
        data = fetch_attachment(att.file_key)[0] if att is not None else None
        if not data:
            raise NotFound('Photo introuvable.')
        return _fichier(data, att.mime)


class RelirePhotoClientView(_ChantierMixin, oa.JsonOnlyMixin, APIView):
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer'),
                          FicheReserveeAuBureau]

    @oa.extend_schema(request=RelirePhotoRequete,
                      responses={200: oa.OBJ, 400: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk, photo_id):
        installation = self._chantier(request, pk)
        decision = oa.corps_valide(RelirePhotoRequete, request)['decision']
        if not 1 <= int(photo_id) <= oa.ID_MAX:
            raise NotFound('Photo introuvable.')
        try:
            ligne = photos_client.relire(
                installation, photo_id, decision == 'accepter', request.user)
        except photos_client.ChoixRefuse as exc:
            raise ConflitEtat({'detail': str(exc)})
        if ligne is None:
            raise NotFound('Photo introuvable.')
        return Response(ligne)

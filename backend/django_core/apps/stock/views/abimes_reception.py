"""ASTK291 — photos d'une réception et réclamations des articles abîmés."""
import hashlib

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.records.models import Attachment
from apps.records.storage import delete_attachment, fetch_attachment, store_attachment
from authentication.permissions import HasPermissionOrLegacy, IsAdminRole, LectureDuModule
from core.champs_stricts import ChaineStricte
from core.idempotency import IdempotencyConflict, IdempotentCreateMixin
from core.viewsets import CompanyScopedModelViewSet

from ..abimes_reception import (
    AbimeSerializer, PhotoSerializer, ReclamationSerializer, photo,
    presenter, presenter_reclamations, regler,
)
from ..corps_achats import valider_corps
from ..erreurs_achats import ConflitEtat
from ..models import AbimeReception, DetailReception, ReceptionFournisseur
from ..openapi_helpers import BINARY, P, STR
from ..utils.params import ID_MAX, booleen_requete_ou_400

GENRES = ['abime', 'bon']


class PhotoReceptionCorps(serializers.Serializer):
    """``POST receptions-fournisseur/{id}/photos/`` (multipart)."""
    photo = serializers.FileField()
    genre = serializers.ChoiceField(choices=GENRES)
    abime = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=ID_MAX)


class RejeuSansDoublonMixin:
    """Le contrat commun de ``Idempotency-Key``, sans son ``create``."""

    _idempotency_key = IdempotentCreateMixin._idempotency_key
    _idempotency_endpoint = IdempotentCreateMixin._idempotency_endpoint
    _avec_idempotence = IdempotentCreateMixin._avec_idempotence


class _RequeteAvecContenu:
    """La requête, dont ``data`` porte aussi l'empreinte du fichier : le contrat
    commun ne compare un fichier que par son nom."""

    def __init__(self, request):
        self._request = request
        self.data = request.data.dict()
        fichier = self.data.get('photo')
        if hasattr(fichier, 'chunks'):
            empreinte = hashlib.sha256()
            for morceau in fichier.chunks():
                empreinte.update(morceau)
            fichier.seek(0)
            self.data['contenu'] = empreinte.hexdigest()

    def __getattr__(self, nom):
        return getattr(self._request, nom)


class PhotosReceptionActionsMixin(RejeuSansDoublonMixin):
    """Photos jointes APRÈS la réception (une photo qui échoue ne bloque rien)."""

    @extend_schema(request={'multipart/form-data': PhotoReceptionCorps},
                   responses={201: PhotoSerializer})
    @action(detail=True, methods=['post'], url_path='photos',
            parser_classes=[MultiPartParser],
            permission_classes=[HasPermissionOrLegacy('achats_receptionner')])
    def photos(self, request, pk=None):
        reception = self.get_object()
        try:
            return self._avec_idempotence(
                _RequeteAvecContenu(request), lambda: self._joindre(request, reception),
                suffixe=f'photos.{pk}')
        except IdempotencyConflict as exc:
            raise ConflitEtat(
                'Cette « Idempotency-Key » a déjà servi pour une autre photo : '
                'celle-ci n’a pas été ajoutée.') from exc

    @transaction.atomic
    def _joindre(self, request, reception):
        saisie = valider_corps(PhotoReceptionCorps, request)
        company = request.user.company
        # Verrou : une annulation concurrente ne passe pas entre lecture et ajout.
        reception = ReceptionFournisseur.objects.select_for_update().get(
            pk=reception.pk, company=company)
        if reception.statut == ReceptionFournisseur.Statut.ANNULE:
            raise ConflitEtat('Réception annulée : aucune photo ne s’y ajoute.')
        if saisie['genre'] == 'abime':
            if not saisie.get('abime'):
                raise serializers.ValidationError({'abime': ['Indiquez l’article abîmé.']})
            cible = get_object_or_404(
                AbimeReception, pk=saisie['abime'], company=company,
                ligne_reception__reception=reception)
        else:
            # Une photo ne change pas la saisie : `modifiee_le` reste tel quel.
            cible, _cree = DetailReception.objects.get_or_create(
                reception=reception, defaults={'company': company})
        meta, erreur = store_attachment(saisie['photo'], company=company)
        if erreur is None and not meta['mime'].startswith('image/'):
            delete_attachment(meta['file_key'])
            erreur = 'Une photo est attendue (image JPEG, PNG ou WebP).'
        if erreur is not None:
            raise serializers.ValidationError({'photo': [erreur]})
        piece = Attachment.objects.create(
            company=company, content_type=ContentType.objects.get_for_model(cible),
            object_id=cible.pk, uploaded_by=request.user, **meta)
        return Response(photo(reception.pk, piece), status=201)

    @extend_schema(responses={(200, 'image/*'): BINARY})
    @action(detail=True, methods=['get'],
            url_path=r'photos/(?P<photo_id>[0-9]{1,18})/fichier',
            permission_classes=[LectureDuModule])
    def fichier_photo(self, request, pk=None, photo_id=None):
        """Sert la photo à qui lit la réception (même société)."""
        reception = self.get_object()
        company = request.user.company
        piece = get_object_or_404(Attachment, pk=photo_id, company=company)
        modele = piece.content_type.model_class()
        if modele is AbimeReception:
            sienne = AbimeReception.objects.filter(
                company=company, pk=piece.object_id, ligne_reception__reception=reception)
        elif modele is DetailReception:
            sienne = DetailReception.objects.filter(
                company=company, pk=piece.object_id, reception=reception)
        else:
            sienne = AbimeReception.objects.none()
        donnees = fetch_attachment(piece.file_key)[0] if sienne.exists() else None
        if donnees is None:
            return Response({'detail': 'Photo introuvable.'}, status=404)
        reponse = HttpResponse(donnees, content_type=piece.mime)
        reponse['X-Content-Type-Options'] = 'nosniff'
        return reponse


class ReglerCorps(serializers.Serializer):
    """``POST abimes-reception/{id}/regler/`` (tout facultatif)."""
    attente = serializers.ChoiceField(
        choices=AbimeReception.Attente.choices, required=False)
    note = ChaineStricte(required=False, allow_blank=True, max_length=2000)
    clore = serializers.BooleanField(required=False)


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
@extend_schema_view(list=extend_schema(
    parameters=[P('ouvert', STR, desc='Réclamations ouvertes (true) ou closes (false)',
                  enum=['true', 'false', '1', '0'])],
    responses=ReclamationSerializer(many=True)))
class AbimeReceptionViewSet(RejeuSansDoublonMixin, CompanyScopedModelViewSet):
    """Réclamations : les abîmés des réceptions confirmées, les plus anciens d'abord."""
    queryset = AbimeReception.objects.select_related(
        'regle_par', 'ligne_reception__produit', 'ligne_reception__ligne_commande',
        'ligne_reception__reception__bon_commande__fournisseur').order_by('pk')
    serializer_class = AbimeSerializer
    parser_classes = [JSONParser]
    filter_backends = []

    def get_permissions(self):
        if self.action == 'list':
            return [LectureDuModule()]
        if self.action == 'regler':
            return [(HasPermissionOrLegacy('achats_receptionner')
                     | HasPermissionOrLegacy('achats_commander'))()]
        return [IsAdminRole()]

    def get_queryset(self):
        return super().get_queryset().filter(
            ligne_reception__reception__statut=ReceptionFournisseur.Statut.CONFIRME)

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        ouvert = booleen_requete_ou_400(request, 'ouvert')
        if ouvert is not None:
            qs = qs.filter(regle_le__isnull=ouvert)
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(
            presenter_reclamations(page, request.user.company))

    # headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
    @extend_schema(request=ReglerCorps, responses=AbimeSerializer)
    @action(detail=True, methods=['post'])
    def regler(self, request, pk=None):
        return self._avec_idempotence(
            request, lambda: self._regler(request), suffixe=f'regler.{pk}')

    def _regler(self, request):
        abime = self.get_object()
        saisie = valider_corps(ReglerCorps, request)
        regler(abime, request.user, attente=saisie.get('attente'),
               note=saisie.get('note'), clore=saisie.get('clore', False))
        abime.refresh_from_db()
        return Response(presenter([abime], request.user.company)[0])

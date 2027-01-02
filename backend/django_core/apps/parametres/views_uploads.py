"""Vues d'upload / suppression du logo et de la signature (images du profil).

Domaine « Société & identité ». Extrait de l'ancien ``views.py`` sans aucun
changement d'endpoint, de validation de format/taille ni de comportement
(mêmes contrôles d'octets magiques, même nettoyage MinIO, même audit)."""
import uuid

from django.conf import settings
from django.db import transaction
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view,
    permission_classes,
    parser_classes,
)
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier,
)
from apps.ventes.utils.minio_client import ensure_uploads_bucket, get_minio_client
from .models import SettingsAuditLog
from .serializers import CompanyProfileSerializer
from .views_common import _audit_company, _profile
import logging

logger = logging.getLogger(__name__)


_UPLOAD_IMAGE = inline_serializer('UploadImageRequest', {
    'file': serializers.FileField(
        help_text='Image PNG, JPEG ou WebP (2 Mo max).'),
})


@extend_schema(request={'multipart/form-data': _UPLOAD_IMAGE},
               responses={200: CompanyProfileSerializer})
@api_view(['POST'])
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
@parser_classes([MultiPartParser])
def upload_logo(request):
    return _upload_image(request, field='logo_key', prefix='logos')


# ENF11 — la signature n'avait AUCUN schéma (corps et réponse « non devinés ») :
# le fuzzeur postait sans fichier. Même contrat que le logo.
@extend_schema(request={'multipart/form-data': _UPLOAD_IMAGE},
               responses={200: CompanyProfileSerializer})
@api_view(['POST'])
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
@parser_classes([MultiPartParser])
def upload_signature(request):
    return _upload_image(
        request, field='signature_key', prefix='signatures'
    )


_MAGIC_BYTES = {
    b'\x89PNG\r\n\x1a\n': 'image/png',
    b'\xff\xd8\xff': 'image/jpeg',
    b'RIFF': 'image/webp',  # verifie aussi bytes 8-11 == WEBP ci-dessous
}
_ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp'}


def _detect_image_type(header: bytes) -> str | None:
    if header[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if header[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if header[:4] == b'RIFF' and header[8:12] == b'WEBP':
        return 'image/webp'
    return None


def _cle_citee_par_une_identite_figee(company_id, key):
    """AARG48 — l'objet reste au bucket tant qu'une facture émise le cite."""
    from apps.ventes.selectors_facturation import (
        cle_citee_par_une_identite_figee,
    )
    return cle_citee_par_une_identite_figee(company_id, key)


@transaction.atomic
def _ecrire_image(request, profile, field, cle, old, new):
    """La clé de l'image et sa ligne de journal, ensemble."""
    setattr(profile, field, cle)
    profile.save(update_fields=[field])
    SettingsAuditLog.log_change(
        company=_audit_company(request), user=request.user, section='profil',
        field=field,
        field_label='Logo' if field == 'logo_key' else 'Signature',
        old=old, new=new,
    )


def _upload_image(request, field, prefix):
    file = request.FILES.get('file')
    if not file:
        return Response(
            {'detail': 'Aucun fichier fourni.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if file.size > 2 * 1024 * 1024:
        return Response(
            {'detail': 'Fichier trop volumineux (max 2 Mo).'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    header = file.read(12)
    file.seek(0)
    detected = _detect_image_type(header)
    if detected is None:
        return Response(
            {'detail': 'Format non supporté. Utilisez PNG, JPEG ou WebP.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    ext = file.name.rsplit('.', 1)[-1].lower() if '.' in file.name else ''
    if ext not in _ALLOWED_EXTENSIONS:
        ext = detected.split('/')[-1].replace('jpeg', 'jpg')
    key = f"{prefix}/{uuid.uuid4().hex}.{ext}"

    client = get_minio_client()
    ensure_uploads_bucket()  # N108 — self-heal a missing bucket before upload
    client.upload_fileobj(
        file,
        settings.MINIO_BUCKET_UPLOADS,
        key,
        # Le type lu dans les octets, jamais celui qu'annonce l'appelant.
        ExtraArgs={'ContentType': detected},
    )

    profile = _profile(request)
    old_key = getattr(profile, field)
    _ecrire_image(request, profile, field, key, old_key or '',
                  '(image téléversée)')
    # L'ancienne image n'est retirée qu'une fois le changement écrit et tracé.
    if old_key:
        try:
            if not _cle_citee_par_une_identite_figee(profile.company_id, old_key):
                client.delete_object(
                    Bucket=settings.MINIO_BUCKET_UPLOADS, Key=old_key
                )
        except Exception:
            logger.warning("_upload_image : erreur absorbée, repli dégradé", exc_info=True)

    return Response(
        CompanyProfileSerializer(
            profile, context={'request': request}).data,
        status=status.HTTP_200_OK,
    )


@extend_schema(request=None, responses={200: CompanyProfileSerializer})
@api_view(['DELETE'])
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
def delete_logo(request):
    return _delete_image(request, field='logo_key')


@extend_schema(request=None, responses={200: CompanyProfileSerializer})
@api_view(['DELETE'])
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
def delete_signature(request):
    return _delete_image(request, field='signature_key')


def _delete_image(request, field):
    profile = _profile(request)
    key = getattr(profile, field)
    if key:
        _ecrire_image(request, profile, field, '', key, '(supprimé)')
        try:
            if not _cle_citee_par_une_identite_figee(profile.company_id, key):
                client = get_minio_client()
                client.delete_object(
                    Bucket=settings.MINIO_BUCKET_UPLOADS, Key=key
                )
        except Exception:
            logger.warning("_delete_image : erreur absorbée, repli dégradé", exc_info=True)
    return Response(CompanyProfileSerializer(
        profile, context={'request': request}).data)

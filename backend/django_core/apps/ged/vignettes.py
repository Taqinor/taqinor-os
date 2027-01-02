"""DT-46 — la vignette d'une photo, pièce jointe ou document : légère, servie selon
les mêmes droits que le fichier, et sans compter pour une ouverture du document."""
import io

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound

from apps.records.storage import fetch_attachment
from authentication.permissions import IsAnyRole

from . import selectors, services
from .pieces_fiche import pieces_lisibles

COTE = 128


def _photo(user, source, pk):
    """``(mime, clé)`` du fichier que ``user`` peut ouvrir ; ``('', '')`` sinon."""
    if source == 'piece':
        piece = pieces_lisibles(user).filter(pk=pk).first()
        return (piece.mime, piece.file_key) if piece else ('', '')
    # Un document à filigrane ne sort jamais sans lui, même en petit.
    document = selectors.documents_visible_to_user(user).filter(pk=pk, watermark_diffusion=False).first()
    version = document.versions.order_by('-version').first() if document else None
    if version is None or services.cle_d_une_autre_societe(version.company_id, version.file_key):
        return '', ''
    return version.mime, version.file_key


def _reduite(octets):
    from PIL import Image, ImageOps, UnidentifiedImageError
    try:
        with Image.open(io.BytesIO(octets)) as image:
            image.draft('RGB', (COTE * 2, COTE * 2))
            petite = ImageOps.exif_transpose(image)
            petite.thumbnail((COTE, COTE))
            sortie = io.BytesIO()
            petite.convert('RGB').save(sortie, 'JPEG', quality=75)
            return sortie.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        return None


@extend_schema(responses={(200, 'image/jpeg'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def vignette(request, source, pk):
    """Petite image (128 px) d'une photo ; 404 pour tout autre fichier."""
    mime, cle = _photo(request.user, source, pk)
    octets = fetch_attachment(cle)[0] if (mime or '').startswith('image/') else None
    petite = _reduite(octets) if octets else None
    if petite is None:
        raise NotFound('Pas de vignette pour ce fichier.')
    reponse = HttpResponse(petite, content_type='image/jpeg')
    reponse['Cache-Control'] = 'private, max-age=86400'
    reponse['X-Content-Type-Options'] = 'nosniff'
    return reponse

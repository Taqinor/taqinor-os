"""AVIS29-30 (D-VIS-4) — signature du client et compte rendu PDF de visite.

Actions ATTACHÉES à ``VisiteTerrainViewSet`` (même patron que
``apps/calepinage/views/documents.py``) : elles héritent du queryset borné à la
société ET à la portée « mes visites » (``get_queryset``), donc une visite d'un
collègue ou d'une autre société répond 404 comme le détail. Importé à la fin de
``views.py``, après la définition de la classe.

* ``POST <pk>/signature/`` — l'ASSIGNÉ seul, visite ni validée ni annulée ;
  renvoie l'agrégat complet (PACT10 des actions mutantes).
* ``GET <pk>/signature-image/`` — le PNG par le proxy Django.
* ``GET <pk>/compte-rendu.pdf/`` — le compte rendu SANS AUCUN prix (ce n'est
  pas un PDF de devis : la règle #4 ne le concerne pas).
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer)
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser

from . import services
from .views import _VISITE_CONTEXTE, VisiteTerrainViewSet, _erreur

_SIGNATURE_CORPS = inline_serializer('VisiteSignatureCorps', {
    'nom': serializers.CharField(max_length=services.SIGNATURE_NOM_MAX),
    'data_url': serializers.CharField(
        required=False,
        help_text='« data:image/png;base64,… » (sinon le champ multipart '
                  '``fichier``).'),
    'fichier': serializers.FileField(required=False),
})


@extend_schema(
    request={'application/json': _SIGNATURE_CORPS,
             'multipart/form-data': _SIGNATURE_CORPS},
    responses={200: _VISITE_CONTEXTE,
               400: OpenApiResponse(description='Champ nommé refusé.'),
               403: OpenApiResponse(description="Pas l'assigné."),
               409: OpenApiResponse(description='Visite validée ou annulée.')})
@action(detail=True, methods=['post'], url_path='signature',
        parser_classes=[JSONParser, MultiPartParser])
def signature(self, request, pk=None):
    """AVIS29 — enregistre la signature facultative du client (nom tapé +
    tracé PNG). Une nouvelle signature remplace la précédente."""
    visite = self.get_object()
    refus = self._refus_si_gelee(visite) or self._refus_si_pas_l_assigne(visite)
    if refus is not None:
        return refus
    # AVIS38 — un corps JSON non objet (``[1]``, ``-3``) n'est pas un 500.
    corps = request.data if isinstance(request.data, dict) else {}
    erreurs = services.enregistrer_signature(
        visite, nom=corps.get('nom'),
        fichier=request.FILES.get('fichier'),
        data_url=corps.get('data_url'))
    if erreurs:
        champ, message = next(iter(erreurs.items()))
        return _erreur(champ, message)
    visite.refresh_from_db()
    return self._agregat(visite)


@extend_schema(responses={(200, 'image/png'): OpenApiTypes.BINARY, 404: None,
                          409: OpenApiResponse(description='Aucune signature.')})
@action(detail=True, methods=['get'], url_path='signature-image')
def signature_image(self, request, pk=None):
    """AVIS29 — l'image de la signature par le proxy Django (jamais une URL
    de stockage directe) ; 409 tant que le client n'a pas signé."""
    from django.http import HttpResponse

    from apps.records.storage import fetch_attachment

    visite = self.get_object()
    if not visite.signature_client_key:
        return _erreur('signature', "Le client n'a pas signé cette visite.",
                       status.HTTP_409_CONFLICT)
    data, message = fetch_attachment(visite.signature_client_key)
    if message:
        return _erreur('signature', message, status.HTTP_409_CONFLICT)
    return HttpResponse(data, content_type='image/png')


#: AVIS302 — largeur de la vignette servie à l'écran (la revue lit l'original).
LARGEUR_VIGNETTE_ECRAN_PX = 400


@extend_schema(
    parameters=[
        OpenApiParameter('media_id', int, OpenApiParameter.PATH),
        OpenApiParameter('taille', {'type': 'string',
                                    'enum': ['vignette', 'originale']},
                         OpenApiParameter.QUERY)],
    responses={(200, 'image/jpeg'): OpenApiTypes.BINARY,
               400: OpenApiResponse(description='`taille` hors liste.'),
               404: None})
@action(detail=True, methods=['get'],
        url_path=r'photos/(?P<media_id>[^/.]+)/fichier',
        url_name='photo-fichier')
def photo_fichier(self, request, pk=None, media_id=None):
    """AVIS302 — le fichier d'UNE photo de la visite par le proxy Django :
    vignette JPEG ≤ 400 px (défaut) ou original. La visite passe par
    ``get_object()`` (société + portée « mes visites »), le média doit
    appartenir à CETTE visite — ou au calque de sa visite précédente
    (AVIS61, ``selectors.medias_calque_precedent``) : un technicien sans accès
    au lead lit ses propres photos (la pièce est rangée sur le lead)."""
    from django.http import HttpResponse

    from apps.records.storage import fetch_attachment

    from .compte_rendu import _vignette

    taille = request.query_params.get('taille', 'vignette')
    if taille not in ('vignette', 'originale'):
        return _erreur('taille', 'Valeur attendue : vignette ou originale.')
    from . import selectors

    visite = self.get_object()
    # Correction T2 — entier ASCII de 9 chiffres au plus, sinon 404 : « ² »
    # passait ``isdigit()`` et faisait une 500 (de même un id hors entier).
    brut = str(media_id or '')
    if not (brut.isascii() and brut.isdigit() and len(brut) <= 9):
        return _erreur('media_id', 'Cette photo n’existe pas sur cette '
                                   'visite.', status.HTTP_404_NOT_FOUND)
    pk_media = int(brut)
    media = (visite.medias.select_related('attachment')
             .filter(pk=pk_media).first())
    if media is None:
        # AVIS61 — le calque « avant » (``photo_precedente``) : une photo
        # retenue de LA visite précédente du même lead (même société), servie
        # par la route de la visite courante ; jamais une autre visite.
        media = (selectors.medias_calque_precedent(visite)
                 .select_related('attachment').filter(pk=pk_media).first())
    if media is None:
        return _erreur('media_id', 'Cette photo n’existe pas sur cette '
                                   'visite.', status.HTTP_404_NOT_FOUND)
    data, message = fetch_attachment(media.attachment.file_key)
    if message:
        return _erreur('media_id', message, status.HTTP_404_NOT_FOUND)
    if taille == 'originale':
        # Jamais un type fourni par le client tel quel (HTML ⇒ XSS) : images.
        type_mime = media.attachment.mime or ''
        if not type_mime.startswith('image/'):
            type_mime = 'application/octet-stream'
        return HttpResponse(data, content_type=type_mime)
    reduit = _vignette(data, largeur_max=LARGEUR_VIGNETTE_ECRAN_PX)
    if reduit is None:
        return _erreur('media_id', 'Photo illisible.',
                       status.HTTP_404_NOT_FOUND)
    return HttpResponse(reduit, content_type='image/jpeg')


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                          404: None})
@action(detail=True, methods=['get'], url_path=r'compte-rendu\.pdf',
        url_name='compte-rendu-pdf')
def compte_rendu_pdf(self, request, pk=None):
    """AVIS30 — le compte rendu PDF de la visite, SANS AUCUN prix (client,
    créneau, technicien, photos, mesures, suite convenue, signature). Même
    portée que le détail : hors portée ou autre société, 404."""
    from django.http import HttpResponse

    from .compte_rendu import pdf_compte_rendu

    visite = self.get_object()
    reponse = HttpResponse(pdf_compte_rendu(visite),
                           content_type='application/pdf')
    reponse['Content-Disposition'] = (
        f'inline; filename="compte-rendu-visite-{visite.pk}.pdf"')
    return reponse


VisiteTerrainViewSet.signature = signature
VisiteTerrainViewSet.signature_image = signature_image
VisiteTerrainViewSet.photo_fichier = photo_fichier
VisiteTerrainViewSet.compte_rendu_pdf = compte_rendu_pdf

"""CAL52 — la sous-ressource « photos de site » du pivot.

UNE SEULE FORME D'URL (CAL233) : la photo est une SOUS-RESSOURCE du
calepinage, donc elle s'expose en ``@action`` du viewset pivot
(``/api/django/calepinage/calepinages/<pk>/photos/``) — jamais en seconde
famille d'URL. Le mixin vit dans SON fichier pour que la lane « site » et la
lane « pivot » restent file-disjointes : ``views/calepinages.py`` n'ajoute
qu'une base à la classe.

CE QUE L'ACTION GARANTIT
------------------------
* **L'OBJET D'ABORD (CAL29)** — ``self.get_object()`` est appelé AVANT toute
  lecture du corps : un calepinage d'une autre société rend 404 quel que soit
  le fichier envoyé. Valider le fichier d'abord répondrait « fichier
  manquant » sur un objet qui, pour cet appelant, n'existe pas — un oracle
  d'existence par la bande.
* **La société et l'auteur viennent du SERVEUR**, jamais du corps.
* **Le refus NOMME le champ** (``photo``, ``prise_le``, ``genre``), en
  français, sous le champ fautif — jamais un « non enregistré » générique.
* **Aucun statut ne bouge** (règle #4) : ranger une photo n'est pas un
  événement commercial.
"""
from __future__ import annotations

import hashlib

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, inline_serializer,
)
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from core.champs_stricts import ChaineStricte, DateStricte
from core.idempotency import _fingerprint
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE

from ..models import PhotoSite
from ..permissions import PeutLireOuEcrireCalepinage, PeutLireOuReleverCalepinage
from ..serializers import forme_reponse

__all__ = ['PhotosSiteMixin', 'reponse_fichier']


def reponse_fichier(octets, mime_piece=''):
    """ACAL200 — la réponse « image » d'un fichier servi par le proxy Django.

    Le type vient des OCTETS (magic-bytes), jamais du nom ni d'un en-tête
    annoncé ; à défaut, du type enregistré de la pièce s'il est ``image/*``
    (WebP). Ni image ni octets : ``None`` — l'appelant rend 404, le serveur ne
    sert pas un PDF ou un script sous un chemin d'image.
    """
    from django.http import HttpResponse

    from apps.ventes import services as ventes_services

    if not octets:
        return None
    _extension, mime = ventes_services.type_image_toiture(octets)
    if mime is None and str(mime_piece or '').startswith('image/'):
        mime = mime_piece
    if mime is None:
        return None
    reponse = HttpResponse(octets, content_type=mime)
    reponse['X-Content-Type-Options'] = 'nosniff'
    reponse['Cache-Control'] = 'private, max-age=300'
    return reponse


def _fichier_depose(request):
    """Le fichier du dépôt (``photo``, à défaut ``file``) ou ``None``."""
    return request.FILES.get('photo') or request.FILES.get('file')


def _empreinte_fichier(fichier):
    """Nom, taille et SHA-256 du contenu d'un fichier téléversé.

    Le fichier est relu depuis le début puis REMIS au début : le dépôt qui
    suit le lit en entier.
    """
    if fichier is None:
        return None
    hachage = hashlib.sha256()
    try:
        for morceau in fichier.chunks():
            hachage.update(morceau)
    finally:
        fichier.seek(0)
    return {'nom': getattr(fichier, 'name', '') or '',
            'taille': getattr(fichier, 'size', None),
            'sha256': hachage.hexdigest()}


def fichier_introuvable():
    return Response({'detail': 'Fichier introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)


_FORME_PHOTO = forme_reponse('CalepinagePhotoSite', 'photo', 'photos')


# ``ChoiceField`` pour un corps multipart : DRF y lit une valeur VIDE d'un champ
# facultatif comme « absent » (``Field.get_value``) — un genre ``''``, hors
# énumération publiée, passait donc pour un genre omis (201). La valeur vide est
# ici transmise telle quelle, et refusée (400).
class _ChoixDeFormulaire(serializers.ChoiceField):
    def get_value(self, dictionary):
        return dictionary.get(self.field_name, serializers.empty)


# ERR-ENF11-FUZZ-CALEPINAGE (w4) — les champs TEXTE du dépôt d'une photo : UN
# seul prédicat, publié au schéma ET appliqué par le serveur.
#   * ``prise_le`` : date ``AAAA-MM-JJ`` OBLIGATOIRE (« saisie, jamais déduite
#     de la date d'import ») ; une date FUTURE dépend du jour du serveur, le
#     schéma ne peut pas la dire : 409 (``PhotoEnConflit``) ;
#   * ``genre`` : l'une des valeurs de ``PhotoSite.Genre`` (absent ⇒ drone) ;
#   * ``legende`` : texte libre sans caractère nul (tronqué à 200).
# (Commentaire et non docstring : une docstring fuiterait dans la description
# OpenAPI.)
class PhotoSiteChampsSerializer(serializers.Serializer):
    genre = _ChoixDeFormulaire(choices=PhotoSite.Genre.choices,
                               required=False)
    prise_le = DateStricte(error_messages={
        'required': ("La date de prise de vue est obligatoire : elle est "
                     "saisie, jamais déduite de la date d'import."),
        'invalid': "Date de prise de vue illisible : attendu AAAA-MM-JJ.",
        'null': ("La date de prise de vue est obligatoire : elle est "
                 "saisie, jamais déduite de la date d'import.")})
    legende = ChaineStricte(required=False, allow_blank=True)


# ERR-ENF11-FUZZ-CALEPINAGE — la FORME du calage, publiée : un objet ``coins``
# de 4 paires de 2 nombres (ou ``null`` pour effacer). L'amplitude GPS et la
# géométrie (coins confondus, alignés, croisés) ne s'expriment pas au schéma :
# refus d'ÉTAT, 409.
@extend_schema_field({
    'type': 'object', 'nullable': True, 'required': ['coins'],
    'properties': {'coins': {
        'type': 'array', 'minItems': 4, 'maxItems': 4,
        'items': {'type': 'array', 'minItems': 2, 'maxItems': 2,
                  'items': {'type': 'number'}}}}})
class _CalageField(serializers.JSONField):
    pass


def _forme_calage_publiee(calage):
    """Vrai si ``calage`` respecte la forme publiée par ``_CalageField``."""
    coins = calage.get('coins') if isinstance(calage, dict) else None
    return (isinstance(coins, list) and len(coins) == 4 and all(
        isinstance(coin, list) and len(coin) == 2 and all(
            isinstance(n, (int, float)) and not isinstance(n, bool)
            for n in coin) for coin in coins))


# Le corps publié du PATCH d'une photo : les mêmes prédicats, tous facultatifs
# (ERR-ENF11-FUZZ-CALEPINAGE : ``prise_le`` était publié en texte libre puis
# refusé « illisible »).
_CHAMPS_PHOTO = {
    'genre': _ChoixDeFormulaire(choices=PhotoSite.Genre.choices,
                                required=False),
    'prise_le': DateStricte(required=False),
    'legende': ChaineStricte(required=False, allow_blank=True),
}


# Le corps publié du dépôt : les champs ci-dessus et le fichier.
class PhotoSiteCorpsSerializer(PhotoSiteChampsSerializer):
    photo = serializers.ImageField()


#: L'en-tête facultatif du dépôt : la clé choisie par l'écran AVANT le premier
#: envoi, gardée si la photo passe en file (contrat ``calepinage_photos.json``,
#: clé ``depot_idempotent``).
PARAM_IDEMPOTENCY_KEY = OpenApiParameter(
    'Idempotency-Key', OpenApiTypes.STR, OpenApiParameter.HEADER,
    required=False,
    description="Clé choisie par l'écran avant le premier envoi. Le même "
                "envoi rejoué avec la même clé rend la photo déjà rangée "
                "(même identifiant) ; la même clé avec un autre fichier ou "
                "d'autres champs : 409.")


class PhotosSiteMixin:
    """``GET``/``POST`` ``calepinages/<pk>/photos/`` — les photos du site."""

    @extend_schema(methods=['GET'],
                   responses=forme_reponse('CalepinagePhotosSite', 'photos'))
    @extend_schema(
        methods=['POST'],
        parameters=[PARAM_IDEMPOTENCY_KEY],
        request=PhotoSiteCorpsSerializer,
        responses={201: _FORME_PHOTO})
    @action(detail=True, methods=['get', 'post'], url_path='photos',
            permission_classes=[PeutLireOuReleverCalepinage],
            parser_classes=[MultiPartParser])
    def photos(self, request, pk=None):
        from ..selectors import photos_site
        from ..services.photos import (
            PhotoEnConflit, PhotoRefusee, ajouter_photo_site,
        )

        # L'OBJET D'ABORD (CAL29) : borné société par ``get_queryset``.
        calepinage = self.get_object()

        if request.method.lower() == 'get':
            return Response({'photos': photos_site(calepinage)})
        # ACON13 — verrou aux PORTES HTTP (jamais dans supprimer_photo_site :
        # l'effacement 09-08 reste libre) ⇒ 409 {photos: [motif ventes]}.
        from ..services.verrou import verifier_ecriture_autorisee

        verifier_ecriture_autorisee(calepinage, champ='photos')

        def deposer():
            champs = PhotoSiteChampsSerializer(data=request.data)
            champs.is_valid(raise_exception=True)
            valides = champs.validated_data
            try:
                photo = ajouter_photo_site(
                    calepinage, _fichier_depose(request),
                    genre=valides.get('genre'),
                    prise_le=valides['prise_le'],
                    legende=valides.get('legende') or '',
                    user=request.user,
                )
            except PhotoEnConflit as refus:
                return Response({refus.champ or 'detail': str(refus)},
                                status=status.HTTP_409_CONFLICT)
            except PhotoRefusee as refus:
                return Response({refus.champ or 'detail': str(refus)},
                                status=status.HTTP_400_BAD_REQUEST)

            from ..services.photos import photo_en_ligne

            return Response({'photo': photo_en_ligne(photo),
                             'photos': photos_site(calepinage)},
                            status=status.HTTP_201_CREATED)

        # Une photo envoyée depuis un toit dont la réponse s'est perdue repart
        # avec SA clé (``Idempotency-Key``) : le serveur rend la photo déjà
        # rangée (réponse mémorisée, même identifiant), jamais une seconde.
        return self.executer_idempotent(request, deposer)

    def _empreinte_idempotence(self, request):
        """L'empreinte du DÉPÔT d'une photo ne lit pas le fichier par son texte.

        L'empreinte commune (``ActionIdempotenteMixin``) passe le corps par
        ``json.dumps(..., default=str)`` : pour un corps multipart, le fichier
        y devient son seul NOM. Deux fichiers différents de même nom auraient
        la même empreinte (le second rejouerait la photo du premier en
        silence). Ici : les champs texte, puis le nom, la taille et le
        SHA-256 du contenu du fichier. Les autres actions gardent l'empreinte
        commune.
        """
        if getattr(self, 'action', '') != 'photos':
            return super()._empreinte_idempotence(request)
        return _fingerprint({
            'action': 'photos',
            'cible': str(self.kwargs.get('pk', '')),
            'champs': {nom: request.data.get(nom)
                       for nom in ('genre', 'prise_le', 'legende')},
            'fichier': _empreinte_fichier(_fichier_depose(request)),
        })

    @extend_schema(
        parameters=[OpenApiParameter(
            name='photo_id', type=OpenApiTypes.INT,
            location=OpenApiParameter.PATH,
            description="Identifiant de la photo de site (sous-ressource du calepinage).")],
        request=inline_serializer('CalepinagePhotoModifCorps',
                                  dict(_CHAMPS_PHOTO)),  # copie : la métaclasse DRF vide le dict
        responses={200: _FORME_PHOTO})
    @action(detail=True, methods=['patch', 'delete'],
            url_path=r'photos/(?P<photo_id>[^/.]+)',
            permission_classes=[PeutLireOuEcrireCalepinage])
    def photo_detail(self, request, pk=None, photo_id=None):
        """ACAL202 — corriger (PATCH genre/prise_le/legende) ou retirer (DELETE)
        UNE photo de site.

        L'OBJET D'ABORD (CAL29) : le calepinage est résolu borné société, puis
        la photo DANS ses photos — d'ailleurs, la même 404. Une date future ou
        un genre inconnu sont refusés comme à la création, en nommant le champ.
        Aucun statut ne bouge (règle #4).
        """
        from ..selectors import photos_site
        from ..services.photos import (
            PhotoEnConflit, PhotoRefusee, modifier_photo_site, photo_en_ligne,
            supprimer_photo_site,
        )

        # ACAL277 — import local : ``calepinages.py`` importe CE module.
        from .calepinages import _identifiant_ou_404

        from ..services.verrou import verifier_ecriture_autorisee

        calepinage = self.get_object()  # borné société par get_queryset
        verifier_ecriture_autorisee(calepinage, champ='photos')  # ACON13
        photo = calepinage.photos_site.select_related('attachment').filter(
            pk=_identifiant_ou_404(photo_id)).first()
        if photo is None:
            return Response({'detail': 'Photo introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        if request.method.lower() == 'delete':
            supprimer_photo_site(photo)
            return Response({'photos': photos_site(calepinage)})
        try:
            modifier_photo_site(
                photo, request.data if isinstance(request.data, dict) else {})
        except PhotoEnConflit as refus:  # date FUTURE : dépend du jour, 409
            return Response({refus.champ or 'detail': str(refus)},
                            status=status.HTTP_409_CONFLICT)
        except PhotoRefusee as refus:
            return Response({refus.champ or 'detail': str(refus)},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response({'photo': photo_en_ligne(photo),
                         'photos': photos_site(calepinage)})

    #: YAPIC6 — ``photo_id`` n'est pas un champ du pivot : sans cette déclaration,
    #: drf-spectacular publie un paramètre de chemin sans type.
    @extend_schema(
        parameters=[OpenApiParameter(
            name='photo_id', type=OpenApiTypes.INT,
            location=OpenApiParameter.PATH,
            description="Identifiant de la photo de site (sous-ressource du calepinage).")],
        request=inline_serializer('CalepinagePhotoCalageCorps', {
            'calage': _CalageField(allow_null=True)}),
        # ENF11 (nocturne 15/10) — un PATCH rend le corps partiel au schéma :
        # la clé ``calage``, OBLIGATOIRE (ACAL202), y est republiée requise.
        extensions={EXTENSION_CORPS_RESSERRE: {'required': ['calage']}},
        responses={200: _FORME_PHOTO})
    @action(detail=True, methods=['patch'],
            url_path=r'photos/(?P<photo_id>[^/.]+)/calage',
            permission_classes=[PeutLireOuEcrireCalepinage],
            # ENF48 — ``calage`` est un OBJET : un corps de formulaire ne sait
            # pas le porter (``calage=coins``, 400 sur corps « conforme »).
            parser_classes=[JSONParser])
    def photo_calage(self, request, pk=None, photo_id=None):
        """CAL53 — pose (ou efface) le calage des 4 coins d'UNE photo de site.

        L'OBJET D'ABORD (CAL29) : le calepinage est résolu par
        ``self.get_object()`` (borné société), PUIS la photo est cherchée
        DANS ses photos — une photo d'un autre calepinage, ou d'une autre
        société, rend 404 sans jamais dire si elle existe ailleurs. Aucun
        statut ne bouge (règle #4) : caler une photo n'est pas un événement
        commercial.
        """
        from ..selectors import photos_site
        from ..services.photos import (
            PhotoRefusee, calage_photo_site, photo_en_ligne,
        )

        # ACAL277 — import local : ``calepinages.py`` importe CE module.
        from .calepinages import _identifiant_ou_404

        calepinage = self.get_object()  # borné société par get_queryset
        photo = calepinage.photos_site.filter(
            pk=_identifiant_ou_404(photo_id)).first()
        if photo is None:
            return Response({'detail': 'Photo introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        # ACAL202 — la clé ``calage`` est OBLIGATOIRE : un corps qui l'omet
        # n'efface plus le calage en silence (``null`` explicite = effacer).
        corps = request.data
        if not isinstance(corps, dict) or 'calage' not in corps:
            return Response(
                {'calage': "Clé « calage » obligatoire : un objet "
                           "{coins: [[lat, lng] × 4]}, ou null pour effacer."},
                status=status.HTTP_400_BAD_REQUEST)
        try:
            calage_photo_site(photo, corps['calage'])
        except PhotoRefusee as refus:
            # Forme publiée respectée ⇒ le refus vient de l'amplitude GPS ou de
            # la géométrie (non exprimables au schéma) : 409 ; sinon 400.
            conforme = corps['calage'] is None or _forme_calage_publiee(
                corps['calage'])
            return Response({refus.champ or 'detail': str(refus)},
                            status=(status.HTTP_409_CONFLICT if conforme
                                    else status.HTTP_400_BAD_REQUEST))
        return Response({'photo': photo_en_ligne(photo),
                         'photos': photos_site(calepinage)})

    @extend_schema(
        parameters=[OpenApiParameter(
            name='photo_id', type=OpenApiTypes.INT,
            location=OpenApiParameter.PATH,
            description="Identifiant de la photo de site.")],
        responses={(200, 'image/*'): OpenApiTypes.BINARY})
    @action(detail=True, methods=['get'],
            url_path=r'photos/(?P<photo_id>[^/.]+)/fichier',
            permission_classes=[PeutLireOuEcrireCalepinage])
    def photo_fichier(self, request, pk=None, photo_id=None):
        """ACAL200 — les OCTETS d'une photo, par Django (même origine).

        L'objet d'abord (société), puis la photo DANS ses photos : une photo
        d'un autre calepinage ou d'une autre société rend la MÊME 404 qu'une
        photo absente. Le bucket est résolu par la clé de la pièce
        (``lire_octets_piece``).
        """
        from ..services.photos import lire_octets_piece

        calepinage = self.get_object()  # borné société par get_queryset
        if not str(photo_id).isdigit():
            return fichier_introuvable()
        photo = (calepinage.photos_site.select_related('attachment')
                 .filter(pk=int(photo_id)).first())
        if photo is None:
            return fichier_introuvable()
        reponse = reponse_fichier(
            lire_octets_piece(photo.attachment.file_key),
            photo.attachment.mime)
        return reponse if reponse is not None else fichier_introuvable()

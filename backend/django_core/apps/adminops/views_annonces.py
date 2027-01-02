"""NTADM18 — centre de notifications PRODUIT (annonces de l'éditeur).

Trois endpoints :

* ``GET  /api/django/adminops/annonces/`` — mes annonces, NON LUES D'ABORD ;
* ``POST /api/django/adminops/annonces/{id}/marquer-lu/`` — accusé de lecture ;
* ``POST /api/django/adminops/annonces/`` — publication (éditeur uniquement).

Garde de publication — DURCIE par rapport à un simple « Administrateur » : une
annonce produit est GLOBALE (elle atteint toutes les sociétés), donc la publier
est une action d'ÉDITEUR (superuser / `is_taqinor_support`). Laisser un
Administrateur de tenant diffuser vers les autres sociétés serait une
escalade de privilège inter-tenants. La LECTURE, elle, est ouverte à tout
utilisateur interne authentifié.

Aucun canal parallèle : la diffusion réutilise `notifications.notify` avec le
type `PRODUCT_ANNOUNCEMENT`, donc la cloche existante et les préférences
utilisateur s'appliquent telles quelles.
"""
from __future__ import annotations

import logging

from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework import status
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAuthenticatedInterne

from .models import AnnonceProduit, LectureAnnonce
from .serializers import AnnonceProduitSerializer
from .views_impersonation import IsTaqinorSupport

logger = logging.getLogger(__name__)

#: Garde-fou de taille : « corps markdown COURT » (NTADM18).
LONGUEUR_MAX_CORPS = 4000


def destinataires_annonce(annonce):
    """Utilisateurs internes actifs ciblés par `annonce`.

    `cible_roles` vide = TOUT LE MONDE (comportement par défaut). Les comptes
    de portail (client/fournisseur/partenaire) sont toujours exclus : une
    nouveauté de l'ERP ne les concerne pas."""
    from authentication.models import CustomUser

    qs = CustomUser.objects.filter(
        is_active=True, portee=CustomUser.PORTEE_INTERNE)
    roles = list(annonce.cible_roles.values_list('pk', flat=True))
    if roles:
        qs = qs.filter(role_id__in=roles)
    return qs


def diffuser_annonce(annonce):
    """Notifie chaque destinataire (best-effort, isolé par destinataire)."""
    lien = f'/admin/annonces/{annonce.pk}'
    envoyees = 0
    for user in destinataires_annonce(annonce):
        try:
            from apps.notifications.types_evenements import EventType
            from apps.notifications.services import notify
            notify(user, EventType.PRODUCT_ANNOUNCEMENT, annonce.titre,
                   body=annonce.corps, link=lien,
                   company=getattr(user, 'company', None))
            envoyees += 1
        except Exception:  # noqa: BLE001 — un destinataire KO n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('adminops: notification annonce produit échouée '
                           '(user %s)', getattr(user, 'pk', None))
    return envoyees


class AnnoncePublierSerializer(drf_serializers.Serializer):
    titre = drf_serializers.CharField(max_length=200)
    corps = drf_serializers.CharField(
        max_length=LONGUEUR_MAX_CORPS, required=False, allow_blank=True)
    cible_roles = drf_serializers.ListField(
        child=drf_serializers.IntegerField(), required=False)


class AnnonceProduitListView(APIView):
    """GET — mes annonces (non lues d'abord) ; POST — publication (éditeur)."""

    admet_support_sans_role = True  # REP-3 : l'éditeur publie sans rôle
    permission_classes = [IsAuthenticatedInterne]
    serializer_class = AnnonceProduitSerializer
    parser_classes = [JSONParser]

    @extend_schema(responses=inline_serializer('AnnoncesProduitListe', {
        'results': AnnonceProduitSerializer(many=True),
        'non_lues': drf_serializers.IntegerField(),
    }))
    def get(self, request):
        lues = set(LectureAnnonce.objects.filter(
            utilisateur=request.user).values_list('annonce_id', flat=True))
        # Seules les annonces déjà publiées (date de publication atteinte).
        annonces = AnnonceProduit.objects.filter(
            date_publication__lte=timezone.now()).prefetch_related('cible_roles')

        role_id = getattr(request.user, 'role_id', None)
        # `a.cible_roles.all()` consomme le cache de `prefetch_related` ; un
        # `.exists()`/`.filter()` ici relancerait une requête PAR annonce et
        # rendrait le prefetch inutile.
        visibles = []
        for annonce in annonces:
            roles_cibles = {r.pk for r in annonce.cible_roles.all()}
            if not roles_cibles or (role_id is not None
                                    and role_id in roles_cibles):
                visibles.append(annonce)
        # Non lues d'abord, puis les plus récentes.
        visibles.sort(
            key=lambda a: (a.pk in lues, -a.date_publication.timestamp()))

        donnees = AnnonceProduitSerializer(
            visibles, many=True, context={'lues': lues}).data
        return Response({
            'results': donnees,
            'non_lues': sum(1 for a in visibles if a.pk not in lues),
        })

    @extend_schema(request=AnnoncePublierSerializer,
                   responses={201: AnnonceProduitSerializer})
    def post(self, request):
        # Garde de publication : éditeur uniquement (portée globale).
        if not IsTaqinorSupport().has_permission(request, self):
            return Response(
                {'detail': "La publication d'une annonce produit est réservée "
                           "à l'éditeur."},
                status=status.HTTP_403_FORBIDDEN)

        titre = (request.data.get('titre') or '').strip()
        if not titre:
            return Response({'detail': 'Le titre est obligatoire.'},
                            status=status.HTTP_400_BAD_REQUEST)
        corps = (request.data.get('corps') or '').strip()
        if len(corps) > LONGUEUR_MAX_CORPS:
            return Response(
                {'detail': f'Le corps dépasse {LONGUEUR_MAX_CORPS} caractères.'},
                status=status.HTTP_400_BAD_REQUEST)

        annonce = AnnonceProduit.objects.create(
            titre=titre[:200], corps=corps, auteur=request.user)

        roles = request.data.get('cible_roles') or []
        if isinstance(roles, list) and roles:
            annonce.cible_roles.set(roles)

        diffuser_annonce(annonce)
        return Response(AnnonceProduitSerializer(annonce).data,
                        status=status.HTTP_201_CREATED)


class AnnonceProduitMarquerLuView(APIView):
    """POST — accusé de lecture (idempotent : deux appels = un seul accusé)."""

    permission_classes = [IsAuthenticatedInterne]
    serializer_class = AnnonceProduitSerializer
    parser_classes = [JSONParser]

    @extend_schema(request=None, responses=AnnonceProduitSerializer)
    def post(self, request, pk):
        annonce = AnnonceProduit.objects.filter(pk=pk).first()
        if annonce is None:
            return Response({'detail': 'Annonce introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        LectureAnnonce.objects.get_or_create(
            annonce=annonce, utilisateur=request.user)
        return Response(AnnonceProduitSerializer(
            annonce, context={'lues': {annonce.pk}}).data)

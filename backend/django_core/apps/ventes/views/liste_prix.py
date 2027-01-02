"""XSAL1/XSAL2/XSAL3 — Listes de prix clients, règles de paliers, et
l'endpoint de résolution de prix.

Endpoints :
  GET/POST      /ventes/listes-prix/                  list/create
  GET/PUT/PATCH /ventes/listes-prix/{id}/              retrieve/update
  DELETE        /ventes/listes-prix/{id}/              destroy
  POST          /ventes/listes-prix/{id}/lignes/       ajouter/mettre à jour un prix
  POST          /ventes/listes-prix/{id}/regles/       ajouter une règle de palier
  GET           /ventes/prix-applicable/?produit=&client=&quantite=

Écriture réservée responsable/admin (une liste de prix révisée agit sur les
devis de tous les vendeurs) ; lecture ouverte à tout rôle authentifié de la
société. `prix_achat` n'est JAMAIS lu ni exposé ici."""
import re
from decimal import Decimal, InvalidOperation

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, inline_serializer,
)
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.parsers import JSONParser
from rest_framework.exceptions import ValidationError, NotFound, PermissionDenied
from rest_framework.response import Response

from authentication.permissions import (
    IsAnyRole, IsResponsableOrAdmin, LectureDuModule,
)
from apps.roles.permissions import DroitDeLaGrille  # ADRG5 — app fondation
from core.viewsets import CompanyScopedModelViewSet  # ARC5
from . import openapi_docs as D
from ..models import ListePrix, LignePrixListe
from ..openapi_params import entier_ou_none
from ..serializers import (
    ListePrixSerializer, LignePrixListeSerializer, RegleListePrixSerializer,
)

READ_ACTIONS = ['list', 'retrieve']


class RegleListePrixCorpsSerializer(RegleListePrixSerializer):
    """ENF11 (nocturne 15/10) — corps PUBLIÉ de ``regles`` : la liste vient
    de l'URL (jamais du corps), le reste est la règle elle-même. Sans lui,
    le schéma publiait le corps d'une ``ListePrix`` (type_regle/valeur
    absents → 400 sur un corps « conforme »)."""

    class Meta(RegleListePrixSerializer.Meta):
        read_only_fields = ['id', 'liste']


#: Corps PUBLIÉ de ``lignes`` (upsert du prix d'un produit) — mêmes bornes
#: que ``SaisiePrixListeSerializer`` (ADEV39).
@extend_schema_field({
    'type': 'string',
    # ERR-ENF11-FUZZ-VENTES — ``min_value=0`` n'est pas publié pour une chaîne
    # décimale : « -28 » était « conforme » puis refusé. Le motif exclut le
    # signe (8 chiffres entiers, 2 décimales : ``max_digits=10``).
    'pattern': r'^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$',
})
class PrixPositifField(drf_serializers.DecimalField):
    """Prix décimal >= 0 dont le schéma publié interdit le signe moins."""


LIGNE_PRIX_CORPS = inline_serializer('ListePrixLigneSaisie', fields={
    'produit': drf_serializers.IntegerField(min_value=1),
    'prix_unitaire': PrixPositifField(
        max_digits=10, decimal_places=2, min_value=Decimal('0')),
})


class ListePrixViewSet(CompanyScopedModelViewSet):
    # ARC5 — sweep TenantMixin : base transverse unique. get_queryset /
    # perform_create / get_permissions SURCHARGENT la base (scoping direct sur
    # `company`) : scoping et matrice 401/403/404 INCHANGÉS. `prix_achat` jamais
    # lu ni exposé ici (règle produit). L'@api_view `prix_applicable_view` reste
    # une fonction hors socle (non-ViewSet, hors baseline).
    queryset = ListePrix.objects.prefetch_related('lignes', 'regles').all()
    serializer_class = ListePrixSerializer
    parser_classes = [JSONParser]  # ENF5/D2 : aucun envoi de fichier

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]  # APFS108
        if self.action == 'destroy':  # ADRG5 — supprimer : ``ventes_supprimer``
            return [IsResponsableOrAdmin(), DroitDeLaGrille('ventes_supprimer')()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        qs = super().get_queryset()
        if getattr(user, 'company_id', None):
            return qs.filter(company=user.company)
        if user.is_superuser:
            return qs
        return qs.none()

    def perform_create(self, serializer):
        # Company toujours forcée côté serveur — jamais acceptée du body.
        serializer.save(company=self.request.user.company)

    @extend_schema(request=LIGNE_PRIX_CORPS, responses={200: LignePrixListeSerializer})
    @action(detail=True, methods=['post'])
    def lignes(self, request, pk=None):
        """Crée ou met à jour (upsert par produit) le prix d'un produit dans
        cette liste.

        CRX18 — le produit est résolu dans la société de l'utilisateur (parité
        exacte avec ``prix_applicable_view`` ci-dessous, via le SÉLECTEUR de
        l'app stock — jamais un import de ses modèles). Avant, ``produit_id``
        était posé tel quel : un id d'une AUTRE société créait une ligne liée à
        son produit, et la réponse renvoyait immédiatement son ``produit_nom``
        (fuite en un seul appel). Un id hors société répond 404, exactement
        comme un id inexistant — aucun oracle d'existence.
        """
        from apps.stock.selectors import get_produit_scoped

        liste = self.get_object()
        if not hasattr(request.data, 'keys'):  # ERR-ENF11-FUZZ-VENTES : tableau = 500
            raise ValidationError({'detail': 'Un objet JSON est attendu.'})
        produit_id = request.data.get('produit')
        prix_unitaire = request.data.get('prix_unitaire')
        if not produit_id or prix_unitaire is None:
            raise ValidationError('produit et prix_unitaire sont requis.')
        # ADEV39 — prix validé par sérialiseur (fini, ≥ 0, plage du modèle) :
        # 400 {prix_unitaire: [...]} au lieu d'un 500 ou d'un prix négatif.
        from ..serializers import SaisiePrixListeSerializer
        saisie = SaisiePrixListeSerializer(
            data={'prix_unitaire': prix_unitaire})
        saisie.is_valid(raise_exception=True)
        prix_unitaire = saisie.validated_data['prix_unitaire']

        try:
            produit = get_produit_scoped(liste.company_id, produit_id)
        except (ValueError, TypeError):
            raise NotFound('Produit introuvable.')
        if produit is None:
            raise NotFound('Produit introuvable.')

        ligne, _ = LignePrixListe.objects.update_or_create(
            liste=liste, produit=produit,
            defaults={'prix_unitaire': prix_unitaire},
        )
        return Response(
            LignePrixListeSerializer(ligne).data, status=200)

    @extend_schema(request=RegleListePrixCorpsSerializer, responses={201: RegleListePrixSerializer})
    @action(detail=True, methods=['post'])
    def regles(self, request, pk=None):
        """Ajoute une règle de prix/palier à cette liste (XSAL2)."""
        liste = self.get_object()
        # ERR-ENF11-FUZZ-VENTES — un corps JSON tableau/scalaire ne se déplie
        # pas en ``{**request.data}`` (TypeError, 500) : 400 nommé.
        if not hasattr(request.data, 'keys'):
            raise ValidationError({'detail': 'Un objet JSON est attendu.'})
        # ASEC22 — le ``request`` en contexte BORNE ``produit`` à la société
        # (SameCompanyFKSerializerMixin) : sans lui, aucune société de
        # référence et l'id d'une autre société passait (V5 : 201).
        serializer = RegleListePrixSerializer(data={
            **request.data, 'liste': liste.id,
        }, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save(liste=liste)
        return Response(serializer.data, status=201)


#: Quantité du prix applicable : chiffres ASCII, point décimal facultatif.
MOTIF_QUANTITE_PRIX = r'^[0-9]{1,9}(\.[0-9]{1,6})?$'


@extend_schema(parameters=[
    OpenApiParameter('produit', OpenApiTypes.INT, required=True),
    OpenApiParameter('client', OpenApiTypes.INT, required=False),
    # ENF11 — la règle appliquée par la vue, publiée telle quelle : décimal
    # positif en chiffres ASCII (``MOTIF_QUANTITE_PRIX``).
    OpenApiParameter('quantite', {'type': 'string',
                                  'pattern': MOTIF_QUANTITE_PRIX},
                     required=False),
    OpenApiParameter('panier', OpenApiTypes.STR, required=False),
], responses=D.PrixApplicableResponse)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def prix_applicable_view(request):
    """XSAL3 — GET /ventes/prix-applicable/?produit=&client=&quantite=

    Résout le prix effectif (XSAL1 liste + XSAL2 règles/paliers) pour un
    produit, un client optionnel et une quantité. Company-scoped : le produit
    et le client doivent appartenir à la société de l'utilisateur, sinon 404
    (jamais de fuite cross-tenant). Ne renvoie jamais `prix_achat`."""
    # ADEV56 — lectures cross-app par les sélecteurs de stock / crm.
    from apps.crm.selectors import client_base_qs
    from apps.stock.selectors import produits_qs
    from ..services import prix_applicable

    user = request.user
    company = getattr(user, 'company', None)
    if company is None and not user.is_superuser:
        raise PermissionDenied('Aucune société associée.')

    produit_id = request.query_params.get('produit')
    if not produit_id:
        raise ValidationError('Le paramètre produit est requis.')

    produit_qs = produits_qs(company)
    try:
        produit = produit_qs.get(pk=produit_id)
    except (produit_qs.model.DoesNotExist, ValueError):
        raise NotFound('Produit introuvable.')

    client = None
    client_id = request.query_params.get('client')
    if client_id:
        client_qs = client_base_qs(company)
        try:
            client = client_qs.get(pk=client_id)
        except (client_qs.model.DoesNotExist, ValueError):
            raise NotFound('Client introuvable.')

    quantite = request.query_params.get('quantite') or '1'
    if not re.fullmatch(MOTIF_QUANTITE_PRIX, quantite):
        raise ValidationError('quantite invalide.')
    quantite = Decimal(quantite)

    # NTCPQ17 — panier optionnel pour la CASCADE de remises volume :
    # ?panier=<produit_id>:<quantite>,<produit_id>:<quantite>… La ligne courante
    # y est ajoutée si elle en est absente. Absent → aucune cascade (réponse
    # historique enrichie de la seule remise de ligne).
    lignes_panier = []
    panier_brut = request.query_params.get('panier') or ''
    for morceau in panier_brut.split(','):
        morceau = morceau.strip()
        if not morceau:
            continue
        pid, _, qte = morceau.partition(':')
        pid = entier_ou_none(pid.strip())
        p = produit_qs.filter(pk=pid).select_related('categorie').first() \
            if pid is not None else None
        if p is None:
            continue
        try:
            q = Decimal(str(qte or '1'))
        except InvalidOperation:
            q = Decimal('1')
        lignes_panier.append({'produit': p, 'quantite': q})
    if not any(li['produit'].pk == produit.pk for li in lignes_panier):
        lignes_panier.append({'produit': produit, 'quantite': quantite})

    resolved = prix_applicable(produit=produit, client=client, quantite=quantite)
    from ..selectors import decomposition_remise_volume
    decomposition = decomposition_remise_volume(
        company=company, produit=produit, quantite=quantite,
        lignes=lignes_panier)
    return Response({
        'produit': produit.id,
        'quantite': str(quantite),
        'prix': str(resolved['prix']),
        # AGNR1 — le prix servi est HT (contrat prix_applicable.json) : tout
        # écran TTC le convertit au taux de la ligne.
        'unite': 'HT',
        'source': resolved['source'],
        'liste_nom': resolved['liste_nom'],
        # NTCPQ17 — décomposition (remise de ligne + cascade globale) au lieu
        # d'un pourcentage unique. Clés toujours présentes ; tout à 0 quand
        # aucun palier volume n'est configuré (comportement inchangé).
        'remise_volume': decomposition,
    })

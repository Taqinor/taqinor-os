"""Vue DC34 — annuaire des sous-traitants chantier (référentiel UNIFIÉ).

Un sous-traitant N'EST PLUS un modèle parallèle : c'est un
``stock.Fournisseur`` de type « service » porteur d'un ``SousTraitantProfile``.
``SousTraitantViewSet`` reste l'endpoint ``sous-traitants/`` (contrat d'API
FG304 préservé) mais orchestre le couple Fournisseur/profil à travers les
SÉLECTEURS et SERVICES de l'app stock — jamais par import de
``apps.stock.models`` (contrat de découplage M1).

Lecture tout rôle, écriture responsable/admin. Multi-tenant : la société est
toujours posée côté serveur (fournisseur ET profil), jamais lue du corps.
Filtrable par ``metier`` et ``actif`` ; recherche sur la raison sociale (nom du
fournisseur) et l'ICE.
"""
from drf_spectacular.utils import extend_schema_serializer
from rest_framework import status, viewsets
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille  # ADRG41
from authentication.permissions import LectureDuModule, IsResponsableOrAdmin
from core.permissions import (
    _user_has_or_legacy, garder_le_rib, lit_les_coordonnees_bancaires)

from apps.stock import selectors as stock_selectors
from apps.stock import services as stock_services
from apps.stock.permissions import lit_les_coordonnees_fournisseur, retirer_cles

from ..serializers import SousTraitantSerializer
from . import _openapi as oa

READ_ACTIONS = ['list', 'retrieve']

#: Qui planifie le chantier appelle son sous-traitant.
DROITS_DE_PLANIFICATION = ('installation_gerer', 'intervention_gerer')


def lit_les_coordonnees_du_sous_traitant(user):
    """Téléphone, courriel, adresse : la règle du fournisseur, et qui gère les
    chantiers."""
    return lit_les_coordonnees_fournisseur(user) or any(
        _user_has_or_legacy(user, code) for code in DROITS_DE_PLANIFICATION)


_ID = oa.OpenApiParameter('id', oa.OpenApiTypes.INT, oa.OpenApiParameter.PATH)
# ERR-ENF11-FUZZ-INSTALLATIONS — enveloppe UNIQUE (``many=False``) : sur
# l'action ``list`` drf-spectacular publiait un TABLEAU d'enveloppes.
_ENVELOPPE = extend_schema_serializer(many=False)(type(oa.body(
    'SousTraitantListe', count=oa.i(), next=oa.s(null=True),
    previous=oa.s(null=True), results=SousTraitantSerializer(many=True))))


@oa.extend_schema_view(
    list=oa.extend_schema(
        parameters=[oa.qs('actif'), oa.qs('metier'), oa.qs('search')],
        responses=_ENVELOPPE),
    retrieve=oa.extend_schema(parameters=[_ID], responses=SousTraitantSerializer),
    create=oa.extend_schema(
        request=SousTraitantSerializer,
        responses={201: SousTraitantSerializer}),
    update=oa.extend_schema(
        parameters=[_ID], request=SousTraitantSerializer,
        responses=SousTraitantSerializer),
    partial_update=oa.extend_schema(
        parameters=[_ID], request=SousTraitantSerializer,
        responses=SousTraitantSerializer),
)
class SousTraitantViewSet(oa.JsonOnlyMixin, viewsets.ViewSet):
    """DC34 — annuaire des sous-traitants (Fournisseur type=service + profil).
    Lecture tout rôle, écriture responsable/admin. Société posée côté serveur.
    Filtrable par ``metier`` et ``actif`` ; recherche ``?search=`` sur la raison
    sociale et l'ICE."""
    serializer_class = SousTraitantSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin(), DroitDeLaGrille('stock_modifier')()]  # ADRG41

    # ── Helpers ──────────────────────────────────────────────────────────────
    def _company(self):
        return self.request.user.company

    def _queryset(self):
        params = self.request.query_params
        metier = params.get('metier') or None
        actif = None
        raw_actif = params.get('actif')
        if raw_actif is not None and raw_actif != '':
            actif = raw_actif.lower() in ('1', 'true', 'oui', 'yes')
        qs = stock_selectors.sous_traitants_qs(
            self._company(), metier=metier, actif=actif)
        search = params.get('search')
        if search and '\x00' in search:
            # ENF11 : aucun texte stocke ne porte de NUL -> aucune ligne
            # (comme ``SearchFilter`` ailleurs) ; le NUL atteignait Postgres (500).
            return qs.none()
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(nom__icontains=search) | Q(ice__icontains=search))
        return qs

    def _get_object(self, pk):
        return stock_selectors.get_sous_traitant(self._company(), pk)

    def _servir(self, objet, **options):
        """RIB à qui commande ou paie ; coordonnées aux achats et aux chantiers."""
        data = SousTraitantSerializer(objet, **options).data
        fermees = []
        if not lit_les_coordonnees_bancaires(self.request.user):
            fermees.append('rib')
        if not lit_les_coordonnees_du_sous_traitant(self.request.user):
            fermees += ['telephone', 'email', 'adresse']
        return retirer_cles(data, fermees)

    # ── Actions REST ─────────────────────────────────────────────────────────
    def list(self, request):
        qs = list(self._queryset())
        data = self._servir(qs, many=True)
        # Réponse paginée-compatible (les tests lisent `count`/`results`).
        return Response({'count': len(data), 'next': None, 'previous': None,
                         'results': data})

    def retrieve(self, request, pk=None):
        obj = self._get_object(pk)
        if obj is None:
            return Response(
                {'detail': 'Sous-traitant introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
        return Response(self._servir(obj))

    def create(self, request):
        serializer = SousTraitantSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data
        garder_le_rib(request.user, vd)
        fournisseur = stock_services.create_sous_traitant(
            company=self._company(), user=request.user,
            nom=vd['raison_sociale'], metier=vd.get('metier', 'autre'),
            contact_personne=vd.get('contact_nom'), email=vd.get('email'),
            telephone=vd.get('telephone'), adresse=vd.get('adresse'),
            ice=vd.get('ice'), rib=vd.get('rib'),
            actif=vd.get('actif', True), note=vd.get('note'))
        return Response(self._servir(fournisseur),
                        status=status.HTTP_201_CREATED)

    def _update(self, request, pk, partial):
        obj = self._get_object(pk)
        if obj is None:
            return Response(
                {'detail': 'Sous-traitant introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
        serializer = SousTraitantSerializer(data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data
        garder_le_rib(request.user, vd, instance=obj)
        identity = {}
        if 'raison_sociale' in vd:
            identity['nom'] = vd['raison_sociale']
        for src, dst in (('contact_nom', 'contact_personne'),
                         ('email', 'email'), ('telephone', 'telephone'),
                         ('adresse', 'adresse'), ('ice', 'ice'),
                         ('rib', 'rib')):
            if src in vd:
                identity[dst] = vd[src]
        stock_services.update_sous_traitant(
            fournisseur=obj, metier=vd.get('metier'), actif=vd.get('actif'),
            note=vd.get('note'), **identity)
        obj = self._get_object(pk)
        return Response(self._servir(obj))

    def update(self, request, pk=None):
        return self._update(request, pk, partial=False)

    def partial_update(self, request, pk=None):
        return self._update(request, pk, partial=True)

"""« Promis à », compteurs d'état, filtre ``?etat=``, tri par disponible et par urgence.

Mêlé à ``ProduitViewSet`` : les compteurs et le filtre portent sur toute la
liste que le compte voit (société, entité, recherche, catégorie), jamais sur
une page.
"""
from django.db.models import Case, F, IntegerField, Value, When
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from ..openapi_helpers import ID_OU_VIDE, P, STR
from ..profil_article import filtrer_par_lieu
from ..quantites import ETATS
from ..selectors_promis import (
    compteurs_des_articles, etats_des_articles, promis_a, rangs_d_urgence,
)
from ..services import reserved_quantities
from ..services_wms import quantite_en_quarantaine
from ..utils.params import choix_ou_400

_LIGNE = inline_serializer('ProduitPromisLigne', {
    'installation_id': serializers.IntegerField(allow_null=True),
    'reference': serializers.CharField(allow_null=True),
    'nom': serializers.CharField(),
    'ville': serializers.CharField(allow_null=True),
    'quantite': serializers.IntegerField(),
    'date_pose': serializers.DateField(allow_null=True),
    'equipe': serializers.CharField(allow_null=True),
    'votre_chantier': serializers.BooleanField(),
    'numeros_serie': serializers.ListField(child=serializers.CharField()),
}, many=True)
_PROMIS = inline_serializer('ProduitPromis', {
    'produit_id': serializers.IntegerField(),
    'total': serializers.IntegerField(),
    'lignes': _LIGNE,
})
_COMPTEURS = inline_serializer('ProduitCompteurs', {
    nom: serializers.IntegerField() for nom in (
        'total', 'a_commander', 'bas_en_route', 'en_retard', 'bon',
        'seuil_a_definir', 'a_verifier')})


CHAMPS_DE_TRI = ('nom', 'quantite_stock', 'prix_vente', 'date_creation', 'disponible', 'urgence')
TRIS_PRODUITS = [sens + champ for champ in CHAMPS_DE_TRI for sens in ('', '-')]
TRI_PRODUITS = ('Champ de tri, « - » pour l\'ordre inverse. « urgence » : en retard, à commander, bas mais '
                'en route, seuil à définir, bon ; à égalité le nom.')


def _avec_disponible(company, queryset):
    """Annote ``disponible`` = en stock - promis - mis de côté, pour le tri."""
    retires = dict(reserved_quantities(company))
    for pid, quantite in quantite_en_quarantaine(company).items():
        retires[pid] = retires.get(pid, 0) + quantite
    cas = [When(pk=pid, then=Value(int(q))) for pid, q in retires.items() if q]
    retire = Case(*cas, default=Value(0), output_field=IntegerField()) if cas else Value(0)
    return queryset.annotate(disponible=F('quantite_stock') - retire)


def _avec_urgence(company, queryset):
    """Annote ``urgence`` (0 = le plus urgent), pour le tri."""
    par_rang = {}
    for pid, rang in rangs_d_urgence(company, queryset.prefetch_related(None)).items():
        par_rang.setdefault(rang, []).append(pid)
    cas = [When(pk__in=ids, then=Value(rang)) for rang, ids in par_rang.items()]
    return queryset.annotate(
        urgence=Case(*cas, output_field=IntegerField()) if cas else Value(0, output_field=IntegerField()))


class QuantitesProduitMixin:
    def filter_queryset(self, queryset):
        company = self.request.user.company
        tri = self.request.query_params.get('ordering') or ''
        par_disponible = 'disponible' in tri
        par_urgence = 'urgence' in tri
        if par_disponible:
            queryset = _avec_disponible(company, queryset)
        if par_urgence:
            queryset = _avec_urgence(company, queryset)
        queryset = super().filter_queryset(queryset)
        if par_urgence:
            # À urgence égale le nom ; ``pk`` rend les pages stables.
            queryset = queryset.order_by(*queryset.query.order_by, 'nom', 'pk')
        elif par_disponible:
            queryset = queryset.order_by(*queryset.query.order_by, 'pk')
        if self.action == 'list':
            queryset = filtrer_par_lieu(queryset, company, self.request.query_params.get('emplacement'))
            etat = choix_ou_400(self.request.query_params.get('etat'), 'etat', ETATS)
            if etat:
                etats = etats_des_articles(company, queryset.prefetch_related(None))
                queryset = queryset.filter(pk__in=[p for p, e in etats.items() if e == etat])
        return queryset

    @extend_schema(responses=_PROMIS)
    @action(detail=True, methods=['get'], permission_classes=[LectureDuModule])
    def promis(self, request, pk=None):
        """Les chantiers qui attendent l'article, la pose la plus proche d'abord.
        Celui que ce compte ne lit pas n'est ni nommé ni désigné."""
        produit = self.get_object()
        lignes = promis_a(request.user.company, produit, user=request.user)
        return Response({'produit_id': produit.pk,
                         'total': sum(ligne['quantite'] for ligne in lignes),
                         'lignes': lignes})

    @extend_schema(responses=_COMPTEURS, filters=False, parameters=[
        P('search', STR, False, 'Recherche, comme sur la liste'),
        P('categorie', STR, False, 'Id(s) de catégorie, séparés par virgule'),
        P('show_archived', STR, False, 'true pour inclure les produits archivés', ['true', 'false']),
        P('entite', ID_OU_VIDE, False, 'Filtre optionnel par entité juridique')])
    @action(detail=False, methods=['get'], pagination_class=None, permission_classes=[LectureDuModule])
    def compteurs(self, request):
        """Le nombre d'articles par état, sur toute la liste (jamais une page)."""
        produits = self.filter_queryset(self.get_queryset()).prefetch_related(None)
        return Response(compteurs_des_articles(request.user.company, produits))

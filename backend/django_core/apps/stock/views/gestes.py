"""Gestes de stock du terrain : charger, rendre, relire, dire ce qui reste (L5 Stock, D8, D9)."""
from django.db import transaction
from django.db.models import Q
from django.http import Http404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAnyRole, LectureDuModule
from core.idempotency import IdempotentCreateMixin
from core.openapi_operations import mots_operation
from core.pagination import StandardPagination

from .. import corps_gestes, services_annulation, services_echange_numero, services_gestes, services_sortie
from ..bilan_chantier import bilans, chantiers_a_rendre
from ..droits_gestes import PeutEchangerUnNumero, chantiers_lisibles, gestes_lisibles
from ..droits_magasin import PeutSortirDuStock
from ..frise_serie import ETAPES, ETATS, frise
from ..gestes_servis import avec_ses_liens, bilans_servis, geste_servi, gestes_servis
from ..models import GesteStock
from ..openapi_helpers import DATE_OU_VIDE, ID_OU_VIDE, INT, STR, P, corps, detail_reponse
from ..serializers import MouvementStockSerializer
from ..serializers_sortie import MouvementSaisiReponse, sortie_servie
from ..utils.params import choix_ou_400, date_ou_400, id_requete_ou_400, valeur_unique_ou_400

_REFUS = {400: detail_reponse(), 403: detail_reponse(), 409: detail_reponse()}


class MouvementAnnulantSerializer(MouvementStockSerializer):
    """Le mouvement inverse, avec le mouvement qu'il annule."""

    annule_mouvement_id = serializers.IntegerField(source='contexte.annulation_de_id', read_only=True)


class _EcritureGeste(IdempotentCreateMixin, APIView):
    """Le droit se juge sur le chantier du corps (``droits_gestes``), pas sur la vue."""

    permission_classes = [IsAnyRole]
    parser_classes = [JSONParser]
    http_method_names = ['post', 'options']


class _LectureGeste(APIView):
    permission_classes = [LectureDuModule]
    permission_module = 'stock'
    http_method_names = ['get', 'head', 'options']


class ChargerGesteView(_EcritureGeste):
    """``POST gestes/charger/`` : du dépôt vers une camionnette, tout ou rien."""

    @extend_schema(request=corps_gestes.CHARGER, responses={201: corps_gestes.GESTE, **_REFUS})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._charger(request))

    def _charger(self, request):
        lu, intervention, remis_a = corps_gestes.lire_corps(request, exige='destination')
        geste = services_gestes.charger(
            company=request.user.company, user=request.user, intervention=intervention, remis_a=remis_a, **lu)
        return Response(geste_servi(geste, request.user), status=status.HTTP_201_CREATED)


class RendreGesteView(_EcritureGeste):
    """``POST gestes/rendre/`` : d'une camionnette vers le dépôt, bon ou abîmé."""

    @extend_schema(request=corps_gestes.RENDRE, responses={201: corps_gestes.GESTE, **_REFUS})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._rendre(request))

    def _rendre(self, request):
        lu, _intervention, _remis_a = corps_gestes.lire_corps(request, exige='source')
        geste = services_gestes.rendre(company=request.user.company, user=request.user, **lu)
        return Response(geste_servi(geste, request.user), status=status.HTTP_201_CREATED)


class SortirGesteView(_EcritureGeste):
    """``POST gestes/sortir/`` : plusieurs articles sortis d'un lieu, tout ou rien."""

    permission_classes = [PeutSortirDuStock]

    @extend_schema(request=corps_gestes.SORTIR, responses={201: corps(
        'SortieGroupeeServie', mouvements=MouvementSaisiReponse(many=True),
        a_verifier=serializers.IntegerField()), **_REFUS})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._sortir(request))

    def _sortir(self, request):
        lu = corps_gestes.lire_sortie(request)
        with transaction.atomic():
            faites = services_sortie.sortir_du_magasin(company=request.user.company, user=request.user, **lu)
        context = {'request': request}
        return Response({'mouvements': [sortie_servie(m, context) for m, _ in faites],
                         'a_verifier': sum(n for _, n in faites)}, status=status.HTTP_201_CREATED)


class BilanGestesView(_LectureGeste):
    """``GET gestes/bilan/?installation=`` : chargé, posé, rendu, à rendre d'UN chantier."""

    @extend_schema(parameters=[P('installation', INT, required=True)],
                   responses={200: corps_gestes.BILAN, 400: detail_reponse(), 404: detail_reponse()})
    def get(self, request):
        company, pk = request.user.company, id_requete_ou_400(request, 'installation')
        if not pk:
            raise ValidationError({'installation': ['Choisissez le chantier.']})
        chantier = chantiers_lisibles(company, request.user).filter(pk=pk).select_related('client').first()
        if chantier is None:
            raise Http404
        return Response(bilans_servis([(chantier, bilans(company, [chantier])[chantier.pk])])[0])


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class ARendreGestesView(_LectureGeste):
    """``GET gestes/a-rendre/`` : pose commencée et matériel encore en camionnette."""

    schema = mots_operation(get='list')

    @extend_schema(
        parameters=[P('page', INT), P('page_size', INT)],
        responses={200: corps(
            'ARendrePage', count=serializers.IntegerField(), next=serializers.CharField(allow_null=True),
            previous=serializers.CharField(allow_null=True),
            results=serializers.ListField(child=corps_gestes.BILAN))})
    def get(self, request):
        company, page = request.user.company, StandardPagination()
        chantiers = page.paginate_queryset(
            chantiers_a_rendre(company, chantiers_lisibles(company, request.user)), request, view=self)
        return page.get_paginated_response(bilans_servis(chantiers))


class GestesView(_LectureGeste):
    """``GET gestes/`` : les gestes, le plus récent d'abord."""

    schema = mots_operation(get='list')  # distinct du détail

    @extend_schema(
        parameters=[P('type', STR, enum=GesteStock.Type.values, vide=True), P('installation', ID_OU_VIDE),
                    P('emplacement', ID_OU_VIDE), P('date_min', DATE_OU_VIDE), P('date_max', DATE_OU_VIDE),
                    P('page', INT), P('page_size', INT)],
        responses={200: corps(
            'GesteStockPage', count=serializers.IntegerField(), next=serializers.CharField(allow_null=True),
            previous=serializers.CharField(allow_null=True),
            results=serializers.ListField(child=corps_gestes.GESTE)), 400: detail_reponse()})
    def get(self, request):
        page = StandardPagination()
        gestes = page.paginate_queryset(avec_ses_liens(self._filtres(request)), request, view=self)
        return page.get_paginated_response(gestes_servis(gestes, request.user))

    @staticmethod
    def _filtres(request):
        gestes = gestes_lisibles(request.user.company, request.user)
        lieu = id_requete_ou_400(request, 'emplacement')
        if lieu:
            gestes = gestes.filter(Q(source_id=lieu) | Q(destination_id=lieu))
        criteres = {
            'type': choix_ou_400(valeur_unique_ou_400(request, 'type'), 'type', GesteStock.Type.values),
            'installation_id': id_requete_ou_400(request, 'installation'),
            'created_at__date__gte': date_ou_400(valeur_unique_ou_400(request, 'date_min'), 'date_min'),
            'created_at__date__lte': date_ou_400(valeur_unique_ou_400(request, 'date_max'), 'date_max')}
        return gestes.filter(**{cle: v for cle, v in criteres.items() if v})


class GesteView(_LectureGeste):
    """``GET gestes/<id>/`` : un geste relu, soldes d'alors compris."""

    @extend_schema(responses={200: corps_gestes.GESTE, 404: detail_reponse()})
    def get(self, request, pk):
        geste = gestes_lisibles(request.user.company, request.user).filter(pk=pk).first()
        if geste is None:
            raise Http404
        return Response(geste_servi(geste, request.user))


class AnnulerGesteView(_EcritureGeste):
    """``POST gestes/<id>/annuler/`` : le geste inverse, lié ; rien n'est effacé."""

    @extend_schema(request=corps_gestes.VIDE, responses={201: corps_gestes.GESTE, 404: detail_reponse(), **_REFUS})
    def post(self, request, pk):
        return self._avec_idempotence(request, lambda: self._annuler(request, pk), suffixe=str(pk))

    def _annuler(self, request, pk):
        inverse = services_annulation.annuler_un_geste(company=request.user.company, user=request.user, pk=pk)
        return Response(geste_servi(inverse, request.user), status=status.HTTP_201_CREATED)


class AnnulerMouvementView(_EcritureGeste):
    """``POST mouvements/<id>/annuler/`` : l'inverse d'une saisie à la main, lié."""

    @extend_schema(request=corps_gestes.VIDE,
                   responses={201: MouvementAnnulantSerializer, 404: detail_reponse(), **_REFUS})
    def post(self, request, pk):
        return self._avec_idempotence(request, lambda: self._annuler(request, pk), suffixe=str(pk))

    def _annuler(self, request, pk):
        inverse = services_annulation.annuler_un_mouvement(company=request.user.company, user=request.user, pk=pk)
        return Response(MouvementAnnulantSerializer(inverse, context={'request': request}).data,
                        status=status.HTTP_201_CREATED)


_LIBRE = serializers.CharField(allow_null=True)
_CHANTIER = dict(
    id=serializers.IntegerField(), reference=serializers.CharField(), nom=serializers.CharField(),
    ville=_LIBRE, date_prevue=serializers.DateField(allow_null=True))
_APPAREIL = dict(
    numero_serie=serializers.CharField(), produit_id=serializers.IntegerField(), nom=serializers.CharField(),
    nom_court=serializers.CharField(), sku=_LIBRE)


def _ou_nul(_nom, /, **champs):
    return inline_serializer(name=_nom, fields=champs, allow_null=True)


_ETAPE = dict(
    etape=serializers.ChoiceField(choices=ETAPES), date=serializers.DateField(), par=_LIBRE,
    chantier=_ou_nul('FriseEtapeChantier', **_CHANTIER),
    lieu=_ou_nul('FriseEtapeLieu', id=serializers.IntegerField(), nom=serializers.CharField()),
    reception=_ou_nul(
        'FriseEtapeReception', id=serializers.IntegerField(), reference=serializers.CharField(),
        fournisseur_nom=serializers.CharField(allow_null=True), autres=serializers.IntegerField()),
    echange=_ou_nul('FriseEtapeEchange', pris=serializers.BooleanField(), numero=serializers.CharField()))
FRISE = corps(
    'FriseSerie', numero=serializers.CharField(allow_blank=True), trouves=serializers.IntegerField(),
    appareils=inline_serializer(name='FriseAppareil', fields=dict(_APPAREIL), many=True),
    appareil=_ou_nul(
        'FriseAppareilSuivi', **_APPAREIL, etat=serializers.ChoiceField(choices=ETATS),
        lieu=_ou_nul('FriseLieu', id=serializers.IntegerField(), nom=serializers.CharField(), casier=_LIBRE),
        chantier=_ou_nul('FriseChantier', **_CHANTIER), depuis=serializers.DateField(),
        jours_depuis_la_pose=serializers.IntegerField(allow_null=True), reception_connue=serializers.BooleanField(),
        garantie_mois=serializers.IntegerField(allow_null=True),
        photo_etiquette=_ou_nul('FrisePhotoEtiquette', url=serializers.CharField()),
        attendus=inline_serializer(name='FriseAttendu', many=True, fields={
            'chantier': inline_serializer(name='FriseAttenduChantier', fields=dict(_CHANTIER)),
            'numero_serie': serializers.CharField(),
            'date_prevue': serializers.DateField(allow_null=True)}),
        frise=inline_serializer(name='FriseEtape', fields=dict(_ETAPE), many=True)))


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class FriseSerieView(_LectureGeste):
    """``GET series/frise/?numero=`` : la vie d'un numéro de série, scanné ou tapé."""

    @extend_schema(
        parameters=[P('numero', STR, desc='Le numéro, ou une partie d’au moins 3 signes.'),
                    P('produit', INT, desc='L’article, quand le numéro existe sur deux.')],
        responses={200: FRISE, 400: detail_reponse()})
    def get(self, request):
        numero = valeur_unique_ou_400(request, 'numero') or ''
        produit = id_requete_ou_400(request, 'produit') or None
        return Response(frise(request.user.company, numero, produit, request.user))


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class EchangerNumeroView(_EcritureGeste):
    """``POST gestes/echanger-numero/`` : le chantier prend le numéro scanné à la
    place de celui qu'il attendait ; l'échange inverse l'annule."""

    permission_classes = [PeutEchangerUnNumero]

    @extend_schema(
        request=corps_gestes.ECHANGER_NUMERO,
        responses={200: FRISE, 404: detail_reponse(), 415: detail_reponse(), **_REFUS})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._echanger(request))

    def _echanger(self, request):
        lu = corps_gestes.lire_echange(request)
        services_echange_numero.echanger_numero(company=request.user.company, user=request.user, **lu)
        return Response(frise(request.user.company, lu['numero'], lu['produit'], request.user))

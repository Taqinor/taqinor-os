"""Le démarrage guidé du stock (ASTK297) : avancement, import d'articles, annulation."""
import csv
import hashlib
import zipfile

from django.http import Http404
from drf_spectacular.utils import extend_schema
from openpyxl.utils.exceptions import InvalidFileException
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.dataimport.schema_fields import BooleenFormulaire
from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from core.idempotency import IdempotentCreateMixin

from ..corps_achats import valider_corps
from ..demarrage import (
    annuler_un_import, etape_servie, etat_du_demarrage, importer_les_articles, imports_servis, lire_le_fichier,
    noter_etape,
)
from ..droits_magasin import gere_le_magasin
from ..models_gestes import EtapeDemarrage
from ..openapi_helpers import detail_reponse
from .produit import PRODUIT_CREATE_PERMISSION

TAILLE_MAX = 5 * 1024 * 1024  # même plafond que l'application d'import
_FICHIER_ILLISIBLE = (zipfile.BadZipFile, InvalidFileException, UnicodeDecodeError, csv.Error, KeyError)
_REFUS = {400: detail_reponse(), 403: detail_reponse(), 409: detail_reponse()}


def _peut_importer(request, view=None):
    return all(garde().has_permission(request, view) for garde in (IsResponsableOrAdmin, PRODUIT_CREATE_PERMISSION))


class _FaitAvancer(BasePermission):
    message = 'Seuls le magasin et ceux qui créent les articles font avancer le démarrage.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (gere_le_magasin(user) or _peut_importer(request, view)))


class _Fait(serializers.Serializer):
    par = serializers.CharField(allow_null=True)
    le = serializers.DateTimeField()


class _ArticleServi(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()


class _Etape(serializers.Serializer):
    cle = serializers.ChoiceField(choices=EtapeDemarrage.Cle.choices)
    numero = serializers.IntegerField()
    titre = serializers.CharField()
    etat = serializers.ChoiceField(choices=['a_faire', 'en_cours', 'fait'])
    fichier = serializers.CharField(allow_null=True)
    lus = serializers.IntegerField(allow_null=True)
    commence = _Fait(allow_null=True)
    termine = _Fait(allow_null=True)


class _ComptageDuLieu(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    etat = serializers.ChoiceField(choices=['a_faire', 'en_cours', 'fait'])
    comptes = serializers.IntegerField()
    total = serializers.IntegerField()


class _Import(serializers.Serializer):
    id = serializers.IntegerField()
    fichier = serializers.CharField()
    ecrits = serializers.IntegerField()
    a_corriger = serializers.IntegerField()
    fait = _Fait()
    annule = _Fait(allow_null=True)
    annulable = serializers.BooleanField()
    servis = _ArticleServi(many=True)


class _Demarrage(serializers.Serializer):
    termine = serializers.BooleanField()
    importer = serializers.BooleanField()
    avancer = serializers.BooleanField()
    etapes = _Etape(many=True)
    comptage = _ComptageDuLieu(many=True)
    imports = _Import(many=True)


class _LigneACorriger(serializers.Serializer):
    ligne = serializers.IntegerField()
    raison = serializers.CharField()


_ImportFait = type('_ImportFait', (serializers.Serializer,), {
    'fichier': serializers.CharField(), 'lus': serializers.IntegerField(),
    'import': _Import(allow_null=True), 'lignes_a_corriger': _LigneACorriger(many=True)})
_ImportAnnule = type('_ImportAnnule', (serializers.Serializer,), {
    'retires': serializers.IntegerField(), 'import': _Import()})


class _ImportDejaServi(serializers.Serializer):
    detail = serializers.CharField()
    code = serializers.CharField(required=False)
    articles = _ArticleServi(many=True, required=False)


class _CorpsImport(serializers.Serializer):
    file = serializers.FileField()
    ecrire = BooleenFormulaire(required=False, default=False)

    def validate_file(self, fichier):
        if fichier.size > TAILLE_MAX:
            raise serializers.ValidationError('Fichier trop volumineux : 5 Mo au plus.')
        return fichier


class _CorpsEtape(serializers.Serializer):
    etat = serializers.ChoiceField(choices=['en_cours', 'fait'])


class _RequeteAvecEmpreinte:
    """La requête, dont ``data`` porte le CONTENU du fichier : sous la même clé,
    un autre fichier du même nom n'est pas un rejeu."""

    def __init__(self, request, contenu, ecrire):
        self._request = request
        self.data = {'file': hashlib.sha256(contenu).hexdigest(), 'ecrire': ecrire}

    def __getattr__(self, nom):
        return getattr(self._request, nom)


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class DemarrageView(APIView):
    permission_classes = [LectureDuModule]

    @extend_schema(responses=_Demarrage)
    def get(self, request):
        return Response(etat_du_demarrage(request.user.company, request.user, _peut_importer(request, self)))


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class ImportDemarrageView(IdempotentCreateMixin, APIView):
    parser_classes = [MultiPartParser]
    permission_classes = [IsResponsableOrAdmin, PRODUIT_CREATE_PERMISSION]

    @extend_schema(request={'multipart/form-data': _CorpsImport}, responses={200: _ImportFait, **_REFUS})
    def post(self, request):
        corps = valider_corps(_CorpsImport, request)
        nom, contenu, ecrire = corps['file'].name, corps['file'].read(), corps['ecrire']
        return self._avec_idempotence(
            _RequeteAvecEmpreinte(request, contenu, ecrire), lambda: self._importer(request, nom, contenu, ecrire))

    def _importer(self, request, nom, contenu, ecrire):
        user, lot, a_corriger = request.user, None, []
        try:
            if ecrire:
                fait, rapport = importer_les_articles(user.company, user, contenu, nom)
                lot, = imports_servis([fait], user, True)
                lus = rapport['total']
                a_corriger = [{'ligne': s['ligne'], 'raison': str(s['raison'])} for s in rapport['skipped']]
            else:
                lus = lire_le_fichier(user.company, user, contenu, nom)
        except _FICHIER_ILLISIBLE as exc:
            raise ValidationError({'file': ['Lecture du fichier impossible : CSV ou Excel attendu.']}) from exc
        except ValueError as exc:
            raise ValidationError({'file': [str(exc)]}) from exc
        return Response({'fichier': nom, 'lus': lus, 'import': lot, 'lignes_a_corriger': a_corriger})


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class AnnulerImportView(IdempotentCreateMixin, APIView):
    parser_classes = [JSONParser]
    permission_classes = [IsResponsableOrAdmin, PRODUIT_CREATE_PERMISSION]

    @extend_schema(request=None, responses={
        200: _ImportAnnule, 403: detail_reponse(), 404: detail_reponse(), 409: _ImportDejaServi})
    def post(self, request, pk):
        return self._avec_idempotence(request, lambda: self._annuler(request, pk), suffixe=str(pk))

    def _annuler(self, request, pk):
        lot, retires = annuler_un_import(company=request.user.company, user=request.user, pk=pk)
        return Response({'retires': retires, 'import': imports_servis([lot], request.user, True)[0]})


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class EtapeDemarrageView(IdempotentCreateMixin, APIView):
    parser_classes = [JSONParser]
    permission_classes = [_FaitAvancer]

    @extend_schema(request=_CorpsEtape, responses={200: _Etape, 404: detail_reponse(), **_REFUS})
    def post(self, request, cle):
        if cle not in EtapeDemarrage.Cle.values or request.user.company is None:
            raise Http404
        return self._avec_idempotence(request, lambda: self._noter(request, cle), suffixe=cle)

    def _noter(self, request, cle):
        fini = valider_corps(_CorpsEtape, request)['etat'] == 'fait'
        return Response(etape_servie(cle, noter_etape(request.user.company, request.user, cle, fini=fini)))

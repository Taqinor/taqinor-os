"""Les lieux du stock (ASTK279) : ce qu'ils contiennent, leur dernier comptage,
et le rattachement d'une camionnette à son équipe."""
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from drf_spectacular.utils import extend_schema

from authentication.permissions import LectureDuModule
from core.champs_stricts import BooleenStrict
from core.idempotency import IdempotentCreateMixin

from ..droits_magasin import gere_le_magasin
from ..lieux import articles_par_lieu, est_camionnette, lieux_ouverts, regler_lieu


class _GereLeMagasin(BasePermission):
    message = 'Seul le magasin règle les lieux.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and gere_le_magasin(request.user))


class _Equipe(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()


class _DernierComptage(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    date = serializers.DateField(allow_null=True)
    ecarts = serializers.IntegerField()
    par = serializers.CharField(allow_null=True)


class _ComptageEnCours(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    comptes = serializers.IntegerField()
    total = serializers.IntegerField()
    par = serializers.CharField(allow_null=True)
    depuis = serializers.DateTimeField()


class _Lieu(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    est_principal = serializers.BooleanField()
    est_camionnette = serializers.BooleanField()
    equipe = _Equipe(allow_null=True)
    articles = serializers.IntegerField()
    dernier_comptage = _DernierComptage(allow_null=True)
    comptage_en_cours = _ComptageEnCours(allow_null=True)
    peut_compter = serializers.BooleanField()


class _Lieux(serializers.Serializer):
    lieux = _Lieu(many=True)


class _ReglageLieu(serializers.Serializer):
    est_camionnette = BooleenStrict(required=False)
    equipe = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=2147483647)


def _dernier(session):
    if session is None:
        return None
    fin = session.termine_le
    return {'id': session.pk, 'reference': session.reference,
            'date': timezone.localtime(fin).date().isoformat() if fin else None,
            'ecarts': session.ecarts, 'par': session.par}


def _en_cours(session):
    if session is None:
        return None
    return {'id': session.pk, 'reference': session.reference,
            'comptes': session.comptes, 'total': session.total, 'par': session.par,
            'depuis': timezone.localtime(session.date_creation).isoformat()}


def _servis(user, lieux):
    from apps.installations.services_comptage import comptages_par_lieu, lieux_comptables
    company, comptables = user.company, lieux_comptables(user)
    articles, comptages = articles_par_lieu(company), comptages_par_lieu(company)
    servis = []
    for lieu in lieux:
        profil = getattr(lieu, 'profil', None)
        equipe = profil.equipe if profil else None
        cases = comptages.get(lieu.pk, {})
        servis.append({
            'id': lieu.pk, 'nom': lieu.nom, 'est_principal': lieu.is_principal,
            'est_camionnette': est_camionnette(lieu),
            'equipe': {'id': equipe.pk, 'nom': equipe.nom} if equipe else None,
            'articles': articles.get(lieu.pk, 0),
            'dernier_comptage': _dernier(cases.get('dernier')),
            'comptage_en_cours': _en_cours(cases.get('en_cours')),
            'peut_compter': comptables is None or lieu.pk in comptables,
        })
    return servis


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class LieuxView(APIView):
    parser_classes = [JSONParser]
    permission_classes = [LectureDuModule]

    @extend_schema(responses=_Lieux)
    def get(self, request):
        company = request.user.company
        lieux = lieux_ouverts(company) if company else []
        return Response({'lieux': _servis(request.user, lieux) if company else []})


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class LieuView(IdempotentCreateMixin, APIView):
    parser_classes = [JSONParser]
    permission_classes = [_GereLeMagasin]

    @extend_schema(request=_ReglageLieu, responses=_Lieu)
    def patch(self, request, pk):
        return self._avec_idempotence(request, lambda: self._regler(request, pk), suffixe=str(pk))

    def _regler(self, request, pk):
        company = request.user.company
        lieu = lieux_ouverts(company).filter(pk=pk).first() if company else None
        if lieu is None:
            raise NotFound('Lieu inconnu.')
        corps = _ReglageLieu(data=request.data)
        corps.is_valid(raise_exception=True)
        champs = dict(corps.validated_data)
        if champs.get('equipe') is not None:
            from apps.installations.services_comptage import equipe_de_la_societe
            champs['equipe'] = equipe_de_la_societe(company, champs['equipe'])
            if champs['equipe'] is None:
                raise ValidationError({'equipe': 'Équipe inconnue pour cette société.'})
        return Response(_servis(request.user, [regler_lieu(lieu, **champs)])[0])

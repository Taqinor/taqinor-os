"""TR-15 — les trois routes publiques du « Mot de passe oublié ».

Aucune ne dit si un compte existe. Le jeton voyage dans le corps (jamais dans
l'adresse, que les journaux gardent)."""
import logging

from django.core.validators import RegexValidator
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import APIException, NotFound
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL, ChaineStricte
from core.throttling import ip_de_requete

from . import lien_mot_de_passe as liens
from .throttles import LienMotDePasseThrottle

logger = logging.getLogger(__name__)

_NON_BLANC = RegexValidator(
    MOTIF_NON_BLANC_SANS_NUL, message='Ce champ ne peut pas être vide.')

MESSAGE_DEMANDE = (
    "Si un compte existe pour cet identifiant, un lien vient de partir à "
    "l'adresse de ce compte.")
MESSAGE_LIEN = {
    liens.EXPIRE: 'Ce lien a expiré.',
    liens.UTILISE: 'Ce lien a déjà servi.',
    liens.INCONNU: "Ce lien n'est pas valable.",
}


class DemandeLienRequete(serializers.Serializer):
    # 254 : une adresse e-mail entière.
    identifiant = ChaineStricte(max_length=254, validators=[_NON_BLANC])


class LienRequete(serializers.Serializer):
    jeton = ChaineStricte(max_length=200, validators=[_NON_BLANC])


class ChoisirMotDePasseRequete(LienRequete):
    mot_de_passe = ChaineStricte(max_length=128, trim_whitespace=False,
                                 validators=[_NON_BLANC])


class EnvoiIndisponible(APIException):
    """Même réponse pour tout le monde : la file d'envoi ne répond pas."""
    status_code = 503
    default_detail = ("L'envoi du courriel ne marche pas pour le moment. "
                      'Réessayez dans quelques minutes.')
    default_code = 'envoi_indisponible'


class _VuePublique(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [JSONParser]
    throttle_classes = [LienMotDePasseThrottle]


class DemanderLienView(_VuePublique):
    @extend_schema(
        request=DemandeLienRequete,
        responses=inline_serializer('DemandeLienReponse', {
            'detail': serializers.CharField(),
            'accepte': serializers.BooleanField(
                help_text='Faux : demande trop proche de la précédente, rien '
                          "n'est envoyé. Ne dépend jamais du compte."),
            'renvoyer_dans_s': serializers.IntegerField(),
        }))
    def post(self, request):
        from .tasks import envoyer_lien_mot_de_passe_task
        corps = DemandeLienRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        identifiant = corps.validated_data['identifiant'].strip()
        accepte, attente = liens.reserver_envoi(identifiant)
        if accepte:
            try:
                envoyer_lien_mot_de_passe_task.delay(
                    identifiant, liens.base_des_liens(request))
            except Exception as exc:
                logger.exception('TR-15 : envoi non mis en file')
                raise EnvoiIndisponible() from exc
        return Response({'detail': MESSAGE_DEMANDE, 'accepte': accepte,
                         'renvoyer_dans_s': attente})


class EtatDuLienView(_VuePublique):
    @extend_schema(
        request=LienRequete,
        responses=inline_serializer('EtatDuLienReponse', {
            'etat': serializers.ChoiceField(choices=[
                liens.VALIDE, liens.EXPIRE, liens.UTILISE, liens.INCONNU]),
            'identifiant': serializers.CharField(allow_blank=True),
            'invitation': serializers.BooleanField(),
            'longueur_minimale': serializers.IntegerField(),
        }))
    def post(self, request):
        corps = LienRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        etat, identifiant, invitation, longueur = liens.etat_du_lien(
            corps.validated_data['jeton'])
        return Response({'etat': etat, 'identifiant': identifiant,
                         'invitation': invitation,
                         'longueur_minimale': longueur})


class ChoisirMotDePasseView(_VuePublique):
    @extend_schema(
        request=ChoisirMotDePasseRequete,
        responses=inline_serializer('ChoisirMotDePasseReponse', {
            'detail': serializers.CharField()}))
    def post(self, request):
        corps = ChoisirMotDePasseRequete(data=request.data)
        corps.is_valid(raise_exception=True)
        etat, erreurs = liens.choisir_mot_de_passe(
            corps.validated_data['jeton'], corps.validated_data['mot_de_passe'],
            ip_de_requete(request))
        if etat != liens.VALIDE:
            raise NotFound({'detail': MESSAGE_LIEN[etat],
                            'code': f'lien_{etat}'})
        if erreurs:
            raise serializers.ValidationError({'mot_de_passe': erreurs})
        return Response({'detail': 'Votre nouveau mot de passe est enregistré. '
                                   'Connectez-vous.'})

"""Aperçu d'un e-mail client, sans rien enregistrer (Paramètres, E-mails)."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from .apercu_emails import LANGUES, apercu_email
from .models_email import EmailTemplate
from .requetes_strictes import EmailTemplatesBulkLigneSerializer, valider_corps
from .serializers_email import CHAMPS_TEXTE, EmailTemplateSerializer


class ApercuEmailRequestSerializer(EmailTemplatesBulkLigneSerializer):
    """Le texte affiché à l'écran, pas encore enregistré."""
    cle = serializers.ChoiceField(choices=EmailTemplate.Cle.choices)
    langue = serializers.ChoiceField(choices=LANGUES, default='fr')


_APERCU = inline_serializer('ApercuEmail', {
    'cle': serializers.CharField(), 'langue': serializers.CharField(),
    'sujet': serializers.CharField(), 'corps': serializers.CharField(),
    'remplaces': serializers.ListField(child=serializers.CharField()),
    'repli_francais': serializers.BooleanField(),
})


class ApercuEmailsMixin:
    """Greffé sur la vue des modèles d'e-mail : mêmes droits que l'écriture."""

    def _apercu(self, request):
        """Aperçu du corps reçu, validé comme à l'enregistrement."""
        corps = valider_corps(ApercuEmailRequestSerializer, request)
        textes = {c: corps.get(c) or '' for c in CHAMPS_TEXTE}
        EmailTemplateSerializer(data={'cle': corps['cle'], **textes}).is_valid(
            raise_exception=True)
        return apercu_email(
            request.user.company, corps['cle'], textes, corps['langue'])

    @extend_schema(request=ApercuEmailRequestSerializer, responses=_APERCU)
    @action(detail=False, methods=['post'], pagination_class=None)
    def apercu(self, request):
        """L'e-mail rempli avec des valeurs d'exemple ; rien n'est enregistré."""
        return Response(self._apercu(request))

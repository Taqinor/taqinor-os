"""Aperçu et essai d'un e-mail client, sans rien enregistrer (Paramètres, E-mails)."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from core.conflit_etat import ConflitEtat
from core.email_backends import destinataire_permis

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


_ESSAI = inline_serializer('EssaiEmail', {'envoye_a': serializers.EmailField()})

MENTION_ESSAI = (
    "Ceci est un essai, envoyé à vous seul. Le nom, la référence et les liens "
    "sont des exemples.\n\n")


class EssaiEmailThrottle(UserRateThrottle):
    """Essais d'e-mail par personne : le débit vit ici, comme pour l'export."""
    scope = 'parametres_essai_email'
    rate = '20/hour'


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

    @extend_schema(request=ApercuEmailRequestSerializer, responses=_ESSAI)
    @action(detail=False, methods=['post'], pagination_class=None,
            throttle_classes=[EssaiEmailThrottle])
    def essai(self, request):
        """Envoie l'aperçu à la personne connectée, marqué comme un essai.

        L'adresse est celle du compte, lue ici : aucune adresse du corps de la
        requête n'est lue, donc rien ne peut partir à un client.
        """
        from apps.ventes.email_service import envoyer_essai, is_email_configured
        rendu = self._apercu(request)
        if rendu['remplaces']:
            raise ConflitEtat(
                "Cet e-mail ne partirait pas avec ce texte : l'aperçu dit pourquoi.")
        if not is_email_configured():
            raise ConflitEtat(
                "L'envoi d'e-mails n'est pas encore branché : aucun essai n'est parti.")
        adresse = (request.user.email or '').strip()
        if not destinataire_permis(adresse):
            raise ConflitEtat(
                "L'adresse e-mail de votre compte est vide ou ne peut pas "
                "recevoir d'essai : rien n'est parti.")
        parti, _erreur = envoyer_essai(
            request.user.company, adresse, f"[Essai] {rendu['sujet']}",
            MENTION_ESSAI + rendu['corps'])
        if not parti:
            raise ConflitEtat("L'essai n'est pas parti. Réessayez dans un moment.")
        return Response({'envoye_a': adresse})

"""NTPRT19 — Vue PUBLIQUE du branding portail (page de login white-label).

Un seul endpoint, en lecture, sans authentification :
``GET /api/django/public/portail/theme/``.

La société est résolue STRICTEMENT par l'en-tête ``Host`` (domaine white-label
de ``TenantTheme``) — jamais par un paramètre de requête, qui transformerait cet
endpoint en énumérateur de tenants. Aucun host correspondant ⇒ marque VIDE
(200), jamais 404 : la page de login s'affiche simplement avec le thème par
défaut.

La charge utile ne contient QUE de la marque (nom affiché, logo, deux
couleurs) : ni identifiant de société, ni domaine, ni identité légale.

DURCISSEMENT (YRBAC9) : `AllowAny` sans authentification ⇒ le débit par IP est
BORNÉ. Sans cela, chaque appel déclenche une requête `TenantTheme` par `Host`,
donc un anonyme pouvait (a) énumérer les domaines white-label en faisant varier
l'en-tête `Host` autant qu'il voulait, et (b) charger la base gratuitement. Le
quota est par IP, donc indépendant du `Host` — faire varier le domaine ne
réarme pas le compteur, ce qui est précisément l'abus visé.
"""
from django.core.validators import RegexValidator
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    authentication_classes, api_view, permission_classes, throttle_classes)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from core.champs_stricts import MOTIF_NON_BLANC_SANS_NUL, ChaineStricte

from .branding import MARQUE_VIDE, company_pour_hote, marque_portail
from .serializers import MarquePortailSerializer

# ── NTPRT6 — forme déclarée de l'acceptation d'invitation ───────────────────
#: ERR-ENF11-FUZZ-PORTAIL — le schéma dit la vérité : deux CHAÎNES JSON
#: (``ChaineStricte`` : un nombre est refusé, plus converti) portant au moins
#: un caractère non blanc (motif ``\S`` publié) ; tout autre corps → 400.
#: ENF11 (nocturne 15/10) — et SANS caractère nul (DRF le refuse dans tout
#: texte : le motif publié le dit désormais).
_NON_BLANC = RegexValidator(MOTIF_NON_BLANC_SANS_NUL, message='Ce champ ne peut pas être vide.')


class AccepterInvitationPortailRequest(serializers.Serializer):
    token = ChaineStricte(validators=[_NON_BLANC])
    mot_de_passe = ChaineStricte(trim_whitespace=False,
                                 validators=[_NON_BLANC])


class VerifierInvitationPortailRequest(serializers.Serializer):
    token = ChaineStricte(validators=[_NON_BLANC])


VERIFIER_INVITATION_PORTAIL_RESPONSE = inline_serializer(
    'VerifierInvitationPortailResponse', {
        'marque': MarquePortailSerializer(),
        'langue': serializers.ChoiceField(choices=['fr', 'ar']),
    })

#: Réponse UNIQUE d'un lien mort — rien ne distingue inconnu, utilisé, révoqué, expiré.
INVITATION_MORTE = 'Invitation introuvable, déjà utilisée, révoquée ou expirée.'

ACCEPTER_INVITATION_PORTAIL_RESPONSE = inline_serializer(
    'AccepterInvitationPortailResponse', {
        'detail': serializers.CharField(),
        'identifiant': serializers.CharField(),
    })


class ThemePortailPublicThrottle(SimpleRateThrottle):
    """Quota anonyme du thème public, par IP (jamais par `Host`).

    60/minute : large pour un vrai chargement de page de login (quelques appels
    par visiteur, y compris derrière le NAT d'une société), étroit pour un
    balayage de domaines.
    """

    scope = 'portail_theme_public'
    rate = '60/minute'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': self.get_ident(request),
        }


@extend_schema(responses=MarquePortailSerializer)  # ENF11 — marque (branding.py)
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([ThemePortailPublicThrottle])
def theme_portail_public(request):
    """Marque du portail pour le domaine appelant (repli neutre)."""
    company = company_pour_hote(request.get_host())
    if company is None:
        return Response(dict(MARQUE_VIDE))
    return Response(marque_portail(company))


# ── NTPRT6 — Acceptation PUBLIQUE d'une invitation à l'équipe portail ───────

class AccepterInvitationPortailThrottle(SimpleRateThrottle):
    """Formulaire anonyme d'écriture (pose un mot de passe + crée un compte) :
    même patron de limitation par IP que ``CandidatureFournisseurThrottle``
    (NTPRT25) — un token seul ne suffit pas à se dispenser d'un plafond."""

    scope = 'portail_accepter_invitation'
    rate = '20/hour'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': self.get_ident(request),
        }


@extend_schema(request=AccepterInvitationPortailRequest,
               responses=ACCEPTER_INVITATION_PORTAIL_RESPONSE)
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AccepterInvitationPortailThrottle])
def accepter_invitation_portail_public(request):
    """NTPRT6 — L'invité pose son mot de passe via le lien reçu par email.

    ``token`` et ``mot_de_passe`` sont les SEULS champs lus — jamais d'email
    ni de rôle depuis le corps (l'un et l'autre viennent de l'invitation
    elle-même, posée côté serveur à l'appel ``inviter_membre_portail``). La
    réponse ne renvoie AUCUNE information sur l'invitation en cas d'échec
    (token inconnu/expiré/déjà utilisé/révoqué) — un seul message générique,
    jamais de quoi distinguer un token invalide d'un token déjà consommé.
    """
    from . import services

    # ERR-ENF11-FUZZ-PORTAIL — corps validé par le sérialiseur déclaré (corps
    # non objet, champ absent, non-chaîne ou blanc → 400 nommant le champ).
    corps = AccepterInvitationPortailRequest(data=request.data)
    corps.is_valid(raise_exception=True)
    token = corps.validated_data['token']
    mot_de_passe = corps.validated_data['mot_de_passe']

    from authentication.password_policy import validate_new_password

    try:
        user = services.accepter_invitation_portail(
            token, mot_de_passe, valider_mot_de_passe=validate_new_password)
    except services.MotDePasseInvitationRefuse as exc:
        # ADOC122 — refus NOMMÉ de la politique de mot de passe : rien n'est
        # créé, l'invitation reste en attente (l'invité réessaie).
        return Response({'mot_de_passe': exc.messages},
                        status=status.HTTP_400_BAD_REQUEST)
    if user is None:
        # ERR-ENF11-FUZZ-PORTAIL — un jeton conforme au schéma mais sans
        # invitation ouverte est une ressource INTROUVABLE : 404 (plus 400,
        # qui disait « requête mal formée »). Réponse UNIQUE pour inconnu,
        # déjà utilisé, révoqué ou expiré — rien ne les distingue.
        return Response(
            {'detail': INVITATION_MORTE},
            status=status.HTTP_404_NOT_FOUND)
    # SEC-9 — l'identifiant n'est pas toujours l'e-mail (déjà pris : « …-2 ») : sans lui, la
    # personne ne peut pas se connecter. Dit au seul porteur de l'invitation qu'il vient d'utiliser.
    return Response(
        {'detail': 'Compte créé — vous pouvez maintenant vous connecter.', 'identifiant': user.username})


class VerifierInvitationPortailThrottle(AccepterInvitationPortailThrottle):
    """Lecture à l'ouverture de la page : compteur à part (une page rouverte ne
    doit pas user le droit d'accepter), un peu plus large."""

    scope = 'portail_verifier_invitation'
    rate = '60/hour'


@extend_schema(request=VerifierInvitationPortailRequest,
               responses=VERIFIER_INVITATION_PORTAIL_RESPONSE)
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([VerifierInvitationPortailThrottle])
def verifier_invitation_portail_public(request):
    """PT-09 — Le lien d'invitation est-il encore ouvert ? 200 (marque et langue
    de la page) ou le 404 unique de l'acceptation. POST et non GET : le jeton
    voyage dans le corps, jamais dans une adresse journalisée. Rien n'est écrit."""
    from . import services

    corps = VerifierInvitationPortailRequest(data=request.data)
    corps.is_valid(raise_exception=True)
    page = services.invitation_ouverte(corps.validated_data['token'])
    if page is None:
        return Response({'detail': INVITATION_MORTE}, status=status.HTTP_404_NOT_FOUND)
    return Response({'marque': page['marque'], 'langue': page['langue']})

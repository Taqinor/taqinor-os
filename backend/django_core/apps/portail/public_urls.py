"""NTPRT19 — Routes PUBLIQUES du module portail (sans login).

Montées sous ``api/django/public/portail/`` (même convention que
``ventes``/``sav``/``stock``/``contrats``…). Le préfixe ``public`` est exempté
du middleware de modules désactivés : la page de login d'un tenant doit
toujours pouvoir se brander.
"""
from django.urls import path

from .public_views import (
    accepter_invitation_portail_public,
    theme_portail_public,
    verifier_invitation_portail_public,
)

urlpatterns = [
    path('theme/', theme_portail_public, name='portail-theme-public'),
    # NTPRT6 — l'invité pose son mot de passe via le lien reçu par email.
    path('invitations/accepter/', accepter_invitation_portail_public,
         name='portail-invitation-accepter'),
    # PT-09 — un lien mort le dit avant toute saisie.
    path('invitations/verifier/', verifier_invitation_portail_public,
         name='portail-invitation-verifier'),
    # APUB43 (C-APUB-022) — le relevé de compte par jeton permanent (sans
    # écran ni lien émis) est retiré : aucune route publique ne le sert.
]

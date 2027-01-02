"""NTPRT19 — Routes PUBLIQUES du module portail (sans login).

Montées sous ``api/django/public/portail/`` (même convention que
``ventes``/``sav``/``stock``/``contrats``…). Le préfixe ``public`` est exempté
du middleware de modules désactivés : la page de login d'un tenant doit
toujours pouvoir se brander.
"""
from django.urls import path

from .public_views_dossier import (
    DossierDocumentView, DossierFacturePdfView, DossierNouveauLienView, DossierPublicView, DossierReponseDevisView,
    DossierVirementView,
)
from .public_views import (
    accepter_invitation_portail_public,
    theme_portail_public,
    verifier_invitation_portail_public,
)

urlpatterns = [
    # PT-24 (D-PP-24) — « Votre dossier », la page par lien du client.
    path('dossier/<str:token>/', DossierPublicView.as_view(), name='portail-dossier'),
    path('dossier/<str:token>/nouveau-lien/', DossierNouveauLienView.as_view(), name='portail-dossier-nouveau-lien'),
    path('dossier/<str:token>/factures/<int:facture_id>/pdf/',
         DossierFacturePdfView.as_view(), name='portail-dossier-facture-pdf'),
    path('dossier/<str:token>/factures/<int:facture_id>/virement-effectue/',
         DossierVirementView.as_view(), name='portail-dossier-virement'),
    # PT-33 — demander une modification d'un devis, ou le refuser.
    path('dossier/<str:token>/devis/<int:devis_id>/reponse/',
         DossierReponseDevisView.as_view(), name='portail-dossier-reponse-devis'),
    # PT-30 — un devis signé, un reçu ou un document partagé du dossier.
    path('dossier/<str:token>/documents/<str:type_document>/<int:document_id>/',
         DossierDocumentView.as_view(), name='portail-dossier-document'),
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

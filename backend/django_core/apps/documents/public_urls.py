"""Routes publiques documents — sans login, montées sous
/api/django/public/documents/."""
from django.urls import path

from .public_views import (
    ActePublicEtatView, ActePublicPdfView, ActePublicSignerView,
)

urlpatterns = [
    # Acte du dossier contractuel remis au client par WhatsApp : son PDF, ce
    # que la page publique affiche autour, et la signature du client.
    path('acte/<str:token>/', ActePublicPdfView.as_view(),
         name='documents-public-acte'),
    path('acte/<str:token>/etat/', ActePublicEtatView.as_view(),
         name='documents-public-acte-etat'),
    path('acte/<str:token>/signer/', ActePublicSignerView.as_view(),
         name='documents-public-acte-signer'),
]

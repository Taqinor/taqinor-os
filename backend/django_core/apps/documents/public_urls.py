"""Routes publiques documents — sans login, montées sous
/api/django/public/documents/."""
from django.urls import path

from .public_views import ActePublicPdfView

urlpatterns = [
    # PDF d'un acte du dossier contractuel remis au client par WhatsApp.
    path('acte/<str:token>/', ActePublicPdfView.as_view(),
         name='documents-public-acte'),
]

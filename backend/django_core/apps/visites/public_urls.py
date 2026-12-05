"""Routes publiques visites — sans login, montées sous
/api/django/public/visites/ (AVIS150, pré-visite à distance)."""
from django.urls import path

from .public_views import (
    PreVisitePhotoPubliqueView, PreVisitePubliqueView,
    PreVisiteReponsesPubliqueView,
)

urlpatterns = [
    path('pre-visite/<str:token>/', PreVisitePubliqueView.as_view(),
         name='visites-public-pre-visite'),
    path('pre-visite/<str:token>/photos/', PreVisitePhotoPubliqueView.as_view(),
         name='visites-public-pre-visite-photos'),
    path('pre-visite/<str:token>/reponses/',
         PreVisiteReponsesPubliqueView.as_view(),
         name='visites-public-pre-visite-reponses'),
]

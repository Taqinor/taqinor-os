"""Routes publiques installations — sans login, montées sous
/api/django/public/installations/."""
from django.urls import path

from .public_views_panne import PannePubliqueView
from .public_views import (
    DatePosePubliqueView, DemandeLienPubliqueView, InterventionLienClientPublicView,
    InterventionRapportPdfPublicView, InterventionRapportPhotoPublicView, InterventionRapportPublicView,
    PhotoClientPubliqueView, SocieteDuLienPublicView,
)

#: Secrets d'adresse déclarés à ``core.chemins_sensibles`` (``apps.ready``) :
#: le jeton des liens publics du chantier, côté API (``…/public/installations/
#: intervention/<jeton>/``) comme côté écran (``/intervention/<jeton>``, lu
#: dans un ``Referer``). Un identifiant numérique court n'est pas touché.
CHEMINS_SENSIBLES = ((
    'installations.liens_publics',
    r'((?:/|%2[Ff])(?:intervention-rapport|intervention|photo-client)'
    r'(?:/|%2[Ff]))[A-Za-z0-9_.:-]{16,}',
    r'\1<masqué>'),)

urlpatterns = [
    # XFSM7 — suivi public « technicien en route » d'une intervention.
    path('intervention/<str:token>/',
         InterventionLienClientPublicView.as_view(),
         name='installations-public-intervention'),
    # ACHT1902 — le client confirme sa date de pose ou en propose une autre.
    path('intervention/<str:token>/date-de-pose/',
         DatePosePubliqueView.as_view(),
         name='installations-public-date-de-pose'),
    # PT-35 — une panne signalée par le client, photo facultative.
    path('intervention/<str:token>/panne/', PannePubliqueView.as_view(),
         name='installations-public-panne'),
    # PT-18 — lien mort : le client demande un nouveau lien, sans rien saisir.
    path('intervention/<str:token>/nouveau-lien/',
         DemandeLienPubliqueView.as_view(),
         name='installations-public-nouveau-lien'),
    # ACHT1932 — nom de la société pour l'aperçu du lien (frontend/nginx.conf).
    path('intervention/<str:token>/societe/',
         SocieteDuLienPublicView.as_view(),
         name='installations-public-intervention-societe'),
    path('intervention-rapport/<str:token>/societe/',
         SocieteDuLienPublicView.as_view(rapport=True),
         name='installations-public-rapport-societe'),
    # ACHT1903 — photo du chantier acceptée par le bureau, jeton de la photo.
    path('photo-client/<str:token>/',
         PhotoClientPubliqueView.as_view(),
         name='installations-public-photo-client'),
    # ZFSM2 — compte-rendu d'intervention signé (page + PDF), token distinct.
    path('intervention-rapport/<str:token>/',
         InterventionRapportPublicView.as_view(),
         name='installations-public-intervention-rapport'),
    path('intervention-rapport/<str:token>/pdf/',
         InterventionRapportPdfPublicView.as_view(),
         name='installations-public-intervention-rapport-pdf'),
    # APDF38 / ACHT68 — photos de la page publique, servies par le jeton
    # (`photo/` = URL du payload ; `photos/` = alias de l'énoncé ACHT68).
    path('intervention-rapport/<str:token>/photo/<int:att_id>/',
         InterventionRapportPhotoPublicView.as_view(),
         name='installations-public-intervention-rapport-photo'),
    path('intervention-rapport/<str:token>/photos/<int:att_id>/',
         InterventionRapportPhotoPublicView.as_view(),
         name='installations-public-intervention-rapport-photos'),
]

"""Routes du module « Visites terrain » (``apps.visites``) — VTA1.

Préfixe ``/api/django/visites/…``, monté depuis ``_APP_URLS`` dans
``erp_agentique/urls.py``.

Le 2ᵉ segment d'URL est **identique à la clé de manifeste** (``visites``) : le
gatage 404 des modules désactivés (``core.permissions.DisabledModuleMiddleware``)
dérive du segment, et un segment divergent imposerait une entrée
``core/permissions.PREFIX_TO_MODULE``. Une garde le vérifie dans
``tests/test_smoke.py``.

Les basenames sont préfixés ``visites-`` : le dépôt monte plusieurs routeurs et
deux entrées de même nom feraient renvoyer silencieusement la mauvaise URL à
``reverse()``.

VTA3 — le ``VisiteTerrainViewSet`` est relogé ici depuis ``apps.crm``. Le
préfixe complet est donc ``/api/django/visites/visites/…`` : le 1ᵉʳ ``visites``
est le MODULE (et sa clé de manifeste), le 2ᵉ la RESSOURCE — le contrat
``contract_samples/visite_terrain.json`` l'écrit exactement ainsi.
"""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import LeadsRechercheView, MaJourneeView, VisiteTerrainViewSet
from .views_pre_visite import PreVisiteJournaliserView, PreVisiteView
from .views_tableau import TableauDeBordListeView, TableauDeBordView

router = DefaultRouter()
router.register(r'visites', VisiteTerrainViewSet, basename='visites-visite')

urlpatterns = [
    # VTA6 — l'ACCUEIL de l'app (contrat `contract_samples/ma_journee.json`).
    # Chemin LITTÉRAL du contrat : `ma-journee` est un segment de MODULE, pas
    # une ressource du routeur — d'où ce `path()` explicite, monté AVANT le
    # routeur. À ne pas confondre avec `/ma-journee` (route d'accueil des
    # TECHNICIENS, possédée par `apps.installations`).
    path('ma-journee/', MaJourneeView.as_view(), name='visites-ma-journee'),
    # VTA16 — recherche lead MINIMALE pour « Planifier une visite » (contrat
    # `contract_samples/leads_recherche.json`). Segment de MODULE lui aussi :
    # `path()` explicite, monté AVANT le routeur.
    path('leads-recherche/', LeadsRechercheView.as_view(),
         name='visites-leads-recherche'),
    # AVIS150 — pré-visite à distance (lien public du client). Vue à part
    # montée AVANT le routeur : la table de droits du viewset est figée (K10).
    path('visites/<int:pk>/pre-visite/', PreVisiteView.as_view(),
         name='visites-pre-visite'),
    path('visites/<int:pk>/pre-visite/journaliser/',
         PreVisiteJournaliserView.as_view(),
         name='visites-pre-visite-journaliser'),
    # AVIS70 — tableau de bord du responsable (contrat
    # `contract_samples/tableau_de_bord.json`), lecture seule, segment de MODULE.
    path('tableau-de-bord/', TableauDeBordView.as_view(),
         name='visites-tableau-de-bord'),
    path('tableau-de-bord/liste/', TableauDeBordListeView.as_view(),
         name='visites-tableau-de-bord-liste'),
    path('', include(router.urls)),
]

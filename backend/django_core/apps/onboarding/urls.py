from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    OnboardingItemsMasquesViewSet, OnboardingProgressViewSet,
    OnboardingTextesExportView, OnboardingTextesImportView, ProductTourViewSet,
)
from .views_prise_en_main import (
    AccordView, MoiView, MotView, OuverturesView, PlusTardView, RegistreView,
    ReferentsView, RelanceView, SaitDejaView, SuiviView, ValidationView,
)

router = DefaultRouter()
router.register(r'progress', OnboardingProgressViewSet, basename='onboarding-progress')
router.register(r'tours', ProductTourViewSet, basename='onboarding-tours')
# NTDMO28 — masquage par société d'items du catalogue (Paramètres).
router.register(r'items-masques', OnboardingItemsMasquesViewSet, basename='onboarding-items-masques')

urlpatterns = [
    # NTDMO36 — textes FR (tours + checklist) : export/réimport CSV, admin.
    path('export-textes.csv', OnboardingTextesExportView.as_view(),
         name='onboarding-export-textes'),
    path('import-textes.csv', OnboardingTextesImportView.as_view(),
         name='onboarding-import-textes'),
    # PEM5 — « Prise en main » de l'employé connecté.
    path('prise-en-main/moi/', MoiView.as_view(), name='prise-en-main-moi'),
    path('prise-en-main/ouvertures/', OuverturesView.as_view(),
         name='prise-en-main-ouvertures'),
    path('prise-en-main/plus-tard/', PlusTardView.as_view(),
         name='prise-en-main-plus-tard'),
    # PEM6 — le Directeur et le référent ; ``pk`` est le compte de l'employé.
    path('prise-en-main/suivi/', SuiviView.as_view(),
         name='prise-en-main-suivi'),
    path('prise-en-main/referents/', ReferentsView.as_view(),
         name='prise-en-main-referents'),
    path('prise-en-main/registre/', RegistreView.as_view(),
         name='prise-en-main-registre'),
    path('prise-en-main/employes/<int:pk>/accord/', AccordView.as_view(),
         name='prise-en-main-accord'),
    path('prise-en-main/employes/<int:pk>/sait-deja/', SaitDejaView.as_view(),
         name='prise-en-main-sait-deja'),
    path('prise-en-main/employes/<int:pk>/mot/', MotView.as_view(),
         name='prise-en-main-mot'),
    path('prise-en-main/employes/<int:pk>/relance/', RelanceView.as_view(),
         name='prise-en-main-relance'),
    path('prise-en-main/employes/<int:pk>/validation/',
         ValidationView.as_view(), name='prise-en-main-validation'),
    path('', include(router.urls)),
]

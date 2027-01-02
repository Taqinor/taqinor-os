from django.urls import path, include
from drf_spectacular.utils import extend_schema_view
from rest_framework.routers import DefaultRouter
from .corps_requetes import SCHEMA_LOGOUT, exiger_corps
from .appareils import FermerLesAutresView, MesAppareilsView
from .views import (
    RegisterView,
    RegisterCompanyView,
    UserViewSet,
    CompanyViewSet,
    MeView,
    MobileHomeRouteView,
    LangueInterfaceView,
    CalendrierHegirienView,
    LogoutView,
    CookieTokenRefreshView,
    TwoFactorSetupView,
    TwoFactorEnableView,
    TwoFactorDisableView,
    TwoFactorStatusView,
    SessionListView,
    SessionRevokeView,
    ChangePasswordView,
    SwitchCompanyView,
)
from .views_console_create import TenantConsoleCreateView
from .views_gestes_compte import GestesUrgentsViewSet
from .views_journal_compte import JournalCompteViewSet
from .views_invitations import InvitationViewSet
from .views_mot_de_passe_oublie import (
    ChoisirMotDePasseView, DemanderLienView, EtatDuLienView,
)
from .views_telephone import MonTelephoneView
from .demandes_acces import DemanderAccesView
from .views_acces import QuiOuvreView
from .views_console import (
    TenantConsoleListView,
    TenantConsoleStatutView,
    TenantConsoleNoteView,
)
from .views_demo_wizard import DemoWizardCreateView, DemoWizardStatusView

# api-fuzz full 24/10 — PATCH sans corps refusé (400 « champ obligatoire ») :
# le corps est publié ``required`` (schéma seul ; ``views.py`` est un mur, C20).
exiger_corps(LangueInterfaceView.patch)
exiger_corps(CalendrierHegirienView.patch)

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='users')
router.register(r'companies', CompanyViewSet, basename='companies')

urlpatterns = [
    path('register/', RegisterView.as_view(), name='auth_register'),
    path(
        'auth/register-company/',
        RegisterCompanyView.as_view(),
        name='auth_register_company',
    ),
    path('auth/me/', MeView.as_view(), name='auth_me'),
    # NTMOB6 — sélecteur de démarrage par rôle : réglage d'accueil mobile
    # mémorisé par l'utilisateur courant.
    path('auth/mobile-home-route/', MobileHomeRouteView.as_view(),
         name='auth_mobile_home_route'),
    # NTI18N3 — langue d'interface persistée serveur (retrouvée d'un autre poste).
    path('auth/me/langue/', LangueInterfaceView.as_view(),
         name='auth_me_langue'),
    # NTI18N12 — préférence d'affichage « calendrier hégirien » (self-service).
    path('auth/me/calendrier-hegirien/', CalendrierHegirienView.as_view(),
         name='auth_me_calendrier_hegirien'),
    # Le numéro de l'utilisateur courant, saisi dans « Mes préférences ».
    path('auth/me/telephone/', MonTelephoneView.as_view(),
         name='auth_me_telephone'),
    # XPLT19 — bascule de société active (utilisateur multi-sociétés).
    path('auth/switch-company/', SwitchCompanyView.as_view(),
         name='auth_switch_company'),
    path('auth/logout/', extend_schema_view(post=SCHEMA_LOGOUT)(LogoutView).as_view(),
         name='auth_logout'),
    path('auth/token/refresh/', CookieTokenRefreshView.as_view(), name='auth_token_refresh'),
    # Double authentification (2FA TOTP) — opt-in par utilisateur (N96).
    path('auth/2fa/status/', TwoFactorStatusView.as_view(), name='auth_2fa_status'),
    path('auth/2fa/setup/', TwoFactorSetupView.as_view(), name='auth_2fa_setup'),
    path('auth/2fa/enable/', TwoFactorEnableView.as_view(), name='auth_2fa_enable'),
    path('auth/2fa/disable/', TwoFactorDisableView.as_view(), name='auth_2fa_disable'),
    # Sessions actives & révocation + rotation du mot de passe (N96).
    # D-PP-18 — « Mes appareils » : les séances ouvertes, en clair.
    path('auth/qui-ouvre/', QuiOuvreView.as_view(), name='auth_qui_ouvre'),
    path('auth/demander-acces/', DemanderAccesView.as_view(), name='auth_demander_acces'),
    path('auth/mes-appareils/', MesAppareilsView.as_view(),
         name='auth_mes_appareils'),
    path('auth/mes-appareils/fermer-les-autres/', FermerLesAutresView.as_view(),
         name='auth_fermer_les_autres'),
    path('auth/sessions/', SessionListView.as_view(), name='auth_sessions'),
    path('auth/sessions/<int:pk>/revoke/', SessionRevokeView.as_view(),
         name='auth_session_revoke'),
    path('auth/change-password/', ChangePasswordView.as_view(),
         name='auth_change_password'),
    # TR-15 — mot de passe oublié : lien à usage unique reçu par courriel.
    path('auth/mot-de-passe-oublie/', DemanderLienView.as_view(),
         name='auth_mot_de_passe_oublie'),
    path('auth/mot-de-passe-oublie/lien/', EtatDuLienView.as_view(),
         name='auth_mot_de_passe_oublie_lien'),
    path('auth/mot-de-passe-oublie/choisir/', ChoisirMotDePasseView.as_view(),
         name='auth_mot_de_passe_oublie_choisir'),
    # SCA22 — console fondateur des tenants (staff-only, sans billing).
    path('auth/console/tenants/', TenantConsoleListView.as_view(),
         name='auth_console_tenants'),
    path('auth/console/tenants/<int:pk>/statut/',
         TenantConsoleStatutView.as_view(), name='auth_console_tenant_statut'),
    path('auth/console/tenants/<int:pk>/note/',
         TenantConsoleNoteView.as_view(), name='auth_console_tenant_note'),
    # N100(b) — création administrée d'un tenant depuis la console fondateur.
    path('auth/console/tenants/creer/', TenantConsoleCreateView.as_view(),
         name='auth_console_tenant_creer'),
    # NTDMO25 — wizard « Créer ma société de démonstration » (3 étapes).
    path('auth/demo-wizard/', DemoWizardCreateView.as_view(),
         name='auth_demo_wizard'),
    path('auth/demo-wizard/statut/', DemoWizardStatusView.as_view(),
         name='auth_demo_wizard_statut'),
    # NTDMO24 — export .xlsx du kit de démo : `path()` explicite SANS slash
    # final (placé avant `include(router.urls)` pour primer sur le routeur).
    # Le routeur DRF ajoute toujours un slash après `url_path`, ce qui aurait
    # fait répondre 301 (APPEND_SLASH) à l'URL `.../export.xlsx` attendue.
    path('companies/<int:pk>/demo-kit/export.xlsx',
         CompanyViewSet.as_view({'get': 'demo_kit_export_xlsx'}),
         name='company_demo_kit_export_xlsx'),
    # N101(b) — le dépôt PUBLIC d'une demande d'inscription
    # (`auth/signup-demande/`) est monté dans l'urlconf RACINE : sa vue vit
    # dans `apps.adminops` (une demande n'est pas un compte — la surface
    # d'authentification reste minimale), et cette app de FONDATION ne doit pas
    # importer une app satellite. La composition inter-apps est le rôle de
    # l'urlconf racine.
    # TR-23 à TR-25 — inviter une personne ; renvoyer, copier, annuler.
    path('users/inviter/', InvitationViewSet.as_view({'post': 'inviter'}),
         name='users-inviter'),
    path('users/<int:pk>/invitation/', InvitationViewSet.as_view(
        {'post': 'renvoyer', 'delete': 'annuler'}), name='users-invitation'),
    path('users/<int:pk>/invitation/lien/', InvitationViewSet.as_view(
        {'post': 'copier_lien'}), name='users-invitation-lien'),
    # L'histoire d'un compte, sur la fiche de la personne.
    path('users/<int:pk>/journal/', JournalCompteViewSet.as_view({'get': 'lire'}),
         name='users-journal'),
    path('users/<int:pk>/journal/export/', JournalCompteViewSet.as_view(
        {'get': 'exporter'}), name='users-journal-export'),
    # TR-27 — envoyer un lien pour choisir un nouveau mot de passe.
    path('users/<int:pk>/reinitialiser-mot-de-passe/', GestesUrgentsViewSet.as_view(
        {'post': 'reinitialiser_mot_de_passe'}), name='users-reinitialiser-mot-de-passe'),
    # TR-36 et TR-37 — débloquer un compte ; fermer tous ses appareils.
    path('users/<int:pk>/debloquer/', GestesUrgentsViewSet.as_view(
        {'post': 'debloquer'}), name='users-debloquer'),
    path('users/<int:pk>/fermer-appareils/', GestesUrgentsViewSet.as_view(
        {'post': 'fermer_appareils'}), name='users-fermer-appareils'),
    path('users/<int:pk>/retirer-double-verification/', GestesUrgentsViewSet.as_view(
        {'post': 'retirer_double_verification'}), name='auth_retirer_double_verification'),
    path('', include(router.urls)),
]

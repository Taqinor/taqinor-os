from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import UserChangeForm
from django.core.exceptions import PermissionDenied, ValidationError
from django.http import HttpResponseRedirect
from django.urls import reverse

from core.admin_scoping import CompanyScopedAdminMixin

from .admin_login import AdminLoginForm, admin_has_permission
from .models import CustomUser, Company


# Message UNIQUE (français) affiché/levé partout où une suppression de société
# est tentée depuis l'administration Django. Il NOMME la procédure supportée :
# le garde est une redirection vers le chemin sûr, jamais un cul-de-sac.
#
# Pourquoi ce garde existe : `stock.Produit.company` ET `crm.Lead.company` sont
# en `on_delete=CASCADE` (c'est VOULU — la purge de tenant conçue en dépend, et
# la règle YDATA3 interdit un SET_NULL sur un champ tenant). Conséquence :
# supprimer une Company depuis l'admin efface en cascade TOUT le catalogue
# produits (prix d'achat saisis à la main, courbes de pompes, fiches produit),
# TOUS les leads du pipeline commercial et les ~1 100 tables filles du tenant —
# derrière la seule page « Êtes-vous sûr ? » générique de Django, sans
# sauvegarde, sans délai de grâce, sans journal. Le correctif est donc un garde
# d'ADMIN, jamais un changement d'`on_delete`.
SUPPRESSION_SOCIETE_INTERDITE = (
    "Suppression d'une société INTERDITE depuis l'administration Django. "
    "Les champs « company » de stock.Produit et de crm.Lead sont en CASCADE : "
    "supprimer cette société effacerait irrémédiablement TOUT son catalogue "
    "produits (prix d'achat, courbes de pompes, fiches), TOUS ses leads CRM et "
    "l'intégralité de ses données liées — sans sauvegarde ni délai de grâce. "
    "Utilisez la procédure officielle de clôture/purge, qui vérifie le statut "
    "de fermeture, le délai de grâce et l'existence d'une sauvegarde terminée, "
    "et qui journalise chaque étape : "
    "« python manage.py close_company <slug> --soft-close » (fermeture "
    "réversible, données intactes), puis, une fois le délai de grâce écoulé et "
    "une sauvegarde vérifiée, « python manage.py close_company <slug> --purge » "
    "en dry-run, et enfin « --purge --yes-je-confirme » pour exécuter."
)


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ('nom', 'slug', 'actif', 'nb_users', 'date_creation')
    list_filter = ('actif',)
    search_fields = ('nom', 'slug')
    readonly_fields = ('slug', 'date_creation')
    ordering = ('nom',)

    def nb_users(self, obj):
        return obj.users.count()
    nb_users.short_description = 'Utilisateurs'

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        if not change:
            # Nouvelle entreprise : créer les 3 rôles système automatiquement
            from authentication.views import _create_system_roles
            _create_system_roles(obj)

    # ── Garde anti-perte de données (voir SUPPRESSION_SOCIETE_INTERDITE) ────
    # Quatre verrous, volontairement redondants : la suppression d'une société
    # est la plus grosse perte de données possible dans cet ERP, elle ne doit
    # dépendre d'aucun détail d'implémentation de Django.

    def has_delete_permission(self, request, obj=None):
        """Verrou 1 — aucune suppression, pour personne (superuser compris).

        Fait disparaître le bouton « Supprimer » de la fiche et fait échouer
        `_delete_view`/`get_deleted_objects` (PermissionDenied) si l'URL est
        appelée directement.
        """
        return False

    def get_actions(self, request):
        """Verrou 2 — retire explicitement l'action groupée `delete_selected`.

        Django 5.1 la filtre DÉJÀ via `_filter_actions_by_permissions` (elle
        porte `allowed_permissions = ('delete',)`, donc `has_delete_permission`
        ci-dessus suffit sur cette version). On ne dépend pas de ce détail :
        l'action est retirée du dictionnaire, quel que soit le comportement de
        la version de Django installée.
        """
        actions = super().get_actions(request)
        actions.pop('delete_selected', None)
        return actions

    def delete_view(self, request, object_id, extra_context=None):
        """Verrou 3 — réponse EXPLICITE au lieu d'un 403 nu.

        `has_delete_permission = False` renverrait un « 403 Forbidden » muet,
        qui n'apprend rien à l'administrateur et l'incite à contourner le
        garde. On affiche le message français ci-dessus (qui nomme
        `close_company`) et on renvoie à la liste.
        """
        self.message_user(request, SUPPRESSION_SOCIETE_INTERDITE,
                          level=messages.ERROR)
        return HttpResponseRedirect(reverse(
            'admin:%s_%s_changelist' % (self.opts.app_label,
                                        self.opts.model_name),
            current_app=self.admin_site.name,
        ))

    def delete_model(self, request, obj):
        """Verrou 4a — même une action personnalisée qui appellerait
        directement `delete_model()` est refusée."""
        raise PermissionDenied(SUPPRESSION_SOCIETE_INTERDITE)

    def delete_queryset(self, request, queryset):
        """Verrou 4b — idem pour la suppression en masse."""
        raise PermissionDenied(SUPPRESSION_SOCIETE_INTERDITE)


class RoleDuCompteMixin:
    """TR-49 — /admin/ ne laisse pas un compte d'une société sans rôle (il lirait
    prix d'achat et marges), ni avec le rôle d'une autre société, ni un compte du
    portail avec un rôle de l'équipe."""

    def clean(self):
        from apps.roles.selectors import role_change_pour_externe
        from apps.roles.services import role_du_palier
        donnees = super().clean() or self.cleaned_data
        avant = CustomUser.objects.filter(pk=self.instance.pk).first()
        role = donnees.get('role', avant and avant.role)
        societe = donnees.get('company', avant and avant.company)
        if (avant is not None and role is not None and role.pk == avant.role_id
                and societe is not None and role.company_id not in (None, societe.pk)):
            # Passé dans une autre société : il y entre « Utilisateur ».
            role, donnees['role_legacy'] = None, CustomUser.ROLE_NORMAL
        if avant is not None and avant.est_externe:
            if role_change_pour_externe(avant, role):
                raise ValidationError("Ce compte est celui d'un client, d'un fournisseur ou d'un "
                                      "partenaire : il ne reçoit pas un rôle de l'équipe.")
        elif role is None and societe is not None:
            if avant is not None and avant.role_id:
                donnees['role_legacy'] = CustomUser.ROLE_NORMAL  # rôle retiré : le moins large
            donnees['role'] = role_du_palier(societe, donnees.get('role_legacy'))
        elif role is not None and role.company_id != getattr(societe, 'pk', None):
            raise ValidationError("Ce rôle n'appartient pas à la société du compte.")
        return donnees


class MotDePasseEquipeMixin:
    """La politique de l'application (longueur de l'équipe comprise), pas
    seulement les validateurs de Django."""

    def clean(self):
        from .password_policy import validate_new_password
        donnees = super().clean() or self.cleaned_data
        nouveau = donnees.get('password1')
        if nouveau and not self.errors:
            compte = getattr(self, 'user', None) or self.instance
            for erreur in validate_new_password(
                    nouveau, donnees.get('company') or compte.company, user=compte):
                self.add_error('password1', erreur)
        return donnees


class CompteAddForm(MotDePasseEquipeMixin, RoleDuCompteMixin, UserAdmin.add_form):
    """Création d'un compte dans /admin/."""


class CompteMotDePasseForm(MotDePasseEquipeMixin, UserAdmin.change_password_form):
    """Changer un mot de passe dans /admin/."""


class CompteChangeForm(RoleDuCompteMixin, UserChangeForm):
    """D-CHL5-95 — la fiche de /admin/ passe par les gardes de l'écran des
    comptes : le dernier Directeur d'une société n'en sort pas d'ici non plus."""

    def clean(self):
        donnees = super().clean()
        if self.instance.pk:
            self._garder(CustomUser.objects.get(pk=self.instance.pk), donnees)
        return donnees

    def _garder(self, avant, donnees):
        from rest_framework.exceptions import APIException

        from core.passe_outre import est_directeur

        from .role_tiers import exiger_un_autre_directeur
        from .services import exiger_compte_conserve
        champs = ('is_active', 'is_superuser', 'role', 'role_legacy', 'company')
        apres = CustomUser.objects.get(pk=avant.pk)
        for champ in champs:
            if champ in donnees:
                setattr(apres, champ, donnees[champ])
        acteur = getattr(self, 'acteur', None)
        try:
            if avant.is_active and not apres.is_active:
                exiger_compte_conserve(acteur, avant, desactive=True)
            elif avant.is_admin_role and not apres.is_admin_role:
                exiger_compte_conserve(
                    acteur, avant, desactive=False, role_apres=apres.role)
            if not est_directeur(apres) or apres.company_id != avant.company_id:
                exiger_un_autre_directeur(avant)
        except APIException as refus:
            raise ValidationError(str(refus.detail['detail'])) from refus


# AUD417 — le répertoire des COMPTES est lui aussi borné à la société de
# l'appelant : `CustomUser.company` est un FK, et cette liste expose e-mails,
# noms et rôles. Le mixin s'insère AVANT `UserAdmin` pour que son
# `get_queryset` filtre le queryset que `UserAdmin` construit (un compte sans
# société — opérateur plateforme — n'est pas filtré, comportement inchangé).
@admin.register(CustomUser)
class CustomUserAdmin(CompanyScopedAdminMixin, UserAdmin):
    form = CompteChangeForm
    add_form = CompteAddForm
    change_password_form = CompteMotDePasseForm

    list_display = (
        'username', 'email', 'company', 'role_display',
        'is_staff', 'is_active',
    )
    list_filter = ('role', 'company', 'is_staff', 'is_active')
    search_fields = ('username', 'email', 'first_name', 'last_name')
    autocomplete_fields = ('company',)

    fieldsets = UserAdmin.fieldsets + (
        ('Role & Entreprise', {
            'fields': (
                'role_legacy', 'role', 'company',
                'phone_number', 'address',
            )
        }),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Role & Entreprise', {
            'fields': ('role_legacy', 'role', 'company')
        }),
    )

    def role_display(self, obj):
        if obj.role:
            return obj.role.nom
        return obj.role_legacy
    role_display.short_description = 'Role'

    def get_readonly_fields(self, request, obj=None):
        """TR-01 (D-PP-5) — personne ne désactive son propre compte, ici non
        plus : « actif » est en lecture seule sur sa propre fiche."""
        champs = tuple(super().get_readonly_fields(request, obj))
        if obj is not None and obj.pk == request.user.pk:
            champs += ('is_active',)
        return champs

    def get_form(self, request, obj=None, change=False, **kwargs):
        formulaire = super().get_form(request, obj, change=change, **kwargs)
        if obj is not None:
            formulaire.acteur = request.user  # classe créée pour cette requête
        return formulaire

    def save_model(self, request, obj, form, change):
        """TR-02 (D-PP-5), REP-4 — désactiver ferme les séances, changer l'adresse
        prévient l'ancienne : d'ici aussi."""
        ancienne = CustomUser.objects.filter(pk=obj.pk).values_list('email', flat=True).first()
        super().save_model(request, obj, form, change)
        if change:
            from .adresse_courriel import adresse_changee
            adresse_changee(getattr(request, 'user', None), obj, ancienne)
        if change and not obj.is_active:
            from .selectors import revoke_user_sessions
            revoke_user_sessions(obj)

    def user_change_password(self, request, id, form_url=''):
        """Un mot de passe changé d'ici ferme les séances et les liens en attente,
        comme partout ailleurs."""
        from .selectors import fermer_liens, revoke_user_sessions
        empreinte = CustomUser.objects.filter(pk=id).values_list('password', flat=True)
        avant = empreinte.first()
        reponse = super().user_change_password(request, id, form_url)
        if avant is not None and empreinte.first() != avant:
            compte = CustomUser.objects.get(pk=id)
            fermer_liens(compte)
            revoke_user_sessions(compte)
        return reponse

    def has_delete_permission(self, request, obj=None):
        """ASUP22 — un compte ne se supprime jamais depuis /admin/ : il se
        désactive (``is_active``), hors des gardes de ``UserViewSet.destroy``."""
        return False

    def get_actions(self, request):
        actions = super().get_actions(request)
        actions.pop('delete_selected', None)
        return actions


# ── ASEC12 — connexion à l'admin Django par la même porte que l'API ────────
# ``admin.site`` (monté par erp_agentique/urls.py) n'est PAS remplacé : on lui
# pose le formulaire (mot de passe + verrou + TOTP + UserSession) et la règle
# d'accès (superuser seulement). Voir ``authentication/admin_login.py``.
admin.site.login_form = AdminLoginForm
admin.site.login_template = 'authentication/admin_login.html'
admin.site.has_permission = admin_has_permission

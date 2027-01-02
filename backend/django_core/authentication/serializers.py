import logging

from django.db import transaction
from drf_spectacular.utils import extend_schema_field, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from core import passe_outre
from core.champs_stricts import (
    ChaineStricte, ChampsStrictsMixin, IdInconnu404Mixin)
from core.unicite import UniciteEn409Mixin
from .equipes_structure import recalculer_hierarchie
from .models import CustomUser, Company, UserSession
from .permissions import codes_du_directeur
from .role_tiers import exiger_retrait_directeur
from .telephone import TelephoneChamp

logger = logging.getLogger(__name__)


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        # SCA46 — expose le consentement benchmarking (Boolean, défaut False,
        # opt-in strict). Aucune agrégation construite : le CONSENTEMENT est la
        # donnée (voir NTDATA46 — toute future agrégation pointe ce champ).
        # NTDMO7/8 — ``est_demo`` exposé en LECTURE SEULE (jamais posé via
        # l'API publique) ; ``mode_presentation_actif`` écrivable par un admin
        # (NTDMO10) mais uniquement sur une société démo (gardé côté viewset).
        # NTDMO27 — `tours_actifs` écrivable par un admin (comme
        # `mode_presentation_actif`), mais SANS la garde « société démo
        # uniquement » : toute société peut couper ses visites guidées.
        fields = ('id', 'nom', 'slug', 'actif', 'benchmarking_opt_in',
                  'est_demo', 'mode_presentation_actif', 'tours_actifs',
                  'date_creation')
        read_only_fields = ('id', 'slug', 'est_demo', 'date_creation')


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    # TR-13 — la même phrase claire pour un identifiant inconnu, un mauvais mot
    # de passe ou un compte verrouillé (ASEC14) ; le texte d'origine parlait
    # d'un « compte actif » introuvable.
    default_error_messages = {
        'no_active_account': 'Identifiant ou mot de passe incorrect.'}

    # Double authentification (2FA TOTP) — opt-in (N96). Champ optionnel : il
    # n'est EXIGÉ que si l'utilisateur a activé le 2FA. Un compte sans 2FA se
    # connecte exactement comme avant (le champ est ignoré).
    otp = serializers.CharField(
        required=False, allow_blank=True, write_only=True,
    )

    def validate(self, attrs):
        # On laisse d'abord la validation standard authentifier (username +
        # mot de passe). Si elle échoue, l'erreur d'identifiants est levée ici
        # avant qu'on parle de 2FA — on ne révèle jamais l'état 2FA d'un compte
        # avant d'avoir prouvé le mot de passe.
        otp = (self.initial_data.get('otp') or '').strip()
        data = super().validate(attrs)
        user = self.user
        # SCA18 — refuse d'émettre un JWT pour un tenant NON actif (suspendu ou
        # en fermeture). Vérifié APRÈS l'authentification (mot de passe prouvé),
        # message français. Un superuser (support/console) reste exempté pour
        # pouvoir intervenir. Un tenant actif est inchangé.
        if user is not None and not getattr(user, 'is_superuser', False):
            company = getattr(user, 'company', None)
            if company is not None and not getattr(
                    company, 'est_operationnel', True):
                raise serializers.ValidationError(
                    {'detail': "L'accès de votre société est suspendu. Contactez "
                               "l'administrateur."},
                    code='tenant_suspendu',
                )
        if user is not None and getattr(user, 'totp_enabled', False) \
                and not self._device_is_trusted(user):
            if not otp:
                # Signal clair que le 2FA est requis : le frontend déclenche la
                # saisie du code à 6 chiffres et resoumet.
                raise serializers.ValidationError(
                    {'otp_required': True,
                     'detail': 'Double authentification requise.'},
                    code='otp_required',
                )
            if not user.verify_totp(otp):
                if getattr(user, '_totp_rejeu', False):
                    # ASEC5 — code déjà consommé (anti-rejeu).
                    raise serializers.ValidationError(
                        {'otp_required': True, 'code': 'otp_deja_utilise',
                         'detail': 'Ce code a déjà été utilisé. Attendez le '
                                   'code suivant.'},
                        code='otp_deja_utilise',
                    )
                raise serializers.ValidationError(
                    {'otp_required': True,
                     'detail': 'Code de double authentification invalide.'},
                    code='otp_invalid',
                )
            if self.context.get('request') is not None:
                self.context['request'].code_verifie = True  # seul droit de retenir l'appareil
        return data

    def _device_is_trusted(self, user):
        """NTSEC14 — vrai si la requête présente un appareil de confiance ACTIF
        et que la société a activé ``allow_device_trust``. Best-effort et
        default-deny : toute anomalie ⇒ False (la MFA reste exigée)."""
        try:
            request = self.context.get('request')
            if request is None:
                return False
            from .device import confiance_ouverte
            if not confiance_ouverte(user):
                return False
            token = request.COOKIES.get('device_trust_id')
            if not token:
                return False
            from apps.identity.models import TrustedDevice
            return TrustedDevice.is_trusted(user, token)
        except Exception:
            return False

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['username'] = user.username
        # Backward compat: legacy role string ('admin'/'responsable'/'normal')
        token['role'] = user.role_legacy
        # Palier de menu faisant autorité, dérivé du NOUVEAU rôle.
        token['menu_tier'] = user.menu_tier
        token['role_nom'] = user.role.nom if user.role else None
        # NOTE — la liste COMPLÈTE des permissions du rôle N'EST PLUS embarquée
        # dans le jeton. Elle est SEULE source de taille non bornée du cookie
        # d'auth (≈1,4 ko pour un rôle admin de 64 permissions, ×2 cookies
        # access+refresh) et grossit à chaque module ajouté : au-delà du buffer
        # d'en-tête nginx par défaut (4 ko), un login RÉUSSI d'admin renvoyait
        # un 502 « upstream sent too big header » (incident 2026-07-16, élargi
        # par les permissions adsengine). Ce claim était par ailleurs MORT :
        # le frontend lit les permissions via ``/auth/me/`` (UserSerializer,
        # source DB) et jamais en décodant le jeton ; le backend autorise sur
        # ``request.user.role`` (DB, cookie_auth.py) et ne lit du jeton que le
        # claim société active. Retirer ce claim borne le jeton (≈452 o) sans
        # changer aucune permission effective.
        token['is_superuser'] = user.is_superuser
        token['company_id'] = user.company_id
        token['company_nom'] = (
            user.company.nom if user.company else None
        )
        # XPLT19 — société ACTIVE. À la connexion elle vaut la société d'attache
        # (``company_id``) : comportement byte-identique pour un mono-société.
        # Un switch (``/auth/switch-company/``) réémet des jetons portant l'id de
        # la société choisie (membre uniquement). ``CookieJWTAuthentication``
        # lit ce claim à chaque requête et borne ``request.user.company``.
        from authentication.active_company import ACTIVE_COMPANY_CLAIM
        token[ACTIVE_COMPANY_CLAIM] = user.company_id
        # AUD408 — claim de SESSION recopié sur le jeton d'accès dérivé (le
        # ``jti`` du refresh, lui, ne l'est jamais : simplejwt le liste dans
        # ``no_copy_claims``). C'est l'identifiant de la ligne ``UserSession``
        # tracée par ``_record_session`` — il rend le jeton d'ACCÈS révocable
        # immédiatement (logout / révocation d'appareil / éviction concurrente /
        # changement de mot de passe), au lieu de survivre jusqu'à 30 min.
        from authentication.session_policy import SESSION_CLAIM
        token[SESSION_CLAIM] = token.get('jti')
        return token


class IdentifiantDistinctMixin:
    """Un identifiant NEUF ne diffère jamais d'un autre par la seule casse ;
    celui qu'un compte porte déjà ne bloque pas ses autres changements."""

    def validate_username(self, value):
        from .selectors import identifiant_pris
        if value != getattr(self.instance, 'username', None) and identifiant_pris(value, self.instance):
            raise serializers.ValidationError("Ce nom d'utilisateur est déjà pris.", code='unique')
        return value


class RegisterSerializer(IdentifiantDistinctMixin, UniciteEn409Mixin, ChampsStrictsMixin,
                         serializers.ModelSerializer):
    # CI api-fuzz : un nom d'utilisateur déjà pris = 409 ``unique_conflict`` ;
    # un mot de passe refusé par la politique (Django + société FG22) = 409
    # aussi — la politique dépend de la configuration de la société, le schéma
    # ne peut pas l'exprimer (corps conforme, état de la société en conflit).
    password = ChaineStricte(write_only=True)
    role = serializers.PrimaryKeyRelatedField(
        required=False,
        allow_null=True,
        default=None,
        read_only=True,
    )

    # FG21 — onboarding : l'admin peut cocher « doit changer son mot de passe à
    # la première connexion ». Optionnel, défaut False → comportement inchangé
    # (l'admin pose un mot de passe utilisable tel quel tant qu'il ne coche pas).
    must_change_password = serializers.BooleanField(
        required=False, default=False)

    class Meta:
        model = CustomUser
        fields = (
            'username', 'password', 'email',
            'first_name', 'last_name', 'role', 'must_change_password',
        )

    def validate(self, attrs):
        """AUD402 — force du mot de passe à la création admin→collaborateur.

        Jusqu'ici ``create()`` posait le mot de passe tel quel : un
        administrateur pressé créait un compte avec « azerty » même quand sa
        société avait durci sa politique FG22. Même entrée unique que le signup
        public et le changement de mot de passe. Contrôle fait sur les champs
        DÉJÀ validés (``attrs``) : relire ``initial_data`` à la main faisait
        planter (500) un ``email`` qui n'est pas une chaîne ; un corps qui porte
        une autre erreur reste un 400, la politique ne répond que sur un corps
        conforme."""
        attrs = super().validate(attrs)
        passe_outre.exiger_attribution(  # D-CHL5-71
            getattr(self.context.get('request'), 'user', None), self.context.get('role'))
        if self.context.get('role') is not None:
            from .role_tiers import exiger_role_pas_plus_large
            exiger_role_pas_plus_large(self.context['request'].user, self.context['role'].permissions)
        from .password_policy import validate_new_password
        candidate = CustomUser(
            username=(attrs.get('username') or '').strip(),
            email=(attrs.get('email') or '').strip(),
            first_name=attrs.get('first_name') or '',
            last_name=attrs.get('last_name') or '',
        )
        errors = validate_new_password(
            attrs['password'], self.context.get('company'), user=candidate)
        if errors:
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat({'password': errors})
        return attrs

    def create(self, validated_data):
        from apps.roles.services import role_utilisateur
        company = self.context.get('company')
        role = self.context.get('role')

        # Sans rôle choisi : « Utilisateur », créé s'il manque.
        role = role or role_utilisateur(company)

        validated_data.pop('role', None)
        must_change = validated_data.pop('must_change_password', False)
        # role_legacy doit suivre le palier du Role assigné (Administrateur →
        # 'admin', Responsable → 'responsable', sinon 'normal'). Le figer à
        # 'normal' donnait à tort le menu limité aux comptes admin/responsable.
        role_legacy = CustomUser.tier_for_role(role) or CustomUser.ROLE_NORMAL
        user = CustomUser.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            role_legacy=role_legacy,
            role=role,
            company=company,
        )
        # FG21 — force la rotation à la première connexion si demandé.
        if must_change:
            user.must_change_password = True
            user.save(update_fields=['must_change_password'])
        return user


class UserSerializer(IdentifiantDistinctMixin, IdInconnu404Mixin, UniciteEn409Mixin, ChampsStrictsMixin,
                     serializers.ModelSerializer):
    # ERR-ENF11-FUZZ-USERS — un nom d'utilisateur déjà pris est un 409
    # ``unique_conflict`` (corps conforme, donnée en conflit), plus un 400.
    # api-fuzz-full 28/10 : une ``fonction`` (ou un rôle) inconnue répond 404,
    # doublon de nom compris (l'id inconnu l'emporte, ``IdInconnu404Mixin``).
    password = ChaineStricte(write_only=True, required=False)
    phone_number = TelephoneChamp(required=False)
    company_nom = serializers.CharField(
        source='company.nom', read_only=True,
        allow_null=True,
    )
    # NTDMO7/10 — drapeaux démo de la société courante, lecture seule, servis au
    # bootstrap (/auth/me) pour que le frontend affiche le bouton reset démo et
    # la bannière/toggle « mode présentation ». Jamais écrivables ici.
    company_est_demo = serializers.BooleanField(
        source='company.est_demo', read_only=True, default=False
    )
    company_mode_presentation_actif = serializers.BooleanField(
        source='company.mode_presentation_actif', read_only=True, default=False
    )
    # NTDMO26 — date de création de la société, lecture seule, servie au
    # bootstrap pour que le frontend sache déclencher (ou pas) l'assistant
    # first-run « Configurez votre société en 5 minutes » sur une société
    # RÉELLE fraîchement créée (jamais sur une société ancienne).
    company_date_creation = serializers.DateTimeField(
        source='company.date_creation', read_only=True, default=None
    )
    # NTDMO27 — lecture seule au bootstrap, gate `<ProductTour>` (NTDMO14/15)
    # côté frontend sans appel réseau supplémentaire. Défaut True (absent de
    # DB avant la migration = jamais rencontré, `default=True` matérialisé par
    # la migration additive) : comportement inchangé tant que rien n'est
    # désactivé.
    company_tours_actifs = serializers.BooleanField(
        source='company.tours_actifs', read_only=True, default=True
    )
    # NTDMO20 — vrai UNIQUEMENT si `CompanyProfile.essai_expire_le` est
    # renseignée ET dépassée (jamais peuplée automatiquement, founder-only).
    # Une société sans date renseignée (comportement actuel de TOUTE société
    # existante) renvoie toujours False.
    company_essai_expire = serializers.SerializerMethodField()

    @extend_schema_field(serializers.BooleanField())
    def get_company_essai_expire(self, obj):
        from datetime import date
        company = getattr(obj, 'company', None)
        if company is None:
            return False
        profile = getattr(company, 'profile', None)
        expire_le = getattr(profile, 'essai_expire_le', None)
        return bool(expire_le and expire_le < date.today())
    role_nom = serializers.CharField(
        source='role.nom', read_only=True,
        allow_null=True,
    )
    # Palier de menu faisant autorité, dérivé du NOUVEAU rôle (jamais du legacy).
    menu_tier = serializers.CharField(read_only=True, allow_null=True)
    permissions = serializers.SerializerMethodField()
    # ODX6 — clés des modules explicitement DÉSACTIVÉS pour la société de
    # l'utilisateur (lecture seule), servies au bootstrap pour que la nav
    # frontend masque ces modules et que le routeur bloque leurs routes. Défaut
    # (aucun toggle) = liste vide ⇒ nav strictement identique à aujourd'hui.
    modules_desactives = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()
    # Superviseur direct (Feature E) — assignable par un Directeur/Admin dans
    # Paramètres → Équipe. Nom en lecture seule pour l'affichage.
    supervisor_nom = serializers.CharField(
        source='supervisor.username', read_only=True,
        allow_null=True,
    )
    # XPLT19 — accès multi-sociétés : liste des sociétés opérables (home + M2M)
    # + société ACTIVE courante. Lecture seule ; sert au sélecteur d'entête. Un
    # compte mono-société renvoie une liste à un élément (pas de sélecteur).
    societes_operables = serializers.SerializerMethodField()
    active_company_id = serializers.SerializerMethodField()
    # Organigramme (27/10/2026) — fonction (écrivable, bornée à la société) ;
    # son intitulé et son département en lecture seule.
    fonction_intitule = serializers.CharField(
        source='fonction.intitule', read_only=True, allow_null=True)
    departement_id = serializers.IntegerField(
        source='fonction.departement_id', read_only=True, allow_null=True)
    departement_nom = serializers.CharField(
        source='fonction.departement.nom', read_only=True, allow_null=True)
    # TR-24 — invitation pas encore acceptée (dates d'envoi et d'expiration).
    invitation = serializers.SerializerMethodField()
    # TR-73 — pourquoi le rôle change : écrit au journal, jamais sur le compte.
    motif_role = ChaineStricte(
        write_only=True, required=False, allow_blank=True, max_length=200)
    # TR-68 — null pour qui lit les comptes sans les gérer.
    totp_enabled = serializers.SerializerMethodField()
    # TR-36 — fin du blocage après trop d'essais, ou null.
    bloque_jusqua = serializers.SerializerMethodField()

    @extend_schema_field(serializers.BooleanField(allow_null=True))
    def get_totp_enabled(self, obj):
        from .services import gere_les_comptes
        request = self.context.get('request')
        return obj.totp_enabled if gere_les_comptes(getattr(request, 'user', None)) else None

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_bloque_jusqua(self, obj):
        from .password_policy import bloque_jusqua
        return bloque_jusqua(obj)

    @extend_schema_field(inline_serializer('InvitationEnAttente', {
        'envoyee_le': serializers.DateTimeField(),
        'expire_le': serializers.DateTimeField(),
        'expiree': serializers.BooleanField(),
    }, allow_null=True))
    def get_invitation(self, obj):
        from .invitations import invitation_en_attente
        return invitation_en_attente(obj)

    class Meta:
        model = CustomUser
        fields = (
            'id', 'username', 'email', 'first_name', 'last_name',
            'role', 'role_nom', 'role_legacy', 'menu_tier', 'permissions',
            'modules_desactives',
            'poste', 'phone_number',
            'fonction', 'fonction_intitule', 'departement_id', 'departement_nom',
            'avatar_key', 'avatar_url',
            'supervisor', 'supervisor_nom',
            # NTMOB6 — lecture seule ici : l'écriture passe UNIQUEMENT par
            # MobileHomeRouteView (whitelist stricte), jamais par ce PATCH
            # générique (admin gérant un AUTRE compte via UserViewSet).
            'mobile_home_route',
            # NTI18N3 — lecture seule ici (voir read_only_fields ci-dessous) :
            # l'écriture passe UNIQUEMENT par LangueInterfaceView.
            'langue_interface',
            # NTI18N12 — préférence d'affichage éditable ici (Équipe & rôles,
            # un admin/responsable prépare le réglage d'un membre) ET via
            # l'endpoint self-service dédié (profil utilisateur) — pas de
            # read_only_fields pour ce champ, contrairement à langue_interface.
            'calendrier_hegirien',
            'societes_operables', 'active_company_id',
            'is_active', 'is_superuser', 'is_protected',
            # Rotation forcée des identifiants (N96). ``must_change_password`` est
            # piloté par un admin (UserViewSet) pour forcer un changement à la
            # prochaine session, et lu par le frontend depuis /auth/me/. Défaut
            # False → aucun compte forcé tant qu'un admin ne l'active pas.
            # ``password_changed_at`` est calculé côté serveur (lecture seule).
            'must_change_password', 'password_changed_at',
            'password', 'date_joined', 'last_login', 'invitation',
            'bloque_jusqua', 'totp_enabled', 'acces_jusquau', 'motif_role',
            'company_id', 'company_nom',
            'company_est_demo', 'company_mode_presentation_actif',
            'company_essai_expire', 'company_date_creation',
            'company_tours_actifs',
            # NTPRT8 — portée du compte (NTPRT1) + id de l'entité portail
            # rattachée. Le shell frontend en a besoin pour router un compte
            # PORTAIL vers `/portail/<scope>` et le tenir hors de l'ERP interne.
            # STRICTEMENT en LECTURE SEULE (cf. `read_only_fields`) : personne
            # ne se re-scope ni ne s'auto-rattache par un PATCH de son profil.
            'portee', 'portail_client_id', 'portail_fournisseur_id',
            'portail_partenaire_id',
        )
        read_only_fields = (
            'id', 'date_joined', 'last_login', 'totp_enabled',
            'company_id', 'company_nom',
            'company_est_demo', 'company_mode_presentation_actif',
            'company_essai_expire', 'company_date_creation',
            'company_tours_actifs',
            'societes_operables', 'active_company_id',
            'password_changed_at',
            'role_nom', 'role_legacy', 'menu_tier', 'permissions',
            'modules_desactives',
            'fonction_intitule', 'departement_id', 'departement_nom',
            # NTPRT8 — la portée portail et le rattachement d'entité sont posés
            # UNIQUEMENT par le provisionnement côté serveur (NTPRT2/3/4) :
            # jamais lus du corps d'une requête (ce serait une escalade de
            # privilège / un franchissement de tenant en une ligne de PATCH).
            'portee', 'portail_client_id', 'portail_fournisseur_id',
            'portail_partenaire_id',
            # avatar_key se pilote par l'endpoint d'upload dédié, jamais par
            # un PATCH direct du corps ; avatar_url est calculé (présigné).
            'avatar_key', 'avatar_url',
            # NTMOB6 — se pilote UNIQUEMENT par MobileHomeRouteView (whitelist
            # stricte de routes), jamais par ce PATCH générique.
            'mobile_home_route',
            # NTI18N3 — se pilote UNIQUEMENT par LangueInterfaceView (whitelist
            # stricte fr/en/ar), jamais par ce PATCH générique (même patron
            # que mobile_home_route/NTMOB6 ci-dessus).
            'langue_interface',
            # is_protected ne se pilote PAS via l'API (pas de privilège qui
            # se donne tout seul) : seulement par le seed et la commande de
            # récupération serveur.
            'is_superuser', 'is_protected',
        )

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_permissions(self, obj):
        if obj.role:
            return obj.role.permissions or []
        return []

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_modules_desactives(self, obj):
        """ODX6 — clés des modules désactivés pour la société de l'utilisateur.

        Source unique : ``core.feature_flags.modules_desactives`` (état
        ``ModuleToggle`` — ODX3). ``core`` est une app de fondation, sa lecture
        depuis ``authentication`` est autorisée. Aucune société / absence de
        toggle ⇒ liste vide (comportement par défaut inchangé). Best-effort :
        jamais bloquant pour ``/auth/me/``."""
        try:
            from core.feature_flags import modules_desactives
            return sorted(modules_desactives(getattr(obj, 'company', None)))
        except Exception:
            return []

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_societes_operables(self, obj):
        """Sociétés où ce compte peut entrer (celle-ci, puis celles où il porte un
        rôle) : jamais une société que la bascule refuserait."""
        try:
            return [
                {'id': c.id, 'nom': c.nom, 'slug': c.slug}
                for c in obj.societes_operables()
                if c.id == obj.company_id or obj.peut_basculer_vers(c.id)
            ]
        except Exception:
            return []

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_active_company_id(self, obj):
        """Société ACTIVE de la requête courante — c'est ``obj.company`` qui a
        déjà été bornée par ``ActiveCompanyMiddleware``/``CookieJWTAuthentication``
        (elle vaut la société d'attache sans switch actif)."""
        return getattr(obj, 'company_id', None)

    def validate_role(self, value):
        """Le rôle assigné doit appartenir à l'entreprise de l'assignateur, et
        seul un administrateur peut octroyer un rôle de palier admin (ERR21).

        Sans ce contrôle, ``UserViewSet`` (ouvert au Responsable promu) acceptait
        un PK de rôle arbitraire : un manager pouvait assigner le rôle d'un AUTRE
        tenant, ou le rôle Administrateur local, pour escalader un compte."""
        request = self.context.get('request')
        actor = getattr(request, 'user', None)
        if self.instance is not None and actor is not None:  # D-CHL5-89
            exiger_retrait_directeur(actor, self.instance, value)
        if self.instance is not None and self.instance.est_externe:
            from apps.roles.selectors import role_change_pour_externe
            if role_change_pour_externe(self.instance, value):
                raise serializers.ValidationError(
                    "Ce compte est celui d'un client, d'un fournisseur ou d'un "
                    "partenaire : il ne reçoit pas un rôle de l'équipe. Invitez "
                    'la personne comme collègue.')
        if value is None:
            if self.instance is None or not self.instance.role_id:
                return value
            # Retirer un rôle ne laisse pas « aucun rôle » : ce compte lirait prix d'achat et marges.
            from apps.roles.services import role_utilisateur
            return role_utilisateur(self.instance.company)
        company = getattr(actor, 'company', None)
        # Multi-tenant : le rôle doit être de la société de l'assignateur.
        if company is not None and value.company_id != company.id:
            raise serializers.ValidationError(
                "Ce rôle n'appartient pas à votre entreprise.")
        # Tier : seul un administrateur (roles_gerer/superuser) peut octroyer un
        # rôle de palier admin. Un Responsable ne peut pas fabriquer un admin.
        from .models import CustomUser
        if CustomUser.tier_for_role(value) == CustomUser.ROLE_ADMIN \
                and actor is not None \
                and not getattr(actor, 'is_admin_role', False):
            raise serializers.ValidationError(
                "Seul un administrateur peut assigner un rôle administrateur.")
        # D-CHL5-71 — le rôle du Directeur ne se donne que par un Directeur.
        if actor is not None:
            passe_outre.exiger_attribution(
                actor, value, getattr(self.instance, 'role_id', None))
        # NTADM21 — garde-fou de délégation : un acteur dont le rôle porte un
        # PÉRIMÈTRE (Admin RH / Admin Ventes) ne peut assigner qu'un rôle dont
        # les permissions restent DANS ce périmètre. Périmètre nul (Directeur,
        # Administrateur, tout compte existant) → aucune vérification, matrice
        # d'accès strictement inchangée. ``PermissionDenied`` (403, et non 400)
        # : c'est un refus d'autorisation, pas une donnée invalide.
        from apps.roles.permissions_registre import (
            perimetre_de,
            permissions_hors_perimetre,
        )
        hors = permissions_hors_perimetre(
            perimetre_de(actor), value.permissions or [])
        if hors:
            raise PermissionDenied(
                "Ce rôle sort de votre périmètre de délégation : "
                f"{hors}.")
        return value

    def validate_email(self, value):
        """D-CHL5-73 — l'adresse d'un Directeur ne change que par un Directeur
        ou par lui-même (403 ``role_directeur``)."""
        request = self.context.get('request')
        if self.instance is not None and request is not None:
            from .services import exiger_courriel
            exiger_courriel(getattr(request, 'user', None), self.instance, value)
        return value

    def validate_is_active(self, value):
        """D-CHL5-95 — la garde de désactivation, sur la valeur que DRF a LUE :
        une case absente d'un formulaire envoyé en PUT vaut aussi « non »."""
        request = self.context.get('request')
        if self.instance is not None and request is not None \
                and self.instance.is_active and not value:
            from .services import exiger_compte_conserve
            exiger_compte_conserve(
                getattr(request, 'user', None), self.instance, desactive=True)
        return value

    def validate_acces_jusquau(self, value):
        """TR-76 — poser ou déplacer une fin d'accès, c'est désactiver à terme."""
        request = self.context.get('request')
        if self.instance is not None and request is not None:
            from .services import exiger_fin_acces
            exiger_fin_acces(getattr(request, 'user', None), self.instance, value)
        return value

    def validate_fonction(self, value):
        """Organigramme — la fonction est une fonction ACTIVE de la société
        de l'acteur. Un id d'ailleurs ou archivé reçoit la réponse d'un id
        absent (aucun oracle d'existence inter-sociétés)."""
        if value is None:
            return value
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if self.instance is not None and self.instance.est_externe:
            raise serializers.ValidationError(
                "Ce compte est celui d'un client, d'un fournisseur ou d'un "
                "partenaire : il n'a pas de fonction dans l'équipe.")
        garde = self.instance is not None \
            and self.instance.fonction_id == value.pk
        if (company is not None and value.company_id != company.id) \
                or not (value.actif or garde):
            gabarit = self.fields['fonction'].error_messages['does_not_exist']
            raise serializers.ValidationError(
                str(gabarit).format(pk_value=value.pk), code='does_not_exist')
        return value

    def _appliquer_fonction(self, attrs):
        """Fonction posée ou changée : son intitulé est recopié dans ``poste``
        et, sans rôle EXPLICITE dans la requête, son rôle par défaut devient
        celui du compte (mêmes gardes qu'un rôle choisi ; jamais la
        rétrogradation d'un compte protégé ou du dernier propriétaire)."""
        fonction = attrs.get('fonction')
        inst = self.instance
        if fonction is None or (inst is not None
                                and inst.fonction_id == fonction.pk):
            return
        attrs['poste'] = fonction.intitule[:120]
        if 'role' in attrs or fonction.role_id is None:
            return
        from apps.roles.services import role_par_defaut_applicable
        if role_par_defaut_applicable(inst, fonction.role):
            attrs['role'] = self.validate_role(fonction.role)

    def _exiger_fonction(self, attrs):
        """CRÉATION : dès que la société a au moins une fonction active, la
        fonction est obligatoire et le rôle obtenu ne peut pas être vide.
        Société sans fonction : inchangé. Comptes portail : exemptés."""
        from apps.roles.models import Poste
        from apps.roles.selectors import ROLES_PORTAIL
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        role = attrs.get('role')
        if company is None or (role is not None
                               and role.nom in ROLES_PORTAIL):
            return
        if not Poste.objects.filter(company=company, actif=True).exists():
            return
        # ENF11 — exigence qui dépend de l'ÉTAT de la société (ses fonctions)
        # : refus d'état, 409, rangé sous le champ.
        from core.conflit_etat import ConflitEtat
        if attrs.get('fonction') is None:
            raise ConflitEtat({'fonction': [
                'La fonction est obligatoire : choisissez le poste de la '
                'personne.']})
        if role is None:
            raise ConflitEtat({'role': [
                "Aucun rôle : cette fonction n'a pas de rôle par défaut, "
                'choisissez-en un.']})

    def validate_supervisor(self, value):
        """Le superviseur doit être dans la même entreprise, jamais soi-même,
        et ne jamais engendrer de cycle dans la chaîne de supervision."""
        if value is None:
            return value
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None and value.company_id != company.id:
            raise serializers.ValidationError(
                'Superviseur hors de votre entreprise.')
        if value.est_externe and value.pk != getattr(self.instance, 'supervisor_id', None):
            raise serializers.ValidationError(
                "Ce compte est celui d'un client, d'un fournisseur ou d'un "
                "partenaire : il ne dirige personne dans l'équipe.")
        # api-fuzz full 24/10 — soi-même / cycle : le corps est conforme (un
        # id de compte), c'est la CHAÎNE de supervision en base qui s'y
        # oppose — refus d'état, 409 (plus 400).
        from core.conflit_etat import ConflitEtat
        if self.instance is not None and value.id == self.instance.id:
            raise ConflitEtat({'supervisor': [
                "Un utilisateur ne peut pas être son propre superviseur."]})
        # VX235(b) — avant ce garde, seule l'auto-supervision directe était
        # bloquée : un cycle A→B→C→A (poser le superviseur de A sur C, qui
        # remonte déjà à B puis A) corrompait silencieusement
        # `records_scope_sous_arbre` (parcours d'arbre supposé acyclique).
        # Remonte la chaîne de superviseurs de `value` (borne 20 sauts) et
        # rejette si `self.instance` y apparaît déjà.
        if self.instance is not None:
            seen = value.supervisor
            for _ in range(20):
                if seen is None:
                    break
                if seen.id == self.instance.id:
                    raise ConflitEtat({'supervisor': [
                        'Ce superviseur créerait un cycle dans la chaîne '
                        'de supervision.']})
                seen = seen.supervisor
        return value

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_avatar_url(self, obj):
        from .avatars import presign_avatar
        return presign_avatar(obj.avatar_key)

    def validate(self, attrs):
        """ASEC3 — le mot de passe ne s'écrit qu'à la CRÉATION (obligatoire,
        politique de la société appliquée comme ``RegisterSerializer``) ; une
        modification passe par l'action dédiée ``reinitialiser-mot-de-passe``
        (jamais par l'update générique)."""
        attrs = super().validate(attrs)
        self._motif_role = attrs.pop('motif_role', '').strip()
        self._appliquer_fonction(attrs)
        if self.instance is not None:
            if 'password' in attrs:
                raise serializers.ValidationError({
                    'password': ["Le mot de passe se réinitialise par l'action "
                                 "dédiée, jamais par une modification."],
                })
            return attrs
        self._exiger_mot_de_passe(attrs)
        if attrs.get('role') is None:
            from apps.roles.services import role_utilisateur
            attrs['role'] = role_utilisateur(self.context['request'].user.company)
        return attrs

    def _exiger_mot_de_passe(self, attrs):
        password = attrs.get('password')
        if not password:
            raise serializers.ValidationError(
                {'password': ['Le mot de passe est requis.']})
        self._exiger_fonction(attrs)
        from .password_policy import validate_new_password
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        candidate = CustomUser(
            username=attrs.get('username') or '',
            email=attrs.get('email') or '',
            first_name=attrs.get('first_name') or '',
            last_name=attrs.get('last_name') or '',
        )
        errors = validate_new_password(password, company, user=candidate)
        if errors:
            # Corps conforme au schéma, politique (configurable par société)
            # en conflit -> 409, comme ``RegisterSerializer`` (CI #1001 fuzz).
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat({'password': errors})

    def create(self, validated_data):
        # Une invitation n'a pas de mot de passe : ``None`` n'en accepte aucun.
        password = validated_data.pop('password', None)
        user = CustomUser(**validated_data)
        # role_legacy suit le palier du Role assigné (sinon il resterait au
        # défaut 'normal' et l'admin/responsable hériterait du menu limité).
        if 'role' in validated_data:
            user.role_legacy = (
                CustomUser.tier_for_role(validated_data.get('role'))
                or CustomUser.ROLE_NORMAL
            )
        user.set_password(password)
        with transaction.atomic():  # organigramme : boucle refusée = rollback
            user.save()
            if user.fonction_id:
                recalculer_hierarchie(user.company_id)
        return user

    def update(self, instance, validated_data):
        # ASEC3 — jamais d'écriture du hash par l'update générique (``validate``
        # refuse déjà le champ ; ceinture ici).
        validated_data.pop('password', None)
        fonction_avant = instance.fonction_id
        actif_avant = instance.is_active
        from .adresse_courriel import adresse_changee
        avant = {champ: getattr(instance, champ) for champ in (
            'role_id', 'acces_jusquau', 'email', 'username')}
        # Sans rôle avant ni après : rien ne change, le palier hérité reste.
        role_change = 'role' in validated_data and (
            instance.role_id is not None or validated_data['role'] is not None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        # Quand le rôle change, role_legacy doit se réaligner sur son palier —
        # sinon le menu reste figé sur l'ancien palier (dérive legacy).
        if role_change:
            instance.role_legacy = (
                CustomUser.tier_for_role(validated_data.get('role'))
                or CustomUser.ROLE_NORMAL
            )
        with transaction.atomic():  # organigramme : boucle refusée = rollback
            instance.save()
            adresse_changee(getattr(self.context.get('request'), 'user', None), instance, avant['email'])
            if instance.fonction_id != fonction_avant:
                recalculer_hierarchie(instance.company_id)
            if actif_avant and not instance.is_active:
                # TR-02 (D-PP-5) — désactiver ferme les séances dans le même
                # geste : elles ne se rouvrent pas à la réactivation (TR-03).
                from .selectors import revoke_user_sessions
                revoke_user_sessions(instance)
        self._tracer(instance, avant)
        return instance

    def _tracer(self, instance, avant):
        """TR-73, TR-76 — le motif d'un changement de rôle, la fin d'accès, et
        l'identifiant de connexion (l'adresse : ``adresse_courriel``)."""
        from .journal_comptes import tracer
        acteur = getattr(self.context.get('request'), 'user', None)
        if self._motif_role and instance.role_id != avant['role_id']:
            tracer(acteur, instance, f'Motif du changement de rôle de {instance.username}',
                   self._motif_role, champ='motif_role')
        if instance.acces_jusquau != avant['acces_jusquau']:
            jour = [f'{j:%d/%m/%Y}' if j else 'sans fin' for j in (avant['acces_jusquau'], instance.acces_jusquau)]
            tracer(acteur, instance, "Accès jusqu'au", jour[1], champ='acces_jusquau', avant=jour[0])
        if instance.username != avant['username']:
            tracer(acteur, instance, "Nom d'utilisateur", instance.username,
                   champ='identifiant', avant=avant['username'])


class UserModificationSerializer(UserSerializer):
    """CI #997 api-fuzz (« rejected schema-compliant request ») — CORPS publié
    d'une MODIFICATION de compte (PUT/PATCH ``/users/{id}/``) : le mot de passe
    n'y figure plus. ASEC3 : il ne s'écrit qu'à la création et se change par
    l'action dédiée ; la vue répond 400 ``password_via_reinitialisation`` à
    tout corps qui le porte, le schéma ne doit donc pas le promettre. Sert au
    SCHÉMA seulement (la vue lit toujours ``UserSerializer``)."""
    password = None

    class Meta(UserSerializer.Meta):
        fields = tuple(f for f in UserSerializer.Meta.fields if f != 'password')


class UserCreationSerializer(UserSerializer):
    """CI #1001 api-fuzz (« rejected schema-compliant request ») — CORPS publié
    de la CRÉATION d'un compte (POST ``/users/``) : le mot de passe y est
    OBLIGATOIRE (ASEC3 : 400 « requis » sans lui), alors que ``UserSerializer``
    le déclare facultatif parce qu'une lecture / modification n'en a pas. Sert au
    SCHÉMA seulement (la vue lit toujours ``UserSerializer``)."""
    password = ChaineStricte(write_only=True)


class MeSerializer(UserSerializer):
    """ALEA31 — profil de l'utilisateur COURANT (``/auth/me/`` uniquement).

    Ajoute QUATRE clés en lecture seule. ``mobile_home_route_suggeree``, la route
    d'accueil mobile que ``selectors.default_mobile_home_route`` suggère pour
    le rôle de ce compte (fonction pure, rien n'est persisté). Le frontend la
    lit au premier atterrissage mobile au lieu de garder sa propre table.
    ``accompagne`` (PEM42, constat D-14) dit si ce compte est le référent d'une
    prise en main en cours : le frontend ne demande la liste de suivi que dans
    ce cas (elle répond 403 aux autres). ``cockpit_equipe_visible`` et
    ``attribution_leads_visible`` (L5F-291) disent si ces deux pages ont un
    contenu pour ce compte : le menu ne montre que celles-là. Aucune ne figure
    dans ``UserSerializer`` : la liste d'équipe (UserViewSet) n'expose rien de plus
    qu'avant.

    ``permissions`` (D-CHL5-95) : un super-utilisateur compte toujours pour un
    Directeur, quel que soit son rôle ou sans rôle. Le serveur accepte déjà ses
    gestes ; l'écran, qui ne lit que cette liste, les lui offre donc aussi."""
    mobile_home_route_suggeree = serializers.SerializerMethodField()
    accompagne = serializers.SerializerMethodField()
    cockpit_equipe_visible = serializers.SerializerMethodField()
    attribution_leads_visible = serializers.SerializerMethodField()
    # Une personne connectée n'attend plus d'invitation et n'est pas bloquée ;
    # sa double vérification a sa propre page (Sécurité du compte).
    invitation = bloque_jusqua = totp_enabled = None

    class Meta(UserSerializer.Meta):
        _calculees = ('mobile_home_route_suggeree', 'accompagne',
                      'cockpit_equipe_visible', 'attribution_leads_visible')
        fields = tuple(f for f in UserSerializer.Meta.fields
                       if f not in ('invitation', 'bloque_jusqua', 'totp_enabled',
                                    'acces_jusquau', 'motif_role')
                       ) + _calculees
        read_only_fields = tuple(
            f for f in UserSerializer.Meta.read_only_fields
            if f != 'totp_enabled') + _calculees

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_permissions(self, obj):
        return codes_du_directeur() if obj.is_superuser else super().get_permissions(obj)

    @extend_schema_field(serializers.CharField())
    def get_mobile_home_route_suggeree(self, obj):
        from authentication.selectors import default_mobile_home_route
        return default_mobile_home_route(obj)

    @extend_schema_field(serializers.BooleanField())
    def get_accompagne(self, obj):
        # Relation inverse (aucun import d'``onboarding``), mêmes conditions
        # que la liste servie : accord en cours, employé actif, pas soi-même.
        return obj.prises_en_main_suivies.filter(
            company=obj.company, accorde=True, user__company=obj.company,
            user__is_active=True, user__portee='interne',
        ).exclude(user=obj).exists()

    def _pages_equipe(self, obj):
        # Une seule lecture pour les deux clés.
        # Best-effort, comme ``get_modules_desactives`` : une panne du CRM ne
        # doit jamais faire répondre 500 à ``/auth/me/`` (l'application ne
        # démarrerait plus) — les deux pages sont alors masquées au menu.
        if not hasattr(self, '_pages_equipe_lues'):
            try:
                from apps.crm.selectors import pages_equipe_visibles
                self._pages_equipe_lues = pages_equipe_visibles(obj)
            except Exception:
                logger.exception(
                    "/auth/me/ : pages d'équipe illisibles, menu masqué")
                self._pages_equipe_lues = {
                    'cockpit_equipe_visible': False,
                    'attribution_leads_visible': False}
        return self._pages_equipe_lues

    @extend_schema_field(serializers.BooleanField())
    def get_cockpit_equipe_visible(self, obj):
        return self._pages_equipe(obj)['cockpit_equipe_visible']

    @extend_schema_field(serializers.BooleanField())
    def get_attribution_leads_visible(self, obj):
        return self._pages_equipe(obj)['attribution_leads_visible']


class UserSessionSerializer(serializers.ModelSerializer):
    """Session active visible (N96). ``is_current`` marque la session de
    l'appareil courant pour l'UI (« cet appareil »). Le ``jti`` n'est jamais
    exposé."""
    is_current = serializers.SerializerMethodField()

    class Meta:
        model = UserSession
        fields = (
            'id', 'user_agent', 'ip_address',
            'created_at', 'last_seen_at', 'is_current',
        )
        read_only_fields = fields

    @extend_schema_field(serializers.BooleanField())
    def get_is_current(self, obj):
        current_jti = self.context.get('current_jti')
        return bool(current_jti and obj.jti == current_jti)

import json
from datetime import timedelta

from django.http import HttpResponse
from django.utils import timezone
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.decorators import action
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response

from authentication.mixins import TenantMixin
from authentication.role_tiers import enregistrer_en_gardant_un_directeur, exiger_role_pas_plus_large
from authentication.permissions import (
    IsAdminOrResponsableTier, IsAdminRole, IsAnyRole)
from apps.parametres.models import SettingsAuditLog
from core.passe_outre import exiger_ecriture_role
from .models import Role
from .permissions_registre import ALL_PERMISSIONS
from .serializers import RoleSerializer
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.parsers import JSONParser


class _CsvOrJSONRenderer(JSONRenderer):
    """XPLT12 — DRF négocie `?format=csv` AVANT le corps de la vue
    (`DefaultContentNegotiation`) : sans renderer déclaré pour `csv`, l'appel
    échoue en 404 en amont. On déclare le format sur l'action ; la vue renvoie
    ensuite un `HttpResponse` CSV manuel (JSON reste le défaut sans `?format`).

    ENF11 — listé APRÈS ``JSONRenderer`` : sans cela, une erreur (400…) était
    rendue en ``text/csv`` au lieu de ``application/json`` (contrat menteur)."""
    format = 'csv'
    media_type = 'text/csv'


# XPLT12 — seuil par défaut (jours) au-delà duquel un compte est « dormant »
# (aucune connexion depuis N jours). Paramétrable via ``?dormant_days=N``.
DEFAULT_DORMANT_DAYS = 90
#: Plafond publié du seuil (100 ans) : ``now - timedelta(days=N)`` reste dans
#: le calendrier (``16777217`` jours levait ``OverflowError`` — 500).
DORMANT_DAYS_MAX = 36500


def _cle_audit(nom):
    """Clé ``role:<nom>`` du journal d'audit, bornée à la colonne
    ``SettingsAuditLog.field`` (100) : un nom de rôle de 96 à 100 signes (valide
    pour ``Role.nom``) faisait déborder la colonne → 500 APRÈS la création
    (CI #1000, POST roles/ avec un nom de 99 signes)."""
    return f'role:{nom}'[:100]


def _perms_diff(old_perms, new_perms):
    """VX234 — diff structuré des permissions (set-difference), stocké en JSON
    dans old_value/new_value (TextField) : {"nom": ..., "ajoutees": [...],
    "retirees": [...], "total": N}. Un échange net-neutre (ex. retirer
    crm_supprimer + ajouter ventes_export) reste donc lisible au Journal au
    lieu d'un compte de permissions inchangé."""
    old_set, new_set = set(old_perms or []), set(new_perms or [])
    return sorted(new_set - old_set), sorted(old_set - new_set)


class RoleViewSet(TenantMixin, viewsets.ModelViewSet):
    """
    Gestion des rôles d'une entreprise.
    Administrateur et Responsable (promu) peuvent créer/modifier/supprimer des
    rôles ; le palier limité reste bloqué.
    Les rôles système (est_systeme=True) ne peuvent pas être supprimés.
    Chaque création/modification/suppression écrit une ligne au Journal d'audit
    des paramètres (section='roles').
    """
    queryset = Role.objects.select_related('company').all()
    serializer_class = RoleSerializer
    parser_classes = [JSONParser]
    permission_classes = [IsAdminOrResponsableTier]

    def get_permissions(self):
        # YRBAC10 — le CATALOGUE de permissions (source unique du gating
        # front↔back) est réservé à l'Administrateur : c'est une carte de
        # sécurité (permissions + enforcement par route), lue par un écran
        # admin, jamais nécessaire au palier Responsable. Le reste du viewset
        # garde son palier Administrateur/Responsable (comportement inchangé).
        # XPLT12 — la revue d'accès (certification : qui a quel rôle/permission,
        # dernière connexion, comptes dormants, 2FA, sessions) est un rapport de
        # sécurité réservé à l'Administrateur, jamais nécessaire au palier
        # Responsable.
        if getattr(self, 'action', None) in ('permission_catalog', 'revue_acces'):
            return [IsAdminRole()]
        # Organigramme (27/10/2026) — lecture pure, ouverte à tout rôle.
        if getattr(self, 'action', None) == 'organisation':
            return [IsAnyRole()]
        return super().get_permissions()

    def get_queryset(self):
        return super().get_queryset().prefetch_related('users')

    def get_object(self):
        role = super().get_object()
        if self.action in ('update', 'partial_update', 'destroy'):
            exiger_ecriture_role(self.request.user, role)
        return role

    def finalize_response(self, request, response, *args, **kwargs):
        # ENF11 — une erreur négociée en ``?format=csv`` (revue d'accès) est
        # rendue en JSON : un 4xx ne revient JAMAIS en ``text/csv``.
        if (isinstance(response, Response) and response.status_code >= 400
                and getattr(getattr(request, 'accepted_renderer', None),
                            'format', None) == 'csv'):
            request.accepted_renderer = JSONRenderer()
            request.accepted_media_type = JSONRenderer.media_type
        return super().finalize_response(request, response, *args, **kwargs)

    def _perimetre_acteur(self):
        """NTADM21 — périmètre de délégation de l'acteur (None = global)."""
        from .permissions_registre import perimetre_de
        return perimetre_de(self.request.user)

    def _guard_perimetre(self, *jeux_de_permissions):
        """NTADM21 — 403 si l'acteur DÉLÉGUÉ touche des permissions hors de son
        périmètre.

        Vérifie l'ANCIEN et le NOUVEAU jeu : un délégué RH ne peut ni fabriquer
        un rôle plus large que le sien, ni éditer un rôle global existant pour
        s'y ajouter des droits. Acteur au périmètre nul (Directeur /
        Administrateur / compte légacy) → aucune vérification, comportement
        strictement inchangé.

        La garde vit ICI (couche de validation) et non dans une
        ``permission_classes`` d'``@action`` : ce viewset surcharge
        ``get_permissions``, qui PRIME et rendrait une telle garde muette.
        """
        from .permissions_registre import permissions_hors_perimetre
        perimetre = self._perimetre_acteur()
        if not perimetre:
            return
        hors = sorted({
            code
            for jeu in jeux_de_permissions
            for code in permissions_hors_perimetre(perimetre, jeu)
        })
        if hors:
            raise PermissionDenied(
                "Votre périmètre de délégation ne couvre pas ces "
                f"permissions : {hors}."
            )

    def _audit(self, field, label, old, new):
        """Écrit une ligne d'audit company-scopée pour le rôle agissant."""
        user = self.request.user
        SettingsAuditLog.log_change(
            company=getattr(user, 'company', None), user=user,
            section='roles', field=field, field_label=label, old=old, new=new,
        )

    def perform_create(self, serializer):
        # NTADM21 — un acteur délégué ne fabrique jamais un rôle plus large
        # que le sien, et le rôle qu'il crée HÉRITE de son périmètre (sans
        # quoi il suffirait de créer un rôle « global » pour s'échapper).
        self._guard_perimetre(serializer.validated_data.get('permissions'))
        # ASEC55 — jamais un rôle plus large que celui de l'acteur non admin.
        exiger_role_pas_plus_large(self.request.user, serializer.validated_data.get('permissions'))
        extra = {}
        perimetre = self._perimetre_acteur()
        if perimetre:
            extra['perimetre'] = perimetre
        # TenantMixin force la société côté serveur (jamais depuis la requête).
        instance = serializer.save(
            company=self.request.user.company, **extra)
        ajoutees, _retirees = _perms_diff([], instance.permissions)
        self._audit(
            field=_cle_audit(instance.nom),
            label='Rôle créé',
            old=None,
            new=json.dumps({
                'nom': instance.nom, 'ajoutees': ajoutees, 'retirees': [],
                'total': len(instance.permissions or []),
            }),
        )

    def perform_update(self, serializer):
        # ── Anti auto-escalade (ERR5) ─────────────────────────────────────
        # Un non-administrateur ne peut pas modifier les permissions du rôle
        # qui lui est ASSIGNÉ (changer son propre rôle pour s'octroyer des
        # droits). L'admin (roles_gerer/superuser) garde le contrôle total. La
        # garde des permissions élevées + rôles système vit dans le serializer ;
        # celle-ci ferme l'auto-escalade sur son propre rôle (même non système).
        user = self.request.user
        instance0 = serializer.instance
        if user.role_id == instance0.pk \
                and not getattr(user, 'is_admin_role', False):
            new_perms = serializer.validated_data.get('permissions')
            if new_perms is not None and \
                    sorted(new_perms or []) != sorted(instance0.permissions or []):
                raise PermissionDenied(
                    "Vous ne pouvez pas modifier les permissions de votre "
                    "propre rôle."
                )
        # NTADM21 — l'ancien ET le nouveau jeu doivent tenir dans le périmètre
        # de l'acteur : éditer un rôle global existant est aussi une escalade.
        self._guard_perimetre(
            instance0.permissions,
            serializer.validated_data.get('permissions'))
        # TR-10 — le rôle EXISTANT non plus : réduire un rôle plus large que le
        # sien, c'est retirer des droits qu'on ne porte pas soi-même.
        exiger_role_pas_plus_large(user, instance0.permissions)
        # ASEC55 — le jeu RÉSULTANT (validé, sinon existant) jamais plus large.
        exiger_role_pas_plus_large(user, serializer.validated_data.get('permissions', instance0.permissions))
        old_nom = serializer.instance.nom
        old_perms = sorted(serializer.instance.permissions or [])
        extra = {}
        perimetre = self._perimetre_acteur()
        if perimetre:
            extra['perimetre'] = perimetre
        instance = enregistrer_en_gardant_un_directeur(
            serializer, company=self.request.user.company, **extra)
        new_perms = sorted(instance.permissions or [])
        if old_perms != new_perms or old_nom != instance.nom:
            ajoutees, retirees = _perms_diff(old_perms, new_perms)
            self._audit(
                field=_cle_audit(instance.nom),
                label='Rôle modifié',
                old=json.dumps({'nom': old_nom, 'total': len(old_perms)}),
                new=json.dumps({
                    'nom': instance.nom, 'ajoutees': ajoutees, 'retirees': retirees,
                    'total': len(new_perms),
                }),
            )

    def perform_destroy(self, instance):
        if instance.est_systeme:
            raise PermissionDenied(
                "Les rôles système ne peuvent pas être supprimés."
            )
        # TR-10 — même règle de rang que l'écriture d'un rôle.
        exiger_role_pas_plus_large(self.request.user, instance.permissions)
        porteurs = instance.users.order_by('username')
        if porteurs.exists():  # TR-51 — le refus dit qui porte le rôle
            noms = ', '.join(u.get_full_name() or u.username for u in porteurs[:10])
            reste = porteurs.count() - 10
            raise PermissionDenied(
                f"Ce rôle est porté par : {noms}"
                f"{f' et {reste} autre(s)' if reste > 0 else ''}. "
                "Donnez-leur un autre rôle avant de le supprimer."
            )
        nom = instance.nom
        perms_count = len(instance.permissions or [])
        instance.delete()
        self._audit(
            field=_cle_audit(nom),
            label='Rôle supprimé',
            old=json.dumps({'nom': nom, 'total': perms_count}),
            new=None,
        )

    @extend_schema(responses=inline_serializer('PermissionsDisponibles', {
        'permissions': drf_serializers.ListField(
            child=drf_serializers.CharField()),
        'modules': drf_serializers.DictField(
            child=drf_serializers.CharField()),
        'demandes': drf_serializers.DictField(
            child=drf_serializers.ListField(
                child=drf_serializers.CharField()))}))
    @action(detail=False, methods=['get'], url_path='permissions-disponibles')
    def permissions_disponibles(self, request):
        """Retourne la liste de toutes les permissions disponibles.

        SOL12 — champ ADDITIF ``modules`` : le module PROPRIÉTAIRE de chaque
        code (``{code: clé_de_module}``, seulement pour les codes qui en ont
        un). L'éditeur de rôles s'en sert pour ne PAS afficher les cases d'une
        app que la société n'a pas (module désactivé, hors plan de licence, ou
        vertical parqué). ``permissions`` est INCHANGÉ : le backend continue de
        servir TOUS les codes — le filtrage est purement un choix d'affichage,
        jamais une frontière de sécurité, et un rôle qui porte déjà un code
        d'un module éteint le conserve intact.

        TR-52 — champ ADDITIF ``demandes`` : les droits qu'un droit demande
        (``{code: [codes]}``) ; l'éditeur le dit, rien n'est refusé.
        """
        from .permissions_registre import PERMISSION_MODULE, droits_demandes

        return Response({
            'permissions': ALL_PERMISSIONS,
            'modules': PERMISSION_MODULE,
            'demandes': droits_demandes(),
        })

    @extend_schema(responses=inline_serializer('PermissionCatalogue', {
        'permissions': drf_serializers.ListField(
            child=drf_serializers.CharField()),
        'routes': drf_serializers.ListField(
            child=drf_serializers.DictField())}))
    @action(detail=False, methods=['get'], url_path='permission-catalog')
    def permission_catalog(self, request):
        """YRBAC10 — Catalogue de permissions + carte d'enforcement par route.

        SOURCE UNIQUE (admin, lecture seule) alimentant le gating frontend
        (Sidebar, gardes de route, hook ``useHasPermission``) : plus de liste
        parallèle codée en dur côté SPA. Le catalogue expose

          - ``permissions`` : la matrice de codes ``ALL_PERMISSIONS`` ;
          - ``routes`` : la carte route→rôles RÉELLEMENT enforced, DÉRIVÉE de la
            matrice canonique YRBAC2 (``core.rbac_matrix``) — pour chaque
            endpoint de référence, la liste des rôles canoniques autorisés
            (verdict ``allow``). Un test de dérive front↔back compare cette
            carte au gating de la nav/routes et échoue sur tout décalage.

        ``core`` est FONDATION : sa lecture depuis ``roles`` est autorisée et
        n'introduit aucun import métier (le module ne déclare que des données)."""
        from core.rbac_matrix import MATRIX, ALLOW
        routes = [
            {
                'app': entry.app,
                'label': entry.label,
                'method': entry.method,
                'path': entry.path,
                'allowed_roles': sorted(
                    name for name, verdict in entry.verdicts.items()
                    if verdict == ALLOW
                ),
            }
            for entry in MATRIX
        ]
        return Response({'permissions': ALL_PERMISSIONS, 'routes': routes})

    def _revue_acces_rows(self, request):
        """XPLT12 — construit les lignes de la revue d'accès pour la société
        ACTIVE de la requête.

        Une ligne par compte : rôle, permissions effectives, dernière connexion,
        statut dormant (aucune connexion depuis ``dormant_days`` jours), 2FA, et
        nombre de sessions actives (``authentication.UserSession`` N96, non
        révoquées). ``authentication`` est une app de FONDATION — sa lecture
        depuis ``roles`` est autorisée (jamais d'app métier importée)."""
        from authentication.models import CustomUser, UserSession

        # ENF11 — seuil illisible ou négatif = 400 (plus remplacé en silence).
        # api-fuzz full 24/10 — au-delà de ``DORMANT_DAYS_MAX`` (publié),
        # ``now - timedelta`` sortait du calendrier (500) ; vide ou répété
        # contredit le schéma (UN entier) : 400 aussi.
        valeurs = request.query_params.getlist('dormant_days')
        brut = valeurs[0] if len(valeurs) == 1 else None
        try:
            dormant_days = (DEFAULT_DORMANT_DAYS if not valeurs
                            else int(brut))
        except (TypeError, ValueError):
            dormant_days = -1
        if not 0 <= dormant_days <= DORMANT_DAYS_MAX:
            raise ValidationError({'dormant_days': [
                f'Entier de 0 à {DORMANT_DAYS_MAX} attendu.']})

        now = timezone.now()
        cutoff = now - timedelta(days=dormant_days)

        company = request.user.company
        users = (
            CustomUser.objects
            .filter(company=company)
            .select_related('role')
            .order_by('username')
        )

        # Sessions actives (non révoquées) par utilisateur, en une requête,
        # scopées à la même société.
        from django.db.models import Count
        session_counts = dict(
            UserSession.objects
            .filter(company=company, revoked=False)
            .values_list('user')
            .annotate(n=Count('id'))
        )

        rows = []
        for u in users:
            last_login = u.last_login
            if last_login is not None:
                jours = (now - last_login).days
                dormant = last_login < cutoff
            else:
                jours = None
                dormant = True  # jamais connecté → dormant
            if u.is_superuser:
                perms = list(ALL_PERMISSIONS)
            elif u.role_id:
                perms = list(u.role.permissions or [])
            else:
                perms = []
            rows.append({
                'id': u.id,
                'username': u.username,
                'email': u.email or '',
                'nom_complet': u.get_full_name() or '',
                'role': u.role.nom if u.role_id else None,
                'is_active': u.is_active,
                'last_login': last_login.isoformat() if last_login else None,
                'jours_depuis_connexion': jours,
                'dormant': dormant,
                'deux_fa': bool(u.totp_enabled),
                'sessions_actives': session_counts.get(u.id, 0),
                'permissions': perms,
            })
        return dormant_days, rows

    @extend_schema(
        parameters=[
            OpenApiParameter(
                'dormant_days', {'type': 'integer', 'minimum': 0,
                                 'maximum': DORMANT_DAYS_MAX},
                required=False,
                description='Seuil dormant en jours (défaut 90) ; illisible '
                            'ou négatif = 400 JSON.'),
            OpenApiParameter('format', OpenApiTypes.STR, required=False),
        ],
        responses={
            (200, 'application/json'): inline_serializer('RevueAcces', {
                'dormant_days': drf_serializers.IntegerField(),
                'total': drf_serializers.IntegerField(),
                'dormants': drf_serializers.IntegerField(),
                'utilisateurs': drf_serializers.ListField(
                    child=drf_serializers.DictField())}),
            (200, 'text/csv'): OpenApiTypes.STR,
            # 400 : enveloppe ErreurApi ajoutée par core.openapi_erreurs (ENF2),
            # c'est la forme réellement servie par taqinor_exception_handler.
        })
    @action(detail=False, methods=['get'], url_path='revue-acces',
            renderer_classes=[JSONRenderer, _CsvOrJSONRenderer])
    def revue_acces(self, request):
        """XPLT12 — Rapport de revue d'accès & comptes dormants (admin).

        Certification périodique : pour chaque compte de la société active,
        rôle, permissions effectives, ``last_login``, statut dormant
        (> ``dormant_days`` jours sans connexion, défaut 90), 2FA activée et
        sessions actives. ``?format=csv`` renvoie l'export CSV pour archivage.
        """
        dormant_days, rows = self._revue_acces_rows(request)

        if (request.query_params.get('format') or '').lower() == 'csv':
            response = HttpResponse(content_type='text/csv')
            response['Content-Disposition'] = (
                'attachment; filename="revue-acces.csv"')
            from apps.records.xlsx import EcrivainCsvNeutralise
            writer = EcrivainCsvNeutralise(response)
            writer.writerow([
                'username', 'email', 'nom_complet', 'role', 'actif',
                'derniere_connexion', 'jours_depuis_connexion', 'dormant',
                '2fa', 'sessions_actives', 'permissions',
            ])
            for r in rows:
                writer.writerow([
                    r['username'], r['email'], r['nom_complet'],
                    r['role'] or '', 'oui' if r['is_active'] else 'non',
                    r['last_login'] or '',
                    '' if r['jours_depuis_connexion'] is None
                    else r['jours_depuis_connexion'],
                    'oui' if r['dormant'] else 'non',
                    'oui' if r['deux_fa'] else 'non',
                    r['sessions_actives'],
                    '; '.join(r['permissions']),
                ])
            return response

        return Response({
            'dormant_days': dormant_days,
            'total': len(rows),
            'dormants': sum(1 for r in rows if r['dormant']),
            'utilisateurs': rows,
        })

    @extend_schema(responses=inline_serializer('Organisation', {
        'direction': drf_serializers.DictField(allow_null=True),
        'departements': drf_serializers.ListField(
            child=drf_serializers.DictField()),
        'equipes_sans_departement': drf_serializers.ListField(
            child=drf_serializers.DictField()),
        'a_completer': drf_serializers.ListField(
            child=drf_serializers.DictField())}))
    @action(detail=False, methods=['get'], url_path='organisation')
    def organisation(self, request):
        """Organigramme de la société de l'appelant (fondateur, 27/10/2026) :
        Direction → départements → équipes → personnes, plus les comptes à
        compléter (fonction ou rôle manquant). Lecture pure, tout rôle ;
        contrat ``contract_samples/organisation.json``."""
        from .selectors import organisation_societe
        return Response(organisation_societe(request.user.company))

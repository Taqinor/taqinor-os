"""NTSEC5/6 — Service de provisioning SCIM 2.0 (Users + Groups).

Endpoints machine-à-machine authentifiés par un jeton porteur ``ScimToken``
dédié (jamais par le JWT humain). Chaque jeton est scopé société : il ne peut
lire/écrire QUE les comptes de sa propre société, et le ``company_slug`` de
l'URL doit correspondre à celle du jeton (sinon 404, jamais de fuite).

Toute la surface est FONDATION : on n'importe aucune app métier ; les rôles
sont appliqués via ``apps.roles.services`` (NTSEC6), jamais via ``roles.models``.
"""
from __future__ import annotations

import logging
import re
from django.db import transaction
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view,
)
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.journal_comptes import tracer, tracer_acces
from authentication.models import CustomUser
from authentication.selectors import revoke_user_sessions
from core.openapi_operations import mots_operation
from core.throttling import ScimThrottle

from .models import ScimGroupMapping, ScimToken

logger = logging.getLogger(__name__)

USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User'
LIST_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:ListResponse'
ERROR_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:Error'


# ENF11 — un id ou un slug qui ne correspond pas au gabarit d'URL (``<int:pk>``,
# ``<slug:…>``) est refusé par le résolveur Django AVANT la vue : ce 404 est rendu
# par le gestionnaire d'erreurs plateforme, donc en ``application/json`` (et non
# ``application/scim+json`` comme les erreurs produites par ``_error``).
_URL_404 = {(404, 'application/json'): OpenApiTypes.OBJECT}


def _error(detail, http_status):
    return Response(
        {'schemas': [ERROR_SCHEMA], 'detail': detail,
         'status': str(http_status)},
        status=http_status, content_type='application/scim+json')


def _refus_dernier_directeur(user):
    """D-CHL5-95 — 409 SCIM si désactiver ``user`` laisserait la société sans
    Directeur actif, sinon ``None``. L'annuaire signale un départ réel : les
    autres Directeurs sortent, sinon leur accès survivrait à leur départ."""
    from authentication.role_tiers import exiger_un_autre_directeur
    from core.conflit_etat import ConflitEtat
    try:
        exiger_un_autre_directeur(user)
    except ConflitEtat as refus:
        return _error(str(refus.detail['detail']), status.HTTP_409_CONFLICT)
    return None


def _authenticate(request, company_slug):
    """Résout la société depuis le jeton Bearer SCIM, ou renvoie une Response.

    Renvoie ``(company, None)`` si OK, sinon ``(None, Response)`` avec le bon
    code SCIM. Le slug de l'URL DOIT correspondre à la société du jeton.
    """
    from apps.publicapi.models import hash_key

    header = request.META.get('HTTP_AUTHORIZATION', '') or ''
    if not header.lower().startswith('bearer '):
        return None, _error('Jeton SCIM manquant.', status.HTTP_401_UNAUTHORIZED)
    raw = header[7:].strip()
    if not raw:
        return None, _error('Jeton SCIM manquant.', status.HTTP_401_UNAUTHORIZED)
    token = ScimToken.objects.filter(
        token_hash=hash_key(raw), actif=True).select_related('company').first()
    if token is None:
        return None, _error('Jeton SCIM invalide.', status.HTTP_401_UNAUTHORIZED)
    if token.company.slug != company_slug:
        # Slug ne correspond pas à la société du jeton : on ne révèle rien.
        return None, _error('Société inconnue.', status.HTTP_404_NOT_FOUND)
    if not token.company.est_operationnel:
        return None, _error('Société suspendue.', status.HTTP_403_FORBIDDEN)
    ScimToken.objects.filter(pk=token.pk).update(last_used_at=timezone.now())
    return token.company, None


def scim_user_repr(user, request=None):
    """Représentation SCIM d'un ``CustomUser`` (schéma core 2.0 User)."""
    location = None
    if request is not None:
        location = request.build_absolute_uri().rstrip('/') + f'/{user.pk}'
    return {
        'schemas': [USER_SCHEMA],
        'id': str(user.pk),
        'userName': user.username,
        'name': {
            'givenName': user.first_name or '',
            'familyName': user.last_name or '',
        },
        'emails': ([{'value': user.email, 'primary': True}]
                   if user.email else []),
        'active': bool(user.is_active),
        'meta': {'resourceType': 'User',
                 **({'location': location} if location else {})},
    }


def _extract(body):
    """Extrait (username, email, given, family, active) d'un corps SCIM."""
    username = (body.get('userName') or '').strip()
    emails = body.get('emails') or []
    email = ''
    if isinstance(emails, list) and emails:
        first = emails[0]
        email = (first.get('value') if isinstance(first, dict) else first) or ''
    name = body.get('name') or {}
    given = (name.get('givenName') if isinstance(name, dict) else '') or ''
    family = (name.get('familyName') if isinstance(name, dict) else '') or ''
    return username, str(email).strip(), given, family, _booleen(body.get('active', True))


class CorpsIllisible(ValueError):
    """Corps SCIM dont un champ connu n'a pas de sens : 400, jamais ignoré."""


def _booleen(valeur):
    """``true``/``false``, aussi en texte (Entra ID envoie « False »)."""
    if isinstance(valeur, list) and len(valeur) == 1:
        valeur = valeur[0]
    if isinstance(valeur, dict):
        valeur = valeur.get('value')
    texte = str(valeur).strip().lower()
    if texte not in ('true', 'false'):
        raise CorpsIllisible('active : « true » ou « false » attendu.')
    return texte == 'true'


_CHEMINS = {'active': 'active', 'username': 'userName', 'name': 'name', 'emails': 'emails',
            'name.givenname': 'givenName', 'name.familyname': 'familyName'}


def _corps_de_patch(body, user):
    """PATCH standard (RFC 7644 §3.5.2, ``Operations``) ramené au corps simple que
    ``_extract`` lit. Un attribut que l'ERP ne tient pas (titre, téléphone…) est
    laissé de côté ; une opération illisible est refusée."""
    cle = next((c for c in body if str(c).lower() == 'operations'), None)
    if cle is None:
        return body
    if not isinstance(body[cle], list) or not body[cle]:
        raise CorpsIllisible('Operations : liste attendue.')
    corps = {}
    nom = {'givenName': user.first_name, 'familyName': user.last_name}
    for operation in body[cle]:
        if not isinstance(operation, dict):
            raise CorpsIllisible('Operations : opération illisible.')
        op = str(operation.get('op') or '').lower()
        chemin, valeur = str(operation.get('path') or '').strip(), operation.get('value')
        if op not in ('add', 'replace', 'remove'):
            raise CorpsIllisible('op : « add », « replace » ou « remove » attendu.')
        if not chemin and (op == 'remove' or not isinstance(valeur, dict)):
            raise CorpsIllisible('path ou value manquant.')
        for attribut, v in ({chemin: valeur} if chemin else valeur).items():
            attribut = attribut.rsplit(':', 1)[-1].lower()
            if attribut.startswith('emails['):
                attribut, v = 'emails', [{'value': v}]
            champ = _CHEMINS.get(attribut)
            if champ is None:
                continue
            if op == 'remove':
                if champ not in ('givenName', 'familyName', 'name'):
                    raise CorpsIllisible(f'{attribut} ne se retire pas.')
                v = {'givenName': '', 'familyName': ''} if champ == 'name' else ''
            if champ in nom:
                nom[champ], corps['name'] = v, nom
            elif champ == 'name':
                nom = {**nom, **(v if isinstance(v, dict) else {})}
                corps['name'] = nom
            else:
                corps[champ] = v
    return corps


@extend_schema_view(
    get=extend_schema(
        parameters=[OpenApiParameter('filter', OpenApiTypes.STR,
                                     required=False)],
        responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                   **_URL_404}),
    post=extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={(201, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (409, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                   **_URL_404}),
)
class ScimUsersView(APIView):
    """SCIM ``/Users`` : GET (liste + filtre userName), POST (création)."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScimThrottle]
    #: ENF11 — la liste (``/Users``) est ``…_Users_list``, le détail
    #: (``/Users/{id}``) garde ``…_Users_retrieve`` (jetons de chemin égaux).
    schema = mots_operation(get='list')

    def get(self, request, company_slug):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        qs = CustomUser.objects.filter(company=company).order_by('id')
        # Filtre SCIM minimal : ``userName eq "valeur"``.
        flt = request.query_params.get('filter')
        if flt:
            parts = flt.split(' ', 2)
            if len(parts) == 3 and parts[0] == 'userName' \
                    and parts[1].lower() == 'eq':
                qs = qs.filter(username__iexact=parts[2].strip('"'))
        resources = [scim_user_repr(u, request) for u in qs]
        return Response({
            'schemas': [LIST_SCHEMA],
            'totalResults': len(resources),
            'startIndex': 1,
            'itemsPerPage': len(resources),
            'Resources': resources,
        }, content_type='application/scim+json')

    def post(self, request, company_slug):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        try:
            username, email, given, family, active = _extract(request.data or {})
        except CorpsIllisible as refus:
            return _error(str(refus), status.HTTP_400_BAD_REQUEST)
        if not username:
            return _error('userName requis.', status.HTTP_400_BAD_REQUEST)
        from authentication.selectors import identifiant_pris
        if identifiant_pris(username):  # unique toutes sociétés confondues
            return _error('Utilisateur déjà existant.',
                          status.HTTP_409_CONFLICT)
        # Société FORCÉE côté serveur (jamais depuis le corps SCIM).
        user = CustomUser.objects.create_user(
            username=username, email=email, company=company,
            first_name=given, last_name=family, is_active=active)
        # Compte fédéré : pas de mot de passe local utilisable (SSO only).
        # APFS47 — rôle « Utilisateur » de la société, jamais « aucun rôle ».
        from apps.roles.services import role_utilisateur
        user.set_unusable_password()
        user.role = role_utilisateur(company)
        user.save(update_fields=['password', 'role'])
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(AuditLog.Action.SECURITY_ALERT, user=None, company=company,
                   detail=f'SCIM: compte {username} provisionné')
        except Exception:
            logger.warning("scim.ScimUsersView.post : erreur ignorée (mode dégradé)", exc_info=True)
        return Response(scim_user_repr(user, request),
                        status=status.HTTP_201_CREATED,
                        content_type='application/scim+json')


@extend_schema_view(
    get=extend_schema(responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 **_URL_404}),
    put=extend_schema(request=OpenApiTypes.OBJECT,
                      responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (409, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 **_URL_404}),
    patch=extend_schema(request=OpenApiTypes.OBJECT,
                        responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (409, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   **_URL_404}),
    delete=extend_schema(responses={204: None,
                                    (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    (409, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    **_URL_404}),
)
class ScimUserDetailView(APIView):
    """SCIM ``/Users/{id}`` : GET, PUT/PATCH (remplacement), DELETE (désactive)."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScimThrottle]

    def _get_user(self, company, pk):
        return CustomUser.objects.filter(company=company, pk=pk).first()

    def get(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        user = self._get_user(company, pk)
        if user is None:
            return _error('Utilisateur introuvable.',
                          status.HTTP_404_NOT_FOUND)
        return Response(scim_user_repr(user, request),
                        content_type='application/scim+json')

    def _apply(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        user = self._get_user(company, pk)
        if user is None:
            return _error('Utilisateur introuvable.',
                          status.HTTP_404_NOT_FOUND)
        try:
            body = _corps_de_patch(request.data or {}, user)
            username, email, given, family, active = _extract(body)
        except CorpsIllisible as refus:
            return _error(str(refus), status.HTTP_400_BAD_REQUEST)
        # D-CHL5-73 — l'annuaire n'est pas un Directeur : il ne remplace ni
        # l'adresse ni l'identifiant d'un Directeur.
        from rest_framework.exceptions import PermissionDenied
        from authentication.adresse_courriel import adresse_changee
        from authentication.selectors import identifiant_pris
        from authentication.services import exiger_courriel, exiger_identifiant
        try:
            if 'emails' in body:
                exiger_courriel(None, user, email)
            if 'userName' in body and username:
                exiger_identifiant(None, user, username)
        except PermissionDenied as refus:
            return _error(str(refus.detail['detail']),
                          status.HTTP_403_FORBIDDEN)
        if 'userName' in body and username and username != user.username \
                and identifiant_pris(username, sauf=user):
            return _error('Identifiant déjà pris.', status.HTTP_409_CONFLICT)
        if 'active' in body and not active:
            refus = _refus_dernier_directeur(user)
            if refus is not None:
                return refus
        fields, ancienne = [], user.email
        if 'userName' in body and username:
            user.username = username
            fields.append('username')
        if 'emails' in body:
            user.email = email
            fields.append('email')
        if 'name' in body:
            user.first_name = given
            user.last_name = family
            fields += ['first_name', 'last_name']
        if 'active' in body:
            was_active = user.is_active
            user.is_active = active
            fields.append('is_active')
            if was_active and not active:
                revoke_user_sessions(user)
        if fields:
            with transaction.atomic():
                user.save(update_fields=list(set(fields)))
                adresse_changee(None, user, ancienne, par="l'annuaire de la société")
        if 'active' in body and was_active != active:
            tracer_acces(user, active, "Accès au compte, changé par l'annuaire de la société", acteur=None)
        return Response(scim_user_repr(user, request),
                        content_type='application/scim+json')

    def put(self, request, company_slug, pk):
        return self._apply(request, company_slug, pk)

    def patch(self, request, company_slug, pk):
        return self._apply(request, company_slug, pk)

    def delete(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        user = self._get_user(company, pk)
        if user is None:
            return _error('Utilisateur introuvable.',
                          status.HTTP_404_NOT_FOUND)
        refus = _refus_dernier_directeur(user)
        if refus is not None:
            return refus
        # SCIM DELETE = désactivation (jamais suppression dure) + révocation.
        if user.is_active:
            user.is_active = False
            user.save(update_fields=['is_active'])
        revoke_user_sessions(user)
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(AuditLog.Action.SECURITY_ALERT, user=None, company=company,
                   detail=f'SCIM: compte {user.username} déprovisionné')
        except Exception:
            logger.warning("scim.ScimUserDetailView.delete : erreur ignorée (mode dégradé)", exc_info=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group'


def scim_group_repr(mapping, request=None):
    """Représentation SCIM d'un ``ScimGroupMapping`` (schéma core 2.0 Group).

    ``members`` = comptes de la société qui portent actuellement le rôle mappé.
    """
    members = list(
        CustomUser.objects.filter(
            company=mapping.company, role_id=mapping.role_id)
        .values_list('pk', 'username'))
    return {
        'schemas': [GROUP_SCHEMA],
        'id': str(mapping.pk),
        'displayName': mapping.scim_group_name,
        'members': [{'value': str(pk), 'display': uname}
                    for pk, uname in members],
        'meta': {'resourceType': 'Group'},
    }


def _apply_membership(mapping, op, member_ids):
    """Applique/retire le rôle mappé pour une liste d'ids de comptes.

    ``op`` ∈ {'add', 'remove'}. Chaque compte est résolu dans la société du
    mapping (jamais cross-tenant) ; l'écriture du rôle passe par
    ``apps.roles.services`` (jamais d'import de ``roles.models`` ici).
    """
    from apps.roles.services import apply_role_to_user, remove_role_from_user

    for mid in member_ids:
        user = CustomUser.objects.filter(
            company=mapping.company, pk=mid).first()
        if user is None:
            continue
        avant = user.role.nom if user.role else '—'
        geste = {'add': apply_role_to_user, 'remove': remove_role_from_user}.get(op)
        if geste is not None and geste(user, mapping.role_id):
            tracer(None, user, "Rôle changé par l'annuaire de la société",
                   user.role.nom, champ='role', avant=avant)


@extend_schema_view(
    get=extend_schema(responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 **_URL_404}),
    post=extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={(201, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (409, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                   (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                   **_URL_404}),
)
class ScimGroupsView(APIView):
    """SCIM ``/Groups`` : GET (liste), POST (création d'un mapping groupe→rôle)."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScimThrottle]
    #: ENF11 — même départage que ``ScimUsersView`` : ``…_Groups_list``.
    schema = mots_operation(get='list')

    def get(self, request, company_slug):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        qs = ScimGroupMapping.objects.filter(company=company).order_by('id')
        resources = [scim_group_repr(m, request) for m in qs]
        return Response({
            'schemas': [LIST_SCHEMA],
            'totalResults': len(resources),
            'startIndex': 1,
            'itemsPerPage': len(resources),
            'Resources': resources,
        }, content_type='application/scim+json')

    def post(self, request, company_slug):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        body = request.data or {}
        display = (body.get('displayName') or '').strip()
        # ``roleId`` (extension) rattache le groupe SCIM à un rôle interne.
        role_id = str(body.get('roleId') or '').strip()
        if not display:
            return _error('displayName requis.', status.HTTP_400_BAD_REQUEST)
        if ScimGroupMapping.objects.filter(
                company=company, scim_group_name=display).exists():
            return _error('Groupe déjà existant.', status.HTTP_409_CONFLICT)
        mapping = ScimGroupMapping.objects.create(
            company=company, scim_group_name=display, role_id=role_id)
        # Membres initiaux éventuels → applique le rôle mappé.
        members = body.get('members') or []
        ids = [m.get('value') for m in members if isinstance(m, dict)]
        if role_id and ids:
            _apply_membership(mapping, 'add', ids)
        return Response(scim_group_repr(mapping, request),
                        status=status.HTTP_201_CREATED,
                        content_type='application/scim+json')


@extend_schema_view(
    get=extend_schema(responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                 **_URL_404}),
    patch=extend_schema(request=OpenApiTypes.OBJECT,
                        responses={(200, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                   **_URL_404}),
    delete=extend_schema(responses={204: None,
                                    (401, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    (403, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    (404, 'application/scim+json'): OpenApiTypes.OBJECT,
                                    **_URL_404}),
)
class ScimGroupDetailView(APIView):
    """SCIM ``/Groups/{id}`` : GET, PATCH (add/remove membres), DELETE."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScimThrottle]

    def _get(self, company, pk):
        return ScimGroupMapping.objects.filter(company=company, pk=pk).first()

    def get(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        mapping = self._get(company, pk)
        if mapping is None:
            return _error('Groupe introuvable.', status.HTTP_404_NOT_FOUND)
        return Response(scim_group_repr(mapping, request),
                        content_type='application/scim+json')

    def patch(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        mapping = self._get(company, pk)
        if mapping is None:
            return _error('Groupe introuvable.', status.HTTP_404_NOT_FOUND)
        # SCIM PatchOp : liste d'opérations add/remove sur ``members``.
        for opd in (request.data or {}).get('Operations', []) or []:
            op = (opd.get('op') or '').lower()
            path = (opd.get('path') or '').lower()
            value = opd.get('value') or []
            # Forme standard du retrait : ``members[value eq "12"]``.
            vise = re.fullmatch(r'members\[value eq "(\d+)"\]', path)
            if vise:
                value = [{'value': vise.group(1)}]
            elif path and path != 'members':
                continue
            if isinstance(value, dict):
                value = [value]
            ids = [v.get('value') for v in value if isinstance(v, dict)]
            if op in ('add', 'remove'):
                _apply_membership(mapping, op, ids)
        return Response(scim_group_repr(mapping, request),
                        content_type='application/scim+json')

    def delete(self, request, company_slug, pk):
        company, err = _authenticate(request, company_slug)
        if err is not None:
            return err
        mapping = self._get(company, pk)
        if mapping is None:
            return _error('Groupe introuvable.', status.HTTP_404_NOT_FOUND)
        # Retirer le rôle à tous les membres actuels, puis supprimer le mapping.
        current = list(
            CustomUser.objects.filter(
                company=company, role_id=mapping.role_id
            ).values_list('pk', flat=True))
        _apply_membership(mapping, 'remove', current)
        mapping.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

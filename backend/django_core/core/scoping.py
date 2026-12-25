"""Portée de visibilité des enregistrements & hiérarchie d'équipe (Features E+F).

Source unique de vérité du « qui voit quoi ». Conçu pour être ADDITIF et ne
JAMAIS verrouiller personne :

* Un rôle SANS marqueur de portée (``records_scope_*``) voit TOUS les
  enregistrements de sa société — comportement historique, préservé pour les
  comptes légacy (sans rôle fin), les rôles personnalisés, les rôles
  Directeur/Administrateur et « Commercial responsable » (fondateur,
  19/11/2026 : il voit aussi les leads sans responsable et ceux de la
  direction).
* ``records_scope_sous_arbre`` (Technicien responsable) → soi-même + tout le sous-arbre
  (toute personne remontant à soi, récursivement via ``supervisor``).
* ``records_scope_equipe`` (Technicien/Viewer) → soi-même + ses
  pairs (même superviseur direct) + son propre sous-arbre éventuel.
* ``records_scope_soi`` (Commercial) → soi-même + son propre sous-arbre
  éventuel, JAMAIS ses pairs : un membre d'équipe ne voit pas les
  enregistrements de ses coéquipiers ; le responsable d'équipe (qui est leur
  superviseur) les voit par son sous-arbre.

Un utilisateur voit TOUJOURS les enregistrements qu'il possède / lui sont
assignés / qu'il a créés : ``visible_user_ids`` inclut toujours son propre id, et
le narrowing par queryset filtre sur ``owner|created_by|assigné ∈ visible_ids``.
Liste vide = rendu propre (aucune fuite, aucune erreur).
"""
from contextlib import contextmanager
from contextvars import ContextVar
from importlib import import_module

from django.db.models import Exists, OuterRef, Q

__all__ = [
    'record_scope_for',
    'subtree_user_ids',
    'peer_user_ids',
    'visible_user_ids',
    'portee_memorisee',
    'scope_queryset',
    'scope_client_queryset',
]


def record_scope_for(user):
    """'all' | 'subtree' | 'team' | 'self' pour un utilisateur."""
    if user is None or not user.is_authenticated:
        return 'all'
    if user.is_superuser:
        return 'all'
    # Un rôle administrateur (Directeur/Admin — porte 'roles_gerer') voit
    # TOUJOURS tout, même si la liste de permissions porte un marqueur de
    # portée (cas d'un rôle bâti sur ALL_PERMISSIONS). Le narrowing ne vaut
    # que pour les rôles non-admins.
    if getattr(user, 'is_admin_role', False):
        return 'all'
    role = getattr(user, 'role', None)
    if not role:
        return 'all'  # compte légacy sans rôle fin → tout (historique)
    # ENF20 : marqueurs lus dans leur emplacement unique (garde SPL300), sans
    # arête statique core -> apps (contrat core-foundation-is-a-base-layer).
    registre = import_module('apps.roles.permissions_registre')
    perms = role.permissions or []
    if registre.SCOPE_SUBTREE in perms:
        return 'subtree'
    if registre.SCOPE_TEAM in perms:
        return 'team'
    if registre.SCOPE_SELF in perms:
        return 'self'
    return 'all'


def _company_user_model():
    from authentication.models import CustomUser
    return CustomUser


def subtree_user_ids(user):
    """Ids de l'utilisateur + tout son sous-arbre (subordonnés récursifs),
    bornés à sa société. Itératif (pas de récursion SQL)."""
    User = _company_user_model()
    seen = {user.id}
    frontier = {user.id}
    company_id = user.company_id
    # Garde-fou : au plus autant d'itérations que d'utilisateurs de la société.
    base = User.objects.all()
    if company_id:
        base = base.filter(company_id=company_id)
    max_depth = base.count() + 1
    for _ in range(max_depth):
        children = set(
            base.filter(supervisor_id__in=frontier)
            .exclude(id__in=seen)
            .values_list('id', flat=True)
        )
        if not children:
            break
        seen |= children
        frontier = children
    return seen


def peer_user_ids(user):
    """Ids des pairs (même superviseur direct), soi-même inclus. Sans
    superviseur, l'arbre est plat → uniquement soi-même."""
    ids = {user.id}
    if user.supervisor_id:
        User = _company_user_model()
        base = User.objects.filter(supervisor_id=user.supervisor_id)
        if user.company_id:
            base = base.filter(company_id=user.company_id)
        ids |= set(base.values_list('id', flat=True))
    return ids


_PORTEES = ContextVar('portees_memorisees', default=None)


@contextmanager
def portee_memorisee():
    """Le temps du bloc, la portée d'un compte n'est lue qu'une fois en base :
    juger dix routes pour une page ne relit pas dix fois la hiérarchie. Rien
    n'en survit au bloc."""
    jeton = _PORTEES.set({})
    try:
        yield
    finally:
        _PORTEES.reset(jeton)


def visible_user_ids(user):
    """Ensemble d'ids dont ``user`` peut voir les enregistrements (soi inclus)."""
    memo = _PORTEES.get()
    if memo is None:
        return _visible_user_ids(user)
    if user.pk not in memo:
        memo[user.pk] = _visible_user_ids(user)
    return memo[user.pk]


def _visible_user_ids(user):
    scope = record_scope_for(user)
    if scope == 'all':
        return None  # None = aucun filtrage par propriétaire (voit tout)
    if scope in ('subtree', 'self'):
        # self : ses propres enregistrements + ceux des personnes qu'il
        # encadre (sous-arbre) — jamais ceux de ses pairs.
        return subtree_user_ids(user)
    # team : pairs + son propre sous-arbre (au cas où il a des subordonnés).
    return peer_user_ids(user) | subtree_user_ids(user)


def scope_queryset(qs, user, owner_fields):
    """Restreint ``qs`` aux enregistrements dont l'un des ``owner_fields`` est
    dans la portée visible de ``user``. ``owner_fields`` = noms de FK
    propriétaire/assigné (ex. ['owner'], ['created_by', 'technicien_responsable']).

    Renvoie ``qs`` inchangé pour la portée 'all'. La société est déjà filtrée en
    amont (TenantMixin / _company_qs) ; on n'ajoute QUE le narrowing par
    propriétaire — jamais un re-filtrage société."""
    ids = visible_user_ids(user)
    if ids is None:
        return qs
    cond = Q()
    for field in owner_fields:
        cond |= Q(**{f'{field}__in': ids})
    return qs.filter(cond).distinct()


#: APRF16 — les relations inverses du Client qui le rendent visible, et le
#: champ utilisateur de chacune (chaînes : ``core`` n'importe aucun modèle métier).
_CLIENT_RELATIONS_VISIBLES = (
    ('devis', 'created_by_id'),
    ('factures', 'created_by_id'),
    ('avoirs', 'created_by_id'),
    ('leads', 'owner_id'),
)


def _exists_relation(model, relation, champ_user, ids):
    """``Exists`` corrélé : une ligne de la relation inverse ``relation`` de
    ``model`` pointe la ligne externe ET porte ``champ_user`` dans ``ids``.

    ``_base_manager`` (aucun filtre de manager, ex. soft-delete) : même
    ensemble que l'ancienne jointure ``Q(relation__…)``, qui n'appliquait
    aucun manager non plus."""
    rel = model._meta.get_field(relation)
    fk = rel.field
    lignes = rel.related_model._base_manager.filter(**{
        fk.attname: OuterRef(fk.target_field.attname),
        f'{champ_user}__in': ids,
    })
    return Exists(lignes)


def scope_client_queryset(qs, user):
    """Le Client est visible quand un utilisateur visible l'a CRÉÉ
    (``created_by``, T4-V1-011), ou par les documents visibles (devis/
    factures/avoirs créés par un utilisateur visible, ou leads dont le
    responsable est visible). Portée 'all' → inchangé.

    T4-V1-011 — un Commercial (portée « ses enregistrements ») qui créait un
    client sans lead ni devis ne le retrouvait ni dans sa liste ni dans la
    recherche du calepinage : le client qu'il a créé est le sien.

    APRF16 — quatre ``Exists`` corrélés combinés par ``|`` : aucune jointure
    multi-valuée (un client à 15 devis × 15 factures × 15 leads produisait
    des milliers de lignes intermédiaires) et donc aucun ``distinct()``."""
    ids = visible_user_ids(user)
    if ids is None:
        return qs
    ids = list(ids)
    cond = Q(created_by_id__in=ids)
    for relation, champ_user in _CLIENT_RELATIONS_VISIBLES:
        cond |= Q(_exists_relation(qs.model, relation, champ_user, ids))
    return qs.filter(cond)

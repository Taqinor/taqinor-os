"""Source unique de vérité : Role → palier de menu hérité.

Module volontairement PUR (aucun import de modèle Django) pour pouvoir être
réutilisé sans cycle par les modèles, les serializers, les permissions ET les
migrations de données.

Les trois rôles système canoniques mappent 1:1 sur les paliers hérités ;
tout autre rôle (Utilisateur ou rôle personnalisé type « Commercial »)
relève du palier limité 'normal'. Le palier ainsi calculé est le signal qui
fait autorité — jamais le champ ``role_legacy`` qui peut dériver.
"""

ROLE_ADMIN = 'admin'
ROLE_RESPONSABLE = 'responsable'
ROLE_NORMAL = 'normal'

# Rôles système faisant autorité par palier. « Directeur » et « Administrateur »
# (= Admin) ouvrent les écrans d'administration au même titre ; les deux rôles
# « responsable » (commercial/technicien) sont promus comme l'ancien
# « Responsable ». Tout autre rôle (Commercial, Technicien, Viewer, Utilisateur,
# ou rôle personnalisé) relève du palier limité 'normal'.
_ADMIN_ROLE_NAMES = {'Administrateur', 'Directeur'}
_RESPONSABLE_ROLE_NAMES = {
    'Responsable', 'Commercial responsable', 'Technicien responsable',
}

# Signaux de permission FAISANT AUTORITÉ pour le palier (N103). Le palier ne doit
# pas dépendre uniquement du nom + ``est_systeme`` du rôle : un Directeur/
# Administrateur réel dont la ligne Role a dérivé (mapping rétroactif laissant
# ``est_systeme=False`` ou un nom légèrement différent) doit RESTER admin, sinon
# il perd l'accès aux écrans Utilisateurs/Rôles et ne peut plus changer les rôles.
# - ``roles_gerer`` est porté UNIQUEMENT par Directeur et Administrateur ⇒ palier
#   admin. Aucun rôle limité (Commercial/Technicien/Viewer/Utilisateur) ne l'a,
#   donc ce signal n'élargit jamais l'accès des rôles restreints.
# - ``users_voir`` distingue les rôles « responsable » promus (Responsable,
#   Commercial/Technicien responsable) du palier limité, sans porter ``roles_gerer``.
_ADMIN_PERMISSION = 'roles_gerer'
_RESPONSABLE_PERMISSION = 'users_voir'


def tier_for_role_fields(nom, est_systeme, permissions=None):
    """Palier hérité ('admin' / 'responsable' / 'normal') pour un rôle décrit
    par son nom, son drapeau système et — optionnellement — ses permissions.

    Fonction pure, sans accès base. Quand ``permissions`` est fourni, le palier
    dérive d'ABORD du signal de permission faisant autorité (``roles_gerer`` →
    admin, ``users_voir`` → responsable), robuste à toute dérive de nom/
    ``est_systeme`` du rôle laissée par un mapping rétroactif. À défaut (les
    migrations historiques ne passent que nom + drapeau), on retombe sur le
    mapping par nom système, au comportement inchangé."""
    if permissions:
        if _ADMIN_PERMISSION in permissions:
            return ROLE_ADMIN
        if _RESPONSABLE_PERMISSION in permissions:
            return ROLE_RESPONSABLE
        return ROLE_NORMAL
    if est_systeme and nom in _ADMIN_ROLE_NAMES:
        return ROLE_ADMIN
    if est_systeme and nom in _RESPONSABLE_ROLE_NAMES:
        return ROLE_RESPONSABLE
    return ROLE_NORMAL


def sync_role_legacy(user_model):
    """Réaligne ``role_legacy`` sur le palier du Role assigné, pour tous les
    comptes portant un rôle. Idempotente et NON destructive : ne touche qu'au
    champ legacy quand il diverge, ne supprime ni ne crée rien.

    Reçoit la classe de modèle (réel ou historique via ``apps.get_model``) pour
    être appelable depuis une migration comme depuis les tests. Retourne le
    nombre de comptes réalignés.
    """
    updated = 0
    qs = user_model.objects.filter(role__isnull=False).select_related('role')
    for user in qs:
        # Passe les permissions : un Directeur/Administrateur dont la ligne Role
        # a dérivé (nom/``est_systeme``) est tout de même réaligné sur 'admin'
        # via le signal ``roles_gerer`` (N103).
        tier = tier_for_role_fields(
            user.role.nom, user.role.est_systeme, user.role.permissions or [])
        if tier and user.role_legacy != tier:
            user.role_legacy = tier
            user.save(update_fields=['role_legacy'])
            updated += 1
    return updated


# ── ASEC2 — garde de RANG sur la gestion des comptes ────────────────────────
# ``validate_role`` (ERR21/NTADM21) garde le RÔLE assigné ; cette garde-ci garde
# le RANG de la CIBLE : un acteur ne gère jamais (mot de passe, e-mail, état,
# rôle, avatar, rotation forcée, suppression) un compte de palier supérieur au
# sien, un compte propriétaire protégé ou le dernier propriétaire de la société.
# UNE seule fonction, appelée par update/partial_update/destroy/avatar — aucune
# copie de la logique de palier ailleurs.
CODE_RANG_CIBLE = 'rang_cible'
CODE_ROLE_PLUS_LARGE = 'role_plus_large'

MESSAGES_REFUS_GESTION = {
    CODE_RANG_CIBLE: "Vous ne pouvez pas gérer ce compte : son rang est "
                     "supérieur au vôtre ou il est protégé.",
    CODE_ROLE_PLUS_LARGE: "Vous ne pouvez pas gérer ce compte : son rôle "
                          "porte des droits que vous n'avez pas.",
}

_RANG = {ROLE_NORMAL: 1, ROLE_RESPONSABLE: 2, ROLE_ADMIN: 3}


def rang(user):
    """Rang numérique du palier de ``user`` (superuser au-dessus de tout)."""
    if getattr(user, 'is_superuser', False):
        return 4
    return _RANG.get(getattr(user, 'menu_tier', None), 1)


def peut_gerer(acteur, cible):
    """``(True, None)`` si ``acteur`` peut gérer le compte ``cible``, sinon
    ``(False, CODE_RANG_CIBLE)`` ou ``(False, CODE_ROLE_PLUS_LARGE)``.

    - un superuser gère tout ; personne d'autre ne gère un superuser ;
    - on se gère soi-même (les gardes propriétaire existantes restent) ;
    - un compte ``is_protected`` ou dernier propriétaire n'est géré que par
      lui-même ;
    - sinon le rang de la cible ne dépasse jamais celui de l'acteur."""
    if getattr(acteur, 'is_superuser', False):
        return True, None
    if getattr(cible, 'is_superuser', False):
        return False, CODE_RANG_CIBLE
    if getattr(acteur, 'pk', None) is not None \
            and acteur.pk == getattr(cible, 'pk', None):
        return True, None
    if getattr(cible, 'is_protected', False):
        return False, CODE_RANG_CIBLE
    est_dernier = getattr(cible, 'est_dernier_proprietaire', None)
    if callable(est_dernier) and est_dernier():
        return False, CODE_RANG_CIBLE
    if rang(cible) > rang(acteur):
        return False, CODE_RANG_CIBLE
    # ASEC66 — quel que soit le rang, un non-administrateur ne gère pas un compte
    # portant un code qu'il n'a pas (sans rôle fin = jeu vide).
    if not getattr(acteur, 'is_admin_role', False) and codes_plus_larges(
            _perms(acteur), _perms(cible)):
        return False, CODE_ROLE_PLUS_LARGE
    return True, None


# D-CHL5-89 — retirer le rôle « Directeur ».
CODE_RETRAIT_DIRECTEUR = 'retrait_directeur'
REFUS_RETRAIT_DIRECTEUR = (
    'Seul un Directeur peut retirer le rôle « Directeur » : demandez à un '
    'Directeur.')
REFUS_DERNIER_DIRECTEUR = (
    'Ce compte est le dernier Directeur : donnez d\'abord ce rôle à un autre '
    'compte.')


CODE_DERNIER_DIRECTEUR = 'dernier_directeur'


def herite_sans_role():
    """REP-3 — un compte sans rôle ne voit rien : son ancien palier « admin » ne
    fait plus de lui quelqu'un sur qui compter. Sous les essais d'avant les rôles,
    où la règle est éteinte, il compte encore."""
    from django.db.models import Q
    from . import permissions
    return Q(pk__in=[]) if permissions.SANS_ROLE_REFUSE else Q(
        role__isnull=True, role_legacy=ROLE_ADMIN)


def est_directeur_en_fonction(compte):
    """``est_directeur``, moins le compte sans rôle que REP-3 arrête : la même règle
    que ``directeurs_actifs``, sur un compte déjà lu."""
    from core.passe_outre import est_directeur
    from . import permissions
    return est_directeur(compte) and not (
        permissions.SANS_ROLE_REFUSE and permissions.est_sans_role(compte))


def dirige_une_autre_societe(compte):
    """Porte-t-il un rôle de Directeur dans une AUTRE société dont il est membre ?
    Chez lui, son rôle est celui du compte : l'appartenance garde celui du premier jour."""
    from core.passe_outre import CODE_DROIT
    from .models import AppartenanceSociete
    return any(CODE_DROIT in (droits or []) for droits in AppartenanceSociete.objects.filter(
        user_id=compte.pk).exclude(
            company_id=getattr(compte, '_company_id_attache', compte.company_id),
        ).values_list('role__permissions', flat=True))


def directeurs_actifs(company_id):
    """Les comptes ACTIFS de cette société sur qui compter comme Directeur : la
    règle de ``core.passe_outre.est_directeur``, écrite en requête, donc jamais
    un compte client, fournisseur ou partenaire. Ni un accès terminé ou qui a
    une fin (TR-76, comme ``est_dernier_proprietaire``) : le jour venu, il ne
    resterait personne."""
    from django.contrib.auth import get_user_model
    from django.db.models import Q
    from core.passe_outre import CODE_DROIT
    User = get_user_model()
    return User.objects.filter(
        Q(is_superuser=True) | Q(portee=User.PORTEE_INTERNE) & (
            Q(role__permissions__contains=[CODE_DROIT]) | herite_sans_role()),
        is_active=True, acces_jusquau__isnull=True, company_id=company_id)


def _reste_un_directeur(cible):
    return directeurs_actifs(cible.company_id).exclude(pk=cible.pk).exists()


def enregistrer_en_gardant_un_directeur(serializer, **champs):
    """Enregistre un compte ou un rôle ; 409, rien d'écrit, si la société n'a alors
    plus de Directeur. Un geste à la fois par société : deux Directeurs qui se
    retirent le rôle au même instant ne passent pas tous les deux."""
    from django.db import transaction
    from .models import Company
    societe = serializer.instance.company_id
    with transaction.atomic():
        if societe is not None:
            Company.objects.select_for_update(no_key=True).get(pk=societe)
        avant = directeurs_actifs(societe).exists()
        instance = serializer.save(**champs)
        if avant and not directeurs_actifs(societe).exists():
            _lever_dernier_directeur()
    return instance


def exiger_un_autre_directeur(cible):
    """D-CHL5-95 — 409 ``dernier_directeur`` si ``cible`` est le dernier
    Directeur actif de sa société. Vaut pour tout acteur, lui-même compris."""
    if cible.is_active and est_directeur_en_fonction(cible) and not _reste_un_directeur(cible):
        _lever_dernier_directeur()


def _lever_dernier_directeur():
    from core.conflit_etat import ConflitEtat
    raise ConflitEtat({'detail': REFUS_DERNIER_DIRECTEUR, 'code': CODE_DERNIER_DIRECTEUR})


def sans_le_dernier_directeur(company_id, comptes):
    """D-CHL5-95 — ``(comptes à désactiver, compte gardé ou None)`` : quand la
    liste emporterait tous les Directeurs actifs de la société, celui qui s'est
    connecté le plus récemment (``derniere_activite``) reste, d'abord parmi
    ceux dont l'accès n'a pas de fin."""
    directeurs = [c for c in comptes if est_directeur_en_fonction(c)]
    if not directeurs or directeurs_actifs(company_id).exclude(
            pk__in=[c.pk for c in directeurs]).exists():
        return comptes, None
    garde = max(directeurs, key=lambda c: (
        c.acces_jusquau is None,
        c.derniere_activite is not None, c.derniere_activite, -c.pk))
    return [c for c in comptes if c.pk != garde.pk], garde


def refus_retrait_directeur(acteur, cible, role_apres):
    """Le refus à dire si ``role_apres`` ôte à ``cible`` les pouvoirs du
    Directeur, sinon ``None``. ``acteur`` absent = geste automatique (annuaire
    externe, rôle par défaut d'une fonction) : jamais."""
    from core.passe_outre import CODE_DROIT, est_directeur
    if getattr(cible, 'is_superuser', False) or not est_directeur_en_fonction(cible):
        return None
    if role_apres is None and cible.role_id is None:
        return None  # compte hérité sans rôle : rien ne change
    if role_apres is not None and CODE_DROIT in (role_apres.permissions or []):
        return None
    if acteur is None or not est_directeur(acteur):
        return REFUS_RETRAIT_DIRECTEUR
    return None if _reste_un_directeur(cible) else REFUS_DERNIER_DIRECTEUR


def exiger_retrait_directeur(acteur, cible, role_apres):
    """403 ``retrait_directeur`` quand ``refus_retrait_directeur`` ; 409
    ``dernier_directeur`` quand c'est le dernier (aucun droit n'y change rien)."""
    refus = refus_retrait_directeur(acteur, cible, role_apres)
    if refus == REFUS_DERNIER_DIRECTEUR:
        _lever_dernier_directeur()
    if refus:
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied({'detail': refus, 'code': CODE_RETRAIT_DIRECTEUR})


def _perms(user):
    return user.role.permissions if getattr(user, 'role_id', None) else []


def codes_plus_larges(permissions_acteur, permissions_role):
    """Codes du rôle ``permissions_role`` que l'acteur ne porte PAS lui-même,
    triés. Les marqueurs qui RESTREIGNENT (portée ``records_scope_*``,
    visibilité d'app ``app_<clé>_voir``) ne comptent jamais comme plus larges."""
    a = set(permissions_acteur or [])
    return sorted(
        c for c in set(permissions_role or [])
        if c not in a
        and not c.startswith('records_scope')
        and not (c.startswith('app_') and c.endswith('_voir'))
    )


def role_plus_large(acteur, permissions):
    """Vrai si un acteur non administrateur vise un jeu de permissions portant
    un code qu'il n'a pas lui-même (sans rôle fin = jeu vide). Administrateur le
    temps d'un accès d'urgence : ses permissions d'avant font foi."""
    if not getattr(acteur, 'is_admin_role', False):
        return bool(codes_plus_larges(_perms(acteur), permissions))
    from importlib import import_module  # sans arête statique core → apps
    avant = import_module('apps.identity.selectors').permissions_avant_urgence(acteur)
    return avant is not None and bool(codes_plus_larges(avant, permissions))


def leve_sa_propre_limite(acteur, permissions):
    """Vrai si ce jeu, pris pour soi, ferait voir plus d'enregistrements que la
    portée ``records_scope_*`` portée aujourd'hui (aucun marqueur = tout)."""
    from types import SimpleNamespace

    from core.scoping import record_scope_for
    ordre = ('self', 'team', 'subtree', 'all')
    apres = SimpleNamespace(
        is_authenticated=True, is_superuser=False, is_admin_role=False,
        role=SimpleNamespace(permissions=list(permissions or [])))
    avant = record_scope_for(acteur)
    return avant != 'all' and ordre.index(record_scope_for(apres)) > ordre.index(avant)


def exiger_role_pas_plus_large(acteur, permissions, cible=None):
    """ASEC2/ASEC55/TR-10 — LE refus de toutes les portes du même geste (attribuer,
    définir, modifier ou supprimer un rôle) : 403 ``role_plus_large``. ``cible`` :
    le compte qui reçoit le rôle (on ne lève pas sa propre portée)."""
    if role_plus_large(acteur, permissions) or (
            cible is not None and cible.pk == getattr(acteur, 'pk', None)
            and leve_sa_propre_limite(acteur, permissions)):
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied({
            'detail': "Ce rôle est plus large que le vôtre : vous ne pouvez "
                      "ni l'attribuer, ni le définir, ni le modifier, ni le "
                      "supprimer.",
            'code': CODE_ROLE_PLUS_LARGE,
        })

"""REP-1 — une clé n'ouvre jamais plus que le rôle ACTUEL de son auteur
(décidé le 02/01/2027).

Les portées enregistrées ne bougent pas : elles sont bornées à chaque appel, donc
quel que soit le chemin du changement de rôle, et reviennent si le rôle revient.
L'auteur doit encore porter tout ce que la création exige : le palier, le droit
« Gérer les intégrations », le code de chaque portée, et la vue de tous les
dossiers pour celles qui les ouvrent tous. Sans rôle : rien.
Une clé sans auteur connu (d'avant le suivi) garde ses portées : un compte qui a
créé une clé ne s'efface pas (``refus_de_supprimer``)."""
from .constants import ENV_TEST
from .portees import (
    CODE_DE_PORTEE, CODE_DE_PREFIXE_EVENEMENT, PORTEES_TOUS_DOSSIERS, PREFIXES_TOUS_DOSSIERS)


def _en_tuple(codes):
    return (codes,) if isinstance(codes, str) else codes


def codes_exiges(portee):
    """Les codes ERP d'une portée (aucun : palier et intégrations suffisent)."""
    return _en_tuple(CODE_DE_PORTEE.get(portee, ()))


def prefixe(evenement):
    return str(evenement).split('.')[0]


def codes_evenement(evenement):
    """Les codes ERP de ce qu'un évènement porte."""
    return _en_tuple(CODE_DE_PREFIXE_EVENEMENT.get(prefixe(evenement), ()))


def dossiers_limites(droits):
    """Ce rôle ne voit-il que ses dossiers ou ceux de son équipe ? Un rôle qui
    gère les rôles voit tout (``core.scoping.record_scope_for``)."""
    from apps.roles.permissions_registre import SCOPE_SELF, SCOPE_SUBTREE, SCOPE_TEAM
    return 'roles_gerer' not in droits and not droits.isdisjoint(
        (SCOPE_SELF, SCOPE_TEAM, SCOPE_SUBTREE))


def _societe_de_l_auteur(cle):
    """La société où lire le rôle ; une clé de test vit sur le bac à sable."""
    if cle.environnement == ENV_TEST:
        from .models import SandboxTenant
        reelle = SandboxTenant.objects.filter(
            sandbox_company_id=cle.company_id).values_list('company_id', flat=True).first()
        return reelle or cle.company_id
    return cle.company_id


def _droits_de_l_auteur(auteur, societe_id):
    """Les droits ACTUELS de l'auteur dans cette société ; ``None`` : il n'est borné
    par aucun rôle ; vide : il ne porte plus ce que la création exige."""
    from authentication.active_company import role_dans_societe
    from authentication.models import CustomUser
    autorise, role = role_dans_societe(auteur, societe_id)
    if not autorise:
        return frozenset()
    if auteur.is_superuser:
        return None
    droits = frozenset(role.permissions or ()) if role is not None else frozenset()
    if (auteur.est_externe or 'integrations_gerer' not in droits
            or CustomUser.tier_for_role(role) not in (
                CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)):
        return frozenset()
    return droits


def portees_actives(cle):
    """Les portées de ``cle`` que son auteur détient encore, dans leur ordre."""
    portees = list(cle.scopes or [])
    if cle.created_by is None or not portees:
        return portees
    droits = _droits_de_l_auteur(cle.created_by, _societe_de_l_auteur(cle))
    if droits is None:
        return portees
    limite = dossiers_limites(droits)
    return [p for p in portees if droits and droits.issuperset(codes_exiges(p))
            and not (limite and p in PORTEES_TOUS_DOSSIERS)]


def evenements_actifs(webhook):
    """Les évènements de cet abonnement que son auteur a encore le droit de lire :
    même règle que la clé, relue à chaque envoi, abonnements déjà créés compris.
    Auteur désactivé ou accès terminé : aucun. Sans auteur connu : inchangé."""
    evenements = list(webhook.events or [])
    auteur = webhook.created_by
    if auteur is None or not evenements:
        return evenements
    if not auteur.is_active or auteur.acces_termine:
        return []
    droits = _droits_de_l_auteur(auteur, webhook.company_id)
    if droits is None:
        return evenements
    limite = dossiers_limites(droits)
    return [e for e in evenements if droits and droits.issuperset(codes_evenement(e))
            and not (limite and prefixe(e) in PREFIXES_TOUS_DOSSIERS)]


def borner(cle):
    """Pose sur l'instance, EN MÉMOIRE, les portées encore actives."""
    actives = portees_actives(cle)
    cle.portees_coupees = frozenset(cle.scopes or ()) - set(actives)
    cle.scopes = actives
    return cle

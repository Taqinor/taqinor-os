"""REP-1 — une clé n'ouvre jamais plus que le rôle ACTUEL de son auteur
(décidé le 02/01/2027).

Les portées enregistrées ne bougent pas : elles sont bornées à chaque appel, donc
quel que soit le chemin du changement de rôle, et reviennent si le rôle revient.
L'auteur doit encore porter tout ce que la création exige : le palier, le droit
« Gérer les intégrations » et le code de chaque portée. Sans rôle : rien.
Une clé sans auteur connu (d'avant le suivi) garde ses portées : un compte qui a
créé une clé ne s'efface pas (``refus_de_supprimer``)."""
from .constants import ENV_TEST
from .portees import CODE_DE_PORTEE


def codes_exiges(portee):
    """Les codes ERP d'une portée (aucun : palier et intégrations suffisent)."""
    codes = CODE_DE_PORTEE.get(portee, ())
    return (codes,) if isinstance(codes, str) else codes


def _societe_de_l_auteur(cle):
    """La société où lire le rôle ; une clé de test vit sur le bac à sable."""
    if cle.environnement == ENV_TEST:
        from .models import SandboxTenant
        reelle = SandboxTenant.objects.filter(
            sandbox_company_id=cle.company_id).values_list('company_id', flat=True).first()
        return reelle or cle.company_id
    return cle.company_id


def portees_actives(cle):
    """Les portées de ``cle`` que son auteur détient encore, dans leur ordre."""
    from authentication.active_company import role_dans_societe
    from authentication.models import CustomUser
    portees = list(cle.scopes or [])
    auteur = cle.created_by
    if auteur is None or not portees:
        return portees
    autorise, role = role_dans_societe(auteur, _societe_de_l_auteur(cle))
    if not autorise:
        return []
    if auteur.is_superuser:
        return portees
    droits = set(role.permissions or ()) if role is not None else set()
    if (auteur.est_externe or 'integrations_gerer' not in droits
            or CustomUser.tier_for_role(role) not in (
                CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)):
        return []
    return [p for p in portees if droits.issuperset(codes_exiges(p))]


def borner(cle):
    """Pose sur l'instance, EN MÉMOIRE, les portées encore actives."""
    actives = portees_actives(cle)
    cle.portees_coupees = frozenset(cle.scopes or ()) - set(actives)
    cle.scopes = actives
    return cle

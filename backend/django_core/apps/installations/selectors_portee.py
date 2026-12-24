"""Portée de LECTURE d'une fiche de chantier (P47-03) — une seule règle pour le
détail (``InstallationViewSet``) et la recherche globale (``reporting``) : ce
que l'une ouvre, l'autre le trouve, rien de plus."""
from django.db.models import Exists, OuterRef, Q


def scoper_chantiers_lus(qs, user):
    """``selectors.scoper_chantiers`` PLUS les chantiers où ``user`` est le
    technicien d'une intervention, annulée ou non, de SA société
    (ERR-CHT-TECH-CHANTIER-404). Portée 'all' → inchangé."""
    from core.scoping import visible_user_ids

    from .models import Intervention
    from .selectors import scoper_chantiers
    portee = scoper_chantiers(qs, user)
    if visible_user_ids(user) is None:
        return portee
    assignee = Intervention.objects.filter(
        installation=OuterRef('pk'), technicien=user,
        company_id=user.company_id)
    return qs.filter(Q(pk__in=portee.values('pk')) | Q(Exists(assignee)))

"""Lectures du parc d'outillage pour les autres apps (chantiers).

Chaque lecture est bornée à la société passée par l'appelant. Une société
absente (``None``) ne rend que des lignes sans société, jamais tout le parc.
"""


def outil_de(company_id, outil_id):
    """L'outil ``outil_id`` de cette société, ou ``None``."""
    from .models import Outillage
    return Outillage.objects.filter(pk=outil_id, company_id=company_id).first()


def outil_existe(company_id, outil_id):
    """Vrai si l'outil ``outil_id`` est au parc de cette société."""
    from .models import Outillage
    return Outillage.objects.filter(pk=outil_id, company_id=company_id).exists()


def outils_par_id(company_id, ids):
    """``{id: outil}`` des outils de ``ids`` au parc de cette société, en une
    requête ; un outil supprimé ou d'une autre société est absent."""
    from .models import Outillage
    return {o.pk: o for o in Outillage.objects.filter(
        pk__in=list(ids), company_id=company_id)}


def outils_sortis(company_id, ids, sauf=()):
    """Identifiants des outils de ``ids`` « En intervention », hors ``sauf``."""
    from .models import Outillage
    return list(Outillage.objects.filter(
        company_id=company_id, id__in=list(ids),
        statut=Outillage.Statut.EN_INTERVENTION,
    ).exclude(id__in=set(sauf)).values_list('id', flat=True))


def est_sorti(outil):
    """Vrai si l'outil est « En intervention »."""
    return outil.statut == type(outil).Statut.EN_INTERVENTION


def raison_sortie_impossible(outil):
    """ACHT72 — pourquoi cet outil ne peut pas sortir du parc, ou ``None``."""
    statuts = type(outil).Statut
    return {
        statuts.PERDU: 'Outil perdu.',
        statuts.EN_REPARATION: 'Outil en réparation.',
        statuts.EN_INTERVENTION: 'Outil déjà sorti.',
    }.get(outil.statut)


def kit_de(company_id, kit_id):
    """Le kit d'outillage ``kit_id`` de cette société, ou ``None``."""
    from .models import KitOutillage
    return KitOutillage.objects.filter(id=kit_id, company_id=company_id).first()


def kit_du_type(company_id, type_intervention):
    """Premier kit ACTIF de la société qui vise ce type d'intervention, dans
    l'ordre réglé dans Paramètres, ou ``None``."""
    from .models import KitOutillage
    return (KitOutillage.objects
            .filter(company_id=company_id, actif=True,
                    type_intervention=type_intervention)
            .order_by('ordre', 'id').first())

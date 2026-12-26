"""Emplacements de stock demandés par les autres apps."""


def emplacement_camionnette(company):
    """Emplacement « Camionnette » (van/site) de la société, créé s'il manque.

    ``ensure_emplacements`` ne sème dépôt et camionnette que lorsque la société
    n'a AUCUN emplacement : si un dépôt a été créé par un autre chemin, la
    camionnette manque et ce service la garantit (``get_or_create``)."""
    from .models import EmplacementStock
    from .services import ensure_emplacements
    ensure_emplacements(company)
    van = (
        EmplacementStock.objects
        .filter(company=company, is_principal=False, archived=False)
        .order_by('ordre', 'id')
        .first()
    )
    if van is not None:
        return van
    van, _created = EmplacementStock.objects.get_or_create(
        company=company, nom='Camionnette',
        defaults={'is_principal': False, 'ordre': 10})
    return van

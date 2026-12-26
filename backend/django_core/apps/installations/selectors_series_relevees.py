"""Numéros de série relevés à une intervention, lus en lot par le journal."""


def series_relevees(company, intervention_ids):
    """``{(intervention, article): (référence du chantier, [numéros])}``."""
    from .models import ComponentSerial
    releves = {}
    for intervention, produit, reference, numero in ComponentSerial.objects.filter(
            company=company, intervention_id__in=intervention_ids, produit__isnull=False,
    ).exclude(numero_serie='').order_by('pk').values_list(
            'intervention_id', 'produit_id', 'intervention__installation__reference', 'numero_serie'):
        releves.setdefault((intervention, produit), (reference, []))[1].append(numero)
    return releves

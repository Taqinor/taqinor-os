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


def releves_du_numero(company, fragment):
    """ASTK294 — relevés d'intervention (non annulée) dont le numéro contient
    ``fragment``, du plus ancien au plus récent."""
    from .models import ComponentSerial
    return list(ComponentSerial.objects.filter(
        company=company, numero_serie__icontains=fragment, produit__isnull=False,
        intervention__annulee=False,
    ).select_related('intervention__installation__client', 'created_by').order_by('date_creation', 'pk'))


def adresse_plaque(releve):
    """La photo de l'étiquette d'un relevé, sur la route qui la sert."""
    from django.urls import reverse
    return reverse('installations-intervention-plaque-fichier', args=[releve.intervention_id, releve.pk])


def parc_du_numero(company, fragment):
    """L'équipement du parc issu d'un relevé annulé ne pose rien : il est écarté,
    sauf relevé encore valable du même numéro sur le même chantier."""
    from apps.sav.selectors_numeros import equipements_du_numero

    from .models import ComponentSerial
    releves = ComponentSerial.objects.filter(company=company, numero_serie__icontains=fragment)
    champs = ('produit_id', 'numero_serie', 'intervention__installation_id')
    annules = (set(releves.filter(intervention__annulee=True).values_list(*champs))
               - set(releves.filter(intervention__annulee=False).values_list(*champs)))
    return [e for e in equipements_du_numero(company, fragment)
            if (e.produit_id, e.numero_serie, e.installation_id) not in annules]


def registre_du_numero(company, fragment):
    """ASTK294 — lignes du registre du dépôt dont le numéro contient ``fragment``."""
    from .models import SerieEntrepot
    return list(SerieEntrepot.objects.filter(company=company, numero_serie__icontains=fragment).select_related(
        'installation__client', 'emplacement', 'bin', 'created_by').order_by('pk'))


def au_registre(company_id, produit_id, numeros):
    """``{numéro: ligne du registre}`` des numéros cités qu'il connaît."""
    from .models import SerieEntrepot
    return {s.numero_serie: s for s in SerieEntrepot.objects.filter(
        company_id=company_id, produit_id=produit_id, numero_serie__in=numeros or [],
    ).select_related('emplacement')}


def numeros_promis(company, produit_id):
    """ASTK294 — les numéros de cet article promis à un chantier."""
    from .models import SerieEntrepot
    return list(SerieEntrepot.objects.filter(
        company=company, produit_id=produit_id, statut=SerieEntrepot.Statut.RESERVE, installation__isnull=False,
    ).select_related('installation__client', 'emplacement__profil').order_by('numero_serie'))

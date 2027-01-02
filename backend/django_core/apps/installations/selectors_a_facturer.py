"""Ventes L5 — les chantiers TERMINÉS dont la facturation n'est pas finie, lus par la
page « À faire » des Ventes. Rien n'est recalculé : ce sont les tranches que
« Aujourd'hui » dit « À facturer » (``synthese_chantiers._tranches_dues`` et
``carte_chantier.cles_a_emettre``, un brouillon n'est pas émis). Lecture seule."""


def chantiers_termines_a_facturer(company, devis, user):
    """Une entrée par vente de ``devis`` (requête ou liste d'ids, déjà dans la portée de
    l'appelant) dont un chantier réceptionné ou clôturé, non annulé, garde une tranche
    exigible dont la facture n'est pas ÉMISE : ``{devis_id, installation_id, reference,
    statut_libelle, termine_le, tranches}``. Aucun montant ; requêtes constantes."""
    from .carte_chantier import cles_a_emettre
    from .models import Installation
    from .synthese_chantiers import _tranches_dues

    finis = {Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE}
    finis |= {ancien for ancien, statut in Installation.LEGACY_STATUT_MAP.items() if statut in finis}
    chantiers = list(
        Installation.objects.filter(company=company, annule=False, statut__in=finis, devis__in=devis)
        .select_related('devis', 'client').order_by('pk'))
    a_emettre = cles_a_emettre(chantiers)
    chantiers = [c for c in chantiers if a_emettre.get(c.devis_id)]
    dues = _tranches_dues(company, user, chantiers)
    sortie = []
    for c in chantiers:
        tranches = [t['libelle'] for t in dues.get(c.pk, ()) if t['cle'] in a_emettre[c.devis_id]]
        if not tranches:
            continue
        cloture = Installation.canonical_statut(c.statut) == Installation.Statut.CLOTURE
        sortie.append({
            'devis_id': c.devis_id, 'installation_id': c.pk, 'reference': c.reference,
            'statut_libelle': 'Clôturé' if cloture else 'Réceptionné',
            'termine_le': (c.date_cloture or c.date_reception) if cloture else c.date_reception,
            'tranches': tranches})
    return sortie

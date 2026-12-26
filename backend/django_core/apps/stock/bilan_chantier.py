"""Ce qu'un chantier a chargé, posé et doit rendre (L5 Stock, D8).

Chargé net = chargements − retours − annulations ; la pose sort du stock depuis
la camionnette et laisse son lieu dans ``ContexteMouvement``.
"""


def reste_charge(company, installation):
    """``{(produit_id, emplacement_id): quantité}`` encore dans une camionnette
    pour ce chantier : chargé net moins ce que la pose en a sorti (jamais
    négatif, lignes à zéro absentes)."""
    from .models import ContexteMouvement, GesteStock, LigneGeste, MouvementStock
    solde = {}
    lignes = LigneGeste.objects.filter(
        geste__company=company, geste__installation=installation, geste__annulation_de__isnull=True,
        geste__annule_par__isnull=True).values_list(
            'geste__type', 'geste__source_id', 'geste__destination_id', 'produit_id', 'quantite')
    for genre, source, destination, produit_id, quantite in lignes:
        charge = genre == GesteStock.Type.CHARGEMENT
        cle = (produit_id, destination if charge else source)
        solde[cle] = solde.get(cle, 0) + (quantite if charge else -quantite)
    poses = ContexteMouvement.objects.filter(
        company=company, installation=installation, emplacement__isnull=False,
        mouvement__type_mouvement=MouvementStock.TypeMouvement.SORTIE,
        mouvement__contexte_annulation__isnull=True,
    ).values_list('mouvement__produit_id', 'emplacement_id', 'mouvement__quantite')
    for produit_id, emplacement_id, quantite in poses:
        if (produit_id, emplacement_id) in solde:
            solde[(produit_id, emplacement_id)] -= quantite
    return {cle: q for cle, q in solde.items() if q > 0}

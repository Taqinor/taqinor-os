"""Ce qu'un chantier a chargé, posé et doit rendre (L5 Stock, D8).

Chargé net = chargements − retours − annulations ; la pose sort du stock depuis
la camionnette et laisse son lieu dans ``ContexteMouvement``.
"""


def reste_charge(company, installation):
    """``{(produit_id, emplacement_id): quantité}`` encore dans une camionnette
    pour ce chantier : chargé net moins ce que la pose en a sorti (lignes à zéro
    absentes). Lu dans l'ordre des faits : ce qui est posé ou rendu AU-DELÀ du
    chargé ne se retranche jamais du chargement suivant."""
    from .models import ContexteMouvement, GesteStock, LigneGeste, MouvementStock
    faits, solde = [], {}
    lignes = LigneGeste.objects.filter(
        geste__company=company, geste__installation=installation, geste__annulation_de__isnull=True,
        geste__annule_par__isnull=True).values_list(
            'geste__created_at', 'geste__type', 'geste__source_id', 'geste__destination_id', 'produit_id', 'quantite')
    for le, genre, source, destination, produit_id, quantite in lignes:
        if genre == GesteStock.Type.CHARGEMENT:
            faits.append((le, (produit_id, destination), quantite))
        else:
            faits.append((le, (produit_id, source), -quantite))
    faits += [(le, (produit_id, emplacement_id), -quantite) for le, produit_id, emplacement_id, quantite in
              ContexteMouvement.objects.filter(
                  company=company, installation=installation, emplacement__isnull=False,
                  mouvement__type_mouvement=MouvementStock.TypeMouvement.SORTIE,
                  mouvement__contexte_annulation__isnull=True,
              ).values_list('mouvement__date', 'mouvement__produit_id', 'emplacement_id', 'mouvement__quantite')]
    for _le, cle, quantite in sorted(faits, key=lambda fait: fait[0]):
        solde[cle] = max(solde.get(cle, 0) + quantite, 0)
    return {cle: q for cle, q in solde.items() if q > 0}

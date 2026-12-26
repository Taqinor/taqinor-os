"""Les lieux du stock : ce qu'ils sont et ce qu'ils contiennent (L5 Stock, D8).

Le dépôt principal n'a pas de quantité enregistrée : elle se déduit du total
(``services.stock_breakdown``), seule arithmétique de lieu du module.
"""


def est_camionnette(emplacement):
    """Le profil du lieu tranche ; sans profil, un lieu secondaire dont le nom
    commence par « Camionnette »."""
    if emplacement is None or emplacement.is_principal:
        return False
    profil = getattr(emplacement, 'profil', None)
    if profil is not None:
        return profil.est_camionnette
    return (emplacement.nom or '').strip().lower().startswith('camionnette')


def soldes_par_lieu(produit):
    """``{emplacement_id: quantité}`` de l'article, lieux non archivés."""
    from .services import stock_breakdown
    return {ligne['emplacement_id']: ligne['quantite']
            for ligne in stock_breakdown(produit) if ligne['emplacement_id'] is not None}


def quantite_du_lieu(produit, emplacement_id):
    """Ce que CE lieu contient de l'article (0 si rien)."""
    return soldes_par_lieu(produit).get(emplacement_id, 0)


def lieu_servi(emplacement):
    """``{id, nom, est_camionnette}`` : la forme d'un lieu dans les réponses."""
    if emplacement is None:
        return None
    return {'id': emplacement.pk, 'nom': emplacement.nom, 'est_camionnette': est_camionnette(emplacement)}

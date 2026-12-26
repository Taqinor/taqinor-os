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


def ecart_au_lieu(produit, emplacement, ecart):
    """Porte l'écart sur la quantité enregistrée d'un lieu secondaire, qui ne
    passe jamais sous 0, et rend l'écart réellement applicable au total. Au
    dépôt principal rien n'est enregistré (il se déduit). Article verrouillé par
    l'appelant, dans sa transaction."""
    from .models import StockEmplacement
    if emplacement is None or emplacement.is_principal:
        return ecart
    solde, _cree = StockEmplacement.objects.select_for_update().get_or_create(
        company=produit.company, produit=produit, emplacement=emplacement,
        defaults={'quantite': 0})
    avant = solde.quantite
    solde.quantite = max(avant + ecart, 0)
    solde.save(update_fields=['quantite'])
    return solde.quantite - avant


def tracer_le_lieu(mouvement, emplacement):
    """Note sur le mouvement son lieu et les soldes par lieu juste après."""
    from .models import ContexteMouvement
    from .services import stock_breakdown
    soldes = [{'emplacement_id': ligne['emplacement_id'], 'nom': ligne['emplacement_nom'],
               'quantite': ligne['quantite']}
              for ligne in stock_breakdown(mouvement.produit) if ligne['emplacement_id'] is not None]
    ContexteMouvement.objects.create(
        company=mouvement.company, mouvement=mouvement, emplacement=emplacement, soldes=soldes)

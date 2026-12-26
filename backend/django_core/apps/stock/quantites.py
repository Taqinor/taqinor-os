"""LES quantités d'un article, une formule par mot (L5 Stock, contrat D3).

* En stock     = ``Produit.quantite_stock`` ;
* Promis       = réservations actives non consommées (chantiers, assemblage) ;
* Mis de côté  = quarantaine : compté en stock, pas disponible ;
* Disponible   = En stock − Promis − Mis de côté (peut être négatif : il en manque).

Toute surface qui montre un de ces mots lit ce module.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Quantites:
    en_stock: int
    promis: int
    mis_de_cote: int

    @property
    def disponible(self):
        return self.en_stock - self.promis - self.mis_de_cote


def quantites(produit):
    """Les quantités d'UN article."""
    from .services import reserved_quantity
    from .services_wms import quantite_en_quarantaine
    return Quantites(
        en_stock=int(produit.quantite_stock or 0),
        promis=int(reserved_quantity(produit) or 0),
        mis_de_cote=int(quantite_en_quarantaine(produit.company, produit=produit) or 0))


def quantites_en_lot(company, produits):
    """``{produit_id: Quantites}`` : deux requêtes, quel que soit le nombre."""
    from .services import reserved_quantities
    from .services_wms import quantite_en_quarantaine
    promis, cote = reserved_quantities(company), quantite_en_quarantaine(company)
    return {p.pk: Quantites(int(p.quantite_stock or 0), int(promis.get(p.pk, 0)), int(cote.get(p.pk, 0)))
            for p in produits}

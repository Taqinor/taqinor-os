"""LES quantités d'un article, une formule par mot (L5 Stock, contrat D3).

* En stock     = ``Produit.quantite_stock`` ;
* Promis       = réservations actives non consommées (chantiers, assemblage) ;
* Mis de côté  = quarantaine : compté en stock, pas disponible ;
* Disponible   = En stock − Promis − Mis de côté (peut être négatif : il en manque) ;
* En route     = reste à recevoir des commandes fournisseur ENVOYÉES ;
* En brouillon = reste des commandes pas encore envoyées (jamais « en route »,
  mais déjà compté dans ce qu'il reste à commander).

Toute surface qui montre un de ces mots lit ce module.
"""
from dataclasses import dataclass

ETATS = ('a_commander', 'bas_en_route', 'bon', 'seuil_a_definir')


@dataclass(frozen=True)
class Quantites:
    en_stock: int
    promis: int
    mis_de_cote: int
    en_route: int = 0
    en_brouillon: int = 0
    # « Ne plus prévenir » : choix écrit sur le profil de l'article.
    sans_seuil: bool = False
    # Une prestation (``selectors_prestation.sans_prestations``) n'a pas de stock :
    # ni seuil, ni état, ni proposition.
    prestation: bool = False

    @property
    def sans_alerte(self):
        return self.sans_seuil or self.prestation

    @property
    def disponible(self):
        return self.en_stock - self.promis - self.mis_de_cote

    @property
    def deja_commande(self):
        """Ce qu'il ne faut pas commander une deuxième fois."""
        return self.en_route + self.en_brouillon


def etat_stock(mots, seuil):
    """L'état d'un article au regard de son seuil effectif, ``None`` pour une
    prestation.

    « Bas, en route » : ce qui est parti chez le fournisseur ramène le
    disponible au moins au seuil. Un brouillon n'est pas parti : il ne change
    pas l'état."""
    if mots.prestation:
        return None
    seuil = max(seuil or 0, 0)
    if mots.sans_seuil:
        if mots.disponible >= 0:
            return 'bon'
        seuil = 0
    if seuil == 0 and mots.disponible >= 0:
        return 'seuil_a_definir'
    if mots.disponible > seuil:
        return 'bon'
    if mots.en_route > 0 and mots.disponible + mots.en_route >= seuil:
        return 'bas_en_route'
    return 'a_commander'


def cible_a_proposer(mots, seuil, cible=None):
    """La quantité à atteindre par une commande proposée, ``None`` quand on ne
    propose rien : seul un article « à commander » (``etat_stock``) l'est. Un
    article « ne plus prévenir » ne remonte qu'à zéro."""
    if etat_stock(mots, seuil) != 'a_commander':
        return None
    if mots.sans_seuil:
        return 0
    return cible or max(seuil or 0, 0) * 2


def disponible_de(produit, promis=None):
    """Le disponible d'UN article. ``promis`` déjà lu par l'appelant, sinon lu ici."""
    from .services import reserved_quantity
    from .services_wms import quantite_en_quarantaine
    if promis is None:
        promis = reserved_quantity(produit)
    cote = quantite_en_quarantaine(produit.company, produit=produit)
    return int(produit.quantite_stock or 0) - int(promis or 0) - int(cote or 0)


def quantites(produit):
    """Les quantités d'UN article."""
    from .models import BonCommandeFournisseur
    from .profil_article import sans_seuil
    from .selectors import quantite_en_commande_produit
    from .selectors_prestation import sans_prestations
    from .services import reserved_quantity
    from .services_wms import quantite_en_quarantaine
    company = produit.company
    return Quantites(
        en_stock=int(produit.quantite_stock or 0),
        promis=int(reserved_quantity(produit) or 0),
        mis_de_cote=int(quantite_en_quarantaine(company, produit=produit) or 0),
        en_route=quantite_en_commande_produit(company, produit.pk),
        en_brouillon=quantite_en_commande_produit(
            company, produit.pk, statut=BonCommandeFournisseur.Statut.BROUILLON),
        sans_seuil=sans_seuil(produit), prestation=not sans_prestations({produit.pk: produit}, []))


def prestations_de(company):
    """Les identifiants des prestations de la société, en une requête."""
    from .models import Produit
    from .selectors_prestation import sans_prestations
    articles = {p.pk: p for p in Produit.objects.filter(company=company).select_related('categorie')
                .only('nom', 'role_devis', 'categorie__type_equipement')}
    return set(articles) - set(sans_prestations(articles, []))


def lecteur_en_lot(company):
    """``lire(produit) -> Quantites`` sur toute la société : les agrégats sont
    lus une fois, quel que soit le nombre d'articles."""
    from .models import BonCommandeFournisseur
    from .profil_article import lecteur_sans_seuil
    from .selectors import bcf_sources_en_commande_map
    from .services import reserved_quantities
    from .services_wms import quantite_en_quarantaine

    def restes(statut=None):
        return {pid: sum(s['quantite_restante'] for s in sources)
                for pid, sources in bcf_sources_en_commande_map(company, statut=statut).items()}

    promis, cote = reserved_quantities(company), quantite_en_quarantaine(company)
    route, brouillon = restes(), restes(BonCommandeFournisseur.Statut.BROUILLON)
    muet = lecteur_sans_seuil(company)
    prestations = prestations_de(company)

    def lire(p):
        return Quantites(
            int(p.quantite_stock or 0), int(promis.get(p.pk, 0)), int(cote.get(p.pk, 0)),
            route.get(p.pk, 0), brouillon.get(p.pk, 0), muet(p), p.pk in prestations)
    return lire


def quantites_en_lot(company, produits):
    """``{produit_id: Quantites}``."""
    lire = lecteur_en_lot(company)
    return {p.pk: lire(p) for p in produits}

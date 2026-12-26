"""Copilote vague 2 (STK3) — niveaux de stock COMPACTS lus par l'assistant
(``GET stock/assistant/niveaux/``, action ``stock.produit.niveau``, carte
``niveau_stock``, contrat ``contract_samples/assistant_niveaux.json``).

Des QUANTITÉS seulement, calculées par les mêmes fonctions que la liste
catalogue (``ProduitSerializer``) : réservé aux chantiers, quarantaine qualité,
commandes fournisseur en route, seuil effectif (profil saisonnier
actif) et quantité suggérée. ``disponible`` est le chiffre que l'écran Stock
affiche et qu'un commercial peut promettre : stock − réservé − quarantaine (``quantites.py``).
JAMAIS un prix (vente ou achat) ni une valeur de stock, pour aucun compte.

Portée = celle de la liste produits : société de l'utilisateur, périmètre
d'entités de son rôle, produits archivés exclus. Chaque agrégat est lu UNE
fois (nombre de requêtes fixe, quel que soit le catalogue).
"""
from __future__ import annotations

from django.db.models import Q

LIEN_STOCK = '/stock'
A_FAIRE = ('reapprovisionner', 'rien')


def _produits_visibles(user, q, categorie):
    from core.entite_scoping import scope_entite_queryset

    from .models import Produit

    qs = scope_entite_queryset(
        Produit.objects.filter(company_id=user.company_id, is_archived=False),
        user, 'entite').select_related('categorie').prefetch_related('conditionnements')
    for terme in q.split():
        qs = qs.filter(Q(nom__icontains=terme) | Q(marque__icontains=terme)
                       | Q(sku__icontains=terme))
    if categorie:
        qs = qs.filter(categorie_id=categorie)
    return qs.order_by('nom', 'id')


def _agregats(company):
    """Les cartes société lues une seule fois pour toutes les lignes."""
    from .quantites import lecteur_en_lot
    from .services import profils_saisonniers_index

    return {'lire': lecteur_en_lot(company), 'profils': profils_saisonniers_index(company)}


def _ligne(company, produit, agregats):
    from .quantites import cible_a_proposer
    from .services import quantite_suggeree_nette, seuil_effectif_produit

    mots = agregats['lire'](produit)
    seuil, cible_effective = seuil_effectif_produit(company, produit, index=agregats['profils'])
    seuil = seuil or 0
    # Seuil d'alerte du catalogue : sur le disponible
    # (``is_low_stock_disponible``), avec le seuil saisonnier s'il est actif.
    sous_seuil = not mots.sans_alerte and seuil > 0 and mots.disponible <= seuil
    cible = cible_a_proposer(mots, seuil, cible_effective)
    suggeree = 0 if cible is None else quantite_suggeree_nette(
        company, produit, disponible=mots.disponible,
        en_commande=mots.deja_commande, cible=cible)
    return {
        'produit_id': produit.id,
        'nom': produit.nom,
        'marque': produit.marque or '',
        'sku': produit.sku or '',
        'categorie': produit.categorie.nom if produit.categorie_id else '',
        'unite': produit.unite_stock or '',
        'stock': produit.quantite_stock,
        'reserve': mots.promis,
        'disponible': mots.disponible,
        'en_commande': mots.en_route,
        'en_quarantaine': mots.mis_de_cote,
        'seuil_alerte': seuil,
        'sous_seuil': sous_seuil,
        'quantite_suggeree': suggeree,
        'a_faire': A_FAIRE[0] if suggeree > 0 else A_FAIRE[1],
        'lien': f'/stock/mouvements?produit={produit.id}',
    }


def niveaux_stock(user, *, q='', categorie=None, sous_seuil=False, limite=10):
    """``(total, lignes)`` — ``total`` compte tous les produits retenus,
    ``lignes`` les ``limite`` premiers par nom. Avec ``sous_seuil`` seuls les
    produits sous leur seuil d'alerte sont retenus."""
    company = user.company
    produits = _produits_visibles(user, q, categorie)
    agregats = _agregats(company)
    if not sous_seuil:
        return produits.count(), [_ligne(company, p, agregats) for p in produits[:limite]]
    lignes = [ligne for ligne in (_ligne(company, p, agregats) for p in produits)
              if ligne['sous_seuil']]
    return len(lignes), lignes[:limite]

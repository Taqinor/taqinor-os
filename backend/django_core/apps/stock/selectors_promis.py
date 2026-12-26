"""« Promis à » : les chantiers qui attendent un article (L5 Stock, A2 Produits)."""


def promis_a(company, produit):
    """Forme ``lignes`` de ``contract_samples/promis_et_compteurs.json``, la pose
    la plus proche d'abord, sans date en dernier. Aucun prix."""
    from apps.installations.selectors_promesses import promesses_du_produit
    return promesses_du_produit(company, produit.pk)

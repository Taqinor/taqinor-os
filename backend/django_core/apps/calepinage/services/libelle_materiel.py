"""Le libellé « Marque Nom » d'un matériel (Lot 11) — sorti de ``chaines.py`` (fichier mur)."""


def libelle_marque_nom(produit):
    """Le libellé UNIQUE « Marque Nom » d'un matériel (Lot 11) : la marque n'est
    préfixée que si le nom du catalogue ne la porte pas déjà (« Huawei Huawei
    SUN2000 » devenait « Huawei SUN2000 »). Purement descriptif, jamais un prix."""
    marque = (getattr(produit, 'marque', '') or '').strip()
    nom = (getattr(produit, 'nom', '') or '').strip()
    if not marque or nom.casefold().startswith(marque.casefold()):
        return nom
    return ('%s %s' % (marque, nom)).strip()

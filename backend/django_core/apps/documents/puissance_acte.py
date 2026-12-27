"""La puissance imprimée sur un acte de chantier : celle qui a été VENDUE."""


def _lignes_du_chantier(chantier):
    """La nomenclature gelée du chantier (celle que l'acte liste), à défaut
    les lignes vendues du devis."""
    from apps.ventes.selectors_puissance import lignes_vendues_du_devis
    bom = getattr(chantier, 'bom', None)
    if not isinstance(bom, list) or not bom:
        return lignes_vendues_du_devis(chantier.devis)
    from apps.stock.selectors import get_produit_scoped
    produits, lignes = {}, []
    for rangee in bom:
        if not isinstance(rangee, dict):
            continue
        produit_id = rangee.get('produit_id')
        if produit_id and produit_id not in produits:
            try:
                produits[produit_id] = get_produit_scoped(
                    chantier.company, produit_id)
            except (TypeError, ValueError):
                produits[produit_id] = None
        lignes.append((rangee.get('designation'), rangee.get('quantite'),
                       produits.get(produit_id), None))
    return lignes


def puissance_de_l_acte(chantier):
    """``(kwc, a_renseigner)``.

    Panneaux vendus × puissance unitaire, sinon l'étude du devis accepté,
    sinon ``(None, True)``. ``Installation.puissance_installee_kwc`` n'est pas
    lue quand le chantier a un devis : elle peut porter la taille SOUHAITÉE du
    prospect. Sans devis, elle n'a pu être que saisie sur le chantier : elle
    fait foi. ``(None, False)`` : la vente ne comporte aucun panneau."""
    devis = getattr(chantier, 'devis', None)
    if devis is None:
        kwc = getattr(chantier, 'puissance_installee_kwc', None)
        return kwc, kwc is None
    from apps.ventes.selectors_puissance import (
        puissance_de_l_etude, puissance_des_lignes,
    )
    lignes = _lignes_du_chantier(chantier)
    kwc, a_des_panneaux = puissance_des_lignes(lignes, devis)
    if kwc is None:
        kwc = puissance_de_l_etude(devis)
    return kwc, kwc is None and (a_des_panneaux or not lignes)

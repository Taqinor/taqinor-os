"""Pièces d'un ticket SAV — LA liste commune à la facture et au devis de
réparation (ACSV53). Module à part : ``services.py`` est un fichier mur."""


def pieces_facturables(ticket):
    """Pièces saisies sur le ticket, puis lignes de la fiche d'intervention
    appliquées au stock (``.produit`` / ``.quantite``)."""
    from apps.installations.selectors import consommations_appliquees_du_ticket

    return list(ticket.pieces.select_related('produit')) + (
        consommations_appliquees_du_ticket(ticket.company, ticket.id))


def lignes_devis_reparation(ticket):
    """Lignes pré-remplies du devis de réparation, au prix de VENTE catalogue
    (jamais ``prix_achat``). Sans prix de vente, la ligne reste visible à 0 et
    le dit."""
    lignes = []
    for piece in pieces_facturables(ticket):
        produit = piece.produit
        prix = produit.prix_vente or 0
        lignes.append({
            'produit_id': produit.id,
            'designation': (produit.nom if prix
                            else f'{produit.nom} (prix à compléter)'),
            'quantite': piece.quantite,
            'prix_unitaire': prix,
        })
    return lignes

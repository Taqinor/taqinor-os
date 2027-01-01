"""Pièces d'un ticket SAV — LA liste commune à la facture et au devis de
réparation (ACSV53). Module à part : ``services.py`` est un fichier mur."""
from . import activity

MAIN_OEUVRE = "Main-d'œuvre"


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
    if main_oeuvre_couverte(ticket):
        return lignes
    return lignes + [ligne_main_oeuvre(ticket)]


def main_oeuvre_couverte(ticket):
    """D3 — un responsable l'a décidée « couverte » : rien à chiffrer."""
    from .couverture import COUVERT, couverture_ticket

    return any(ligne['ligne'] == 'main_oeuvre' and ligne['decide_le']
               and ligne['verdict'] == COUVERT
               for ligne in couverture_ticket(ticket)['lignes'])


def ligne_main_oeuvre(ticket):
    """XS-F12 — la main-d'œuvre du devis : le temps relevé, SANS prix (l'envoi
    d'un brouillon portant une ligne à 0 est refusé par les ventes). Temps
    inconnu : aucune durée écrite, jamais « 0 h »."""
    heures = ticket.heures_main_oeuvre
    duree = ''
    if heures:
        texte = f'{heures:.2f}'.rstrip('0').rstrip('.').replace('.', ',')
        duree = f' — temps relevé : {texte} h'
    return {'produit_id': None,
            'designation': f'{MAIN_OEUVRE}{duree} — à chiffrer',
            'quantite': 1, 'prix_unitaire': 0}


def noter_devis_cree(ticket, devis, user):
    """Historique du ticket à la création du devis de réparation. Les ventes
    écartent une ligne sans article : la main-d'œuvre absente est réclamée."""
    note = f'Devis de réparation {devis.reference} créé (brouillon)'
    presente = any(li.designation.startswith(MAIN_OEUVRE)
                   for li in devis.lignes.all())
    if not presente and not main_oeuvre_couverte(ticket):
        note += f" — à ajouter à la main : {ligne_main_oeuvre(ticket)['designation']}"
    activity.log_note(ticket, user, note)

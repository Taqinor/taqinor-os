"""« Est-ce une prestation ? » : LA définition, une propriété du produit.

Une prestation (installation, transport, suivi, main-d'œuvre) n'est JAMAIS du
matériel : elle n'a pas de stock, ne se commande pas à un fournisseur, ne se
charge pas dans un camion et ne bloque pas une pose. Lue à la source du besoin
(``services.compute_besoin_materiel``) et, dans ``installations``, par la carte,
l'écran Matériel et la liste de préparation du terrain.

Module à part car ``selectors.py`` est un fichier mur
(``scripts/check_forme_code.py``). Lecture seule, aucune requête ici.
"""
#: Rôles de devis (``core.product_roles.ROLES_DEVIS``) qui sont des prestations.
ROLES_PRESTATION = ('installation', 'transport', 'suivi')


def est_prestation(produit, nature=None):
    """La fiche d'abord : nature gelée de la nomenclature (``nature``) ou
    catégorie de type ``service``, puis le rôle DÉCLARÉ ; le nom seulement en
    dernier recours, par le classifieur du devis
    (``core.product_roles.role_effectif``). ``produit`` avec sa catégorie
    chargée (``select_related('categorie')``) ; ``None`` = ligne libre."""
    from apps.ventes.selectors import classer_produit_nom
    from core.product_roles import role_effectif
    type_equipement = getattr(
        getattr(produit, 'categorie', None), 'type_equipement', None)
    if 'service' in (nature, type_equipement):
        return True
    if produit is None:
        return False
    role, _source = role_effectif(
        role_devis=produit.role_devis, type_equipement=type_equipement,
        nom=produit.nom, classer_nom=classer_produit_nom)
    return role in ROLES_PRESTATION


def sans_prestations(produits, bom):
    """``produits`` (``{id: produit}``) sans les prestations. ``bom`` : la
    nomenclature gelée du chantier, dont la ``nature`` ``service`` compte aussi
    (gelée avant un reclassement du produit)."""
    geles = {ligne.get('produit_id') for ligne in bom or ()
             if isinstance(ligne, dict) and ligne.get('nature') == 'service'}
    return {pk: produit for pk, produit in produits.items()
            if pk not in geles and not est_prestation(produit)}

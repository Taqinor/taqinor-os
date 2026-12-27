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

#: Familles de catégorie GÉNÉRIQUES (``Categorie.TypeEquipement``) : elles ne
#: disent pas ce qu'est l'article. « accessoire » reçoit tout le petit matériel
#: (et, dans le jeu de démonstration, « Installation » et « Transport ») ;
#: « protection » est la catégorie fourre-tout du catalogue semé
#: (``seed_catalogue.classify_categorie``). Une catégorie absente ou non typée
#: est générique aussi. Toute autre famille est précise.
FAMILLES_GENERIQUES = ('accessoire', 'protection')


def est_prestation(produit, nature=None, designation='', devis=None):
    """Du plus sûr au moins sûr : le rôle DÉCLARÉ de la fiche (un rôle de
    matériel l'emporte toujours) ; la nature gelée de la nomenclature
    (``nature``) ou la catégorie de type ``service`` ; une famille PRÉCISE
    (panneau, onduleur, câble, pompe…), qui est du matériel quel que soit le
    nom ; enfin, famille générique ou absente, le NOM, par le classifieur du
    devis (``classer_produit_nom``), jamais une seconde liste de mots.

    ``produit`` avec sa catégorie chargée (``select_related('categorie')``) ;
    ``None`` = ligne libre, reconnue à sa ``designation``. ``devis`` — celui de l'acte
    rendu au client (``classer_produit_nom``) ; absent, la règle du jour."""
    from apps.ventes.selectors import classer_produit_nom
    from core.product_roles import role_declare
    declare = role_declare(getattr(produit, 'role_devis', None))
    if declare:
        return declare in ROLES_PRESTATION
    famille = getattr(getattr(produit, 'categorie', None), 'type_equipement', None)
    if 'service' in (nature, famille):
        return True
    if famille and famille not in FAMILLES_GENERIQUES:
        return False
    nom = designation if produit is None else produit.nom
    return classer_produit_nom(nom or '', devis) in ROLES_PRESTATION


def sans_prestations(produits, bom):
    """``produits`` (``{id: produit}``) sans les prestations. ``bom`` : la
    nomenclature gelée du chantier, dont la ``nature`` ``service`` compte aussi
    (gelée avant un reclassement du produit)."""
    geles = {ligne.get('produit_id') for ligne in bom or ()
             if isinstance(ligne, dict) and ligne.get('nature') == 'service'}
    return {pk: produit for pk, produit in produits.items()
            if not est_prestation(produit, 'service' if pk in geles else None)}

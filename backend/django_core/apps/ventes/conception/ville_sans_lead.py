"""R11-20 — la ville d'un devis SANS lead ni calepinage.

Elle vient du champ « Ville » du générateur, sinon du client choisi (la ville de
sa fiche, sinon son adresse quand elle nomme UNE seule ville connue). Jamais
devinée ; la société vient toujours de l'appelant, jamais du corps.
"""
from apps.crm.selectors import get_company_client, site_du_client
from apps.parametres.pvgis_profils import (
    PRODUCTIBLE_MENSUEL_VILLE, ancre_de_reference, ancre_de_reference_adresse,
)
from apps.parametres.villes_resolution import nom_canonique


def villes_du_moteur():
    """Les villes de la table de production, sous leur nom d'affichage (la liste
    du champ « Ville » : une seule source, la table elle-même)."""
    return sorted(nom_canonique(cle) for cle in PRODUCTIBLE_MENSUEL_VILLE)


def ville_du_client(client):
    """La ville de calcul d'un client, ou ``''``."""
    ville = site_du_client(client)['ville']
    if ville and ancre_de_reference(ville):
        return ville
    ancre = ancre_de_reference_adresse(getattr(client, 'adresse', '') or '')
    return nom_canonique(ancre['cle']) if ancre else ''


def completer_la_ville(company, client_id, entrees):
    """``(entrees, trouvé)`` : les valeurs tapées, complétées de la ville du
    client quand le champ « Ville » est vide ; ``trouvé`` faux pour un client
    d'une autre société (ou inconnu)."""
    if not client_id:
        return entrees, True
    client = get_company_client(company, client_id)
    if client is None:
        return entrees, False
    if str(entrees.get('ville') or '').strip():
        return entrees, True
    ville = ville_du_client(client)
    return (dict(entrees, ville=ville) if ville else entrees), True

"""R11-20 — la ville d'un devis SANS lead ni calepinage.

Elle vient du champ « Ville » du générateur, sinon du client choisi (la ville de
sa fiche, sinon son adresse quand elle nomme UNE seule ville connue). Jamais
devinée ; la société vient toujours de l'appelant, jamais du corps.
"""
from apps.crm.selectors import get_company_client, ville_de_calcul_du_client
from apps.parametres.pvgis_profils import (
    PRODUCTIBLE_MENSUEL_VILLE,
)
from apps.parametres.villes_resolution import nom_canonique
from apps.ventes.domain.composition import avertissement_phase_supposee_triphasee
from apps.ventes.domain.resolution_catalogue import PHASES


def villes_du_moteur():
    """Les villes de la table de production, sous leur nom d'affichage (la liste
    du champ « Ville » : une seule source, la table elle-même)."""
    return sorted(nom_canonique(cle) for cle in PRODUCTIBLE_MENSUEL_VILLE)


def phase_tapee(lead, corps):
    """Sans lead, les phases saisies à l'écran (``monophase``/``triphase``), sinon ``None``."""
    phase = corps.get('phase')
    return phase if lead is None and phase in PHASES else None


def nommer_le_champ_de_l_ecran(lead, avertissements):
    """Sans lead, l'avertissement de raccordement nomme le champ du générateur."""
    if lead is not None:
        return avertissements
    de_la_fiche = avertissement_phase_supposee_triphasee()
    de_l_ecran = de_la_fiche.replace(
        'renseignez le raccordement sur la fiche',
        'choisissez « Phases du compteur » sur cet écran')
    return [de_l_ecran if texte == de_la_fiche else texte
            for texte in avertissements]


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
    ville = ville_de_calcul_du_client(client)
    return (dict(entrees, ville=ville) if ville else entrees), True


def dire_le_lieu(sortie, tapees, completees, demande):
    """Ce que le générateur affiche sans lead. Sur ``demande`` (clé ``lieu`` du
    corps) : la liste du champ « Ville » et la ville prise au client quand le
    champ est vide (``''`` sinon). Un refus de lieu porte toujours la liste."""
    villes = villes_du_moteur()
    if demande:
        du_client = '' if str(tapees.get('ville') or '').strip() else str(completees.get('ville') or '')
        sortie = dict(sortie, lieu={'villes': villes, 'ville_du_client': du_client})
    if (sortie.get('refus') or {}).get('champ') == 'ville':
        sortie['refus'] = dict(sortie['refus'], villes=villes)
    return sortie

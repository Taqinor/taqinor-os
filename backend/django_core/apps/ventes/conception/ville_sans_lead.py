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


def phase_a_respecter(lead, corps):
    """Le raccordement que « Auto-remplir » respecte : avec un lead, celui de sa fiche (à défaut
    des Saisies électriques de son calepinage) — D-VENTES-12, la même lecture que l'aperçu libre et
    le devis automatique ; sans lead, les phases saisies à l'écran. ``None`` quand rien ne le dit :
    un triphasé SUPPOSÉ n'en est pas un."""
    if lead is None:
        phase = corps.get('phase')
        return phase if phase in PHASES else None
    from apps.ventes.domain.taille import phase_et_isolement_pour_composer, phrase_phase_supposee
    return None if phrase_phase_supposee(lead) else phase_et_isolement_pour_composer(lead)[0]


def raccordement_dit(lead, phase, hors_reseau, lignes):
    """D-VENTES-12 — ce qu'il faut DIRE du raccordement : monophasé supposé faute de le connaître (le
    triphasé supposé est déjà dit par la composition), ou phase lue dans le calepinage."""
    from apps.ventes.domain.catalogue import _est_triphase
    from apps.ventes.domain.creation_auto_residentiel import LIBELLES_PHASE, TEXTE_PHASE_DU_CALEPINAGE
    from apps.ventes.domain.taille import phase_du_calepinage
    if hors_reseau:
        return []
    if phase:
        return ([TEXTE_PHASE_DU_CALEPINAGE % LIBELLES_PHASE[phase]]
                if lead is not None and phase_du_calepinage(lead) else [])
    onduleurs = [ligne['designation'] for ligne in lignes if str(ligne['role']).startswith('onduleur')]
    if not onduleurs or any(_est_triphase(nom) for nom in onduleurs):
        return []
    return ['Raccordement non renseigné : monophasé supposé, onduleur MONOPHASÉ retenu. Vérifiez '
            "l'abonnement du client et %s." % (
                'choisissez « Phases du compteur » sur cet écran' if lead is None
                else 'renseignez le raccordement sur la fiche')]


def nommer_le_champ_de_l_ecran(lead, avertissements):
    """Sans lead, l'avertissement de raccordement nomme le champ du générateur."""
    if lead is not None:
        return avertissements
    de_la_fiche = avertissement_phase_supposee_triphasee()
    return [avertissement_phase_supposee_triphasee(sans_lead=True) if texte == de_la_fiche else texte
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

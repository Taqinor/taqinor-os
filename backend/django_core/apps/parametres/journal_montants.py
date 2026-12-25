"""D-CHL5-65 : qui lit les lignes de montant dans les journaux des réglages.

UNE règle pour toutes les sorties (journal des Paramètres, Rapports, journal
d'activité général) : la commission, la récompense de parrainage et le prix
cible ne s'y lisent que par un Directeur (``core.passe_outre.est_directeur``),
même pour qui a « Voir le journal ». La liste des champs est celle qui ferme
déjà l'écran des Paramètres (``montants_reglages.CHAMPS_ADMINISTRATEUR``).

Une ligne fermée est ABSENTE (ni nom, ni date, ni compte) : une ligne vide
dirait déjà que la valeur a changé."""
from core.passe_outre import est_directeur

from .montants_reglages import CHAMPS_ADMINISTRATEUR

#: Aucun réglage de la société ne porte aujourd'hui un coût, un prix d'achat ou
#: une marge d'argent ; ``tests_journal_montants.py`` refuse qu'il en arrive un
#: sans qu'il soit rangé ici.
CHAMPS_JOURNAL_DIRECTEUR = CHAMPS_ADMINISTRATEUR


def champs_fermes(user):
    """Les champs de réglage dont ``user`` ne lit pas l'historique."""
    return frozenset() if est_directeur(user) else CHAMPS_JOURNAL_DIRECTEUR


def lignes_lisibles(lignes, user):
    """``lignes`` (``SettingsAuditLog``) sans celles que ``user`` n'a pas à
    lire, quelle que soit leur section (écran ou import de configuration).
    À poser AVANT tout compte, filtre, tri ou découpe."""
    fermes = champs_fermes(user)
    return lignes.exclude(field__in=sorted(fermes)) if fermes else lignes

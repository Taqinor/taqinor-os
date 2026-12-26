"""Écritures du parc d'outillage pour les autres apps (chantiers) : le statut
et l'emplacement d'un outil ne changent que par ces fonctions."""


def sortir_outil(outil):
    """L'outil part en intervention : il n'a plus d'emplacement au dépôt."""
    outil.statut = type(outil).Statut.EN_INTERVENTION
    outil.emplacement = None
    outil.save(update_fields=['statut', 'emplacement'])


def remettre_outil(outil, emplacement):
    """L'outil redevient disponible à ``emplacement`` (``None`` = inconnu)."""
    outil.statut = type(outil).Statut.DISPONIBLE
    outil.emplacement = emplacement
    outil.save(update_fields=['statut', 'emplacement'])


def garder_sorti(outil):
    """Retour confirmé sans l'outil : il reste « En intervention »."""
    outil.statut = type(outil).Statut.EN_INTERVENTION
    outil.save(update_fields=['statut'])

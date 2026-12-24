"""Critique adverse du serveur, tour 4 — LA garde « acompte avant pose »,
appelée par toutes les voies qui datent une pose : le formulaire d'une
intervention (création, PATCH), ``confirmer-rdv``, l'agenda, la
replanification de masse, le ticket SAV et la récurrence.

Ce qui la lève : le motif écrit par le bureau (``motif_override_acompte``, lu
du corps par la vue qui en a un, noté au fil du chantier) ; à défaut, le
passe-outre du Directeur (en-tête commun, inscrit au journal). La règle
elle-même reste ``services.verifier_gate_acompte_planification``."""
from core import passe_outre

EFFET = ("La pose sera datée avant l'encaissement de l'acompte ; ce "
         "passe-outre sera inscrit au journal.")
GESTE = "Pose datée avant l'encaissement de l'acompte"


def raison(installation, type_intervention, jour):
    """La phrase du refus pour une POSE DATÉE sur ce chantier, ou ``None``."""
    from .models import Intervention
    from .services import verifier_gate_acompte_planification
    if installation is None or not jour or (
            type_intervention != Intervention.Type.POSE):
        return None
    return verifier_gate_acompte_planification(installation)


def garder(installation, type_intervention, jour, request=None, motif='',
           user=None):
    """Refuse (409 ``date_prevue``) une pose datée avant l'acompte ; le
    ``motif`` du bureau la lève (note au fil), le Directeur la passe outre."""
    from . import activity
    phrase = raison(installation, type_intervention, jour)
    if not phrase:
        return
    if motif:
        activity.log_note(
            installation, user or getattr(request, 'user', None),
            f'Intervention de pose planifiée sans acompte — motif : {motif}')
        return
    passe_outre.franchir(
        {'date_prevue': [phrase]}, request=request, user=user,
        objet=installation, geste=GESTE, effet=EFFET)


def garder_premiere_date(intervention, jour, request=None):
    """Une pose SANS date qui en reçoit une par un report (``confirmer-rdv``,
    agenda, replanification de masse) : même règle que le PATCH de la fiche
    (ACSV12 — déplacer une pose déjà datée n'est pas rejugé)."""
    if getattr(intervention, 'date_prevue', None) is None:
        garder(getattr(intervention, 'installation', None),
               intervention.type_intervention, jour, request)

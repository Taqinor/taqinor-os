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


SORTIE = " Encaissez l'acompte, ou demandez au Directeur de passer outre."


def memoriser_requete(request):
    """Rend le corps de la requête lisible par une garde appelée depuis un
    service (qui ne reçoit pas la requête de la vue)."""
    brut = getattr(request, '_request', None)
    if brut is not None:
        brut.requete_drf = request


def motif_passe_outre(request=None):
    """Le motif écrit dans le dialogue de passe-outre (``motif_passe_outre``,
    corps) ; vide quand la voie ne l'a pas rendu lisible."""
    from core import audit_registry

    from .regles_etape import motif_du_saut
    requete = request if request is not None else audit_registry.current_request()
    return motif_du_saut(getattr(requete, 'requete_drf', requete))


def refus(raisons, request=None, user=None, sortie=False, effet=EFFET):
    """Le 409 ``date_prevue``. ``sortie`` (voie sans motif du bureau) : à qui
    n'est pas Directeur, la phrase DIT quoi faire, avec ``droit_manquant``."""
    corps = {'date_prevue': list(raisons)}
    if sortie and not passe_outre.est_directeur(
            passe_outre._utilisateur(request, user)):
        corps = {'date_prevue': [raisons[0] + SORTIE, *raisons[1:]],
                 'code': 'droit_manquant'}
    return passe_outre.refus(corps, request, user, effet=effet)


def tracer(installation, request=None, user=None):
    """Le passe-outre du Directeur au journal, AVEC le motif qu'il a écrit."""
    passe_outre.tracer(installation, GESTE, request=request, user=user,
                       motif=motif_passe_outre(request) or None)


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
    if not passe_outre.accorde(request, user):
        raise refus([phrase], request, user)
    tracer(installation, request, user)

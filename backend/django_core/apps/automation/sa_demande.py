"""L5 accueil (H7) — le Directeur décide SA propre demande : permis, avec un
motif écrit, tracé « Passe-outre du directeur ». La même garde sert la boîte
d'approbations et les routes directes des automatisations : aucune porte ne
saute le motif."""
from core import passe_outre
from core.conflit_etat import ConflitEtat

MOTIF_SA_DEMANDE = (
    "C'est votre propre demande : une autre personne la décide d'habitude.")
# Le dialogue commun présente le motif comme facultatif : ici il ne l'est pas.
EFFET_SA_DEMANDE = 'Le motif est obligatoire : sans lui, rien ne se décide.'
MOTIF_PASSE_OUTRE_REQUIS = (
    'Écrivez pourquoi vous décidez votre propre demande.')


class MotifRequis(ValueError):
    """L'accord est là, le motif manque."""


class AccordRequis(ConflitEtat):
    """Le 409 marqué que le Directeur reçoit sur sa propre demande."""


def exiger_accord(request, user):
    """L'accord de passe-outre : l'en-tête, puis un motif écrit."""
    if not passe_outre.accorde(request, user):
        raise AccordRequis(passe_outre.marquer(
            {'detail': MOTIF_SA_DEMANDE}, request, user,
            effet=EFFET_SA_DEMANDE))
    if not passe_outre.motif_ecrit(request):
        raise MotifRequis(MOTIF_PASSE_OUTRE_REQUIS)


def tracer_decision(objet, approuvee, request, user):
    passe_outre.tracer(
        objet, 'décision de sa propre demande '
        f"({'approuvée' if approuvee else 'refusée'})",
        request=request, user=user)

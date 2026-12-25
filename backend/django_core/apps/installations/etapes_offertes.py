"""Les étapes offertes à CE compte sur la fiche d'un chantier.

L'écran affiche cette liste, il ne la recalcule pas. Aucune règle n'est écrite
ici : chaque statut est soumis aux gardes que joue le PATCH ``statut`` —
``services.raison_machine_etats`` (entonnoir de la société compris),
``regles_etape.trajet``, ``regles_etape.passage_manuel_sans_bon``,
``services.verifier_reouverture_cloture`` et ``core.passe_outre``.

Les conditions qui portent leur propre motif (acompte à encaisser, étape
bloquante, site professionnel) ne retirent pas l'étape : c'est leur refus qui
dit quoi faire. Lecture seule."""
from core import passe_outre

from . import regles_etape, services
from .models import Installation


def _reouverture(installation, statut, user):
    """Rouvrir un clôturé : le verrou AUD326, motif supposé écrit (il est
    demandé par l'écran, ``motif_reouverture``)."""
    if services.verifier_reouverture_cloture(installation, statut, user, 'motif'):
        return None
    return {'statut': str(statut), 'passe_outre': True, 'motif_reouverture': True}


def _etape(installation, statut, directeur, ordre):
    """L'étape telle qu'elle est offerte au compte, ou None."""
    if services.raison_machine_etats(installation, statut, ordre):
        # Refusé : seul un trajet de plusieurs rangs se passe outre.
        franchissable = bool(regles_etape.trajet(installation, statut, ordre)[0])
    elif regles_etape.passage_manuel_sans_bon(installation, statut):
        franchissable = True
    else:
        return {'statut': str(statut), 'passe_outre': False, 'motif_reouverture': False}
    if not (franchissable and directeur):
        return None
    return {'statut': str(statut), 'passe_outre': True, 'motif_reouverture': False}


def etapes_offertes(installation, user):
    """``[{statut, passe_outre, motif_reouverture}]`` dans l'ordre canonique,
    sans l'étape actuelle. ``passe_outre`` : le serveur répondra 409 marqué,
    que le Directeur confirme. Vide pour un chantier annulé, un statut hors
    entonnoir ou un compte non connecté."""
    actuel = Installation.canonical_statut(installation.statut)
    if (getattr(installation, 'annule', False)
            or actuel not in Installation.STATUT_ORDER
            or not getattr(user, 'is_authenticated', False)):
        return []
    cibles = [s for s in Installation.STATUT_ORDER if s != actuel]
    if actuel == Installation.Statut.CLOTURE:
        offertes = [_reouverture(installation, s, user) for s in cibles]
    else:
        directeur = passe_outre.est_directeur(user)
        ordre = services._ordre_statuts_effectif(installation.company)
        offertes = [_etape(installation, s, directeur, ordre) for s in cibles]
    return [e for e in offertes if e]

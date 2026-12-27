"""Démarrage d'un suivi depuis la fiche : ce que la vue n'a pas à savoir.

``LeadCadenceActionsMixin`` (``cadence_lead_views.py``) lit la requête et rend
la réponse ; le choix du devis cité par un suivi « après devis », la
confirmation d'un remplacement et la lecture du lot de placement vivent ici.
Rien n'est écrit par ces fonctions : elles lisent et disent quoi demander.

Imports à la demande, comme dans la vue d'origine : ``cadence_plan`` et
``cadence_placement`` ne sont chargés qu'à l'appel.
"""
from apps.parametres.models_relance import Cadence
from .models import RelanceEtape

#: Valeurs lues comme « oui » dans le corps d'une requête de démarrage.
OUI = (True, 'true', 'True', '1', 1)


class DevisHorsRelance(Exception):
    """Le ``devis`` demandé n'est pas un devis envoyé de la fiche, en attente
    de réponse : la vue en fait son 404."""


def devis_pour_relance(lead, cadence, donnees):
    """CAD55 — le devis que le suivi « après devis » citera.

    Rend ``(devis, questions, erreurs)``. Un plan après-devis déjà OUVERT est
    renvoyé tel quel (idempotence MRY5, inchangée) : aucune question, et
    jamais un second plan à côté. SUIVI E1 (30/09/2026) — un plan ouvert = un
    BARREAU du protocole : une étape de visite ouverte (même cadence) ne
    l'est pas. Lève ``DevisHorsRelance`` si le devis demandé n'est pas un
    devis envoyé de la fiche."""
    from .cadence_plan import (
        MESSAGE_RELANCE_PLUSIEURS_DEVIS,
        MESSAGE_RELANCE_SANS_DEVIS,
        choix_devis_relance,
        devis_envoyes_pour_relance,
    )
    from .cadence_reperes import q_visite
    questions, erreurs = {}, {}
    devis = None
    if cadence == Cadence.APRES_DEVIS and not lead.relance_etapes.filter(
            cadence=Cadence.APRES_DEVIS,
            statut=RelanceEtape.Statut.A_FAIRE,
    ).exclude(q_visite()).exists():
        envoyes = devis_envoyes_pour_relance(lead)
        devis_id = donnees.get('devis')
        if devis_id not in (None, ''):
            devis = next(
                (d for d in envoyes if str(d.pk) == str(devis_id)), None)
            if devis is None:
                raise DevisHorsRelance()
        elif len(envoyes) == 1:
            devis = envoyes[0]
        elif len(envoyes) > 1:
            questions['devis_a_choisir'] = {
                'choix': choix_devis_relance(envoyes),
                'propose': envoyes[0].pk}
            erreurs['devis'] = [MESSAGE_RELANCE_PLUSIEURS_DEVIS]
        elif donnees.get('sans_devis_confirme') not in OUI:
            questions['sans_devis'] = True
            erreurs['devis'] = [MESSAGE_RELANCE_SANS_DEVIS]
    return devis, questions, erreurs


def remplacement_a_confirmer(lead, cadence, devis, confirme, questions, erreurs):
    """CAD51 — ce que ce démarrage ARRÊTERAIT, lu sans rien écrire.

    Rend ``(apercu, message, messages)`` et ajoute à ``questions`` et
    ``erreurs`` la demande de confirmation quand elle manque. ``messages``
    porte les phrases du refus, dans l'ordre : le remplacement, puis le
    devis."""
    from .cadence_plan import (
        apercu_remplacement_cadence,
        message_remplacement_cadence,
    )
    apercu = apercu_remplacement_cadence(lead, cadence, devis=devis)
    message = message_remplacement_cadence(apercu) if apercu else ''
    messages = []
    if apercu is not None and not confirme:
        questions['remplacement'] = apercu
        erreurs['confirmer_remplacement'] = [message]
        messages.append(message)
    messages.extend(erreurs.get('devis', []))
    return apercu, message, messages


def limite_du_lot_de_placement(donnees):
    """ERR-ENF11-FUZZ-CRM — ``limite`` est un ENTIER JSON (schéma) : absente
    = lot par défaut ; ``null``, une chaîne ou un booléen (`bool` est un
    `int` en Python : `{"limite": true}` passerait pour un lot de 1) sont
    refusés au lieu d'être lus comme le défaut. Rend l'entier admis, ou
    ``None`` quand la valeur est refusée (hors de 1..``PLACEMENT_LOT_MAX``
    comprise) : la vue en fait son 400."""
    from .cadence_placement import PLACEMENT_LOT_DEFAUT, PLACEMENT_LOT_MAX
    if 'limite' not in donnees:
        limite = PLACEMENT_LOT_DEFAUT
    else:
        limite = donnees.get('limite')
        if isinstance(limite, bool) or not isinstance(limite, int):
            limite = None
    if limite is None or not 1 <= limite <= PLACEMENT_LOT_MAX:
        return None
    return limite

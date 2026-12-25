"""CADV128 (fondateur 12/12/2026, « visite d'abord, signature après ») — la clé
ADDITIVE ``visite_client`` de ``proposal_data`` (contrat
``proposal_data.json::ajout_cadv127_visite_client``).

``signature_ouverte`` est calculée À LA LECTURE (les devis déjà envoyés
suivent, règle du 05/12) et c'est LA règle que la garde de signature
(CADV132, ``signature_views``) relit : jamais une seconde formulation.
L'état de la visite vient du crm (``cadence_selectors.etat_visite_client``),
lu par import paresseux du module propriétaire, jamais ses modèles.
"""
import logging

logger = logging.getLogger(__name__)

#: L'état servi quand rien n'est lisible (devis sans lead, lecture en échec).
ETAT_A_DEMANDER = {'etat': 'a_demander', 'date_prevue': None,
                   'heure_debut': None}


def signature_ouverte(devis):
    """Le client peut-il signer CE devis en ligne maintenant ?

    Vrai quand la case « Devis final » est enregistrée, quand le devis n'est
    pas « envoyé » (accepté : ses avenants ; brouillon, refusé, expiré : les
    autres gardes disent pourquoi), ou quand ses étapes n'annoncent pas la
    visite avant la signature (agricole, devis signé électroniquement avant le
    retrait des coupures — ``drapeaux_visite_avant_signature``)."""
    from ..domain.regles_calcul import drapeaux_visite_avant_signature
    from ..models import Devis
    from ..quote_engine.options_pdf import devis_final_enregistre
    if devis_final_enregistre(devis) or devis.statut != Devis.Statut.ENVOYE:
        return True
    return not drapeaux_visite_avant_signature(devis).get('visite_avant_signature')


def _heure(valeur):
    """``HH:MM`` (une heure ``time`` ou un texte ``HH:MM[:SS]``), sinon None."""
    if not valeur:
        return None
    if hasattr(valeur, 'strftime'):
        return valeur.strftime('%H:%M')
    return str(valeur)[:5]


def _etat_visite(devis):
    lead = getattr(devis, 'lead', None)
    if lead is None:
        return dict(ETAT_A_DEMANDER)
    try:
        from apps.crm.cadence_selectors import etat_visite_client
        lu = etat_visite_client(lead)
    except Exception:  # noqa: BLE001 — la page se sert toujours (D-ENF22-BLE001)
        logger.warning('CADV128 : état de visite illisible (%s)',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return dict(ETAT_A_DEMANDER)
    planifiee = lu.get('etat') == 'planifiee'
    date_prevue = lu.get('date_prevue') if planifiee else None
    if date_prevue is not None and hasattr(date_prevue, 'isoformat'):
        date_prevue = date_prevue.isoformat()
    return {'etat': lu.get('etat') or 'a_demander',
            'date_prevue': date_prevue,
            'heure_debut': _heure(lu.get('heure_debut')) if planifiee else None}


def _jours_proposes(devis):
    """S2 — les jours que la page peut proposer (``domain.demande_visite``,
    la règle que la validation relit) ; ``[]`` si illisible (la page retombe
    alors sur son propre calcul)."""
    try:
        from ..domain.demande_visite import jours_proposes
        return jours_proposes(devis.company)
    except Exception:  # noqa: BLE001 — la page se sert toujours (D-ENF22-BLE001)
        logger.warning('S2 : jours proposés illisibles (%s)',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return []


def visite_client(devis):
    """``{etat, date_prevue, heure_debut, signature_ouverte, jours_proposes}``
    (contrat ``ajout_cadv127_visite_client``). Un devis sans lead :
    ``a_demander``."""
    return {**_etat_visite(devis), 'signature_ouverte': signature_ouverte(devis),
            'jours_proposes': _jours_proposes(devis)}


def modification_publique(etude_params):
    """APOD77 — ``{"date": iso}`` ou ``None`` ; jamais l'instantané ni son id."""
    marque = (etude_params or {}).get('modifie_apres_acceptation')
    date = marque.get('date') if isinstance(marque, dict) else None
    return {'date': date} if date else None

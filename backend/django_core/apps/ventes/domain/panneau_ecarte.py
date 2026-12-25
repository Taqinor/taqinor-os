"""D-ACAL-169 (rejeu 2) — POURQUOI un pan neuf ne part pas du panneau par défaut de la société.

Le calepinage pose d'office le module de la conception du lead (le devis du lead le chiffre) ; quand ce n'est pas le
panneau qui porte la pastille « Par défaut », la liste des panneaux le dit en une ligne. La raison est CELLE que le
devis automatique donne au même lead (``CompositionLignes.panneau_prefere_refuse`` : la composition, à la phase du
lead, refuse le couple panneau / onduleur), ou le motif du refus du panneau par défaut par la composition. Aucun
chiffre n'est inventé : les puissances sont celles des produits, la raison celle du moteur.

Rejeu 3 — la raison est RÉDIGÉE ici à partir des valeurs STRUCTURÉES du refus (``compatibilites`` : code du
contrôle, valeur mesurée, limite publiée, chaînes sur l'entrée), un modèle par sorte de refus, jamais recopiée du
diagnostic du moteur ; :func:`phrase_panneau_ecarte` est LA phrase de la liste des panneaux ET de l'alerte
``panneau_par_defaut`` du devis automatique. La sortie proposée est toujours un geste que le lecteur peut faire.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

__all__ = ['motif_depart_hors_panneau_par_defaut', 'RAISON_CONCEPTION', 'cause_du_refus', 'refus_du_couple',
           'phrase_panneau_ecarte']

#: Quand la composition retient le panneau par défaut mais que la conception du lead a été calculée avec un autre.
RAISON_CONCEPTION = 'la conception de ce lead est calculée avec ce module'
#: La sortie toujours possible : un autre panneau par défaut, ou un autre onduleur.
SORTIE = 'choisir un autre panneau par défaut ou un autre onduleur'
#: Seulement quand plusieurs chaînes partagent l'entrée fautive (une seule : le conseil serait impossible).
SORTIE_CHAINES = 'réduire le nombre de chaînes sur cette entrée, ' + SORTIE
_ISC = 'CH_ISC_CUMULE_HORS_SPECIFICATION'
_VOC = 'CH_VOC_FROID_AU_DESSUS_V_MAX'
_TENSION = ('CH_FENETRE_VIDE', _VOC, 'CH_VOC_FROID_AU_DESSUS_ORGANES_DC',
            'CH_VMP_FROID_AU_DESSUS_MPPT', 'CH_VMP_CHAUD_SOUS_MPPT',
            'CH_VMP_CHAUD_SOUS_DEMARRAGE', 'CH_LONGUEUR_IMPOSEE_HORS_PLAGE', 'CH_LONGUEUR_IMPOSEE_SUR_FENETRE_VIDE')


def _watt(valeur):
    valeur = float(valeur)
    return str(int(valeur)) if valeur.is_integer() else str(valeur).replace('.', ',')


def _chiffre(valeur, unite):
    from core.electrique.types import fr

    return '%s %s' % (fr(float(valeur), 1), unite)


def cause_du_refus(onduleur, refus):
    """``(cause, sortie)`` du refus d'un panneau par l'onduleur nommé ``onduleur``, rédigées des valeurs de
    ``refus`` (``compatibilites._refus_structures``) : courant au-dessus de la limite d'une entrée, tension hors de
    la plage, sinon une phrase générique vraie qui nomme l'onduleur."""
    refus = list(refus or [])
    premier = next((r for r in refus if r.get('code') == _ISC), None) or next(
        (r for r in refus if r.get('code') in _TENSION), None) or {}
    code, valeur, borne = premier.get('code'), premier.get('valeur'), premier.get('borne')
    chiffres = valeur is not None and borne is not None
    if code == _ISC and chiffres:
        chaines = int(premier.get('chaines_sur_entree') or 1)
        sujet = ('son courant' if chaines <= 1
                 else 'le courant de ses %d chaînes réunies sur une même entrée' % chaines)
        return ("%s (%s) dépasse ce qu'une entrée de l'onduleur « %s » accepte (%s)"
                % (sujet, _chiffre(valeur, 'A'), onduleur, _chiffre(borne, 'A')),
                SORTIE if chaines <= 1 else SORTIE_CHAINES)
    if code == _VOC and chiffres:
        return ("par grand froid, la tension de ses panneaux en série (%s) dépasse ce que l'onduleur « %s » "
                "supporte (%s)" % (_chiffre(valeur, 'V'), onduleur, _chiffre(borne, 'V')), SORTIE)
    if code in _TENSION:
        return ("la tension de ses panneaux en série ne tient pas dans la plage de l'onduleur « %s »" % onduleur,
                SORTIE)
    return "il ne se raccorde pas à l'onduleur « %s »" % onduleur, SORTIE


def refus_du_couple(panneau, retenu, coince):
    """Le refus STRUCTURÉ du panneau par défaut ``panneau`` (remplacé par ``retenu``) face au couple ``coince``
    (``(onduleur, verdict)`` de la composition) : ``{defaut, retenu, onduleur, cause, sortie}``."""
    onduleur, verdict = coince
    nom_onduleur = getattr(onduleur, 'nom', '') or '?'
    cause, sortie = cause_du_refus(nom_onduleur, verdict.get('refus'))
    return {'defaut': getattr(panneau, 'nom', '') or '?', 'retenu': getattr(retenu, 'nom', '') or '?',
            'onduleur': nom_onduleur, 'cause': cause, 'sortie': sortie}


#: MODULE — de quoi vient le module montré : d'un devis lié, ou de la conception seule.
SUJET_DEVIS, SUJET_CONCEPTION = 'Module du devis', 'Module de la conception'


def phrase_panneau_ecarte(refus, retenu=None, sujet=SUJET_DEVIS):
    """LA phrase au vendeur : « Module du devis : R. Le panneau par défaut (D) n'est pas retenu : cause. Pour en
    sortir : sortie. » — ``retenu`` (le module que l'écran montre) prime sur celui de la composition."""
    phrase = "%s : %s. Le panneau par défaut (%s) n'est pas retenu : %s." % (
        sujet, retenu or refus['retenu'], refus['defaut'], refus['cause'])
    return phrase + (' Pour en sortir : %s.' % refus['sortie'] if refus.get('sortie') else '')


def _phase_du_lead(company, lead_id):
    from apps.crm.selectors import get_company_lead
    from apps.ventes.domain.taille import phase_et_isolement_du_lead

    lead = get_company_lead(company, lead_id) if lead_id else None
    return phase_et_isolement_du_lead(lead)[0]


def motif_depart_hors_panneau_par_defaut(company, lead_id, watt_depart, nom_depart=None, devis_lie=True):
    """La phrase « Module du devis : <nom_depart>. Le panneau par défaut (<nom>) n'est pas retenu : … », ou ``None``
    (aucun panneau par défaut désigné, puissance du départ inconnue). Jamais une panne.
    MODULE : sans devis lié (``devis_lie=False``), la phrase commence par « Module de la conception »."""
    from apps.ventes.domain.etape_composer import (
        contexte_sonde_neuf, refus_du_panneau_par_defaut, reglages_de_composition)
    from apps.ventes.domain.panneau_defaut import panneau_auto_composition

    if company is None or not watt_depart:
        return None
    depart = nom_depart or '%s W' % _watt(watt_depart)
    sujet = SUJET_DEVIS if devis_lie else SUJET_CONCEPTION
    reglages = reglages_de_composition(company)
    auto = panneau_auto_composition(company, reglages=reglages)
    if not auto.designe:
        return '%s : %s. %s' % (sujet, depart, auto.motif) if auto.motif else None
    try:
        refus = refus_du_panneau_par_defaut(contexte_sonde_neuf(
            panneau=auto, company=company, reglages=reglages, phase=_phase_du_lead(company, lead_id)))
    except Exception:  # noqa: BLE001 — sonde illisible : la phrase sans la raison électrique (D-ENF22-BLE001)
        logger.warning('D-ACAL-169 : raison du panneau par défaut illisible pour %r', company, exc_info=True)
        refus = None
    if isinstance(refus, dict):
        return phrase_panneau_ecarte(refus, retenu=depart, sujet=sujet)
    return phrase_panneau_ecarte({'defaut': auto.nom or '%s W' % _watt(auto.watt), 'retenu': depart,
                                  'cause': RAISON_CONCEPTION}, sujet=sujet)

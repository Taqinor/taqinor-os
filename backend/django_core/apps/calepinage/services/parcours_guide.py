"""ACAL392 — l'ÉTAT du parcours guidé de l'atelier, calculé à chaque lecture.

Contrat ``contract_samples/calepinage_parcours_guide.json`` (ACAL386) : cinq
étapes (toit, panneaux, electrique, resultats, documents) et « ce qui manque »
regroupé par (``code``, ``cible``, message) avec ``nombre`` = lignes fusionnées.

LECTURE PURE : ni statut, ni version, ni écriture. Les ``avertissements`` de
``selectors.resultat_servi`` restent bruts pour leurs autres lecteurs ; ce
module ne fait que les REGROUPER d'après une table de motifs connus. Un motif
inconnu est gardé tel quel (code ``divers``, étape ``resultats``, gravité
``info``) — jamais perdu, jamais inventé.
"""
from __future__ import annotations

import re

__all__ = ['ETAPES', 'MOTIFS', 'etat_du_parcours', 'regrouper_manque']

ETAPES = ('toit', 'panneaux', 'electrique', 'resultats', 'documents')

#: Table des motifs connus : (code, regex insensible à la casse, étape,
#: onglet, champ, gravité). Premier motif qui correspond gagne. ``reglages`` =
#: écran /calepinage/reglages (réglage société).
MOTIFS = (
    ('norme_absente', r'aucune norme (?:électrique|electrique)',
     'electrique', 'reglages', 'norme', 'a_regler'),
    ('simulation_perimee', r'simulation périmée',
     'resultats', 'production', '', 'a_regler'),
    # ACAL1338 — les textes servis réécrits en phrases simples, l'ancienne forme gardée.
    ('production_non_simulee', r"production non simulée|production n'est pas encore calculée",
     'resultats', 'production', '', 'a_regler'),
    ('coefficients_non_sources', r'non sourcées?|températures habituelles supposées',
     'resultats', 'reglages', '', 'info'),
    ('ratio_dc_ac', r'ratio DC/AC',
     'electrique', 'verdict-electrique', 'ratio_dc_ac', 'a_regler'),
    ('acces_solaire_absent', r"accès solaire|ombre sur chaque panneau n'est pas encore calculée",
     'resultats', 'production', '', 'info'),
    # ACAL1623 — la phrase du rendement hors plage a SON code : l'étape Résultats la lit, jamais noyée dans « divers ».
    ('rendement_invraisemblable', r'hors de la plage vraisemblable',
     'resultats', 'reglages', '', 'info'),
    ('longueur_chaine', r'longueur de chaîne',
     'electrique', 'verdict-electrique', 'longueur_chaine', 'a_regler'),
)
_COMPILES = tuple((code, re.compile(motif, re.IGNORECASE), etape, onglet,
                   champ, gravite)
                  for code, motif, etape, onglet, champ, gravite in MOTIFS)


def _classer(message):
    for code, motif, etape, onglet, champ, gravite in _COMPILES:
        if motif.search(message):
            return code, etape, onglet, champ, gravite
    return 'divers', 'resultats', 'production', '', 'info'


def _message_du_controle(c):
    """Le texte d'une ligne : un message qui COMMENCE par un chiffre nu
    (« 2,27 pour 1,35 au plus ») est précédé du libellé du contrôle — jamais une
    valeur sans dire de quelle grandeur. Le ratio : LA phrase de ``ratio_devis``
    (rejeu L11 C5), la même que celle de « Prêt à envoyer ? »."""
    from .ratio_devis import phrase_du_ratio

    texte = c.get('cause') or c['valeur_texte']
    libelle = c.get('libelle')
    if c['code'] == 'ratio_dc_ac' and not c.get('cause'):
        return phrase_du_ratio(texte)
    if libelle and isinstance(texte, str) and texte[:1].isdigit():
        return '%s : %s' % (libelle, texte)
    return texte


def _lignes_des_controles(controles):
    """ACAL1539 — une ligne ``manque`` par contrôle électrique à régler : le
    MÊME compte que la pastille de « Prêt à envoyer ? »."""
    return [{'code': c['code'], 'message': _message_du_controle(c),
             'etape': 'electrique',
             'cible': {'onglet': c['cible']['onglet'],
                       'champ': c['cible']['champ']},
             'gravite': c['etat'], 'nombre': 1}
            for c in controles if c['etat'] in ('bloquant', 'a_regler')]


def regrouper_manque(avertissements, controles_electriques=None, layout=None):
    """Les avertissements bruts → ``manque[]`` sans deux lignes de même
    (``code``, ``cible``, message) ; ``nombre`` = lignes IDENTIQUES fusionnées. Ordre de
    première apparition ; deux messages différents ne sont jamais fusionnés.

    ACAL1539 — ``controles_electriques`` (ceux de « Prêt à envoyer ? »)
    donnés : ils REMPLACENT les avertissements de l'étape Électrique.

    T4-U1-023 — ``layout`` donné et porteur d'obstacles ou de voisins hauts :
    « accès solaire absent » devient ``ombres_non_mesurees`` (à régler), avec
    la phrase qui les nomme — jamais « aucune ombre signalée » sur un toit
    dont on SAIT qu'il porte de l'ombre."""
    from .ombrage_chaines import motif_ombres_non_mesurees

    ombres = motif_ombres_non_mesurees(layout) if layout is not None else None
    groupes = {}
    for brut in avertissements or ():
        message = str(brut or '').strip()
        if not message:
            continue
        code, etape, onglet, champ, gravite = _classer(message)
        if code == 'acces_solaire_absent' and ombres:
            code, message, gravite = 'ombres_non_mesurees', ombres, 'a_regler'
        if controles_electriques is not None and etape == 'electrique':
            continue
        # ACAL1623 — deux textes DIFFÉRENTS ne se fondent jamais en une ligne « × n » (la phrase du rendement
        # invraisemblable se perdait sous la première des « divers ») ; seuls des textes identiques se comptent.
        cle = (code, onglet, champ, message)
        if cle in groupes:
            groupes[cle]['nombre'] += 1
            continue
        groupes[cle] = {
            'code': code, 'message': message, 'etape': etape,
            'cible': {'onglet': onglet, 'champ': champ},
            'gravite': gravite, 'nombre': 1,
        }
    # N6 (lot 11) - une simulation périmée sert aussi « la production n'est pas encore calculée » : une seule cause,
    # un seul point à régler (le rail d'avant la visite de Résultats disait 2, l'écran et le Verdict 1).
    if any(cle[0] == 'simulation_perimee' for cle in groupes):
        for cle in [cle for cle in groupes if cle[0] == 'production_non_simulee']:
            del groupes[cle]
    return (_lignes_des_controles(controles_electriques or ())
            + list(groupes.values()))


def _etapes_du_parcours(*, toit_fait, modules, verdict, simule, perime,
                        devis_lie, electrique_a_regler=0, pompage=False):
    """Les cinq états, d'après des faits déjà lus (fonction PURE)."""
    panneaux_faits = bool(modules) and modules > 0
    panneaux = 'fait' if (toit_fait and panneaux_faits) else 'a_faire'
    if not panneaux_faits:
        electrique = 'a_faire'
    elif pompage:
        # Lot 11 - un pompage n'a ni onduleur ni chaines MPPT : le verdict d'onduleur n'existe pas (« indetermine »
        # n'est pas « en cours »). Seuls des points a regler (``controles_electriques`` rend ``[]``) la gardent ouverte.
        electrique = 'en_cours' if electrique_a_regler else 'fait'
    elif verdict in ('conforme', 'alerte') and not electrique_a_regler:
        # Lot 11 - des points a regler : jamais « fait ».
        electrique = 'fait'
    elif verdict == 'bloquant':
        electrique = 'bloque'
    else:
        electrique = 'en_cours'
    if perime:
        resultats = 'en_cours'
    elif simule:
        resultats = 'fait'
    else:
        resultats = 'a_faire'
    if devis_lie:
        documents = 'fait'
    else:
        documents = 'en_cours' if resultats == 'fait' else 'a_faire'
    etats = {'toit': 'fait' if toit_fait else 'a_faire', 'panneaux': panneaux,
             'electrique': electrique, 'resultats': resultats,
             'documents': documents}
    return [{'cle': cle, 'etat': etats[cle]} for cle in ETAPES]


def etat_du_parcours(calepinage):
    """``{etapes, manque}`` — la forme exacte du contrat ACAL386."""
    from ..selectors import resultat_servi
    from .electrique import TemperaturesInvalides, evaluation_electrique
    from .layout import layout_decrit_une_geometrie

    servi = resultat_servi(calepinage)
    pose = servi.get('pose') if isinstance(servi.get('pose'), dict) else {}
    modules = pose.get('total_modules')
    modules = modules if isinstance(modules, (int, float)) else 0
    from .pret_a_envoyer import _pompage

    pompage = _pompage(calepinage)
    verdict = 'indetermine'
    if modules > 0 and not pompage:  # Lot 11 - pas d'onduleur a evaluer pour un pompage
        try:
            verdict = evaluation_electrique(calepinage).get(
                'verdict', 'indetermine')
        except TemperaturesInvalides:
            verdict = 'indetermine'
    from .pret_a_envoyer import (
        agreger, controle_compatibilite, controles_electriques,
    )

    controles = agreger(calepinage, (controles_electriques,
                                     controle_compatibilite))['controles']

    etapes = _etapes_du_parcours(
        toit_fait=layout_decrit_une_geometrie(
            getattr(calepinage, 'roof_layout', None)),
        modules=modules, verdict=verdict, simule=bool(servi.get('simule')),
        perime=bool(servi.get('simulation_perimee')),
        devis_lie=getattr(calepinage, 'devis_id', None) is not None,
        pompage=pompage,
        electrique_a_regler=sum(
            1 for c in controles if c['etat'] in ('bloquant', 'a_regler')))
    # ACAL1539 — l'étape Électrique compte les lignes de la pastille (mêmes
    # producteurs que ``?etape=electrique`` de « Prêt à envoyer ? »).
    return {'etapes': etapes,
            'manque': regrouper_manque(
                servi.get('avertissements'), controles_electriques=controles,
                layout=getattr(calepinage, 'roof_layout', None) or {})}

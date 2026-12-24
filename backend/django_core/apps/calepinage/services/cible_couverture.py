"""ACAL835 — le plus petit nombre de panneaux qui atteint une COUVERTURE visée.

La couverture est celle du bilan horaire (règle COUV-AUTO,
``autoconsommation.bilan_autoconsommation`` → ``taux_couverture`` : la part
AUTOCONSOMMÉE de la consommation) — le SEUL calcul de la couverture. Elle croît
avec le nombre de panneaux (``min(charge, production)`` ne décroît jamais quand
la production monte) : une dichotomie sur 1..N0 suffit. La production de N
modules est celle de la série stockée × N ÷ N0 (``MENTION_HYPOTHESE``).
"""
from __future__ import annotations

import math

from . import autoconsommation as _bilan
from .balayage import BalayageInvalide
from .etapes import FACTEURS_KW, ORDRE_COLONNES_ENERGIE
from .etapes.autoconsommation import _ECART_KWC, TAUX_DE_LA_CONCEPTION, _taux_des_energies

MENTION_HYPOTHESE = (
    "production proportionnelle au nombre de modules ; l'ombrage propre à "
    "chaque module retiré n'est pas rejoué")
_EPSILON = 1e-9


def _couverture_pct(charge, production, nombre, n0):
    """Couverture (%) de ``nombre`` modules sur les ``n0`` posés."""
    bilan = _bilan.bilan_autoconsommation(
        charge, [p * nombre / n0 for p in production])
    return round(100.0 * bilan['taux_couverture'], 2)


def plus_petit_nombre_pour_couverture(charge, production, n0, cible_pct):
    """``{nombre_modules, couverture_pct, atteint, maximum}`` : le plus petit
    N de 1..n0 dont la couverture atteint ``cible_pct`` ; sinon
    ``atteint=False`` et le maximum (les n0 posés) dit ce qu'ils couvrent."""
    maximum = {'nombre_modules': n0,
               'couverture_pct': _couverture_pct(charge, production, n0, n0)}
    if maximum['couverture_pct'] + _EPSILON < cible_pct:
        return {'nombre_modules': None, 'couverture_pct': maximum[
            'couverture_pct'], 'atteint': False, 'maximum': maximum}
    bas, haut = 1, n0
    while bas < haut:
        milieu = (bas + haut) // 2
        if _couverture_pct(charge, production, milieu, n0) + _EPSILON >= cible_pct:
            haut = milieu
        else:
            bas = milieu + 1
    return {'nombre_modules': bas, 'atteint': True, 'maximum': maximum,
            'couverture_pct': _couverture_pct(charge, production, bas, n0)}


#: ACAL1917 — les états servis (vocabulaire du chiffrage : ``servi`` / ``omis``).
ETAT_SERVI, ETAT_OMIS = 'servi', 'omis'
MOTIF_KWC_POSE_INCONNU = ("La puissance de la pose est inconnue : choisissez le "
                          "module des pans pour calculer la part couverte.")
MOTIF_KWC_VISE_INCONNU = "Cette taille n'a pas de puissance en kWc : la part couverte ne se calcule pas."
MOTIF_SERIE_AU_JOUR = ("La série est agrégée au jour : le bilan horaire n'est "
                       'pas lisible. Passez la fenêtre météo à une année '
                       '(Réglages simulation) pour dimensionner par objectif.')
MOTIF_BATTERIE = "La batterie déplace l'énergie : la couverture visée n'est pas cherchée avec elle."
#: R101-PART — fenêtre météo de plusieurs années, taille autre que la pose : la phrase dit pourquoi
#: et le geste, en mots simples.
MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE = (
    "La simulation porte sur plusieurs années et ne garde que le total de chaque jour : la part "
    "couverte ne se calcule pas à cette taille. Elle est donnée pour la taille posée (étape "
    "Résultats). Pour la voir ici, passez la fenêtre météo à une année (Réglages simulation), puis "
    "relancez la simulation.")


def _couverture_du_socle(servi, serie, mesures, kwc):
    """ACAL1917 — LA part de la consommation couverte à ``kwc`` (COUV-AUTO, par
    :func:`_couverture_pct`) : la production stockée ramenée de la pose
    (``mesures['kwc']``) à ``kwc`` au prorata des kWc (``MENTION_HYPOTHESE``).
    ``{valeur, unite, etat, motif}`` : ``servi`` (en %, ``motif`` vide) ou
    ``omis`` (``valeur`` nulle, ``motif`` = le refus nommé de :func:`lire_socle`).
    Pur : une passe sur la série rangée, aucune lecture."""
    try:
        charge, production = lire_socle(servi, serie, (mesures or {}).get('modules'))
    except BalayageInvalide as refus:
        if str(refus) == MOTIF_SERIE_AU_JOUR:
            return _part_servie_a_la_pose(servi, serie, mesures, kwc)
        return _omis(str(refus))
    if not _positif(kwc):
        return _omis(MOTIF_KWC_VISE_INCONNU)
    kwc_pose = (mesures or {}).get('kwc')
    if not _positif(kwc_pose):
        return _omis(MOTIF_KWC_POSE_INCONNU)
    return {'valeur': _couverture_pct(charge, production, float(kwc), float(kwc_pose)),
            'unite': '%', 'etat': ETAT_SERVI, 'motif': ''}


def _part_servie_a_la_pose(servi, serie, mesures, kwc):
    """R101-PART — série agrégée au jour (fenêtre météo de plusieurs années) : le bilan horaire ne
    se relit pas, mais la simulation l'a calculé sur l'heure AVANT d'agréger. À la taille POSÉE,
    la part est LUE dans le bloc ``autoconsommation`` servi (celle de Résultats, aucun recalcul) ;
    la part PROPRE de la pose, jamais un taux de la conception (Relecture p2 B5 : relue sur les
    énergies du bloc quand il sert la conception). Toute autre taille : omise, la phrase dit quoi faire."""
    if not _positif(kwc):
        return _omis(MOTIF_KWC_VISE_INCONNU)
    kwc_pose = (mesures or {}).get('kwc')
    if not _positif(kwc_pose):
        return _omis(MOTIF_KWC_POSE_INCONNU)
    if abs(float(kwc) - float(kwc_pose)) >= _ECART_KWC:
        return _omis(MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE)
    bloc = servi.get('autoconsommation') if isinstance(servi.get('autoconsommation'), dict) else {}
    energie = bloc.get('energie') if isinstance(bloc.get('energie'), dict) else {}
    if energie.get('apres_batterie') or any(p.get('batterie_soc_pct') is not None
                                            for p in serie.get('points') or []):
        return _omis(MOTIF_BATTERIE)
    if bloc.get('motif_absence'):
        return _omis(bloc['motif_absence'])
    if bloc.get('taux_source') == TAUX_DE_LA_CONCEPTION:
        taux = (_taux_des_energies(energie) or (None, None))[1]
    else:
        taux = bloc.get('taux_couverture')
    if not isinstance(taux, (int, float)) or isinstance(taux, bool) or not math.isfinite(taux):
        return _omis('Aucune consommation horaire.')
    return {'valeur': round(100.0 * taux, 2), 'unite': '%', 'etat': ETAT_SERVI, 'motif': ''}


def _positif(valeur):
    return (isinstance(valeur, (int, float)) and not isinstance(valeur, bool)
            and math.isfinite(valeur) and valeur > 0)


def _omis(motif):
    return {'valeur': None, 'unite': '%', 'etat': ETAT_OMIS, 'motif': motif}


def couverture_a_la_taille(calepinage, kwc):
    """ACAL1917 — :func:`_couverture_du_socle` sur la simulation STOCKÉE du
    calepinage (le socle que lit ``balayage.valider_objectif``) : la carte
    « Couvrir la facture » (``cible-factures/``) et ``couverture/?kwc=`` ne
    lisent que cette fonction.

    R104-2 — un pan qui porte des panneaux sans désigner leur module : la puissance de la pose est celle que
    la simulation a jugée (bloc ``pose`` du résultat, même compte de panneaux), jamais « inconnue »."""
    from .. import selectors
    from .mesures import mesures_du_document

    servi = selectors.resultat_servi(calepinage)
    serie = (getattr(calepinage, 'resultat', None) or {}).get('serie_horaire')
    mesures = selectors.mesures_du_calepinage(calepinage)
    if (mesures or {}).get('modules') and not _positif(mesures.get('kwc')):
        mesures = mesures_du_document(getattr(calepinage, 'roof_layout', None), servi)
    return _couverture_du_socle(servi, serie, mesures, kwc)


def lire_socle(servi, serie, n0):
    """``(charge, production)`` horaires de la simulation STOCKÉE, ou un refus
    nommé (409) : absente, périmée, agrégée au jour, avec batterie (elle
    déplace l'énergie), sans consommation, sans production, sans module."""
    def refus(motif, champ='simulation'):
        return BalayageInvalide(motif, champ=champ)

    points = (serie or {}).get('points') or []
    if not (servi or {}).get('simule') or not points:
        raise refus('Aucune simulation à jour : lancez la simulation.')
    if servi.get('simulation_perimee'):
        raise refus(servi.get('motif') or 'La simulation est périmée.')
    if serie.get('tronquee'):
        raise refus(MOTIF_SERIE_AU_JOUR)
    if not isinstance(n0, int) or n0 < 1:
        raise refus("Aucun module posé : rien à dimensionner.", 'pose')
    if any(p.get('batterie_soc_pct') is not None for p in points):
        raise refus(MOTIF_BATTERIE, 'electrique.batterie')
    charge = [p.get('charge_kwh') for p in points]
    if any(valeur is None for valeur in charge):
        bloc = servi.get('autoconsommation') or {}  # le motif servi par l'étape (``motif_absence``)
        raise refus(bloc.get('motif_absence') or bloc.get('motif')
                    or 'Aucune consommation horaire.', 'consommation')
    nom = next((c for c in ORDRE_COLONNES_ENERGIE
                if any(p.get(c) is not None for p in points)), None)
    if nom is None:
        raise refus('Aucune production horaire lisible.', 'production')
    heures = float(serie.get('pas_minutes') or 60) / 60.0
    return charge, [max(0.0, float(p.get(nom) or 0.0)) * FACTEURS_KW[nom]
                    * heures for p in points]

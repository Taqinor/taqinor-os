"""CALX161 — ÉTAPE « salissure » : douze mois, jamais une moyenne.

LE CONSTAT
----------
``services/pertes.py`` déclare ``salissure`` comme le SEUL poste
``mensuel: True`` du catalogue, et ``_moyenne_mensuelle`` réduit aussitôt les
douze valeurs à une moyenne annuelle avant de les sommer. La saisonnalité
saisie — un toit marocain se salit en été et se rince en novembre — est donc
perdue AVANT tout calcul.

CE QUE CETTE ÉTAPE FAIT
------------------------
Elle applique le facteur du MOIS de chaque heure à l'irradiance globale de
cette heure (et à ses composantes quand la réponse PVGIS les porte, pour que
``gi = gb + gd + gr`` reste vrai), et à la colonne d'énergie de la série. La
moyenne annuelle n'est plus une entrée de calcul : elle est une SORTIE,
publiée dans ``cascade[].entree.moyenne_pct``.

CE QUI LA FAIT SE TAIRE
------------------------
* Le réglage ``simulation.salissure_mensuelle_pct`` n'est pas saisi (ou l'est
  sans source) ⇒ étape OMISE en nommant la clé. Jamais un forfait : PVsyst
  écrit que la salissure dépend de la pluviométrie locale et ne propose
  aucune valeur universelle par défaut
  (https://www.pvsyst.com/help/project-design/array-and-system-losses/
  soiling-loss.html).
* Douze valeurs INCOMPLÈTES ⇒ étape OMISE en nommant les mois manquants.
  Aucun mois n'est comblé par la moyenne des autres : onze mois mesurés et un
  trou, ce n'est pas une année.
* Une VALEUR UNIQUE saisie reste admise et s'applique aux douze mois — en le
  DISANT (``entree.mode = 'annuelle'``). Aurora range salissure, neige et
  ombrage sous la même règle (« Shading, snow, and soiling losses can all be
  specified on an annual OR monthly basis. The default is annual. »,
  https://help.aurorasolar.com/hc/en-us/articles/220450107-System-Losses) ;
  chez nous la saisie annuelle est admise, jamais supposée.
* Les points de la série ne portent pas leur mois ⇒ étape OMISE en nommant la
  colonne : sans le mois, la saisonnalité ne peut pas être attribuée.

LA MACHINERIE EST PARTAGÉE
---------------------------
:func:`valeurs_mensuelles` est écrite ici pour être RÉEMPLOYÉE telle quelle
par l'étape ``neige`` (CALX148), qui se saisit exactement de la même façon :
douze valeurs mensuelles, ou une seule pour les douze.

Module PUR : aucune base, aucun réseau.
"""
from __future__ import annotations

import numpy as np

from apps.calepinage.services import chaine_colonnes as _colonnes
from apps.calepinage.services import etapes as _etapes
from apps.calepinage.services.pertes import MOIS_LIBELLES
from apps.calepinage.services.pvgis_serie import COLONNES_COMPOSANTES
from ..valeurs import nombre as _nombre

#: La clé de réglage société lue ici (registre CALX145).
CLE_REGLAGE = 'salissure_mensuelle_pct'

#: La colonne d'irradiance de plan à laquelle le facteur du mois s'applique.
COLONNE_IRRADIANCE = 'gi_w_m2'

#: Les deux modes de saisie admis, et leur nom publié.
MODE_MENSUEL = 'mensuelle'
MODE_ANNUEL = 'annuelle'

REFERENCE = (
    'PVsyst — Soiling loss : la salissure se saisit en facteurs de perte '
    'mensuels, très dépendants de la pluviométrie, sans valeur universelle '
    'par défaut (https://www.pvsyst.com/help/project-design/'
    'array-and-system-losses/soiling-loss.html) ; Aurora — System Losses : '
    'les pertes dues à l’ombrage, à la neige et à la salissure se saisissent '
    'par an ou par mois, la saisie annuelle étant celle par défaut '
    '(https://help.aurorasolar.com/hc/en-us/articles/220450107-System-Losses)'
    '.')

LIBELLE = 'Salissure'

#: ACAL1968 (D-ACAL-82) — la salissure encore posée par le profil de départ.
MENTION_SUPPOSEE = ('supposé — valeur de départ du réglage de salissure, remplacée dès '
                    "qu'une salissure du site est saisie")

__all__ = ['CLE_REGLAGE', 'COLONNE_IRRADIANCE', 'MODE_MENSUEL',
           'MODE_ANNUEL', 'REFERENCE', 'LIBELLE', 'valeurs_mensuelles',
           'appliquer', 'appliquer_mensuel']


def valeurs_mensuelles(saisie, *, champ, poste='la salissure'):
    """``(douze_valeurs, mode, motif)`` — douze mois, ou une seule valeur.

    La machinerie de saisie « douze valeurs mensuelles OU une valeur unique »,
    écrite une fois pour être réemployée par l'étape ``neige`` (CALX148).

    Args:
        saisie: la valeur saisie — un nombre (appliqué aux douze mois) ou une
            liste/tuple de douze nombres.
        champ: le nom du champ, pour que chaque refus le NOMME.
        poste: le poste nommé dans les refus (ACAL463 : ``'la neige'``).

    Returns:
        ``(valeurs, mode, '')`` quand la saisie tient, où ``valeurs`` est
        toujours une liste de douze pourcentages ; ``(None, None, motif)``
        sinon, le motif étant le français à afficher — il nomme les mois
        manquants un par un, jamais un « saisie invalide » générique.
    """
    if isinstance(saisie, (list, tuple)):
        return _douze_valeurs(saisie, champ=champ, poste=poste)
    unique = _pourcentage(saisie)
    if unique is None:
        return None, None, (
            f"La saisie de {poste} n'est ni un pourcentage unique ni une "
            'liste de douze valeurs mensuelles.')
    return [unique] * 12, MODE_ANNUEL, ''


def appliquer(serie, contexte):
    """``(serie, etape)`` — le facteur du MOIS de chaque heure, ou le silence."""
    contexte = contexte if isinstance(contexte, dict) else {}
    saisie = _etapes.reglage(contexte, CLE_REGLAGE)
    if not saisie:
        return serie, _etapes.etape_omise(
            LIBELLE,
            "Aucune salissure n'est saisie pour cette société : renseignez "
            "les douze mois, ou une seule valeur pour l'année.",
            champ=f'simulation.{CLE_REGLAGE}')

    valeurs, mode, motif = valeurs_mensuelles(
        saisie.get('valeur'), champ=f'simulation.{CLE_REGLAGE}')
    if valeurs is None:
        return serie, _etapes.etape_omise(
            LIBELLE, motif, champ=f'simulation.{CLE_REGLAGE}')

    # Lot 61 — dans une reprise en colonnes, la même multiplication par le
    # facteur du mois, colonne par colonne ; sinon (ou colonne illisible),
    # la référence heure par heure.
    rendue = (_appliquer_en_colonnes(serie, valeurs)
              if _colonnes.est_actif() else None)
    if rendue is None:
        if _mois_absents(serie):
            return serie, _etapes.etape_omise(
                LIBELLE,
                'La série horaire ne porte pas le mois de chacune de ses '
                'heures : la salissure du mois ne peut être attribuée à '
                'aucune heure.',
                champ='serie_horaire.mois')
        rendue = _appliquer_par_mois(serie, valeurs)
    entree = {
        'mode': mode,
        'valeurs_pct': list(valeurs),
        'mois': list(MOIS_LIBELLES),
        'moyenne_pct': round(sum(valeurs) / 12.0, 3),
        'source_du_reglage': saisie.get('source'),
        # ACAL135 — d'où vient la saisie : le poste du CALEPINAGE (qui prime)
        # ou le réglage de la société.
        'origine_du_reglage': saisie.get('origine') or 'societe',
        'reference_saisie': saisie.get('reference') or '',
        'colonnes_appliquees': _colonnes_touchees(serie),
    }
    entree.update(_nettoyage_et_inclinaison(contexte))  # ACAL743
    from ..profil_depart import est_valeur_de_depart

    if est_valeur_de_depart(CLE_REGLAGE, saisie):  # ACAL1968
        entree.update(supposee=True, mention=MENTION_SUPPOSEE)
    return rendue, _etapes.etape_appliquee(
        LIBELLE, source=saisie.get('source'), entree=entree,
        reference=REFERENCE)


def _nettoyage_et_inclinaison(contexte):
    """ACAL743 — nettoyages saisis ; sous le seuil SAISI, un avertissement."""
    from .bifacial import CHEMINS_INCLINAISON, _valeur
    from .iam import _plan

    nettoyages = _etapes.reglage(contexte, 'nettoyages_par_an') or {}
    seuil = _nombre((_etapes.reglage(contexte, 'inclinaison_autonettoyage_deg') or {}).get('valeur'))
    plan, _refus = _plan(contexte)
    pente = _valeur(plan, CHEMINS_INCLINAISON) if plan else None
    texte = ''
    if seuil is not None and pente is not None and pente < seuil:
        pente_fr, seuil_fr = (('%g' % x).replace('.', ',') for x in (pente, seuil))
        texte = (f"Pan à {pente_fr}°, sous les {seuil_fr}° à partir desquels la pluie lave les panneaux "
                 '(réglage de la société) : la poussière peut y rester.')
    return {'nettoyages_par_an': nettoyages.get('valeur'),
            'source_nettoyages': nettoyages.get('source'),
            'avertissement_inclinaison': texte}


# ── la saisie, mois par mois ───────────────────────────────────────────

def _douze_valeurs(saisie, *, champ, poste='la salissure'):
    """Douze valeurs exactement, toutes lisibles — ou le motif qui le dit."""
    if len(saisie) != 12:
        return None, None, (
            f"La saisie mensuelle de {poste} compte {len(saisie)} valeur(s) au lieu de 12 : "
            'une année incomplète ne se lit pas comme complète.')
    valeurs, manquants, illisibles = [], [], []
    for rang, brut in enumerate(saisie):
        if brut is None or brut == '':
            manquants.append(MOIS_LIBELLES[rang])
            valeurs.append(None)
            continue
        nombre = _pourcentage(brut)
        if nombre is None:
            illisibles.append(MOIS_LIBELLES[rang])
            valeurs.append(None)
            continue
        valeurs.append(nombre)
    if manquants:
        return None, None, (
            f'La saisie mensuelle de {poste} est incomplète : {_liste(manquants)} sans '
            "valeur, aucun mois n'est comblé.")
    if illisibles:
        return None, None, (
            f'La saisie mensuelle de {poste} a des valeurs illisibles ou hors de 0 à '
            f'100 % : {_liste(illisibles)}.')
    return valeurs, MODE_MENSUEL, ''


def _liste(mois):
    """Les trois premiers mois nommés, puis le nombre des autres : la phrase reste courte."""
    noms = ', '.join(f'« {nom} »' for nom in mois[:3])
    return noms + (f' et {len(mois) - 3} autre(s)' if len(mois) > 3 else '')


def _pourcentage(valeur):
    if isinstance(valeur, bool):
        return None
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    if nombre != nombre or nombre < 0 or nombre >= 100:
        return None
    return nombre


# ── l'application, heure par heure ─────────────────────────────────────

def _mois_absents(serie):
    """Y a-t-il une heure dont le mois n'est pas lisible ?"""
    for point in (serie or {}).get('points') or ():
        if not isinstance(point, dict):
            continue
        if _mois(point) is None:
            return True
    return False


def _mois(point):
    valeur = point.get('mois')
    if type(valeur) is int:  # lot 21 : int(x) rend x — même lecture, sans try
        return valeur if 1 <= valeur <= 12 else None
    if isinstance(valeur, bool):
        return None
    try:
        mois = int(valeur)
    except (TypeError, ValueError):
        return None
    return mois if 1 <= mois <= 12 else None


def _colonnes_touchees(serie):
    """Les colonnes que le facteur du mois multiplie réellement."""
    colonnes = []
    energie = _etapes.colonne_energie(serie)
    if energie is not None:
        colonnes.append(energie)
    points = (serie or {}).get('points') or []
    if isinstance(points, _colonnes.PointsColonnes):
        premier = points.premier()  # Lot 61 — sans matérialiser la série
    else:
        premier = points[0] if points else {}
    premier = premier if isinstance(premier, dict) else {}
    for nom in (COLONNE_IRRADIANCE,) + COLONNES_COMPOSANTES:
        if nom in premier and nom not in colonnes:
            colonnes.append(nom)
    return colonnes


def appliquer_mensuel(serie, valeurs):
    """ACAL135 — douze pourcentages appliqués MOIS PAR MOIS, ou ``None``
    quand une heure ne porte pas son mois. LA machinerie mensuelle, que
    l'ordonnanceur emprunte pour un poste saisi mensuel (jamais à plat)."""
    if not isinstance(valeurs, (list, tuple)) or len(valeurs) != 12:
        return None
    if _mois_absents(serie):
        return None
    return _appliquer_par_mois(serie, [float(valeur) for valeur in valeurs])


def _appliquer_par_mois(serie, valeurs):
    """Une COPIE de la série, chaque heure à son propre facteur de mois."""
    colonnes = _colonnes_touchees(serie)
    facteurs = [1.0 - valeur / 100.0 for valeur in valeurs]
    rendus = []
    for point in (serie or {}).get('points') or ():
        if not isinstance(point, dict):
            rendus.append(point)
            continue
        mois = _mois(point)
        copie = dict(point)
        facteur = facteurs[mois - 1]
        for nom in colonnes:
            brut = copie.get(nom)
            if type(brut) is float:  # lot 21 : float(x) rend x — même produit, sans try
                copie[nom] = brut * facteur
                continue
            if brut is None or isinstance(brut, bool):
                continue
            try:
                copie[nom] = float(brut) * facteur
            except (TypeError, ValueError):
                continue
        rendus.append(copie)
    rendue = dict(serie)
    rendue['points'] = rendus
    energie = _etapes.colonne_energie(serie)
    if energie is not None:
        rendue['colonne_energie'] = energie
    return rendue


def _appliquer_en_colonnes(serie, valeurs):
    """``_appliquer_par_mois`` en colonnes, ou ``None`` (la référence).

    ``None`` dès qu'une heure ne porte pas un mois ``int`` de 1 à 12, ou
    qu'une colonne touchée porte autre chose qu'un ``float`` ou ``None`` :
    la référence lit alors chaque point (et omet l'étape si un mois manque).
    """
    sequence = _colonnes.en_colonnes((serie or {}).get('points'))
    if sequence is None:
        return None
    mois = _colonnes.entiers(sequence, 'mois')
    if mois is None or int(mois.min()) < 1 or int(mois.max()) > 12:
        return None
    facteurs = np.array([1.0 - valeur / 100.0 for valeur in valeurs],
                        dtype=np.float64)[mois - 1]
    suite = sequence
    for nom in _colonnes_touchees(serie):
        lue = suite.colonne(nom)
        if lue is None:
            return None
        tableau, est_float = lue
        suite = suite.avec(nom, tableau * facteurs, est_float)
    rendue = dict(serie)
    rendue['points'] = suite
    energie = _etapes.colonne_energie(serie)
    if energie is not None:
        rendue['colonne_energie'] = energie
    return rendue

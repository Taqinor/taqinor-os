"""CALX162 — l'étape « niveau d'irradiance » : le faible éclairement, lu sur
la COURBE de la fiche du module, ou rien du tout.

CE QUE LE DÉPÔT AVAIT, ET POURQUOI ÇA NE SUFFISAIT PAS
--------------------------------------------------------
``services/pertes.py`` porte le poste ``irradiance`` au catalogue depuis
toujours, mais personne ne le CALCULE : il ne se saisit qu'en pourcentage.
Côté fiche, le seul rendement publié était celui du STC
(``rendement_pct``) — un module ne rend pourtant pas le même pourcentage
sous 1000 W/m² et sous 150 W/m². CALX60 a ouvert le champ
``FicheTechnique.rendement_par_irradiance`` ; cette étape est son premier
lecteur.

CE QU'ELLE LIT, ET RIEN D'AUTRE
---------------------------------
* ``contexte['fiche_module']['rendement_par_irradiance']`` — la courbe
  PUBLIÉE par le constructeur : des paires ``{w_m2, rendement_relatif_pct}``
  d'abscisse strictement croissante, le rendement étant RELATIF (% du
  rendement STC). Absente ⇒ étape OMISE en nommant le champ et le module
  concerné (D-CALX 7 : jamais un forfait, jamais un 0 %).
* ``serie['points'][i]['gi_w_m2']`` — l'irradiance sur le plan des modules,
  telle que ``services/pvgis_serie.py`` la publie. Aucun point lisible ⇒
  étape OMISE en nommant la colonne.

CE QU'ELLE NE FAIT PAS : EXTRAPOLER
-------------------------------------
La courbe n'est interpolée qu'ENTRE les points publiés. Une irradiance
au-delà du dernier point retient la dernière valeur publiée ; une irradiance
en deçà du premier retient la PREMIÈRE. Prolonger la pente au-delà des
bornes reviendrait à inventer un chiffre que le constructeur n'a pas publié —
la ``reference`` de l'étape DIT combien de points ont été retenus ainsi, et à
quelles bornes, pour que personne ne lise une extrapolation là où il n'y en a
aucune.

CE QU'ELLE ASSUME, ET LE DIT
------------------------------
L'irradiance lue est celle que la série PORTE à ce rang de la cascade. Les
étapes amont (horizon, ombrage, salissure…) retirent aujourd'hui de
l'ÉNERGIE sans réécrire ``gi_w_m2`` : le niveau d'irradiance est donc évalué
sur l'irradiance du plan, non sur l'irradiance effective après ombres. Le
jour où une étape amont republiera ``gi_w_m2``, cette étape la lira sans
changer d'une ligne.

PARITÉ
--------
PVsyst fait découler la perte de niveau d'irradiance de son modèle à une
diode, où la résistance série pèse fortement sur la performance à faible
éclairement :
https://www.pvsyst.com/help/component-database/photovoltaics-modules/modules-in-the-database/index.html
ACAL464 — sans courbe publiée, et seulement si l'interrupteur
``CALEPINAGE_NIVEAU_IRRADIANCE_UNE_DIODE`` est allumé (éteint par défaut), ce
modèle est ajusté sur la fiche : ``pvlib.ivtools.sdm.fit_desoto`` (De Soto,
Klein & Beckman 2006) sur Vmp, Imp, Voc, Isc, les coefficients de Isc et de Voc
et les cellules en série — TOUS saisis, aucun supposé — puis
``calcparams_desoto`` et ``singlediode`` à 25 °C de cellule. Un champ manque ⇒
le calcul actuel (étape omise) et le motif nomme chaque champ. La courbe
publiée garde toujours la priorité.
"""
from __future__ import annotations

import logging

from apps.calepinage.services import etapes
from ..valeurs import nombre as _nombre

logger = logging.getLogger(__name__)

#: Le champ de fiche lu, sous le nom que ``apps.stock.selectors``
#: (``specs_for_produit``, CALX60) publie.
CHAMP_COURBE = 'rendement_par_irradiance'

#: Le champ tel qu'on le NOMME à l'écran quand il manque — l'utilisateur va
#: le chercher sur la fiche technique, pas dans un dict de specs.
CHAMP_AFFICHE = f'fiche_module.{CHAMP_COURBE}'

#: La colonne d'irradiance de la série horaire (CALX142 / pvgis_serie).
COLONNE_IRRADIANCE = 'gi_w_m2'

#: Les deux clés d'un point de la courbe publiée (CALX60).
CLE_ABSCISSE = 'w_m2'
CLE_ORDONNEE = 'rendement_relatif_pct'

#: La référence doctrinale citée par l'étape appliquée.
REFERENCE = (
    'PVsyst — modèle à une diode : la résistance série pèse sur la '
    'performance à faible éclairement '
    '(https://www.pvsyst.com/help/component-database/photovoltaics-modules/'
    'modules-in-the-database/index.html). Ici, aucun modèle : uniquement la '
    'courbe publiée par le constructeur.')

MOTIF_COURBE_ABSENTE = (
    "La fiche de {produit} ne donne pas le rendement du module sous faible "
    "éclairement : complétez la fiche du module.")

MOTIF_POINT_ILLISIBLE = (
    "La courbe de rendement de {produit} a un point illisible au rang {index} : l'étape est omise.")

MOTIF_ORDRE_ROMPU = (
    "La courbe de rendement de {produit} n'est pas croissante au rang {index} : l'étape est omise "
    'plutôt que remise en ordre.')

MOTIF_IRRADIANCE_ABSENTE = (
    'La série horaire ne porte aucune irradiance lisible : le niveau où lire la courbe de {produit} '
    "est inconnu, l'étape est omise.")

MOTIF_ENERGIE_ILLISIBLE = (
    "La série ne porte aucune colonne d'énergie lisible : le rendement relatif de {produit} n'a rien "
    "à corriger, l'étape est omise.")

#: ACAL464 — l'interrupteur du modèle à une diode (réglage Django, éteint par défaut).
REGLAGE_UNE_DIODE = 'CALEPINAGE_NIVEAU_IRRADIANCE_UNE_DIODE'
#: Le calcul que la sortie NOMME quand le modèle à une diode a servi.
CALCUL_UNE_DIODE = 'une_diode_de_soto'
#: Les entrées de ``fit_desoto``, sous les noms publiés par ``specs_for_produit``.
CHAMPS_UNE_DIODE = ('vmp_v', 'imp_a', 'voc_v', 'isc_a', 'temp_coeff_isc_pct_c',
                    'temp_coeff_voc_pct_c', 'cellules_serie')
REFERENCE_DE_SOTO = (
    'De Soto, Klein & Beckman 2006, Solar Energy 80 : modèle à une diode ajusté par pvlib '
    '(ivtools.sdm.fit_desoto, solveur Levenberg-Marquardt), puis pvsystem.calcparams_desoto et '
    'singlediode à 25 °C de cellule.')
MOTIF_UNE_DIODE_INCOMPLET = ' Le modèle à une diode ne peut pas la remplacer : il manque {champs}.'
MOTIF_UNE_DIODE_ECHEC = (
    "Le modèle à une diode ne s'ajuste pas sur la fiche de {produit} : l'étape est omise.")

__all__ = ['CHAMP_COURBE', 'CHAMP_AFFICHE', 'COLONNE_IRRADIANCE', 'CLE_ABSCISSE', 'CLE_ORDONNEE',
           'REFERENCE', 'REGLAGE_UNE_DIODE', 'CALCUL_UNE_DIODE', 'CHAMPS_UNE_DIODE', 'appliquer',
           'une_diode_retenue']


def appliquer(serie, contexte):
    """``(serie, etape)`` — le contrat de ``services/etapes/__init__.py``.

    Fonction PURE : la série reçue n'est jamais modifiée sur place, et
    l'étape omise la rend telle quelle.
    """
    contexte = contexte if isinstance(contexte, dict) else {}
    # ACAL1910 — la fiche du module POSÉ, à défaut celle du module par défaut.
    fiche_module = (contexte.get('fiche_module_pose')
                    or contexte.get('fiche_module') or {})
    produit = _produit_designe(contexte)
    libelle = _libelle()

    courbe, motif = _courbe_lisible(_courbe_publiee(fiche_module), produit)
    if motif:
        return serie, etapes.etape_omise(libelle, motif, champ=CHAMP_AFFICHE)
    une_diode = None
    if not courbe:
        manquants = _champs_une_diode_manquants(fiche_module)
        if not _une_diode_active() or manquants:
            suite_motif = (MOTIF_UNE_DIODE_INCOMPLET.format(champs=', '.join(manquants))
                           if _une_diode_active() else '')
            return serie, etapes.etape_omise(
                libelle, MOTIF_COURBE_ABSENTE.format(produit=produit) + suite_motif,
                champ=CHAMP_AFFICHE)
        une_diode = _ajuster_une_diode(fiche_module)
        if une_diode is None:
            return serie, etapes.etape_omise(
                libelle, MOTIF_UNE_DIODE_ECHEC.format(produit=produit), champ=CHAMP_AFFICHE)

    colonne = etapes.colonne_energie(serie)
    if colonne is None:
        return serie, etapes.etape_omise(
            libelle,
            MOTIF_ENERGIE_ILLISIBLE.format(
                produit=produit,
                colonnes=', '.join(etapes.ORDRE_COLONNES_ENERGIE)))

    if une_diode is None:
        suite, compte = _appliquer_courbe(serie, colonne, lambda g: _rendement_relatif(courbe, g))
    else:
        suite, compte = _appliquer_courbe(serie, colonne, _lecteur_une_diode(une_diode, serie))
    if not compte['lus']:
        return serie, etapes.etape_omise(
            libelle, MOTIF_IRRADIANCE_ABSENTE.format(produit=produit),
            champ=COLONNE_IRRADIANCE)

    if une_diode is not None:
        # Entre ~500 et ~900 W/m² le modèle peut rendre PLUS que le STC : un bilan net
        # positif se déclare gain (convention de signe de la chaîne), jamais se tronque.
        return suite, etapes.etape_appliquee(
            libelle, source='fiche', entree=_entree_une_diode(une_diode, produit),
            gain=_somme(suite, colonne) > _somme(serie, colonne),
            reference=f'Aucune courbe publiée sur la fiche de {produit}. {REFERENCE_DE_SOTO}')
    return suite, etapes.etape_appliquee(
        libelle,
        source='fiche',
        entree=CHAMP_COURBE,
        reference=_reference(produit, courbe, compte))


# ── ACAL464 : le modèle à une diode De Soto, ajusté sur la fiche ─────────

def _une_diode_active():
    """L'interrupteur ACAL464 — éteint tant que le réglage ne l'allume pas."""
    from django.conf import settings
    return bool(getattr(settings, REGLAGE_UNE_DIODE, False))


def une_diode_retenue(fiche_module):
    """Vrai si CETTE fiche passerait par le modèle à une diode (lu par l'empreinte)."""
    return bool(_une_diode_active() and fiche_module and not _courbe_publiee(fiche_module)
                and not _champs_une_diode_manquants(fiche_module))


def _champ(fiche_module, cle):
    if isinstance(fiche_module, dict):
        return _nombre(fiche_module.get(cle))
    return _nombre(getattr(fiche_module, cle, None))


def _champs_une_diode_manquants(fiche_module):
    return [f'fiche_module.{cle}' for cle in CHAMPS_UNE_DIODE if _champ(fiche_module, cle) is None]


def _ajuster_une_diode(fiche_module):
    """Les paramètres De Soto, ou ``None`` : ajustement impossible ou non physique."""
    v = {cle: float(_champ(fiche_module, cle)) for cle in CHAMPS_UNE_DIODE}
    try:
        from pvlib.ivtools.sdm import fit_desoto
        params, _ = fit_desoto(
            v_mp=v['vmp_v'], i_mp=v['imp_a'], v_oc=v['voc_v'], i_sc=v['isc_a'],
            alpha_sc=v['temp_coeff_isc_pct_c'] / 100 * v['isc_a'],
            beta_voc=v['temp_coeff_voc_pct_c'] / 100 * v['voc_v'],
            cells_in_series=int(v['cellules_serie']), root_kwargs={'method': 'lm'})
        params['_p_stc'] = _puissances_une_diode(params, [1000.0])[0]
    except Exception:  # noqa: BLE001 — un ajustement qui échoue omet l'étape, il ne la devine pas
        logger.warning('Niveau d’irradiance : ajustement De Soto impossible, étape omise', exc_info=True)
        return None
    physique = (params['R_s'] >= 0 and params['R_sh_ref'] > 0 and params['a_ref'] > 0
                and params['I_o_ref'] > 0 and params['_p_stc'] > 0)
    return params if physique else None


def _puissances_une_diode(params, irradiances):
    import numpy as np
    from pvlib import pvsystem
    courant = pvsystem.calcparams_desoto(
        np.asarray(irradiances, dtype=float), 25.0, params['alpha_sc'], params['a_ref'],
        params['I_L_ref'], params['I_o_ref'], params['R_sh_ref'], params['R_s'])
    return [float(p) for p in np.atleast_1d(pvsystem.singlediode(*courant)['p_mp'])]


def _relatifs_une_diode(params, irradiances):
    """``{irradiance: rendement relatif en %}`` à 25 °C, pour les irradiances > 0."""
    positives = sorted({g for g in irradiances if g > 0})
    if not positives:
        return {}
    stc = params['_p_stc'] / 1000.0
    return {g: (p / g) / stc * 100.0
            for g, p in zip(positives, _puissances_une_diode(params, positives))}


def _lecteur_une_diode(params, serie):
    """Le lecteur point par point : 100 % (inchangé) sous un éclairement nul."""
    lues = [_nombre(p.get(COLONNE_IRRADIANCE)) for p in serie.get('points') or []
            if isinstance(p, dict)]
    relatifs = _relatifs_une_diode(params, [g for g in lues if g is not None])
    return lambda g: (relatifs.get(g, 100.0), 'dans')


def _somme(serie, colonne):
    return sum(_nombre(p.get(colonne)) or 0.0 for p in serie.get('points') or [] if isinstance(p, dict))


def _entree_une_diode(params, produit):
    courbe = [{CLE_ABSCISSE: g, CLE_ORDONNEE: round(r, 3)}
              for g, r in _relatifs_une_diode(params, [100, 200, 400, 600, 800, 1000]).items()]
    a_200 = f'{next(p[CLE_ORDONNEE] for p in courbe if p[CLE_ABSCISSE] == 200):.1f}'
    return {
        'calcul': CALCUL_UNE_DIODE,
        'mention': (f'Modèle à une diode De Soto ajusté sur la fiche de {produit} (aucune courbe '
                    f"publiée) : {a_200.replace('.', ',')} % du rendement STC à 200 W/m², "
                    'à 25 °C de cellule.'),
        'champs': [f'fiche_module.{cle}' for cle in CHAMPS_UNE_DIODE],
        'parametres': {cle: float(params[cle])
                       for cle in ('I_L_ref', 'I_o_ref', 'R_s', 'R_sh_ref', 'a_ref')},
        'courbe_deduite': courbe,
    }


# ── la courbe : lue, jamais devinée ─────────────────────────────────────

def _courbe_publiee(fiche_module):
    """La courbe telle que la fiche la publie, ou ``None``.

    ``specs_for_produit`` rend un DICT de specs ; un double d'essai peut
    porter un objet. Les deux lectures nomment la même clé publiée par
    CALX60, et une clé absente vaut ``None`` — donc étape omise.
    """
    if isinstance(fiche_module, dict):
        return fiche_module.get('rendement_par_irradiance')
    return getattr(fiche_module, 'rendement_par_irradiance', None)


def _courbe_lisible(brute, produit):
    """``(points triés, motif)`` — ``motif`` non vide nomme le rang fautif.

    Aucun tri, aucune correction : une courbe qu'on ne sait pas lire fait
    OMETTRE l'étape en nommant son rang, elle n'est jamais rafistolée.
    """
    if brute is None:
        return [], ''
    if not isinstance(brute, (list, tuple)) or not brute:
        return [], ''

    points = []
    for index, point in enumerate(brute):
        if isinstance(point, dict):
            abscisse = point.get(CLE_ABSCISSE)
            ordonnee = point.get(CLE_ORDONNEE)
        elif isinstance(point, (list, tuple)) and len(point) == 2:
            abscisse, ordonnee = point
        else:
            return [], _motif_point(produit, index)
        abscisse = _nombre(abscisse)
        ordonnee = _nombre(ordonnee)
        if abscisse is None or ordonnee is None:
            return [], _motif_point(produit, index)
        if points and abscisse <= points[-1][0]:
            return [], MOTIF_ORDRE_ROMPU.format(produit=produit, index=index)
        points.append((abscisse, ordonnee))
    return points, ''


def _motif_point(produit, index):
    return MOTIF_POINT_ILLISIBLE.format(
        produit=produit, index=index, abscisse=CLE_ABSCISSE,
        ordonnee=CLE_ORDONNEE)


def _rendement_relatif(courbe, irradiance):
    """``(rendement relatif en %, position)`` à cette irradiance.

    ``position`` vaut ``'sous'``, ``'dans'`` ou ``'au_dessus'`` : c'est ce
    qui permet à la ``reference`` de DIRE combien de points ont été retenus
    aux bornes au lieu d'être extrapolés.
    """
    if irradiance <= courbe[0][0]:
        return courbe[0][1], 'sous'
    if irradiance >= courbe[-1][0]:
        return courbe[-1][1], 'au_dessus'
    precedent = courbe[0]
    for suivant in courbe[1:]:
        if irradiance <= suivant[0]:
            largeur = suivant[0] - precedent[0]
            part = (irradiance - precedent[0]) / largeur
            return (precedent[1] + part * (suivant[1] - precedent[1]),
                    'dans')
        precedent = suivant
    return courbe[-1][1], 'au_dessus'


# ── l'application, point par point ──────────────────────────────────────

def _appliquer_courbe(serie, colonne, lecteur):
    """Une COPIE de la série dont chaque point porte son rendement relatif.

    Un point sans irradiance lisible ressort INCHANGÉ et il est COMPTÉ :
    le supprimer ou le mettre à zéro inventerait une production.
    """
    compte = {'lus': 0, 'sans_irradiance': 0, 'sous': 0, 'au_dessus': 0}
    points = []
    for point in serie.get('points') or []:
        if not isinstance(point, dict):
            points.append(point)
            continue
        irradiance = _nombre(point.get(COLONNE_IRRADIANCE))
        if irradiance is None:
            compte['sans_irradiance'] += 1
            points.append(point)
            continue
        compte['lus'] += 1
        relatif, position = lecteur(irradiance)
        if position in compte:
            compte[position] += 1
        valeur = _nombre(point.get(colonne))
        if valeur is None:
            points.append(point)
            continue
        copie = dict(point)
        copie[colonne] = valeur * relatif / 100.0
        points.append(copie)

    suite = dict(serie)
    suite['points'] = points
    suite['colonne_energie'] = colonne
    return suite, compte


def _reference(produit, courbe, compte):
    """La provenance de l'étape, ET ce que la courbe n'a PAS extrapolé."""
    bornes = (
        f'Courbe publiée sur la fiche de {produit}, de '
        f'{_texte(courbe[0][0])} à {_texte(courbe[-1][0])} W/m² '
        f'({len(courbe)} points).')
    hors = []
    if compte['sous']:
        hors.append(
            f"{compte['sous']} heure(s) sous {_texte(courbe[0][0])} W/m² : "
            f'la première valeur publiée ({_texte(courbe[0][1])} %) est '
            'retenue')
    if compte['au_dessus']:
        hors.append(
            f"{compte['au_dessus']} heure(s) au-delà de "
            f'{_texte(courbe[-1][0])} W/m² : la dernière valeur publiée '
            f'({_texte(courbe[-1][1])} %) est retenue')
    if compte['sans_irradiance']:
        hors.append(
            f"{compte['sans_irradiance']} heure(s) sans irradiance lisible : "
            'laissées inchangées')
    if hors:
        extrapolation = ('Aucune extrapolation hors des bornes publiées — '
                         + ' ; '.join(hors) + '.')
    else:
        extrapolation = ('Aucune extrapolation hors des bornes publiées : '
                         'toutes les heures lues tombent dans la courbe.')
    return f'{bornes} {extrapolation} {REFERENCE}'


# ── les petites lectures ────────────────────────────────────────────────

def _produit_designe(contexte):
    """Le nom du module PV tel que le document le porte, ou un repli.

    ``designations`` est la table que ``services/electrique.py`` compose
    déjà pour nommer le matériel retenu ; absente, l'étape parle du « module
    retenu » plutôt que d'un produit qu'elle ne connaît pas.
    """
    nom_pose = str(contexte.get('designation_module_pose') or '').strip()
    if nom_pose:  # ACAL1910 — le module POSÉ, jamais celui de l'entrée par défaut
        return nom_pose
    designations = contexte.get('designations')
    if isinstance(designations, dict):
        nom = (designations.get('module') or '').strip()
        if nom:
            return nom
    return 'ce module'


def _libelle():
    from apps.calepinage.services.chaine_pertes import LIBELLES
    return LIBELLES['niveau_irradiance']


def _texte(valeur):
    """Un nombre écrit court : ``150`` plutôt que ``150.0``."""
    entier = int(valeur)
    return str(entier) if float(entier) == float(valeur) else str(valeur)

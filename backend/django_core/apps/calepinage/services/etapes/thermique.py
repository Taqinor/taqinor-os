"""CALX163 — ÉTAPE « thermique » : Faiman par TYPE DE POSE, heure par heure.

LE CONSTAT
----------
``services/thermique.py`` (CAL140) sait déjà tout faire — Faiman
``T_cell = T_air + G / (Uc + Uv·v)`` quand la fiche porte ``uc_w_m2k``, NOCT
en repli, refus explicite ``calculable: False`` quand elle ne porte ni l'un ni
l'autre — et personne ne l'appelait. Surtout, Uc et Uv décrivent la POSE
(surimposé ventilé, intégré, châssis, sol, ombrière), pas le module : lire
``uc_w_m2k`` sur la fiche du panneau, c'est demander au fabricant un chiffre
qui dépend du toit. Et la NOCT est mesurée en conditions « open rack » : pour
un module intégré non ventilé, elle SOUS-ESTIME la température de cellule.

CE QUE CETTE ÉTAPE FAIT
------------------------
1. Elle LIT le type de pose sur le document (``plans[].type_pose``, à défaut
   ``pose`` / ``kind`` / ``family``, à défaut le booléen ``flush`` du plan ou
   de sa géométrie).
2. Elle cherche ce type de pose dans le réglage société
   ``simulation.thermique_par_pose`` — ``{type_pose: {uc_w_m2k, uv_w_m3sk,
   source, reference}}``. Les valeurs publiées par les logiciels du marché
   sont proposées en AIDE À LA SAISIE par l'écran de réglages, jamais
   préremplies ici (D-CALX 7).
2 bis. ACAL1671 (D-ACAL-84) — sans ligne à son nom, la pose se relie à une
   ligne de la table par :data:`CORRESPONDANCE_POSE` : châssis ⇒ « pose
   libre », affleurant ⇒ « dos isolé » (le document réel dit sa pose par
   ``flush``), dite « par défaut — à confirmer ».
3. Table société muette ⇒ Faiman avec le ``uc_w_m2k`` de la fiche s'il
   existe, provenance ``fiche``, et la mention qui dit que le coefficient
   d'une fiche est appliqué à une pose non caractérisée.
4. Toujours rien ⇒ NOCT de la fiche, provenance ``noct``, avec la mention qui
   dit que la NOCT est mesurée en open-rack.
5. Rien du tout ⇒ étape OMISE, avec le motif de ``services/thermique.py``
   publié tel quel et le champ manquant nommé. Aucun ``forfait_pct`` n'est
   employé nulle part dans ce module.

HEURE PAR HEURE, ET LA TEMPÉRATURE RESTE SUR LA SÉRIE
------------------------------------------------------
La dérate ``γ × (T_cell − 25)`` est appliquée à CHAQUE point, et la
température de cellule de chaque heure est écrite sur le point sous
``t_cell_c`` — une colonne que le contrat de la série (CALX142) déclare
déjà, et dont les étapes aval (fenêtre MPPT, ratio de performance) ont
besoin. Une heure dont la température n'est pas lisible (pas d'irradiance,
pas de ``t2m_c``) est laissée INTACTE et COMPTÉE dans
``entree.heures_sans_temperature`` : un facteur 1 silencieux se lirait
« aucune perte », ce qui serait un forfait déguisé.

γ est NÉGATIF sur une fiche : au-dessus de 25 °C la dérate retire de
l'énergie, en dessous elle en ajoute. Sur un site froid le bilan de l'étape
peut donc être un GAIN — il est alors DÉCLARÉ (``gain=True``) plutôt
qu'effacé, comme ``services/thermique.py`` le fait déjà de son côté.

Module PUR : aucune base, aucun réseau, aucun appel PVGIS (la série du pan
arrive par la chaîne, CALX155).
"""
from __future__ import annotations

import contextlib
import contextvars
import functools
import re

import numpy as np

from apps.calepinage.services import chaine_colonnes as _colonnes
from apps.calepinage.services import etapes as _etapes
from apps.calepinage.services.thermique import (
    MODELE_FAIMAN, MODELE_NOCT, NOCT_IRRADIANCE_W_M2, NOCT_TEMPERATURE_AIR_C,
    TEMPERATURE_STC_C, cumuls_point_par_point, perte_thermique,
    temperature_cellule)
from ..valeurs import nombre as _nombre

#: La clé de réglage société lue ici (registre CALX145).
CLE_REGLAGE = 'thermique_par_pose'

#: La colonne de température de cellule écrite sur chaque point — elle
#: FIGURE déjà au contrat de la série horaire (CALX142).
COLONNE_TEMPERATURE = 't_cell_c'

#: Les champs du document qui NOMMENT le type de pose d'un plan, dans
#: l'ordre de lecture. Le premier renseigné gagne ; aucun n'est inventé.
CHAMPS_POSE = ('type_pose', 'pose', 'kind', 'family')

#: Les deux types de pose que le booléen ``flush`` du document distingue à
#: lui seul : posé À PLAT sur la couverture, ou relevé sur un châssis.
POSE_INTEGRE = 'integre'
POSE_CHASSIS = 'chassis'

#: ACAL1671 (D-ACAL-84) — la table FERMÉE qui relie la pose lue sur le document
#: à une ligne de la table société quand elle n'en porte pas une à son nom :
#: châssis ⇒ « pose libre » (air tout autour), affleurant ⇒ « dos isolé ». Les
#: coefficients restent dans les DONNÉES (``data/profil_depart.json``) ; ici
#: seulement des NOMS de lignes. Une ligne à son propre nom prime toujours.
CORRESPONDANCE_POSE = {POSE_CHASSIS: 'pose_libre', POSE_INTEGRE: 'dos_isole'}

#: R69 — les surfaces de pose (``layout.poseSurfaces[].kind``) dont les
#: modules sont RELEVÉS sur une structure, air tout autour : un champ au sol
#: et une ombrière sont des châssis (le domaine les déclare non affleurants,
#: ``apps/ventes/domain/geometrie.py::pans_du_document``). Une façade n'y est
#: pas : sa pose n'est pas devinée.
SURFACES_SUR_CHASSIS = ('sol', 'ombriere')

#: Le champ manquant d'une omission « ni Uc ni NOCT » : rien ne dit
#: l'échange thermique de la pose (ni la table société, ni la fiche).
CHAMP_COEFFICIENTS_POSE = (f'{CLE_REGLAGE} (réglages simulation) ou '
                           'fiche_module.uc_w_m2k ou fiche_module.noct_c')

#: R69 — le champ qui a donné la pose d'une surface de pose (``entree.
#: champ_type_pose``). Un calcul d'avant R69 ne l'écrivait jamais.
CHAMP_SURFACE = 'poseSurfaces[].kind'

#: Lot 22 (reprise chaleur, point 2) — LA table des libellés de la ligne de
#: la table société, lue par correspondance ou écartée. Le résultat RANGE un
#: code (``entree.ligne_table`` : ``{code, pose, genre, ligne}``, des clés) ;
#: la phrase est dite par :func:`_dire_la_ligne_table` au calcul ET au moment
#: de servir (:func:`dire_les_mentions_de_chaleur`) : un mot changé ici
#: atteint aussi les résultats déjà rangés.
LIBELLES_LIGNE_TABLE = {
    'correspondance': (
        'par défaut — à confirmer : pose « {pose} » lue sur le document, '
        'ligne « {ligne} » de la table société.'),
    'ligne_absente': (
        'aucune ligne « {pose} » dans la table société des coefficients par '
        'type de pose.'),
    'ligne_sans_source': (
        'la ligne « {ligne} » de la table société est écartée : elle ne '
        'porte pas sa source.'),
    'ligne_sans_uc': (
        'la ligne « {ligne} » de la table société ne porte pas de Uc '
        'exploitable.'),
}

#: Lot 22 (reprise R69) — les MOTS d'une pose ou d'une ligne de la table,
#: là où ils sont lus (mention, écart, motif) ; les clés internes ne changent
#: pas. Les lignes portent les noms de l'écran des réglages
#: (``reglages/tablesReglages.js``). Lot 22 (reprise chaleur 3, point D) :
#: plus les mots que le constructeur de toit montre déjà pour une orientation
#: ou un type de toit (``BuilderToit.jsx``, ``RoofViewer.jsx::ROOF_TYPE_LABEL``).
#: Une clé hors de cette table n'est JAMAIS dite : la phrase devient générique.
MOTS_POSE = {
    'sol': 'champ au sol', 'ombriere': 'ombrière', 'facade': 'façade',
    POSE_CHASSIS: 'châssis', POSE_INTEGRE: 'intégré',
    'pose_libre': 'Pose libre', 'dos_isole': 'Dos isolé',
    'south': 'Plein sud', 'eastwest': 'Est-Ouest',
    'flat': 'Toit plat', 'pitched': 'Toit en pente / tuiles',
}

#: Les deux lignes nommées par l'écran des réglages : la seule ligne qu'un
#: ancien texte (``main``) nommait à coup sûr — ailleurs il nommait la POSE.
LIGNES_REGLAGES = ('pose_libre', 'dos_isole')

#: Lot 22 (reprise chaleur 3, point D) — les phrases d'une pose ou d'une
#: ligne qui n'a pas de mot à l'écran (clé inconnue, « None ») : génériques.
LIBELLES_LIGNE_TABLE_GENERIQUES = {
    'correspondance': (
        'par défaut — à confirmer : la pose lue sur le document est reliée '
        'à une ligne de la table société.'),
    'ligne_absente': (
        'aucune ligne de la table société des coefficients par type de pose '
        'ne correspond à la pose de ce toit.'),
    'ligne_sans_source': (
        'la ligne de la table société retenue pour cette pose est écartée : '
        'elle ne porte pas sa source.'),
    'ligne_sans_uc': (
        'la ligne de la table société retenue pour cette pose ne porte pas '
        'de Uc exploitable.'),
}

_MOTS_DITS = frozenset(MOTS_POSE.values())


def _mot_lu(valeur):
    """Le mot de l'écran d'une pose ou d'une ligne (:data:`MOTS_POSE`) ; un
    mot déjà dit (ou « X sur Y » de mots dits) revient tel quel ; ``None``
    pour tout le reste — jamais la clé, jamais « None »."""
    if not isinstance(valeur, str) or not valeur.strip():
        return None
    valeur = valeur.strip()
    if valeur in _MOTS_DITS:
        return valeur
    parties = valeur.split(' sur ')
    if len(parties) > 1 and all(p in _MOTS_DITS for p in parties):
        return valeur
    return MOTS_POSE.get(_normaliser(valeur))


def _dire_la_ligne_table(code):
    """La phrase d'un code ``ligne_table`` (:data:`LIBELLES_LIGNE_TABLE`),
    générique (:data:`LIBELLES_LIGNE_TABLE_GENERIQUES`) quand un mot manque,
    ``''`` sans code ou pour un code inconnu (rien d'inventé)."""
    if not isinstance(code, dict):
        return ''
    nom = code.get('code')
    modele = LIBELLES_LIGNE_TABLE.get(nom)
    if modele is None:
        return ''
    pose, genre = code.get('pose'), code.get('genre')
    if nom == 'correspondance':
        mots = ([_mot_lu(pose), _mot_lu(genre)]
                if pose in SURFACES_SUR_CHASSIS else [_mot_lu(genre)])
        pose_dite = None if None in mots else ' sur '.join(mots)
        besoins = (pose_dite, _mot_lu(code.get('ligne')))
    elif nom == 'ligne_absente':
        pose_dite = _mot_lu(pose)
        besoins = (pose_dite,)
    else:
        pose_dite = None
        besoins = (_mot_lu(code.get('ligne')),)
    if None in besoins:
        return LIBELLES_LIGNE_TABLE_GENERIQUES[nom]
    return modele.format(pose=pose_dite or '',
                         ligne=_mot_lu(code.get('ligne')) or '')


def _joindre(mention, ecart):
    """La mention de provenance suivie de la phrase de la table : après une
    phrase, celle de la table commence la suivante (majuscule)."""
    if not ecart:
        return mention
    if not mention:
        return ecart
    return f'{mention} {ecart[:1].upper()}{ecart[1:]}'


#: Lot 22 (reprise chaleur, point 2) — l'ANCIENNE forme rangée par le code
#: de ``main`` avant le code ``ligne_table`` : un numéro de décision entre
#: parenthèses (« (D-ACAL-84) »), une clé entre guillemets (« pose_libre »,
#: « chassis », « facade », « south », « None »), et l'écart collé en
#: minuscule après la phrase de provenance (« … pose. aucune ligne … »).
#: Point D : seules LES phrases de la table sont relues — un nom de pan entre
#: guillemets (« sol », « Zone 1 ») n'est jamais touché.
_DECISION_ANCIENNE = re.compile(r'\s*\(D-[A-Z]+-\d+\)')
_PHRASE_CORRESPONDANCE = re.compile(
    r'pose « (?P<pose>[^«»]+?) » lue sur le document, ligne « '
    r'(?P<ligne>[^«»]+?) » de la table société\.')
_PHRASE_ABSENTE = re.compile(
    r'(?P<a>[Aa])ucune ligne « (?P<pose>[^«»]+?) » dans la table société des '
    r'coefficients par type de pose\.')
_PHRASE_ECARTEE = re.compile(
    r'(?P<l>[Ll])a ligne « (?P<ligne>[^«»]+?) » de la table société '
    r'(?P<suite>est écartée : elle ne porte pas sa source\.|ne porte pas de '
    r'Uc exploitable\.)')
_ECART_EN_MINUSCULE = re.compile(r'(\.\s+)(aucune ligne|la ligne)\b')


def _premiere(lettre, phrase):
    """``phrase`` avec la casse de sa première lettre d'origine."""
    return (phrase[:1].upper() if lettre.isupper() else phrase[:1]) + phrase[1:]


def _redire_correspondance(m):
    poses = [_mot_lu(p) for p in m.group('pose').split(' sur ')]
    ligne = _mot_lu(m.group('ligne'))
    if None in poses or ligne is None:
        return LIBELLES_LIGNE_TABLE_GENERIQUES['correspondance'].split(' : ', 1)[1]
    return LIBELLES_LIGNE_TABLE['correspondance'].split(' : ', 1)[1].format(
        pose=' sur '.join(poses), ligne=ligne)


def _redire_absente(m):
    mot = _mot_lu(m.group('pose'))
    phrase = (LIBELLES_LIGNE_TABLE_GENERIQUES['ligne_absente'] if mot is None
              else LIBELLES_LIGNE_TABLE['ligne_absente'].format(pose=mot))
    return _premiere(m.group('a'), phrase)


def _redire_ecartee(m):
    code = ('ligne_sans_source' if m.group('suite').startswith('est')
            else 'ligne_sans_uc')
    brut = m.group('ligne').strip()
    # ``main`` y écrivait la POSE lue, pas toujours la ligne écartée : seule
    # une ligne de l'écran des réglages (ou un mot déjà dit) est redite.
    mot = (MOTS_POSE[brut] if brut in LIGNES_REGLAGES
           else brut if brut in _MOTS_DITS else None)
    phrase = (LIBELLES_LIGNE_TABLE_GENERIQUES[code] if mot is None
              else LIBELLES_LIGNE_TABLE[code].format(ligne=mot))
    return _premiere(m.group('l'), phrase)


def _en_clair(texte):
    """Un texte de chaleur RANGÉ, dit en clair : ni numéro de décision, ni
    clé de pose (dite par :data:`MOTS_POSE`, phrase générique pour une clé
    inconnue), l'écart en tête de sa phrase. Un texte déjà en clair (calcul
    d'aujourd'hui) revient inchangé."""
    if not isinstance(texte, str) or not texte:
        return texte
    texte = _DECISION_ANCIENNE.sub('', texte)
    texte = _PHRASE_CORRESPONDANCE.sub(_redire_correspondance, texte)
    texte = _PHRASE_ABSENTE.sub(_redire_absente, texte)
    texte = _PHRASE_ECARTEE.sub(_redire_ecartee, texte)
    return _ECART_EN_MINUSCULE.sub(
        lambda m: f'{m.group(1)}{m.group(2)[:1].upper()}{m.group(2)[1:]}',
        texte)


def _mention_dite(entree):
    """LA mention servie de l'étape « thermique » : dite depuis le code rangé
    (provenance + ``ligne_table``) ; un résultat rangé avant ce code n'a que
    sa phrase, servie :func:`_en_clair`."""
    if not isinstance(entree, dict):
        return ''
    if 'ligne_table' in entree:
        return _joindre(MENTIONS.get(entree.get('provenance'), ''),
                        _dire_la_ligne_table(entree.get('ligne_table')))
    return _en_clair(entree.get('mention')) or ''


#: Lot 22 (reprise chaleur 3, point E) — vrai hors de
#: :func:`textes_tels_que_ranges` : la copie servie est dite en clair.
_DIRE_EN_CLAIR = contextvars.ContextVar('calepinage_chaleur_en_clair',
                                        default=True)


@contextlib.contextmanager
def textes_tels_que_ranges():
    """Le temps du bloc, :func:`dire_les_mentions_de_chaleur` ne touche à
    rien : la lecture servie rend les textes RANGÉS. L'empreinte d'un livrable
    (``empreinte_livrable``) se calcule ainsi sur le rangé, comme avant la
    mise en clair — un mot changé ici ne change jamais une empreinte remise."""
    jeton = _DIRE_EN_CLAIR.set(False)
    try:
        yield
    finally:
        _DIRE_EN_CLAIR.reset(jeton)


def _dire_la_couverture_en_clair(couverture):
    """``entree.couverture`` (``chaine_pertes._dire_la_couverture``) : sa
    phrase et le motif de chaque pan omis, dits :func:`_en_clair` (le nom
    d'un pan entre guillemets n'est jamais touché)."""
    if not isinstance(couverture, dict):
        return
    if isinstance(couverture.get('texte'), str):
        couverture['texte'] = _en_clair(couverture['texte'])
    for pan in couverture.get('pans_omis') or ():
        if isinstance(pan, dict) and isinstance(pan.get('motif'), str):
            pan['motif'] = _en_clair(pan['motif'])


def dire_les_mentions_de_chaleur(blocs):
    """LA porte des textes de chaleur, au moment de SERVIR (écran, rapport,
    documents, assistant : tous lisent ``resultat_servi``). Tout dictionnaire
    de l'étape « thermique » des blocs est dit en clair : la mention de
    l'étape (:func:`_mention_dite`), son motif d'omission, le ``motif`` d'une
    ligne à renseigner (``cascade.a_renseigner.lignes[]`` /
    ``non_localisables[]``, qui portent ``etape``) et la couverture
    (``entree.couverture.texte`` / ``pans_omis[].motif``), par
    :func:`_en_clair`. Modifie ``blocs`` en place — l'appelant sert une COPIE
    du résultat rangé, jamais la base. Sans effet dans
    :func:`textes_tels_que_ranges`."""
    if not _DIRE_EN_CLAIR.get():
        return
    if isinstance(blocs, list):
        for element in blocs:
            dire_les_mentions_de_chaleur(element)
        return
    if not isinstance(blocs, dict):
        return
    if blocs.get('etape') == 'thermique':
        entree = blocs.get('entree')
        if isinstance(entree, dict) and ('mention' in entree
                                         or 'ligne_table' in entree):
            entree['mention'] = _mention_dite(entree)
        if isinstance(entree, dict):
            _dire_la_couverture_en_clair(entree.get('couverture'))
        for cle in ('motif_omission', 'motif'):
            if isinstance(blocs.get(cle), str):
                blocs[cle] = _en_clair(blocs[cle])
    for valeur in blocs.values():
        if isinstance(valeur, (dict, list)):
            dire_les_mentions_de_chaleur(valeur)


PROVENANCE_SOCIETE = 'societe'
PROVENANCE_FICHE = 'fiche'
PROVENANCE_NOCT = 'noct'

#: La mention qui accompagne chaque provenance — elle voyage dans
#: ``cascade[].entree`` pour que l'écran puisse la citer telle quelle.
MENTIONS = {
    PROVENANCE_SOCIETE: '',
    PROVENANCE_FICHE: (
        "coefficient de fiche appliqué à une pose non caractérisée : la "
        "société n'a pas saisi de Uc/Uv pour ce type de pose."),
    PROVENANCE_NOCT: (
        "NOCT : conditions open-rack, température sous-estimée pour une pose "
        'intégrée.'),
}

#: Les textes du marché, CITÉS et jamais recopiés en constantes.
REFERENCE = (
    'PVsyst — Array thermal losses : les valeurs U sont « fitted to '
    "measurements » et l'effet typique va de −0,2 à −0,4 %/°C "
    '(https://www.pvsyst.com/help/project-design/array-and-system-losses/'
    'array-thermal-losses/index.html) ; PV*SOL — Module temperature : ΔT de '
    '20 K en photovoltaïque flottant à 43 K en toiture intégrée non ventilée '
    '(https://help.valentin-software.com/pvsol/en/calculation/pv-modules/'
    'module-temperature/).')

LIBELLE = 'Échauffement des modules'

__all__ = ['CLE_REGLAGE', 'COLONNE_TEMPERATURE', 'CHAMPS_POSE',
           'POSE_INTEGRE', 'POSE_CHASSIS', 'PROVENANCE_SOCIETE',
           'PROVENANCE_FICHE', 'PROVENANCE_NOCT', 'MENTIONS', 'REFERENCE',
           'LIBELLE', 'LIBELLES_LIGNE_TABLE', 'appliquer',
           'dire_les_mentions_de_chaleur', 'textes_tels_que_ranges',
           'motif_chaleur_non_comptee', 'note_chaleur_gardee', 'socle_de_la_fiche']


def appliquer(serie, contexte):
    """``(serie, etape)`` — la dérate thermique horaire, ou son silence."""
    contexte = contexte if isinstance(contexte, dict) else {}
    # ACAL1607 — la fiche du module POSÉ (``construire_contexte``), à défaut
    # celle du module par défaut de l'entrée.
    fiche = contexte.get('fiche_module_pose') or contexte.get('fiche_module')
    fiche = dict(fiche) if isinstance(fiche, dict) else {}

    types_lus, type_pose, champ_pose = _poses_du_document(contexte)
    coefficients, entree_societe, code_table = _coefficients_societe(
        contexte, type_pose, _genre_de_pose(contexte, type_pose))
    ecart_societe = _dire_la_ligne_table(code_table)

    specs = dict(fiche)
    specs.update(coefficients)
    sequence = (_colonnes.en_colonnes((serie or {}).get('points'))
                if _colonnes.est_actif() else None)
    lu = {}
    if sequence is not None:
        # Lot 61 — dans une reprise en colonnes : les mêmes températures et
        # les mêmes cumuls, calculés colonne par colonne.
        mesure = perte_thermique(specs, sequence, cumuls=functools.partial(
            _cumuls_en_colonnes, sequence, lu))
        points = sequence
    else:
        points = list((serie or {}).get('points') or ())
        mesure = perte_thermique(specs, points)
    if not mesure['calculable']:
        # ACAL1607 — sans poste « thermique » saisi, aucun forfait n'est
        # conservé : le motif ne le dit pas. ACAL1655 — une phrase courte.
        motif = _motif_dit(mesure['motif'], _forfait_saisi(contexte))
        if ecart_societe:
            # ACAL1934 — la table société est REMPLIE mais ne sert pas cette
            # pose : la vraie cause part avec l'omission (``a_renseigner``).
            motif = f'{motif} Table société : {ecart_societe}'
        return serie, _etapes.etape_omise(
            LIBELLE, motif, champ=_champ_manquant(specs))

    provenance = _provenance(mesure['modele'], bool(coefficients))
    # Après une phrase, l'écart commence la suivante (majuscule). La mention
    # rangée est la phrase d'aujourd'hui ; le serveur la redit depuis le code
    # ``ligne_table`` au moment de servir (:func:`_mention_dite`).
    mention = _joindre(MENTIONS[provenance], ecart_societe)

    rendu = (_appliquer_en_colonnes(serie, sequence, lu['temperatures'],
                                    mesure)
             if lu.get('temperatures') is not None else None)
    rendue, sans_temperature = rendu or _appliquer_heure_par_heure(
        serie, list(points), mesure)
    entree = {
        'modele': mesure['modele'],
        'provenance': provenance,
        'mention': mention,
        'ligne_table': code_table,
        'type_pose': type_pose,
        'champ_type_pose': champ_pose,
        'types_pose_lus': types_lus,
        'reglage_societe': entree_societe,
        'parametres': dict(mesure['parametres']),
        'pct_pondere_irradiance': mesure['pct'],
        'heures_retenues': mesure['heures_retenues'],
        'heures_sans_temperature': sans_temperature,
        # CALX164 — ce que le vent a coûté ou n'a pas pu donner : les heures
        # qui portaient vraiment un ``ws10m``, et les hypothèses NOMMÉES qui
        # en découlent (fiche muette sur Uv, ou série muette sur le vent).
        'heures_avec_vent': mesure['heures_avec_vent'],
        'hypotheses': list(mesure['hypotheses']),
        'temperature_cellule_moyenne_c':
            mesure['temperature_cellule_moyenne_c'],
        'temperature_cellule_max_c': mesure['temperature_cellule_max_c'],
        'colonne_publiee': COLONNE_TEMPERATURE,
    }
    return rendue, _etapes.etape_appliquee(
        LIBELLE,
        source=PROVENANCE_SOCIETE if provenance == PROVENANCE_SOCIETE
        else PROVENANCE_FICHE,
        entree=entree, reference=REFERENCE,
        gain=_est_un_gain(serie, rendue))


# ── le type de pose, LU du document ────────────────────────────────────

def _poses_du_document(contexte):
    """``(types_lus, type_pose, champ)`` — rien n'est supposé hors du document.

    Le premier plan qui NOMME sa pose fixe le type retenu ; tous les types
    lus sont publiés pour qu'un document mixte soit VU plutôt que réduit en
    silence à son premier pan.
    """
    types = []
    retenu, champ = None, ''
    for plan in contexte.get('plans') or ():
        if not isinstance(plan, dict):
            continue
        type_plan, champ_plan = _pose_du_plan(plan)
        if type_plan is None:
            # R69 — une surface de pose (sol, ombrière, façade) n'a pas de
            # zone : ``simulation._plans_du_contexte`` ne lui donne ni type
            # ni géométrie. Son genre se lit sur le document lui-même.
            type_plan = _surface_du_plan(contexte, plan)
            champ_plan = CHAMP_SURFACE if type_plan else ''
        if type_plan is None:
            continue
        if type_plan not in types:
            types.append(type_plan)
        if retenu is None:
            retenu, champ = type_plan, champ_plan
    return types, retenu, champ


def _pose_du_plan(plan):
    """La pose d'UN plan, et le champ qui l'a donnée."""
    for champ in CHAMPS_POSE:
        valeur = plan.get(champ)
        if isinstance(valeur, str) and valeur.strip():
            return _normaliser(valeur), f'plans[].{champ}'
    flush = plan.get('flush')
    if not isinstance(flush, bool):
        geometrie = plan.get('geometry') or plan.get('geometrie')
        if isinstance(geometrie, dict):
            flush = geometrie.get('flush')
    if isinstance(flush, bool):
        return (POSE_INTEGRE if flush else POSE_CHASSIS), 'plans[].flush'
    return None, ''


def _surface_du_plan(contexte, plan):
    """R69 — le genre (« sol », « ombriere », « facade ») de la surface de
    pose que ce plan représente, lu dans ``layout.poseSurfaces`` : par son
    identifiant (``cle_pan``, la clé de ``pans_du_document``), à défaut par
    son libellé. ``None`` pour un pan de toit ou une surface introuvable."""
    document = contexte.get('layout')
    surfaces = (document.get('poseSurfaces')
                if isinstance(document, dict) else None)
    if not isinstance(surfaces, list):
        return None
    cles = {str(plan.get(champ)) for champ in ('cle_pan', 'pan', 'cle')
            if plan.get(champ) not in (None, '')}
    for champ in ('id', 'label'):
        for surface in surfaces:
            if (isinstance(surface, dict)
                    and surface.get(champ) not in (None, '')
                    and str(surface.get(champ)) in cles):
                kind = surface.get('kind')
                return _normaliser(kind) if isinstance(kind, str) \
                    and kind.strip() else None
    return None


def _normaliser(texte):
    """Une clé de pose comparable : minuscules, sans accent ni tiret."""
    brut = str(texte).strip().lower()
    accents = {'à': 'a', 'â': 'a', 'ä': 'a', 'é': 'e', 'è': 'e', 'ê': 'e',
               'ë': 'e', 'î': 'i', 'ï': 'i', 'ô': 'o', 'ö': 'o', 'ù': 'u',
               'û': 'u', 'ü': 'u', 'ç': 'c'}
    plat = ''.join(accents.get(lettre, lettre) for lettre in brut)
    return '_'.join(plat.replace('-', ' ').replace('_', ' ').split())


# ── la table société, et ce qu'elle exige d'elle-même ──────────────────

def _genre_de_pose(contexte, type_pose):
    """ACAL1671 — « chassis » ou « integre » : le type lu quand il l'est, sinon
    le booléen ``flush`` du premier pan qui le porte. Le document réel nomme
    sa famille (« south », « eastwest »), pas sa pose : c'est ``flush`` qui
    distingue le panneau à plat sur la couverture du panneau relevé. ``None``
    quand rien ne le dit — la correspondance n'est jamais devinée."""
    if type_pose in CORRESPONDANCE_POSE:
        return type_pose
    for plan in contexte.get('plans') or ():
        if not isinstance(plan, dict):
            continue
        flush = plan.get('flush')
        if not isinstance(flush, bool):
            geometrie = plan.get('geometry') or plan.get('geometrie')
            flush = (geometrie.get('flush')
                     if isinstance(geometrie, dict) else None)
        if isinstance(flush, bool):
            return POSE_INTEGRE if flush else POSE_CHASSIS
        if _surface_du_plan(contexte, plan) in SURFACES_SUR_CHASSIS:
            # R69 — un champ au sol ou une ombrière DU DOCUMENT : modules
            # relevés sur châssis. Un type « ombriere » simplement nommé
            # sur un plan, sans surface de pose, n'est pas deviné.
            return POSE_CHASSIS
    return None


def _coefficients_societe(contexte, type_pose, genre=None):
    """``(coefficients, entree_publiee, code)`` lus dans le réglage société.

    Une entrée de la table qui ne porte pas sa propre ``source`` n'est PAS
    employée : elle est écartée, et l'écart est dit dans la mention (D-CALX 7
    — un chiffre qu'on ne peut pas sourcer ne se défend pas).

    ACAL1671 (D-ACAL-84) — sans ligne à son nom, la pose se relie à une ligne de
    la table par :data:`CORRESPONDANCE_POSE` (``genre`` : châssis ou
    affleurant), et la mention dit « par défaut — à confirmer ».

    Lot 22 (reprise chaleur, point 2) — ``code`` est un CODE
    (``{code, pose, genre, ligne}``, des clés ; ``None`` sans rien à dire),
    jamais une phrase : :func:`_dire_la_ligne_table` la dit.
    """
    saisie = _etapes.reglage(contexte, CLE_REGLAGE)
    if not saisie or (type_pose is None and genre is None):
        return {}, None, None
    table = saisie.get('valeur')
    if not isinstance(table, dict):
        return {}, None, None
    entree, defaut, ligne_lue = None, None, type_pose
    for cle, valeur in table.items():
        if _normaliser(cle) == type_pose and isinstance(valeur, dict):
            entree = valeur
            break
    ligne_par_defaut = CORRESPONDANCE_POSE.get(genre)
    if entree is None and ligne_par_defaut is not None:
        for cle, valeur in table.items():
            if (_normaliser(cle) == ligne_par_defaut
                    and isinstance(valeur, dict)):
                entree, ligne_lue = valeur, cle
                defaut = {'code': 'correspondance', 'pose': type_pose,
                          'genre': genre, 'ligne': ligne_par_defaut}
                break
    if entree is None:
        return {}, None, {'code': 'ligne_absente',
                          'pose': type_pose or genre}
    if not (entree.get('source') or '').strip():
        return {}, None, {'code': 'ligne_sans_source', 'ligne': ligne_lue}
    uc = _nombre(entree.get('uc_w_m2k'))
    if uc is None or uc <= 0:
        return {}, None, {'code': 'ligne_sans_uc', 'ligne': ligne_lue}
    coefficients = {'uc_w_m2k': uc, 'uv_w_m3sk': _nombre(entree.get(
        'uv_w_m3sk'))}
    publiee = {
        'type_pose': type_pose,
        'uc_w_m2k': uc,
        'uv_w_m3sk': coefficients['uv_w_m3sk'],
        'source': entree.get('source'),
        'reference': entree.get('reference') or '',
        'source_du_reglage': saisie.get('source'),
    }
    return coefficients, publiee, defaut


def _provenance(modele, table_societe_employee):
    if modele == MODELE_NOCT:
        return PROVENANCE_NOCT
    if modele == MODELE_FAIMAN and table_societe_employee:
        return PROVENANCE_SOCIETE
    return PROVENANCE_FICHE


#: ACAL1607 — la phrase des motifs de ``services/thermique.py`` qui n'est
#: vraie que si un poste « thermique » forfaitaire est SAISI.
PHRASE_FORFAIT = ' Le poste forfaitaire est conservé et annoncé comme hypothèse.'


#: ACAL1655 — les trois refus de ``services/thermique.py`` dits en une phrase
#: courte (début du motif du modèle → phrase) ; le forfait saisi est dit en
#: fin de phrase, jamais dans une seconde phrase.
PHRASES_DITES = (
    ('La fiche du panneau ne porte pas son coefficient',
     "La fiche du panneau n'a pas son coefficient de température de "
     "puissance : la perte thermique n'est pas calculée"),
    ('La fiche du panneau ne porte ni NOCT',
     "La fiche du panneau n'a ni NOCT ni coefficient d'échange Uc : la "
     "perte thermique n'est pas calculée"),
    ('La série horaire fournie ne porte aucune heure',
     "La météo ne donne pas la température de l'air (relancez la simulation "
     "ou déposez un fichier météo) : perte thermique non calculée"),
)
FORFAIT_CONSERVE = ', le forfait saisi est conservé.'


def _motif_dit(motif, forfait_saisi):
    """Le motif du modèle de chaleur, en une phrase courte. Un motif inconnu
    revient tel quel (hors forfait non saisi)."""
    for debut, phrase in PHRASES_DITES:
        if motif.startswith(debut):
            garde_le_forfait = PHRASE_FORFAIT in motif and forfait_saisi
            return phrase + (FORFAIT_CONSERVE if garde_le_forfait else '.')
    return motif if forfait_saisi else motif.replace(PHRASE_FORFAIT, '')


def _forfait_saisi(contexte):
    """Un poste « thermique » saisi avec un pourcentage lisible ?"""
    return any(isinstance(poste, dict) and poste.get('poste') == 'thermique'
               and _nombre(poste.get('pct')) is not None
               for poste in contexte.get('postes_saisis') or ())


def _champ_manquant(specs):
    """LE champ à saisir pour que l'étape devienne calculable.

    Trois refus possibles, trois champs différents : le coefficient de
    puissance de la fiche, le couple Uc/Uv (société) ou la NOCT, et enfin les
    colonnes de la série quand la fiche dit tout mais que la météo est muette.
    """
    if _nombre(specs.get('temp_coeff_pmax_pct_c')) is None:
        return CHAMP_COEFFICIENT_PUISSANCE
    uc = _nombre(specs.get('uc_w_m2k'))
    if (uc is None or uc <= 0) and _nombre(specs.get('noct_c')) is None:
        return CHAMP_COEFFICIENTS_POSE
    return CHAMP_METEO_TEMPERATURE


# ── lot 67 (chaleur) : sans la chaleur, le résultat n'est pas complet ──

#: Le champ de la fiche du panneau sans lequel la chaleur n'est pas comptée.
CHAMP_COEFFICIENT_PUISSANCE = 'fiche_module.temp_coeff_pmax_pct_c'

#: Le champ manquant quand la météo n'a pas de température (fiche complète).
CHAMP_METEO_TEMPERATURE = 'serie_horaire.gi_w_m2 et serie_horaire.t2m_c'

#: D-ACAL-309 puis D-ACAL-316 — les données sans lesquelles la chaleur n'est
#: pas comptée ET le résultat n'est pas complet : le champ que le motif
#: d'omission nomme → le fait, dit dans le motif de péremption.
DONNEES_DE_CHALEUR = {
    CHAMP_COEFFICIENT_PUISSANCE: (
        "la fiche du panneau n'a pas son coefficient de température de "
        'puissance'),
    CHAMP_COEFFICIENTS_POSE: (
        "la fiche du panneau n'a ni NOCT ni coefficient d'échange Uc"),
    CHAMP_METEO_TEMPERATURE: (
        "la météo ne donne pas la température de l'air"),
}

#: Le motif de péremption d'un résultat RANGÉ « complet » sans la chaleur.
CHALEUR_DITE_COMPLETE = (
    "la perte due à la chaleur n'était pas comptée ({fait}), et le résultat "
    'se disait complet')


def _donnee_de_chaleur_absente(etape):
    """Le champ de :data:`DONNEES_DE_CHALEUR` faute duquel une étape
    « thermique » est OMISE (celui que son motif nomme), ``None`` sinon."""
    from ..a_renseigner import FORMAT_CHAMP_MANQUANT

    if not isinstance(etape, dict) or etape.get('etape') != 'thermique':
        return None
    motif = str(etape.get('motif_omission') or '')
    return next((champ for champ in DONNEES_DE_CHALEUR
                 if FORMAT_CHAMP_MANQUANT.format(champ=champ).strip()
                 in motif), None)


def _donnees_absentes(cascades):
    """Les champs de :data:`DONNEES_DE_CHALEUR` manquants des ``cascades``,
    dans l'ordre de la table."""
    absents = {_donnee_de_chaleur_absente(etape) for cascade in cascades or ()
               if isinstance(cascade, dict)
               for etape in cascade.get('etapes') or ()}
    return [champ for champ in DONNEES_DE_CHALEUR if champ in absents]


def socle_de_la_fiche(cascades):
    """Lot 67 (chaleur) — ``['thermique']`` quand une des ``cascades`` omet
    la chaleur FAUTE d'une de ses données, ``[]`` sinon : le coefficient de
    température de la fiche du panneau (D-ACAL-309), ou, même règle
    (D-ACAL-316, 22/12/2026), ni Uc ni NOCT, ou une météo sans température.

    Lu par ``chaine_pertes.completude_de_la_chaine`` : comme une perte du
    socle non saisie, l'échauffement non compté fait du P50 une BORNE HAUTE
    (mention, PR et quantiles masqués). Aucune valeur n'est supposée à la
    place (D-CALX 7, aucun forfait dans ce module). Une chaleur calculée —
    par la fiche ou par la table société — n'est jamais concernée : son
    résultat ne bouge pas.
    """
    return ['thermique'] if _donnees_absentes(cascades) else []


def _chaleur_dite_complete(resultat, champs):
    """Un résultat RANGÉ dont le total ne compte pas la chaleur omise faute
    d'une des données ``champs`` (rangé avant D-ACAL-309 / D-ACAL-316) : son
    motif, ``''`` sinon."""
    production = resultat.get('production')
    total = production.get('total') if isinstance(production, dict) else None
    if not isinstance(total, dict) or 'thermique' in (
            total.get('socle_manquant') or ()):
        return ''
    ombrage = resultat.get('ombrage')
    lignes = ombrage.get('par_pan') if isinstance(ombrage, dict) else None
    cascades = [resultat.get('cascade')] + [
        ligne.get('cascade') for ligne in lignes or ()
        if isinstance(ligne, dict)]
    faits = [DONNEES_DE_CHALEUR[champ] for champ in _donnees_absentes(cascades)
             if champ in champs]
    if not faits or not socle_de_la_fiche(cascades):
        return ''
    return (DEBUT_MOTIF_CHALEUR
            + CHALEUR_DITE_COMPLETE.format(fait=' ; '.join(faits)) + '.')


# ── un résultat RANGÉ avant R69 (lot 22, reprise) ──────────────────────

#: Les mots d'une surface de pose sur châssis, tels qu'on les lit.
SURFACES_DITES = {'sol': 'le champ au sol', 'ombriere': "l'ombrière"}
SURFACES_DITES_DE = {'sol': 'du champ au sol', 'ombriere': "de l'ombrière"}

#: Le motif de péremption d'un résultat rangé avant R69 : une cause, ou deux.
DEBUT_MOTIF_CHALEUR = 'Simulation à relancer : '
CHALEUR_NON_COMPTEE = (
    "la perte due à la chaleur n'était pas comptée pour {surfaces}")
CHALEUR_PAR_LA_FICHE = (
    'la perte due à la chaleur {surfaces} était estimée avec la fiche du '
    'panneau, sans le réglage « Échauffement selon la pose » de la société')


def motif_chaleur_non_comptee(resultat, document, porteur=None):
    """Lot 22 (reprise R69) — le motif de péremption d'un résultat RANGÉ
    avant que la chaleur d'un champ au sol ou d'une ombrière soit comptée,
    ``''`` sinon.

    Avant R69, un pan issu d'une surface de pose ``sol`` / ``ombriere`` ne
    lisait pas sa pose : sans Uc ni NOCT sur la fiche l'étape s'omettait,
    avec l'un d'eux elle prenait la fiche ; aujourd'hui la ligne « pose
    libre » de la table société la sert. L'empreinte n'a pas bougé (le code
    des étapes n'y entre pas) : sans ce motif le vieux chiffre resterait
    servi « à jour ».

    Un pan est jugé sur ce que le résultat rangé GARDE, rien d'autre : sa
    cascade (``ombrage.par_pan[].cascade``) et les réglages FIGÉS au calcul
    (``simulation.reglages_utilises`` — ceux d'aujourd'hui, puisque
    l'empreinte n'a pas bougé). Il est d'avant R69 quand le document le
    décrit comme une surface ``sol`` / ``ombriere``, que la table société
    figée le sert (sinon le calcul d'aujourd'hui rend le même chiffre), et
    que son étape « thermique » est OMISE faute de Uc et de NOCT, ou
    APPLIQUÉE sans avoir lu la pose (``entree.champ_type_pose`` vide : un
    calcul d'après R69 y écrit :data:`CHAMP_SURFACE`). Un pan de toit n'est
    jamais touché ; un résultat recalculé avec R69 ne l'est plus.

    Lot 67 (chaleur) — d'abord : un résultat rangé qui se dit complet alors
    que la fiche du panneau n'avait pas son coefficient de chaleur
    (:func:`_chaleur_dite_complete`) ; recalculé, il porte la chaleur dans
    son socle manquant et n'est plus jamais dit à relancer. D-ACAL-316 — de
    même, EN DERNIER (la table société sert peut-être la surface : la cause
    R69 est la plus juste), sans Uc ni NOCT ou sans température météo.

    Cette seule cause ne périme JAMAIS le résultat d'un ``porteur`` dont le
    devis est envoyé (le client a reçu ce chiffre) ou refuse la relance
    (accepté, refusé, expiré, remplacé) : :func:`note_chaleur_gardee` le dit
    en interne.
    """
    if not isinstance(resultat, dict):
        return ''
    return (_chaleur_a_relancer(resultat, (CHAMP_COEFFICIENT_PUISSANCE,), porteur)
            or _motif_avant_r69(resultat, document)
            or _chaleur_a_relancer(resultat, DONNEES_DE_CHALEUR, porteur))


def _chaleur_a_relancer(resultat, champs, porteur):
    """:func:`_chaleur_dite_complete`, ``''`` quand le devis lié garde le
    résultat. Le devis n'est lu que si la chaleur manque (aucune requête de
    plus pour un résultat sain)."""
    from ..verrou import devis_garde_le_resultat

    motif = _chaleur_dite_complete(resultat, champs)
    return '' if motif and devis_garde_le_resultat(porteur) else motif


#: La note INTERNE d'un résultat gardé malgré sa chaleur non comptée : jamais
#: dans ``avertissements`` (imprimés dans les documents du client).
NOTE_CHALEUR_GARDEE = (
    'Fiche sans donnée de chaleur ({fait}) : perte due à la chaleur non '
    'comptée, résultat gardé tel que le client l\'a reçu.')


def note_chaleur_gardee(porteur):
    """La note interne du résultat rangé sur ``porteur`` (calepinage ou
    variante), ``''`` s'il compte la chaleur ou si son devis ne le garde pas
    (brouillon ou aucun devis : à relancer). Lecture pure."""
    from ..verrou import devis_garde_le_resultat

    resultat = getattr(porteur, 'resultat', None)
    if not isinstance(resultat, dict):
        return ''
    faits = [fait for champ, fait in DONNEES_DE_CHALEUR.items()
             if _chaleur_dite_complete(resultat, (champ,))]
    if not faits or not devis_garde_le_resultat(porteur):
        return ''
    return NOTE_CHALEUR_GARDEE.format(fait=' ; '.join(faits))


def _motif_avant_r69(resultat, document):
    """La part R69 de :func:`motif_chaleur_non_comptee`."""
    if not isinstance(document, dict):
        return ''
    simulation = resultat.get('simulation')
    figes = (simulation.get('reglages_utilises')
             if isinstance(simulation, dict) else None)
    ombrage = resultat.get('ombrage')
    lignes = ombrage.get('par_pan') if isinstance(ombrage, dict) else None
    if not isinstance(figes, dict) or not isinstance(lignes, list):
        return ''
    contexte = {'layout': document, 'reglages_simulation': figes}
    omises, par_la_fiche = set(), set()
    for ligne in lignes:
        if not isinstance(ligne, dict):
            continue
        etape = _thermique_de_la_cascade(ligne.get('cascade'))
        if etape is None:
            continue
        surface = _surface_du_plan(contexte, {'pan': ligne.get('pan')})
        if surface not in SURFACES_SUR_CHASSIS:
            continue
        if not _coefficients_societe(contexte, surface, POSE_CHASSIS)[0]:
            continue  # la table ne la sert pas : même chiffre aujourd'hui
        motif = etape.get('motif_omission')
        if motif:
            if f'« {CHAMP_COEFFICIENTS_POSE} »' in str(motif):
                omises.add(surface)
            continue
        entree = etape.get('entree')
        if not (isinstance(entree, dict) and entree.get('champ_type_pose')):
            par_la_fiche.add(surface)
    causes = []
    if omises:
        causes.append(CHALEUR_NON_COMPTEE.format(
            surfaces=_surfaces_dites(omises, SURFACES_DITES)))
    if par_la_fiche:
        causes.append(CHALEUR_PAR_LA_FICHE.format(
            surfaces=_surfaces_dites(par_la_fiche, SURFACES_DITES_DE)))
    if not causes:
        return ''
    return DEBUT_MOTIF_CHALEUR + ' ; '.join(causes) + '.'


def _thermique_de_la_cascade(cascade):
    if not isinstance(cascade, dict):
        return None
    for etape in cascade.get('etapes') or ():
        if isinstance(etape, dict) and etape.get('etape') == 'thermique':
            return etape
    return None


def _surfaces_dites(surfaces, mots):
    return ' et '.join(mots[cle] for cle in SURFACES_SUR_CHASSIS
                       if cle in surfaces)


# ── la dérate, heure par heure ─────────────────────────────────────────

def _appliquer_heure_par_heure(serie, points, mesure):
    """``(serie_rendue, heures_sans_temperature)`` — copie PURE des points."""
    gamma = mesure['parametres']['temp_coeff_pmax_pct_c']
    modele = mesure['modele']
    parametres = {cle: valeur for cle, valeur in mesure['parametres'].items()
                  if cle in ('uc_w_m2k', 'uv_w_m3sk', 'noct_c')}
    colonne = _etapes.colonne_energie(serie)
    rendus = []
    sans_temperature = 0
    for point in points:
        if not isinstance(point, dict):
            rendus.append(point)
            continue
        copie = dict(point)
        temperature = _temperature(point, modele, parametres)
        if temperature is None:
            sans_temperature += 1
            rendus.append(copie)
            continue
        copie[COLONNE_TEMPERATURE] = round(temperature, 2)
        if colonne is not None:
            valeur = _nombre(point.get(colonne))
            if valeur is not None:
                facteur = 1.0 + gamma * (temperature - TEMPERATURE_STC_C) \
                    / 100.0
                copie[colonne] = valeur * facteur
        rendus.append(copie)
    rendue = dict(serie)
    rendue['points'] = rendus
    if colonne is not None:
        rendue['colonne_energie'] = colonne
    return rendue, sans_temperature


def _temperature(point, modele, parametres):
    irradiance = _nombre(point.get('gi_w_m2'))
    if irradiance is None:
        irradiance = _nombre(point.get('gh_w_m2'))
    if irradiance is None:
        return None
    return temperature_cellule(
        t_air_c=point.get('t2m_c'), irradiance_w_m2=irradiance,
        modele=modele, vent_m_s=point.get('ws10m'), **parametres)


def _est_un_gain(avant, apres):
    """Le bilan de l'étape ajoute-t-il de l'énergie ? (site froid)."""
    depart = _etapes.energie_kwh(avant)
    arrivee = _etapes.energie_kwh(apres)
    if depart is None or arrivee is None:
        return False
    return arrivee > depart


# ── Lot 61 — la même dérate, en colonnes (reprise ``chaine_colonnes``) ──

def _cumuls_en_colonnes(sequence, lu, _points, gamma, modele, parametres):
    """Les six cumuls de ``perte_thermique``, au bit près, en colonnes.

    Les sommes restent SÉQUENTIELLES (``somme_sequentielle``), le maximum est
    celui de Python ; ``lu['temperatures']`` garde les températures pour la
    dérate. Une colonne illisible en colonnes ⇒ la boucle de référence.
    """
    temperatures = _temperatures_en_colonnes(sequence, modele, parametres)
    lu['temperatures'] = temperatures
    if temperatures is None:
        return cumuls_point_par_point(list(sequence), gamma, modele,
                                      parametres)
    irradiance, temperature, calculee, avec_vent = temperatures
    retenue = calculee & (irradiance > 0)
    t_retenues = temperature[retenue]
    g_retenues = irradiance[retenue]
    perte_pct = -gamma * (t_retenues - TEMPERATURE_STC_C)
    somme = _colonnes.somme_sequentielle
    return (somme(perte_pct * g_retenues), somme(g_retenues),
            somme(t_retenues), int(retenue.sum()),
            int((retenue & avec_vent).sum()),
            max(t_retenues.tolist()) if t_retenues.size else None)


def _temperatures_en_colonnes(sequence, modele, parametres):
    """``(irradiance, température, calculée, vent lu)`` — ``temperature_cellule``
    point par point, mêmes opérations dans le même ordre ; ``None`` si une
    colonne porte une valeur que les colonnes ne lisent pas."""
    lues = [sequence.colonne(nom) for nom in
            ('gi_w_m2', 'gh_w_m2', 't2m_c', 'ws10m')]
    if any(lue is None for lue in lues):
        return None
    (gi, gi_lue), (gh, gh_lue), (t_air, t_lue), (vent, vent_lu) = lues
    gi_lue = gi_lue & np.isfinite(gi)
    gh_lue = gh_lue & np.isfinite(gh)
    t_lue = t_lue & np.isfinite(t_air)
    vent_lu = vent_lu & np.isfinite(vent)
    irradiance = np.where(gi_lue, gi, gh)
    calculee = (gi_lue | gh_lue) & t_lue & (irradiance >= 0)
    with np.errstate(all='ignore'):
        if modele == MODELE_FAIMAN:
            uc = _nombre(parametres.get('uc_w_m2k'))
            if uc is None or uc <= 0:
                calculee = calculee & False
                uc = 1.0
            uv = _nombre(parametres.get('uv_w_m3sk')) or 0.0
            vent_retenu = np.where(vent_lu, vent, 0.0)
            echange = uc + uv * np.where(vent_retenu > 0.0, vent_retenu, 0.0)
            calculee = calculee & (echange > 0)
            temperature = t_air + irradiance / echange
        elif modele == MODELE_NOCT and _nombre(parametres.get('noct_c')) \
                is not None:
            pente = ((_nombre(parametres.get('noct_c')) - NOCT_TEMPERATURE_AIR_C)
                     / NOCT_IRRADIANCE_W_M2)
            temperature = t_air + pente * irradiance
        else:
            calculee = calculee & False
            temperature = t_air
    return irradiance, temperature, calculee, vent_lu


def _appliquer_en_colonnes(serie, sequence, temperatures, mesure):
    """``_appliquer_heure_par_heure`` en colonnes, ou ``None`` (référence)."""
    _irradiance, temperature, calculee, _vent = temperatures
    colonne = _etapes.colonne_energie(serie)
    energie = sequence.colonne(colonne) if colonne is not None else None
    if colonne is not None and energie is None:
        return None
    arrondies = np.zeros(len(temperature), dtype=np.float64)
    arrondies[calculee] = [round(valeur, 2)
                           for valeur in temperature[calculee].tolist()]
    suite = sequence.avec(COLONNE_TEMPERATURE, arrondies, calculee)
    if colonne is not None:
        gamma = mesure['parametres']['temp_coeff_pmax_pct_c']
        valeurs, lue = energie
        with np.errstate(all='ignore'):
            facteur = 1.0 + gamma * (temperature - TEMPERATURE_STC_C) / 100.0
            suite = suite.avec(colonne, valeurs * facteur,
                               calculee & lue & np.isfinite(valeurs))
    rendue = dict(serie)
    rendue['points'] = suite
    if colonne is not None:
        rendue['colonne_energie'] = colonne
    return rendue, len(sequence) - int(calculee.sum())

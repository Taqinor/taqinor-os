"""CALX147 — LE REGISTRE DES ÉTAPES de la chaîne de pertes séquentielle.

CE QUE CE PAQUET EST
---------------------
Un seul mécanisme, et rien d'autre : ``services/chaine_pertes.py`` parcourt
``ORDRE_ETAPES`` et demande ICI le module de chaque poste. Une étape vit dans
SON fichier ``services/etapes/<poste>.py`` ; elle n'est jamais écrite dans
l'ordonnanceur, et l'ordonnanceur n'est jamais rouvert pour en ajouter une.

COMMENT UNE LANE D'ÉTAPE S'ENREGISTRE — LA RECETTE COMPLÈTE
-------------------------------------------------------------
1. Elle crée ``services/etapes/<poste>.py`` où ``<poste>`` est EXACTEMENT le
   nom qui figure déjà dans ``chaine_pertes.ORDRE_ETAPES`` (CALX148). Le nom
   est le seul point de rendez-vous : aucune ligne à ajouter nulle part,
   aucun import à déclarer, aucune table à éditer.
2. Elle y écrit une fonction PURE :

       def appliquer(serie, contexte):
           ...
           return serie, etape

   ``serie`` entre et ressort ; ``etape`` est un dict des SIX clés de
   :data:`CLES_ETAPE` (``libelle``, ``gain``, ``source``, ``entree``,
   ``reference``, ``motif_omission``). L'ordonnanceur y ajoute lui-même
   ``rang``, ``etape``, ``kwh_avant``, ``kwh_apres``, ``perte_kwh`` et
   ``perte_pct`` : une étape qui les renseignerait serait REFUSÉE en étant
   nommée. Les deux constructeurs :func:`etape_omise` et
   :func:`etape_appliquee` produisent la forme attendue — les utiliser évite
   d'avoir à connaître les six clés.
3. Entrée absente ⇒ l'étape est OMISE en nommant ce qui manque, et la série
   ressort INCHANGÉE (l'ordonnanceur le vérifie et refuse le contraire).
   Jamais un forfait, jamais un 0 % (D-CALX 7).
4. Une étape qui rend plus d'énergie qu'elle n'en a reçu déclare
   ``gain=True`` ; sans cela l'ordonnanceur la refuse en la nommant.
5. Le module d'étape n'appelle JAMAIS PVGIS lui-même : il lit la série de son
   pan par ``contexte['serie_du_pan']`` (CALX155). Une requête par PLAN,
   jamais par module.

CE QUE ``contexte`` PORTE (le même dict pour toutes les étapes, construit par
``services/simulation.py``, CALX5 — une étape ne lit JAMAIS la base) :

* ``reglages_simulation`` — la section société « simulation » (CALX145),
  ``{clé: {valeur, source, reference}}``. Se lit par :func:`reglage`, qui
  refuse une clé hors ``parametres_cles.registre('simulation')`` ; une clé
  non saisie rend ``None`` et l'étape s'omet en NOMMANT la clé.
* ``fiche_module`` / ``fiche_onduleur`` — les specs produit déjà résolues
  (``apps.stock`` par son sélecteur), ou ``{}``.
* ``site`` — ``{lat, lon, altitude_m, fuseau}`` ; la position du soleil se
  calcule par ``core.calepinage.soleil.position_solaire`` (CALX146), que
  l'étape importe directement (fonction pure du noyau, aucun état).
* ``meteo`` — le bloc de provenance météo (CALX143), dont
  ``horizon.origine`` et le compteur ``appels_pvgis`` (CALX155).
* ``plans`` — les pans du document, chacun au moins
  ``{cle, inclinaison_deg, azimut_pvgis_deg}``.
* ``ombrage`` — les lectures d'ombrage du constructeur (``solar_access``,
  matrice 12×24…), telles que le document les porte.
* ``postes_saisis`` — la LISTE PLATE des postes de pertes saisis
  (``resultat['pertes']``, D-CALX 11). Une étape ne la lit PAS : l'arbitrage
  entre le calculé et le saisi appartient à l'ordonnanceur (CALX149).
* ``serie_du_pan`` — l'accès météo partagé, installé par l'ordonnanceur.
* ``hash_entree`` — l'empreinte du document simulé.

LA SÉRIE, ET L'ÉNERGIE QU'ON Y LIT
------------------------------------
``serie`` est le document de CALX142 : ``{points: [...], pas_minutes,
colonne_energie}``. L'énergie de la série se lit par :func:`energie_kwh`, qui
somme UNE colonne nommée — celle que ``serie['colonne_energie']`` déclare,
sinon la première de :data:`ORDRE_COLONNES_ENERGIE` réellement présente. Une
étape qui change de porteur d'énergie (le continu qui devient de
l'alternatif) le DÉCLARE en posant ``colonne_energie`` sur la série qu'elle
rend : personne ne le devine à sa place. Aucune colonne lisible ⇒ l'énergie
est INCONNUE (``None``), et la cascade publie des ``null``, jamais des zéros.
"""
from __future__ import annotations

from importlib import import_module

from apps.calepinage.services import chaine_colonnes as _colonnes

#: Le pas de temps d'une série ``seriescalc`` : PVGIS la publie HEURE PAR
#: HEURE (``services/pvgis_serie.py`` ne lit pas d'autre pas). Ce n'est donc
#: pas un défaut inventé, c'est la cadence de la source — une série qui porte
#: son propre ``pas_minutes`` (CALX142) prime toujours.
PAS_MINUTES_PVGIS = 60
#: Lot 64 (rejeu 29) — clé du contexte d'une case de balayage (``comparer=False``) : le bloc
#: ``serie_horaire`` (export CSV) n'est pas bâti, aucune case ne le lit ni ne l'écrit.
SANS_SERIE_HORAIRE = 'sans_serie_horaire'

#: Les colonnes de points qui portent une PUISSANCE, et leur facteur vers le
#: kilowatt. Une colonne absente de cette table n'est pas une énergie.
FACTEURS_KW = {
    'p_ac_kw': 1.0,
    'p_dc_kw': 1.0,
    'p_w': 0.001,
}

#: L'ordre de recherche quand la série ne DÉCLARE pas sa colonne d'énergie :
#: du plus aval (l'alternatif livré) au plus amont (la colonne ``p_w`` que
#: ``services/pvgis_serie.py::serie_horaire`` écrit aujourd'hui).
ORDRE_COLONNES_ENERGIE = ('p_ac_kw', 'p_dc_kw', 'p_w')

#: Les SIX clés qu'une étape renseigne. Les six autres (``rang``, ``etape``,
#: ``kwh_avant``, ``kwh_apres``, ``perte_kwh``, ``perte_pct``) sont de
#: l'ordonnanceur seul — c'est ce qui rend la cascade continue par
#: construction et non par discipline.
CLES_ETAPE = ('libelle', 'gain', 'source', 'entree', 'reference',
              'motif_omission')

#: Le motif publié quand le module d'une étape déclarée n'existe pas encore.
MOTIF_NON_LIVREE = (
    "Cette étape n'est pas encore disponible : la série ressort inchangée, sans forfait.")

__all__ = [
    'PAS_MINUTES_PVGIS', 'FACTEURS_KW', 'ORDRE_COLONNES_ENERGIE',
    'CLES_ETAPE', 'MOTIF_NON_LIVREE', 'chemin_module', 'charger',
    'colonne_energie', 'energie_kwh', 'mettre_a_l_echelle', 'etape_omise',
    'etape_appliquee', 'reglage', 'repli_de_conception', 'fiche_du_module',
]


def chemin_module(poste):
    """Le chemin d'import du module d'une étape.

    Un seul endroit du dépôt le compose : une lane d'étape n'a jamais à
    écrire ce chemin elle-même.
    """
    return f'{__name__}.{poste}'


def charger(poste):
    """Le module de l'étape ``poste``, ou ``None`` s'il n'est pas livré.

    Résolution PARESSEUSE par le nom : une lane d'étape n'a donc aucune ligne
    à ajouter ici ni dans l'ordonnanceur. ``ModuleNotFoundError`` n'est avalée
    que si c'est BIEN ce module qui manque — une dépendance absente À
    L'INTÉRIEUR d'un module d'étape livré remonte telle quelle, sans quoi une
    étape cassée se lirait « non livrée » et personne ne verrait l'erreur.
    """
    chemin = chemin_module(poste)
    try:
        return import_module(chemin)
    except ModuleNotFoundError as erreur:
        if erreur.name != chemin:
            raise
        return None


def colonne_energie(serie):
    """La colonne de points qui porte l'énergie, ou ``None``.

    La DÉCLARATION de la série prime ; à défaut, la première colonne connue
    réellement présente dans les points. Rien n'est deviné au-delà.
    """
    if not isinstance(serie, dict):
        return None
    declaree = serie.get('colonne_energie')
    if declaree:
        return declaree if declaree in FACTEURS_KW else None
    points = serie.get('points') or []
    if not points or not isinstance(points[0], dict):
        return None
    for nom in ORDRE_COLONNES_ENERGIE:
        if nom in points[0]:
            return nom
    return None


def energie_kwh(serie):
    """L'énergie de la série en kWh, ou ``None`` si elle est INCONNUE.

    ``None`` n'est pas zéro : une série dont aucune colonne n'est lisible n'a
    pas une production nulle, elle a une production qu'on ne sait pas lire.
    La cascade publie alors des ``null`` (contrat CALX141), jamais des 0.
    """
    nom = colonne_energie(serie)
    if nom is None:
        return None
    facteur = FACTEURS_KW[nom]
    pas_minutes = serie.get('pas_minutes') or PAS_MINUTES_PVGIS
    heures = float(pas_minutes) / 60.0
    points = serie.get('points') or []
    # Lot 61 — en colonnes, la même somme séquentielle (``chaine_colonnes``).
    total = _colonnes.energie_brute(points, nom)
    if total is not None:
        return total * facteur * heures
    total = 0.0
    for point in points:
        valeur = point.get(nom)
        if valeur is None:
            continue
        if type(valeur) is float:  # lot 21 : float(x) rend x lui-même, sans try
            total += valeur
            continue
        try:
            total += float(valeur)
        except (TypeError, ValueError):
            continue
    return total * facteur * heures


def mettre_a_l_echelle(serie, facteur):
    """Une COPIE de la série dont la colonne d'énergie est multipliée.

    Pure : ni la série reçue ni ses points ne sont modifiés — deux étapes qui
    partagent la même série d'entrée ne peuvent donc pas se marcher dessus.
    """
    nom = colonne_energie(serie)
    if nom is None:
        return serie
    coefficient = float(facteur)
    points = None
    if _colonnes.est_actif():
        # Lot 61 — dans une reprise en colonnes : la même multiplication.
        points = _colonnes.mettre_a_l_echelle(serie.get('points'), nom,
                                              coefficient)
    if points is not None:
        suite = dict(serie)
        suite['points'] = points
        suite['colonne_energie'] = nom
        return suite
    points = []
    for point in serie.get('points') or []:
        valeur = point.get(nom)
        if valeur is None:
            points.append(point)
            continue
        copie = dict(point)
        try:
            copie[nom] = float(valeur) * coefficient
        except (TypeError, ValueError):
            points.append(point)
            continue
        points.append(copie)
    suite = dict(serie)
    suite['points'] = points
    suite['colonne_energie'] = nom
    return suite


def fiche_du_module(contexte):
    """ACAL1959 — la fiche du module POSÉ sur le pan (``fiche_module_pose``), à défaut celle
    du module par défaut de l'entrée (``fiche_module``). Une seule lecture pour toutes les
    étapes : avec un seul module posé, les deux fiches sont les mêmes et rien ne change."""
    return contexte.get('fiche_module_pose') or contexte.get('fiche_module')


def etape_omise(libelle, motif, *, champ=''):
    """Une étape OMISE : nommée, motivée, et sans le moindre chiffre.

    ``champ`` nomme l'entrée qui manque — c'est ce qui permet à l'écran de
    pointer LE champ à saisir au lieu d'un « non calculé » générique.
    """
    texte = motif.strip()
    if champ:
        texte = f'{texte} Champ manquant : « {champ} ».'
    return {
        'libelle': libelle,
        'gain': False,
        'source': None,
        'entree': None,
        'reference': None,
        'motif_omission': texte,
    }


def repli_de_conception(serie, contexte, *, cle, poste, libelle, reference,
                        motif):
    """ACAL1968 (D-ACAL-82) — la valeur de CONCEPTION d'un poste, ou ``None``.

    Quand une étape ne peut pas CALCULER sa perte (longueurs de câbles
    inconnues, aucune fenêtre d'arrêt datée), la société peut avoir posé une
    valeur de départ SUPPOSÉE au réglage ``cle`` (le profil de départ la
    pose, sourcée). Elle s'applique alors à l'énergie, annoncée « supposé »
    dans ``entree`` avec le motif du calcul absent. Un calcul réel PRIME
    (l'appelant ne vient ici qu'étape omise) ; un poste saisi et sourcé du
    calepinage PRIME aussi (l'ordonnanceur l'applique à ce défaut-ci) ; sans
    réglage, sans pourcentage lisible ou sans colonne d'énergie : ``None`` et
    l'omission reste dite.

    Returns:
        ``(serie_rendue, etape)`` ou ``None``.
    """
    for saisi in (contexte or {}).get('postes_saisis') or ():
        if (isinstance(saisi, dict) and saisi.get('poste') == poste
                and str(saisi.get('source') or '').strip()):
            return None
    saisie = reglage(contexte, cle)
    if not saisie or colonne_energie(serie) is None:
        return None
    from apps.calepinage.services.valeurs import nombre

    pct = nombre(saisie.get('valeur'))
    if pct is None or not 0.0 <= pct < 100.0:
        return None
    entree = {
        'mode': 'valeur_de_conception',
        'supposee': True,
        'pct': pct,
        'mention': ('supposé — valeur de départ du réglage « %s », remplacée '
                    'dès que le calcul réel est possible' % libelle),  # 20/12 : en mots
        'champ_du_reglage': 'simulation.%s' % cle,
        'motif_du_calcul_reel': motif,
        'source_du_reglage': saisie.get('source'),
        'reference_du_reglage': saisie.get('reference') or '',
    }
    return mettre_a_l_echelle(serie, 1.0 - pct / 100.0), etape_appliquee(
        libelle, source=saisie.get('source'), entree=entree,
        reference=reference)


def etape_appliquee(libelle, *, source, entree, reference='', gain=False):
    """Une étape APPLIQUÉE : elle nomme d'où vient l'entrée qu'elle a utilisée.

    ``source`` est obligatoire et non vide : une étape qui s'applique sans
    pouvoir dire d'où vient son chiffre est refusée par l'ordonnanceur.
    """
    return {
        'libelle': libelle,
        'gain': bool(gain),
        'source': source,
        'entree': entree,
        'reference': reference,
        'motif_omission': '',
    }


#: ACAL131 — la colonne posée PAR POINT par la ré-indexation sur l'heure
#: légale du site (``chaine_pertes._reindexer_sur_l_heure_du_site``) : le
#: décalage UTC (minutes) de CE point. Au Maroc il vaut 60 hors Ramadan et 0
#: pendant — une seule valeur pour toute la série serait fausse une partie de
#: l'année. Elle n'entre pas dans la série persistée.
CLE_DECALAGE_POINT = 'decalage_utc_min'

MOTIF_INSTANT_UTC_INCONNU = (
    "L'heure exacte des points de la série est inconnue : indiquez le décalage horaire dans la météo du projet.")


def _nombre_simple(valeur):
    if valeur is None or isinstance(valeur, bool):
        return None
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def decalage_utc_du_point(point, meteo):
    """ACAL131 — le décalage UTC (minutes) d'UN point, ou ``None``.

    Dans l'ordre : le décalage PROPRE au point (:data:`CLE_DECALAGE_POINT`,
    posé par la ré-indexation) ; une série déclarée en UTC (0) ; un décalage
    UNIQUE déclaré (nombre, ou liste d'une seule valeur). Sinon ``None`` —
    jamais une moyenne de décalages.
    """
    propre = _nombre_simple((point or {}).get(CLE_DECALAGE_POINT)
                            if isinstance(point, dict) else None)
    if propre is not None:
        return propre
    heure = (meteo or {}).get('heure') or {}
    if str(heure.get('base') or '').strip().lower() == 'utc':
        return 0.0
    brut = heure.get('decalage_minutes')
    nombre = _nombre_simple(brut)
    if nombre is not None:
        return nombre
    if isinstance(brut, (list, tuple)):
        valeurs = {_nombre_simple(valeur) for valeur in brut}
        valeurs.discard(None)
        if len(valeurs) == 1:
            return valeurs.pop()
    return None


def instant_utc(point, meteo):
    """ACAL131 — L'instant UTC d'un point de série, ou ``None``.

    LE lecteur partagé par l'IAM, l'horizon et l'inter-rangées : l'heure
    locale du point moins SON décalage (:func:`decalage_utc_du_point`).
    """
    import datetime

    decalage = decalage_utc_du_point(point, meteo)
    if decalage is None or not isinstance(point, dict):
        return None
    try:
        moment = datetime.datetime(int(point['annee']), int(point['mois']),
                                   int(point['jour']),
                                   tzinfo=datetime.timezone.utc)
        moment += datetime.timedelta(hours=float(point['heure']))
    except (KeyError, TypeError, ValueError):
        return None
    return moment - datetime.timedelta(minutes=decalage - _minutes_du_soleil(meteo))


def _minutes_du_soleil(meteo):
    """Revue lot 6 (ACAL1715) — les minutes après l'horodatage où une série
    TRANSPOSÉE place le soleil (``meteo.transposition.instant_soleil``) ; ``0``
    sinon (comportement d'avant, inchangé)."""
    instant = (((meteo or {}).get('transposition') or {}).get('instant_soleil') or {})
    minutes = _nombre_simple(instant.get('minutes_apres_l_heure'))
    return minutes if minutes is not None else 0.0


def decalages_publies(points, meteo):
    """ACAL131 — les décalages UTC réellement employés (liste triée des
    valeurs distinctes ; un nombre seul quand il n'y en a qu'un), pour
    l'``entree`` publiée d'une étape."""
    valeurs = sorted({decalage_utc_du_point(point, meteo)
                      for point in points or ()} - {None})
    if len(valeurs) == 1:
        return valeurs[0]
    return valeurs


#: ACAL135 / D-ACAL-8 — les réglages société qu'un poste SAISI et SOURCÉ du
#: calepinage recouvre : ``{clé de réglage: nom du poste}``, déclarés UNE
#: fois. Le poste du calepinage PRIME sur le réglage société (le projet est
#: plus précis que la société) ; un poste mensuel garde ses douze mois.
POSTE_DE_REGLAGE = {
    'salissure_mensuelle_pct': 'salissure',
    'mismatch_fabricant_pct': 'mismatch',
}

#: La provenance publiée d'un réglage repris d'un poste du calepinage.
ORIGINE_POSTE_CALEPINAGE = 'calepinage'


def poste_qui_prime(contexte, cle):
    """ACAL135 — le poste SOURCÉ du calepinage qui prime sur le réglage
    ``cle``, à la forme d'un réglage ``{valeur, source, reference, origine}``,
    ou ``None``. ``valeur`` = les douze mois d'un poste mensuel, sinon son
    pourcentage. Un poste sans source n'est jamais repris (D-CALX 7)."""
    nom = POSTE_DE_REGLAGE.get(cle)
    if not nom:
        return None
    for saisi in (contexte or {}).get('postes_saisis') or ():
        if not isinstance(saisi, dict) or saisi.get('poste') != nom:
            continue
        if not str(saisi.get('source') or '').strip():
            return None
        mensuel = saisi.get('mensuel')
        valeur = (list(mensuel) if isinstance(mensuel, (list, tuple))
                  and mensuel else saisi.get('pct'))
        if valeur is None:
            return None
        return {'valeur': valeur, 'source': saisi.get('source'),
                'reference': saisi.get('reference') or '',
                'origine': ORIGINE_POSTE_CALEPINAGE}
    return None


def reglage(contexte, cle):
    """Le réglage société ``cle`` de la section « simulation », ou ``None``.

    La clé DOIT figurer au registre de CALX145 : une clé hors registre est
    une faute de frappe de l'étape, pas une absence de saisie — elle est donc
    refusée en la nommant. Une clé du registre jamais saisie rend ``None`` :
    l'étape s'omet alors en nommant la clé, sans rien supposer.

    ACAL135 — un poste SOURCÉ du calepinage qui recouvre la clé
    (:data:`POSTE_DE_REGLAGE`) PRIME sur le réglage société.
    """
    from apps.calepinage.services.parametres_cles import (
        SECTION_SIMULATION, registre)

    connues = registre(SECTION_SIMULATION)
    if cle not in connues:
        raise KeyError(
            f'La clé de réglage « {cle} » ne figure pas au registre de la '
            f'section « {SECTION_SIMULATION} » : ajoutez-la en fin de la '
            f'liste des réglages de simulation avant de la lire.')
    prime = poste_qui_prime(contexte, cle)
    if prime is not None:
        return prime
    valeurs = (contexte or {}).get('reglages_simulation') or {}
    saisie = valeurs.get(cle)
    if not isinstance(saisie, dict):
        return None
    if saisie.get('valeur') is None or not saisie.get('source'):
        return None
    return saisie

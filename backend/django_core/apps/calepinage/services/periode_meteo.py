"""Lot 22 (R62) — une série météo DÉPOSÉE qui ne couvre pas douze mois.

LE CONSTAT
----------
``meteo_fichier.lire_serie_meteo`` accepte une série horaire contiguë qui ne
couvre que janvier à juillet (rien n'y est troué : le fichier est simplement
court). La chaîne publiait alors la somme de ces sept mois sous la portée
``annee_moyenne`` avec ``complete = true`` : le rapport d'étude imprimait une
« Production annuelle P50 », un productible spécifique (kWh/kWc) et une
consommation « annuelle » qui ne valaient que sept mois, et le devis recevait
ce productible comme un rendement ANNUEL.

LA RÈGLE
--------
Un résultat calculé sur moins de douze mois ne porte JAMAIS une portée
annuelle ni « complet » : il dit sa période (« janvier à juillet, 7 mois »),
et chaque chiffre « par an » est omis AVEC son motif. Le dépôt du fichier
n'est pas refusé : les mois couverts restent publiés, chacun sous son nom.

Une série PVGIS couvre toujours des années civiles entières (``startyear`` …
``endyear``), et l'année type PVGIS (``service == 'tmy'``) ses douze mois : la
règle ne vise que la série DÉPOSÉE (``meteo.service == 'fichier'``).

UNE SEULE DÉCISION (lot 22, reprise A-1)
----------------------------------------
« Ce résultat peut-il être une période partielle ? » se décide en UN endroit,
:func:`_serie_deposee` : la série est-elle le fichier déposé ? Le MODE météo
de la société (``tmy`` ou ``pluriannuel``) n'y entre pas : quand un fichier
est déposé, c'est LUI la série simulée dans les deux modes
(``simulation._fournisseur_meteo``), et sept mois déposés ne font pas une
année parce que le réglage de la société dit « année type ». Exclure ``tmy``
dans la chaîne seulement (ce que faisait :func:`periode_de_la_serie`)
publiait ces sept mois comme une année, que :func:`motif_range_comme_annuel`
déclarait aussitôt périmés : chaque relance recalculait le même résultat
périmé, sous la promesse fausse « elle publiera ces 7 mois sous leur nom ».
La chaîne (:func:`periode_de_la_serie`), la lecture d'un résultat
(:func:`periode_partielle`) et donc la péremption
(:func:`motif_range_comme_annuel`, :func:`periode_servie`) lisent la même
décision.

Module PUR (aucun import Django) : la chaîne, le contrat du devis, le rapport
et ``GET resultat/`` (clé ``periode_meteo``, lue par l'écran Production et le
bandeau de provenance) lisent la même fonction.

LA RELANCE (lot 22, reprise)
----------------------------
Un résultat RANGÉ avant la règle est servi périmé. Son empreinte d'entrée n'a
pas bougé (rien du document n'a changé) : sans garde, ``POST simuler/``
répondrait « déjà calculé » et le résultat resterait périmé pour toujours.
:func:`motif_range_comme_annuel` non vide lève donc le court-circuit de
l'empreinte (``services.simulation.empreinte_deja_calculee``, lue par la vue
``simuler`` et par ``simuler_calepinage``). ``VERSION_SIMULATION`` n'est PAS
montée : elle périmerait tous les résultats rangés.
"""
from __future__ import annotations

__all__ = ['PORTEE_PERIODE_PARTIELLE', 'MOIS_FR', 'MOTIF_PERIODE_PARTIELLE',
           'MOTIF_RANGE_COMME_ANNUEL', 'MESSAGE_PERIODE_PARTIELLE',
           'SERVICE_FICHIER', 'libelle_periode', 'motif_periode',
           'motif_range_comme_annuel', 'periode_de_la_serie',
           'periode_partielle', 'periode_servie']

#: La portée publiée (``production.total.portee``) d'un résultat qui ne
#: couvre pas douze mois — jamais ``annee_moyenne``.
PORTEE_PERIODE_PARTIELLE = 'periode_partielle'

#: Le service météo d'une série déposée (``meteo_fichier._bloc_meteo_fichier``).
SERVICE_FICHIER = 'fichier'

MOIS_FR = ('janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
           'août', 'septembre', 'octobre', 'novembre', 'décembre')

#: Le motif servi à la place de chaque chiffre annuel (P50, productible
#: spécifique, PR, quantiles) d'un résultat partiel.
MOTIF_PERIODE_PARTIELLE = (
    'Le fichier météo ne couvre que {n} mois ({periode}) : production '
    'annuelle, productible spécifique, ratio de performance et quantiles non '
    'calculés — {n} mois ne se publient pas comme une année.')

#: Le geste qui lève la période partielle, dit sur les écrans du commercial
#: (jamais dans le rapport d'étude : c'est une consigne, pas un fait).
_GESTE_ANNEE_ENTIERE = (
    'Pour une production annuelle : déposez dans l’onglet « Séries » un '
    'fichier météo qui couvre les douze mois, ou cliquez « Retirer le fichier '
    'météo » pour revenir à la source météo par défaut, puis relancez la '
    'simulation.')

#: LA phrase des écrans du commercial (refus du devis, écran Production,
#: bandeau de provenance) sur un résultat FRAIS d'une période partielle : la
#: cause, les mois qui manquent, le geste. Une seule source (``message``).
MESSAGE_PERIODE_PARTIELLE = (
    'Le fichier météo déposé ne couvre que {n} mois ({periode}) : il manque '
    '{manquants}. La production annuelle n’est donc pas calculée — {n} mois '
    'ne se publient pas comme une année. ' + _GESTE_ANNEE_ENTIERE)

#: Un résultat RANGÉ avant cette règle (somme des mois publiée comme une
#: année) n'est plus servi : il est périmé, avec ce motif — la VRAIE cause
#: (ni le toit ni un réglage n'a changé) et ce que fait la relance.
MOTIF_RANGE_COMME_ANNUEL = (
    'simulation périmée : ce résultat comptait comme une année les {n} mois '
    '({periode}) du fichier météo déposé ; il manque {manquants}. Relancez '
    'la simulation : elle publiera ces {n} mois sous leur nom, sans '
    'production annuelle. ' + _GESTE_ANNEE_ENTIERE)


def _mois_valides(mois):
    rangs = set()
    for valeur in mois or ():
        try:
            rang = int(valeur)
        except (TypeError, ValueError):
            continue
        if 1 <= rang <= 12:
            rangs.add(rang)
    return sorted(rangs)


def libelle_periode(mois, nom_du_mois=None, liaisons=('à', 'et')):
    """« janvier à juillet » (mois contigus) ou « janvier, mars et mai ».

    ``nom_du_mois(rang)`` rend le nom d'un mois (1..12) ; par défaut le nom
    français en minuscules. ``liaisons`` : les mots « à » et « et » de la
    langue servie (``('to', 'and')`` en anglais)."""
    nom = nom_du_mois or (lambda rang: MOIS_FR[rang - 1])
    rangs = _mois_valides(mois)
    if not rangs:
        return ''
    if len(rangs) == 1:
        return nom(rangs[0])
    if rangs == list(range(rangs[0], rangs[-1] + 1)):
        return '%s %s %s' % (nom(rangs[0]), liaisons[0], nom(rangs[-1]))
    noms = [nom(rang) for rang in rangs]
    return '%s %s %s' % (', '.join(noms[:-1]), liaisons[1], noms[-1])


def motif_periode(mois):
    """Le motif servi pour ``mois`` couverts (moins de douze)."""
    rangs = _mois_valides(mois)
    return MOTIF_PERIODE_PARTIELLE.format(n=len(rangs),
                                          periode=libelle_periode(rangs))


def _periode(rangs):
    if not rangs or len(rangs) >= 12:
        return None
    manquants = [rang for rang in range(1, 13) if rang not in rangs]
    return {'mois': rangs, 'nombre': len(rangs), 'manquants': manquants,
            'libelle': libelle_periode(rangs), 'motif': motif_periode(rangs),
            'message': MESSAGE_PERIODE_PARTIELLE.format(
                n=len(rangs), periode=libelle_periode(rangs),
                manquants=libelle_periode(manquants))}


def _serie_deposee(meteo):
    """LA décision « ce résultat peut-il être une période partielle ? » :
    vrai pour la série d'un fichier DÉPOSÉ (``meteo.service == 'fichier'``),
    quel que soit le mode météo de la société ; faux pour PVGIS (années
    civiles entières, ou l'année type et ses douze mois)."""
    return isinstance(meteo, dict) and meteo.get('service') == SERVICE_FICHIER


def periode_de_la_serie(meteo, mode, mensuel):
    """La période d'une série DÉPOSÉE de moins de douze mois, lue sur les
    seaux mensuels de la chaîne (``{mois: kWh ou None}``) ; ``None`` pour
    PVGIS et pour douze mois.

    ``mode`` (le réglage de la société, passé par la chaîne) ne décide rien :
    un fichier de sept mois reste sept mois en mode ``tmy`` comme en mode
    ``pluriannuel`` (:func:`_serie_deposee`)."""
    del mode  # voir la docstring : le mode ne fait pas d'un fichier court une année
    if not _serie_deposee(meteo):
        return None
    return _periode(_mois_valides(
        mois for mois, valeur in (mensuel or {}).items()
        if valeur is not None))


def periode_partielle(resultat):
    """La période d'un résultat qui ne couvre pas douze mois, ou ``None``.

    Rend ``{'mois': [..], 'nombre': n, 'manquants': [..], 'libelle':
    'janvier à juillet', 'motif': <motif du rapport, sans geste>, 'message':
    <phrase des écrans du commercial : mois manquants et geste>}``. Lit d'abord la portée publiée
    (:data:`PORTEE_PERIODE_PARTIELLE`, ``total.mois_couverts``) ; un résultat
    RANGÉ avant cette règle (portée ``annee_moyenne`` sur un fichier court)
    est reconnu à ses mois sans énergie, sur une série DÉPOSÉE seulement.
    """
    resultat = resultat if isinstance(resultat, dict) else {}
    production = resultat.get('production')
    production = production if isinstance(production, dict) else {}
    total = production.get('total')
    total = total if isinstance(total, dict) else {}
    if total.get('portee') == PORTEE_PERIODE_PARTIELLE:
        rangs = _mois_valides(total.get('mois_couverts'))
    else:
        if not _serie_deposee(resultat.get('meteo')):
            return None
        lignes = [ligne for ligne in production.get('mensuel') or ()
                  if isinstance(ligne, dict)]
        rangs = _mois_valides(ligne.get('mois') for ligne in lignes
                              if ligne.get('p50_kwh') is not None)
    return _periode(rangs)


def motif_range_comme_annuel(resultat):
    """Le motif de péremption d'un résultat RANGÉ avant la règle (portée
    annuelle sur un fichier de moins de douze mois), ``''`` sinon."""
    production = (resultat or {}).get('production') \
        if isinstance(resultat, dict) else None
    total = production.get('total') if isinstance(production, dict) else None
    if (isinstance(total, dict)
            and total.get('portee') == PORTEE_PERIODE_PARTIELLE):
        return ''
    periode = periode_partielle(resultat)
    if not periode:
        return ''
    return MOTIF_RANGE_COMME_ANNUEL.format(
        n=periode['nombre'], periode=periode['libelle'],
        manquants=libelle_periode(periode['manquants']))


def periode_servie(resultat, *, perimee=False, motif=''):
    """La clé ``periode_meteo`` de ``GET resultat/``, ou ``None``.

    ``None`` sur douze mois, PVGIS, une année type, et quand le résultat est
    périmé pour une AUTRE cause (``perimee`` vrai, ``motif`` qui n'est pas
    celui de la période) : la période d'un ancien calcul ne décrit plus le
    document. Sinon ``{'mois', 'manquants', 'perimee', 'message'}`` :
    ``message`` est LE texte de l'écran — le motif de péremption d'un
    résultat rangé comme une année (la relance le recalcule), ou la phrase
    d'un résultat frais, le même texte que le refus du devis (relancer sans
    changer de fichier n'y changerait rien : l'écran n'y invite pas)."""
    periode = periode_partielle(resultat)
    if not periode:
        return None
    a_relancer = motif_range_comme_annuel(resultat)
    if perimee and motif != a_relancer:
        return None
    return {'mois': periode['mois'], 'manquants': periode['manquants'],
            'perimee': bool(a_relancer),
            'message': a_relancer or periode['message']}

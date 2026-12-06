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
``endyear``) : la règle ne vise que la série DÉPOSÉE (``meteo.service ==
'fichier'``). Une année type (TMY) est une année : elle n'est jamais partielle.

Module PUR (aucun import Django) : la chaîne, le contrat du devis, le rapport
et l'écran lisent la même fonction.
"""
from __future__ import annotations

__all__ = ['PORTEE_PERIODE_PARTIELLE', 'MOIS_FR', 'MOTIF_PERIODE_PARTIELLE',
           'MOTIF_RANGE_COMME_ANNUEL', 'SERVICE_FICHIER', 'libelle_periode',
           'motif_periode', 'motif_range_comme_annuel', 'periode_de_la_serie',
           'periode_partielle']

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

#: Un résultat RANGÉ avant cette règle (somme des mois publiée comme une
#: année) n'est plus servi : il est périmé, avec ce motif.
MOTIF_RANGE_COMME_ANNUEL = (
    'simulation périmée : le fichier météo ne couvre que {n} mois '
    '({periode}) et ce résultat les publiait comme une année — relancez la '
    'simulation.')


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
    return {'mois': rangs, 'nombre': len(rangs),
            'libelle': libelle_periode(rangs), 'motif': motif_periode(rangs)}


def periode_de_la_serie(meteo, mode, mensuel):
    """La période d'une série DÉPOSÉE de moins de douze mois, lue sur les
    seaux mensuels de la chaîne (``{mois: kWh ou None}``) ; ``None`` pour
    PVGIS, pour une année type (``mode == 'tmy'``) et pour douze mois."""
    if not (isinstance(meteo, dict)
            and meteo.get('service') == SERVICE_FICHIER) or mode == 'tmy':
        return None
    return _periode(_mois_valides(
        mois for mois, valeur in (mensuel or {}).items()
        if valeur is not None))


def periode_partielle(resultat):
    """La période d'un résultat qui ne couvre pas douze mois, ou ``None``.

    Rend ``{'mois': [..], 'nombre': n, 'libelle': 'janvier à juillet',
    'motif': <motif servi>}``. Lit d'abord la portée publiée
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
        meteo = resultat.get('meteo')
        if not (isinstance(meteo, dict)
                and meteo.get('service') == SERVICE_FICHIER):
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
    return MOTIF_RANGE_COMME_ANNUEL.format(n=periode['nombre'],
                                           periode=periode['libelle'])

"""ACAL833 — la section « Hors réseau » du rapport d'étude.

Imprime, TELS QUE SERVIS par le bloc ``resultat['hors_reseau']`` (CALX191) :
la défaillance annuelle (kWh, heures, taux), les 12 mois avec le pire mois
marqué, le SOC minimal, la banque (capacité utile et nominale, jours
d'autonomie, profondeur de décharge et sa source) et chaque mention servie.

Aucun quantile P75/P90 : quand le bloc dit ``quantiles_publiables: false``,
son motif est republié. La section est OMISE pour une installation raccordée
(``SECTIONS_OMISES_SANS_DONNEES``, ACAL832). Aucun montant, aucun carburant.
"""
from __future__ import annotations

from html import escape

from . import (energie_kwh_fr, nombre_entier_si_rond, nombre_tel_que_servi,
               note_de_periode, texte_aux_nombres_lisibles)
from ..documents.libelles_document import libelle
from .production import _mois_libelle

__all__ = ['CSS_SECTION', 'html_de_section']

CSS_SECTION = (
    '.hors-reseau td.valeur{text-align:right;}'
    '.hors-reseau tr.pire-mois td,.hors-reseau tr.pire-mois th'
    '{font-weight:bold;}'
)


def _n(valeur, langue='fr'):
    return nombre_tel_que_servi(valeur, langue)


def _kwh(valeur, langue='fr'):
    """Une énergie à l'unité (D5) — un manque sous 1 kWh n'est jamais « 0 »."""
    if isinstance(valeur, (int, float)) and 0 < valeur < 1:
        return '&lt; 1'
    return energie_kwh_fr(valeur, langue)


def _lignes(paires):
    return '<table class="hors-reseau generique">%s</table>' % ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td></tr>' % (
            escape(libelle_), valeur) for libelle_, valeur in paires)


def _annuel(bloc, langue='fr'):
    paires = [
        (libelle('hr_defaillance', langue),
         _kwh(bloc.get('defaillance_kwh'), langue)),
        (libelle('hr_heures', langue),
         _n(bloc.get('heures_defaillantes'), langue)),
        (libelle('hr_taux', langue), _n(bloc.get('taux_defaillance'), langue)),
    ]
    if 'soc_minimal_pct' in bloc:
        paires.append((libelle('hr_soc', langue),
                       _n(bloc.get('soc_minimal_pct'), langue)))
    return _lignes(paires)


def _mois(par_mois, pire, langue='fr'):
    lignes = ''.join(
        '<tr%s><th>%s</th><td class="valeur">%s</td>'
        '<td class="valeur">%s</td></tr>' % (
            ' class="pire-mois"' if m.get('mois') == pire else '',
            _mois_libelle(m.get('mois'), langue) + (  # ACAL1744
                libelle('hr_pire_mois', langue)
                if m.get('mois') == pire else ''),
            _kwh(m.get('defaillance_kwh'), langue),
            _n(m.get('heures_defaillantes'), langue))
        for m in par_mois)
    return ('<table class="hors-reseau generique"><tr><th>%s</th>'
            '<th>%s</th><th>%s</th></tr>%s</table>' % (
                libelle('gen_mois', langue),
                libelle('hr_defaillance_mois', langue),
                libelle('hr_heures', langue), lignes))


def _banque(banque, langue='fr'):
    source = banque.get('source_dod')
    dod = _n(banque.get('dod_pct'), langue)
    if source:
        dod += ' <span class="detail">(%s)</span>' % escape(str(source))
    return _lignes([
        (libelle('auto_capacite_utile', langue),
         _n(banque.get('capacite_utile_kwh'), langue)),
        (libelle('hr_capacite_nominale', langue),
         _n(banque.get('capacite_nominale_kwh'), langue)),
        (libelle('hr_jours_autonomie', langue),
         nombre_entier_si_rond(banque.get('jours_autonomie'), langue)),
        (libelle('auto_dod', langue), dod),
    ])


def html_de_section(contexte):
    """Le corps de la section ``hors_reseau`` — servi, jamais recalculé."""
    bloc = (contexte.get('resultat') or {}).get('hors_reseau') or {}
    langue = contexte.get('langue') or 'fr'
    par_mois = [m for m in bloc.get('par_mois') or () if isinstance(m, dict)]
    pire = bloc.get('mois_le_plus_defavorable')
    blocs = [note_de_periode(contexte.get('resultat') or {}, langue),  # R62
             _annuel(bloc, langue), _mois(par_mois, pire, langue)]
    banque = bloc.get('banque')
    if isinstance(banque, dict):
        blocs.append(_banque(banque, langue))
    for mention in bloc.get('mentions') or ():
        # D6 — la mention est un texte composé par le calcul (« 98.0 % »,
        # « 3652.0 jour(s) ») : ses nombres passent par le formateur de langue.
        blocs.append('<p class="note">%s</p>' % escape(
            texte_aux_nombres_lisibles(mention, langue)))
    if bloc.get('quantiles_publiables') is False and bloc.get(
            'motif_quantiles'):
        blocs.append('<p class="note">%s</p>'
                     % escape(texte_aux_nombres_lisibles(
                         bloc['motif_quantiles'], langue)))
    return ''.join(blocs)

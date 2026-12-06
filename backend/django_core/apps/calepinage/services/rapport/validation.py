"""ACAL475 — la section « Note de validation » du rapport d'étude.

Imprime, sans rien calculer, (1) la méthode du banc, (2) les sites et leurs
écarts annuels et mensuels contre PVcalc (et contre pvlib), LUS dans
``donnees/banc_validation.json`` (ACAL474) tels que figés, puis (3) la ligne
de CETTE étude : le bloc ``resultat['validation']`` (CALX195 — écart,
tolérance et sa source), ou « non calculé — lancez la simulation ».

Aucune phrase ne dit « validé » : l'écart est INFORMATIF, jamais un verdict de
conformité. Aucun montant (le pare-feu ``verifier_etancheite`` s'applique).
"""
from __future__ import annotations

import json
import pathlib
from html import escape

from . import nombre_tel_que_servi
from ..documents.libelles_document import libelle
from .champs_lisibles import _minuscule, libelle_de_poste, motif_lisible

__all__ = ['CSS_SECTION', 'MENTION_ECART_INFORMATIF', 'html_de_section']

#: Chemin du dépôt, pas une mesure : ``parents[2]`` = le paquet ``apps/calepinage`` (ce
#: module vit dans ``services/rapport/``), où ACAL474 a figé ``donnees/banc_validation.json``.
BANC = (pathlib.Path(__file__).resolve().parents[2] / 'donnees'
        / 'banc_validation.json')

MENTION_ECART_INFORMATIF = (
    "Ces écarts sont INFORMATIFS : ils mesurent la distance entre notre "
    "chaîne de calcul et un outil de référence sur des sites types, ils ne "
    "garantissent pas la production d'une installation donnée. Aucune "
    "validation indépendante n'est revendiquée.")

NON_CALCULE = 'non calculé — lancez la simulation'
NON_CALCULE_SANS_MOTIF = 'écart non calculé (aucun motif servi)'

CSS_SECTION = (
    '.note-validation th,.note-validation td{padding:1.2mm;'
    'border:0.2mm solid #999;}'
    '.note-validation.mensuel td{font-size:7pt;text-align:center;}')


def _banc():
    return json.loads(BANC.read_text(encoding='utf-8'))


def _n(valeur, langue='fr'):
    return nombre_tel_que_servi(valeur, langue)


def _table_sites(sites, langue='fr'):
    lignes = ''.join(
        '<tr><th>%s</th><td>%s</td><td>%s</td><td>%s</td></tr>' % (
            escape(nom.capitalize()),
            _n(s.get('ecart_pvcalc_annuel_pct'), langue),
            _n(s.get('ecart_pvlib_annuel_pct'), langue),
            _n(s.get('total_moteur_kwh'), langue))
        for nom, s in sites.items())
    return ('<table class="note-validation"><tr><th>%s</th>'
            '<th>%s</th><th>%s</th><th>%s</th></tr>' % (
                libelle('val_site', langue), libelle('val_ecart_pvcalc', langue),
                libelle('val_ecart_pvlib', langue),
                libelle('val_total_moteur', langue)) + lignes + '</table>')


def _table_mensuelle(sites, langue='fr'):
    # ACAL378 — les mois en lettres (abrégés : douze colonnes), dans la langue.
    tete = ''.join('<td>%s</td>' % escape(libelle('mois_court_%d' % m, langue))
                   for m in range(1, 13))
    lignes = ''.join(
        '<tr><th>%s</th>%s</tr>' % (escape(nom.capitalize()), ''.join(
            '<td>%s</td>' % _n((s.get('ecart_pvcalc_mensuel_pct') or {})
                               .get(str(m)), langue) for m in range(1, 13)))
        for nom, s in sites.items())
    return ('<p class="grandeur">%s</p>'
            '<table class="note-validation mensuel"><tr><th>%s</th>'
            % (libelle('val_ecart_mensuel', langue), libelle('gen_mois', langue))
            + tete + '</tr>' + lignes + '</table>')


def _ligne_etude(bloc, langue='fr'):
    cette_etude = libelle('val_cette_etude', langue)
    if not isinstance(bloc, dict):
        return '<p class="note">%s</p>' % (
            cette_etude % escape(libelle('val_non_calcule', langue)))
    if bloc.get('ecart_pct') is None:
        # ACAL756 — le motif SERVI (``validation._bloc_vide``) ; la constante
        # « lancez la simulation » serait fausse quand la simulation est à
        # jour (ACAL1654 : série déposée, plusieurs orientations, délai…).
        motif = bloc.get('motif') or bloc.get('avertissement')
        return '<p class="note">%s</p>' % (cette_etude % escape(
            motif_lisible(str(motif).rstrip('.')) if motif
            else libelle('val_sans_motif', langue)))
    tol = bloc.get('tolerance_pct')
    if tol is None:
        texte_tol = libelle('val_tolerance_absente', langue)
    else:
        texte_tol = libelle('val_tolerance', langue) % (
            _n(tol, langue),
            escape(str(bloc.get('tolerance_source') or '—')))
    return '<p class="note">%s</p>' % (
        libelle('val_ligne_etude', langue) % (_n(bloc['ecart_pct'], langue),
                                              texte_tol))


def html_de_section(contexte):
    """Le corps de la section ``validation`` — banc LU, jamais recalculé."""
    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'
    banc = _banc()
    sites = banc.get('sites') or {}
    chaine = ', '.join(  # ACAL1716 — les postes en mots, pas leurs codes
        _minuscule(libelle_de_poste(c) or 'un poste de pertes')
        for c in banc.get('chaine_mesuree') or ())
    methode = libelle('val_methode', langue) % (
        chaine, banc.get('mesure_le', '—'))
    return ''.join((
        '<p class="note">%s</p>' % escape(methode),
        _table_sites(sites, langue), _table_mensuelle(sites, langue),
        '<p class="encart-preuve">%s</p>' % escape(
            libelle('val_informatif', langue)),
        _ligne_etude(resultat.get('validation'), langue),
    ))

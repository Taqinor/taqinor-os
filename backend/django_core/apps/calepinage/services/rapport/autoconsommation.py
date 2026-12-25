"""ACAL757 — la section « Autoconsommation et batterie » du rapport d'étude.

Imprime, tels que servis par ``GET resultat/`` (blocs ``autoconsommation`` et
``batterie``), les trois taux, le bilan d'énergie avec sa définition, le
plafond d'injection quand il est appliqué, la batterie (groupes et totaux) et
les douze mois.

LU, jamais calculé : la seule conversion est fraction × 100 pour les taux
(``synthese.pourcentage``) ; une énergie s'écrit en entier (D5). Un bloc dont ``motif_absence`` est rempli imprime
ce motif à la place de ses tables — jamais des zéros ; une valeur ``null``
s'imprime « non calculé » (accordé avec son libellé). Aucun tarif, aucune économie : pièce technique.
"""
from __future__ import annotations

import re
from html import escape

from . import (energie_kwh_fr, nombre_tel_que_servi, note_de_periode, phrase_batterie_du_devis,
               pourcentage_fr)
from ..documents.libelles_document import libelle, non_calcule
from .champs_lisibles import motif_pour_le_client
from .production import _mois_libelle
from .synthese import pourcentage

__all__ = ['CSS_SECTION', 'html_de_section']

CSS_SECTION = (
    '.autoconsommation td.valeur{text-align:right;}'
    '.autoconsommation .motif{font-style:italic;}'
)

# (clé servie, code de libellé) — le libellé suit la langue du document.
_ENERGIE = (
    ('consommation_kwh', 'auto_consommation'),
    ('production_kwh', 'auto_production'),
    ('autoconsomme_kwh', 'auto_autoconsomme'),
    ('surplus_kwh', 'auto_surplus'),
    ('import_reseau_kwh', 'auto_import'),
    ('export_reseau_kwh', 'auto_export'),
    ('production_brute_kwh', 'auto_production_brute'),
)

_TAUX = (
    ('taux_autoconsommation', 'auto_taux_autoconsommation'),
    ('taux_couverture', 'auto_taux_couverture'),
    ('taux_autonomie', 'auto_taux_autonomie'),
)

_BATTERIE = (
    ('groupe', 'auto_groupe'), ('packs', 'auto_packs'),
    ('capacite_utile_kwh', 'auto_capacite_utile'),
    ('cycles_an', 'auto_cycles'),
    ('energie_restituee_kwh', 'auto_restituee'),
    ('profondeur_decharge_pct', 'auto_dod'),
    ('source', 'gen_source'),
)


def _n(valeur, langue='fr', code=None):
    """La valeur servie, ou « non calculé » accordé avec le libellé ``code``."""
    if valeur is None:
        return non_calcule(code, langue)
    return nombre_tel_que_servi(valeur, langue)


def _kwh(valeur, langue, code):
    """Une ÉNERGIE servie, à l'unité (D5), ou « non calculé »."""
    if valeur is None:
        return non_calcule(code, langue)
    return energie_kwh_fr(valeur, langue)


#: Le code interne d'une règle ne s'imprime jamais ; la définition servie le
#: porte, le rapport l'imprime sans lui.
_CODE_DE_REGLE = re.compile(r'\s*\(règle\s+COUV-AUTO\)')


def taux_du_rapport(resultat):
    """R92-07 — un seul chiffre par valeur dans le rapport.

    Quand le bloc servi porte les taux de la conception du lead, ils ne sont
    pas ceux des énergies du résultat rangé, imprimées sur la même page : le
    rapport lit alors les taux de CES énergies (mêmes formules et arrondi que
    le service). La définition, qui citait la conception, redevient celle des
    formules. Rend une copie ; le résultat rangé et l'écran ne bougent pas.
    """
    from ..etapes.autoconsommation import (
        DEFINITION_TAUX, TAUX_DE_LA_CONCEPTION, _taux_des_energies,
    )

    bloc = resultat.get('autoconsommation')
    # ACAL2024 — un bloc omis qui sert les taux de la conception à l'écran les perd aussi ici.
    if not isinstance(bloc, dict) or (bloc.get('motif_absence')
                                      and bloc.get('taux_source') != TAUX_DE_LA_CONCEPTION):
        return resultat
    definition = str(bloc.get('definition') or '')
    if 'conception du lead' not in definition \
            and bloc.get('taux_source') != TAUX_DE_LA_CONCEPTION:
        return resultat
    bloc = dict(bloc, definition=DEFINITION_TAUX)
    if bloc.get('taux_source') == TAUX_DE_LA_CONCEPTION:
        taux = _taux_des_energies(bloc.get('energie'))
        # Sans les énergies, aucun taux d'une autre source à leur place.
        bloc['taux_autoconsommation'], bloc['taux_couverture'] = \
            taux or (None, None)
    return dict(resultat, autoconsommation=bloc)


def _table(entetes, lignes):
    tete = ''.join('<th>%s</th>' % escape(e) for e in entetes)
    corps = ''.join('<tr>%s</tr>' % ''.join(
        '<td class="valeur">%s</td>' % c for c in ligne) for ligne in lignes)
    return '<table class="autoconsommation generique"><tr>%s</tr>%s</table>' \
        % (tete, corps)


def _motif(texte):
    lu = motif_pour_le_client(texte)
    return '<p class="motif">%s</p>' % escape(lu) if lu else ''


def _bloc_autoconsommation(bloc, langue='fr'):
    valeur = libelle('gen_valeur', langue)
    taux = _table([libelle('gen_indicateur', langue), valeur], [
        [escape(libelle(code, langue)),
         non_calcule(code, langue) if bloc.get(cle) is None
         else '%s %%' % pourcentage_fr(pourcentage(bloc[cle]), langue)]
        for cle, code in _TAUX])
    energie = bloc.get('energie') or {}
    blocs = [taux, _table([libelle('gen_energie', langue), valeur], [
        [escape(libelle(code, langue)), _kwh(energie.get(cle), langue, code)]
        for cle, code in _ENERGIE])]
    if energie.get('apres_batterie') is True:
        blocs.append('<p class="note">%s</p>'
                     % libelle('auto_apres_batterie', langue))
    if bloc.get('definition'):
        blocs.append('<p class="note">%s</p>' % escape(_CODE_DE_REGLE.sub('', str(bloc['definition']))))
    plafond = bloc.get('plafond') or {}
    if plafond.get('applique'):
        blocs.append(_table([libelle('auto_plafond_titre', langue), valeur], [
            [libelle('auto_plafond_kw', langue),
             _n(plafond.get('plafond_kw'), langue, 'auto_plafond_kw')],
            [libelle('auto_ecretee', langue),
             _kwh(plafond.get('energie_ecretee_kwh'), langue, 'auto_ecretee')],
            [libelle('auto_heures_ecretees', langue),
             _n(plafond.get('heures_ecretees'), langue,
                'auto_heures_ecretees')]]))
    mois = [m for m in bloc.get('par_mois') or () if isinstance(m, dict)]
    if mois:
        blocs.append(_table(
            [libelle(c, langue) for c in (
                'gen_mois', 'auto_consommation', 'auto_production',
                'auto_mois_autoconsommee', 'auto_mois_import',
                'auto_mois_export')],
            [[_mois_libelle(m.get('mois'), langue),  # ACAL378
              _kwh(m.get('consommation_kwh'), langue, 'auto_consommation'),
              _kwh(m.get('production_kwh'), langue, 'auto_production'),
              _kwh(m.get('autoconsomme_kwh'), langue,
                   'auto_mois_autoconsommee'),
              _kwh(m.get('import_reseau_kwh'), langue, 'auto_mois_import'),
              _kwh(m.get('export_reseau_kwh'), langue, 'auto_mois_export')]
             for m in mois]))
    return ''.join(blocs)


def _bloc_batterie(bloc, langue='fr'):
    groupes = [g for g in bloc.get('groupes') or () if isinstance(g, dict)]
    blocs = []
    if groupes:
        blocs.append(_table([libelle(code, langue) for _, code in _BATTERIE], [
            [escape(str(g.get(cle))) if cle in ('groupe', 'source')
             and g.get(cle) is not None
             else (_kwh if cle == 'energie_restituee_kwh' else _n)(
                 g.get(cle), langue, code)
             for cle, code in _BATTERIE] for g in groupes]))
    total = bloc.get('total') or {}
    energie = total.get('energie') or {}
    blocs.append(_table([libelle('auto_batterie_totaux', langue),
                         libelle('gen_valeur', langue)], [
        [libelle('auto_stockee', langue),
         _kwh(total.get('energie_stockee_kwh'), langue, 'auto_stockee')],
        [libelle('auto_restituee', langue),
         _kwh(total.get('energie_restituee_kwh'), langue, 'auto_restituee')],
        [libelle('auto_pertes', langue),
         _kwh(energie.get('pertes_batterie_kwh'), langue, 'auto_pertes')]]))
    return ''.join(blocs)


def html_de_section(contexte):
    """Le corps de la section ``autoconsommation`` (servi, non recalculé)."""
    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'
    autoconso = resultat.get('autoconsommation')
    batterie = resultat.get('batterie')
    blocs = [note_de_periode(resultat, langue)]  # lot 22 (R62)
    if not isinstance(autoconso, dict):
        blocs.append(_motif(libelle('auto_motif_absent', langue)
                            % libelle('syn_non_calculee', langue)))
    elif autoconso.get('motif_absence'):
        blocs.append(_motif(autoconso['motif_absence']))
    else:
        blocs.append(_bloc_autoconsommation(autoconso, langue))
    # P94-02 — le devis vend une batterie que ces taux ne comptent pas : c'est dit, jamais « aucune batterie ».
    sans_celle_du_devis = phrase_batterie_du_devis(resultat)
    if sans_celle_du_devis:
        blocs.append('<p class="note">%s</p>' % sans_celle_du_devis)
    elif isinstance(batterie, dict):
        if batterie.get('motif_absence'):
            blocs.append(_motif(batterie['motif_absence']))
        else:
            blocs.append(_bloc_batterie(batterie, langue))
    return ''.join(blocs)

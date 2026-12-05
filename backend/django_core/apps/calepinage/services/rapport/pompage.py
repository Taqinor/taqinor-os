"""ACAL834 — la section « Pompage » du rapport d'étude.

Imprime, TELS QUE SERVIS, les champs du dernier dimensionnement enregistré
(``resultat_stocke['pompage_dernier']``, écrit par ``views/pompage.py``,
ACAL831) : les entrées, la HMT et ses composantes avec sa source, la pompe et
le variateur retenus, les douze volumes mensuels et leur source d'irradiation,
la couverture du besoin, l'autonomie, les avertissements et la date du calcul.

LU, jamais calculé : aucun arrondi, aucune somme. ``volumes`` à ``null`` imprime
« volumes mensuels : non calculés » et aucun m³. Section OMISE sans
dimensionnement enregistré (``SOURCE_STOCKEE``). Aucun montant.
"""
from __future__ import annotations

import datetime as _dt
from html import escape

from core.dates import TZ_METIER

from . import nombre_tel_que_servi
from ..documents.libelles_document import libelle

__all__ = ['CSS_SECTION', 'html_de_section']

CSS_SECTION = '.pompage td.valeur{text-align:right;}'

# (clé servie, code de libellé) — le libellé suit la langue du document.
_ENTREES = (
    ('hmt_saisie', 'pmp_hmt_saisie'),
    ('debit_souhaite_m3h', 'pmp_debit_souhaite'),
    ('heures_pompage', 'pmp_heures'),
    ('volume_reservoir_m3', 'pmp_reservoir'),
    ('besoin_m3_jour', 'pmp_besoin'),
)

_COMPOSANTES = (
    ('niveau_dynamique_m', 'pmp_niveau_dynamique'),
    ('denivele_m', 'pmp_denivele'),
    ('pertes_lineaires_m', 'pmp_pertes_lineaires'),
    ('pertes_singulieres_m', 'pmp_pertes_singulieres'),
    ('pression_service_m', 'pmp_pression'),
)


def _n(valeur, langue='fr'):
    return nombre_tel_que_servi(valeur, langue)


def _instant_lisible(brut):
    """``jj/mm/aaaa hh:mm`` à l'heure du Maroc d'un horodatage ISO servi ; une
    valeur illisible est imprimée telle quelle (jamais inventée)."""
    try:
        instant = _dt.datetime.fromisoformat(str(brut).replace('Z', '+00:00'))
    except (TypeError, ValueError):
        return str(brut)
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=_dt.timezone.utc)
    return instant.astimezone(TZ_METIER).strftime('%d/%m/%Y %H:%M')


def _table(paires):
    return '<table class="pompage generique">%s</table>' % ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td></tr>' % (escape(nom), val)
        for nom, val in paires)


def _bloc_hmt(hmt, langue='fr'):
    paires = [(libelle('pmp_hmt_retenue', langue), _n(hmt.get('hmt_m'), langue)),
              (libelle('pmp_hmt_source', langue),
               escape(str(hmt.get('source') or '—')))]
    composantes = hmt.get('composantes') or {}
    paires += [(libelle(code, langue), _n(composantes.get(cle), langue))
               for cle, code in _COMPOSANTES if cle in composantes]
    return _table(paires)


def _bloc_materiel(pompe, variateur, langue='fr'):
    paires = []
    if pompe:
        point = pompe.get('point_fonctionnement') or {}
        paires += [(libelle('pmp_pompe', langue),
                    escape(str(pompe.get('nom') or '—'))),
                   (libelle('pmp_pompe_kw', langue),
                    _n(pompe.get('pompe_kw'), langue)),
                   (libelle('pmp_point_debit', langue),
                    _n(point.get('debit_m3h'), langue)),
                   (libelle('pmp_point_hmt', langue),
                    _n(point.get('hmt_m'), langue))]
    if variateur:
        paires += [(libelle('pmp_variateur', langue),
                    escape(str(variateur.get('nom') or '—'))),
                   (libelle('pmp_variateur_insuffisant', langue),
                    libelle('pmp_oui' if variateur.get('insuffisant')
                            else 'pmp_non', langue))]
    return _table(paires) if paires else ''


def _bloc_volumes(volumes, besoin, langue='fr'):
    if not volumes:
        return '<p class="motif">%s</p>' % libelle(
            'pmp_volumes_absents', langue)
    serie = volumes.get('m3_mois_pvgis') or volumes.get('m3_mois_plat') or []
    couverture = (besoin or {}).get('couverture_pct_mois') or []
    entete = '<tr><th>%s</th><th>%s</th>%s</tr>' % (
        libelle('gen_mois', langue), libelle('pmp_volume', langue),
        '<th>%s</th>' % libelle('pmp_couverture', langue)
        if couverture else '')
    lignes = ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td>%s</tr>' % (
            libelle('mois_court_%d' % (i + 1), langue) if i < 12 else i + 1,
            _n(valeur, langue),
            '<td class="valeur">%s</td>' % _n(couverture[i], langue)
            if i < len(couverture) else '')
        for i, valeur in enumerate(serie))
    source = volumes.get('source_irradiation')
    note = ('<p class="note">%s</p>' % (
        libelle('pmp_source_irradiation', langue) % escape(str(source)))
        if source else '')
    return '<table class="pompage generique">%s%s</table>%s' % (
        entete, lignes, note)


def html_de_section(contexte):
    """Le corps de la section ``pompage`` — servi, jamais recalculé."""
    bloc = (contexte.get('resultat_stocke') or {}).get('pompage_dernier') or {}
    langue = contexte.get('langue') or 'fr'
    entrees = bloc.get('entrees') or {}
    corps = [_table([(libelle(code, langue), _n(entrees.get(cle), langue))
                     for cle, code in _ENTREES if cle in entrees]),
             _bloc_hmt(bloc.get('hmt') or {}, langue),
             _bloc_materiel(bloc.get('pompe'), bloc.get('variateur'), langue),
             _bloc_volumes(bloc.get('volumes'), bloc.get('besoin'), langue)]
    autonomie = (bloc.get('besoin') or {}).get('autonomie_jours')
    if autonomie is not None:
        corps.append(_table([(libelle('pmp_autonomie', langue),
                              _n(autonomie, langue))]))
    # Les réserves des volumes (``volumes.warnings``) sont servies à l'écran : le
    # PDF ne montre pas des volumes sans leur réserve (mêmes textes, même source).
    avertissements = [str(a) for a in list(bloc.get('avertissements') or ())
                      + list((bloc.get('volumes') or {}).get('warnings') or ())
                      if str(a).strip()]
    if avertissements:
        corps.append('<ul>%s</ul>' % ''.join(
            '<li>%s</li>' % escape(a) for a in avertissements))
    if bloc.get('enregistre_le'):
        corps.append('<p class="note">%s</p>' % (
            libelle('pmp_dimensionnement', langue)
            % escape(_instant_lisible(bloc['enregistre_le']))))
    return ''.join(corps)

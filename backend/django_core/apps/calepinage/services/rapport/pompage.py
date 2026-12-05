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
import re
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


# Réserves techniques des volumes -> phrase client (repère, français, anglais).
_RESERVES = (
    ('agricole_pump_hours',
     "Irradiation du site indisponible : le volume journalier est estimé à "
     "partir du débit et des heures de pompage habituelles de la société.",
     'Site irradiation unavailable: the daily volume is estimated from the '
     "flow and the company's usual pumping hours."),
    ('vitesse relative n',
     "Volumes estimés : la puissance absorbée par la pompe est supposée "
     "proportionnelle au cube de sa vitesse (lois de similitude), faute de "
     "courbe de puissance publiée.",
     'Volumes are estimates: pump power is assumed proportional to the cube '
     'of its speed (affinity laws), as no power curve is published.'),
    ('rendement non publié',
     "Rendement du variateur non publié : production donnée en borne haute "
     "(aucune perte du variateur comptée).",
     'Drive efficiency not published: output is an upper bound (no drive '
     'loss counted).'),
    ('estimation sur débit déclaré',
     "Estimation sur le débit déclaré de la pompe, proportionnelle à la "
     "puissance solaire disponible.",
     'Estimate based on the declared pump flow, proportional to the solar '
     'power available.'),
    ('débit à la HMT inconnu',
     "Débit à cette hauteur manométrique inconnu : volume d'eau non calculé "
     "(pompe sans courbe constructeur).",
     'Flow at this head unknown: water volume not calculated (pump without '
     'manufacturer curve).'),
)
_CLE_TECHNIQUE = re.compile(r'\b[a-zA-Z]+(?:_[a-zA-Z0-9]+)+\b|\^\(|P/P')


def _avertissement_lisible(texte, langue='fr'):
    """Une réserve lisible par le client ; un texte portant encore une clé
    technique ou une formule sans phrase connue est omis (jamais imprimé brut)."""
    texte = texte.strip()
    if not texte:
        return ''
    for repere, fr, en in _RESERVES:
        if repere in texte:
            return en if langue == 'en' else fr
    return '' if _CLE_TECHNIQUE.search(texte) else texte


_SOURCES_HMT = {'calculee': ('calculée', 'calculated'),
                'saisie': ('saisie', 'entered')}


def _source_hmt(brut, langue='fr'):
    fr_en = _SOURCES_HMT.get(str(brut))
    if fr_en is None:
        return escape(str(brut or '—'))
    return fr_en[1] if langue == 'en' else fr_en[0]


def _table(paires):
    return '<table class="pompage generique">%s</table>' % ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td></tr>' % (escape(nom), val)
        for nom, val in paires)


def _bloc_hmt(hmt, langue='fr'):
    paires = [(libelle('pmp_hmt_retenue', langue), _n(hmt.get('hmt_m'), langue)),
              (libelle('pmp_hmt_source', langue),
               _source_hmt(hmt.get('source'), langue))]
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
    # Les réserves des volumes (``volumes.warnings``) ne sont PAS montrées à
    # l'écran : le PDF ne montre pourtant pas des volumes sans leur réserve. Elles
    # sont imprimées en langage lisible (sans clé technique ni formule), sans doublon.
    avertissements = []
    for brut in (list(bloc.get('avertissements') or ())
                 + list((bloc.get('volumes') or {}).get('warnings') or ())):
        texte = _avertissement_lisible(str(brut), langue)
        if texte and texte not in avertissements:
            avertissements.append(texte)
    if avertissements:
        corps.append('<ul>%s</ul>' % ''.join(
            '<li>%s</li>' % escape(a) for a in avertissements))
    if bloc.get('enregistre_le'):
        corps.append('<p class="note">%s</p>' % (
            libelle('pmp_dimensionnement', langue)
            % escape(_instant_lisible(bloc['enregistre_le']))))
    return ''.join(corps)

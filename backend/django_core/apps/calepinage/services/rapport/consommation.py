"""ACAL832 — la section « Consommation et hypothèses » du rapport d'étude.

Imprime, TELS QUE SERVIS (``nombre_tel_que_servi``), les hypothèses de charge
prises pour le client : l'origine de la courbe, le total annuel, la part base
et la part charges, une ligne par charge ajoutée (libellé, kWh/an, méthode,
source, hypothèses) et le profil mensuel.

La section est OMISE (ni imprimée, ni listée « non calculé » à l'annexe)
quand aucune consommation n'est servie : mécanisme
``SECTIONS_OMISES_SANS_DONNEES`` de l'assembleur. La date de saisie
(``saisi_le``) n'est pas servie : elle n'est jamais inventée. Aucun montant.
"""
from __future__ import annotations

from html import escape

from . import nombre_tel_que_servi, note_de_periode
from ..documents.libelles_document import LIBELLES, libelle
from .production import _mois_libelle

__all__ = ['CSS_SECTION', 'html_de_section']

CSS_SECTION = (
    '.consommation td.valeur{text-align:right;}'
    '.consommation .detail{display:block;font-size:7.5pt;color:#555;}'
)


#: ACAL1744 — l'origine de la courbe de base (``courbe_charge._SOURCES_DE_BASE``)
#: en mots ; une origine inconnue s'imprime telle que servie.
ORIGINES_COURBE = {
    'layout': 'saisie du calepinage',
    'import_intervalle': 'relevé importé',
    'profil_mensuel': 'profil mensuel saisi',
    'profil_type': "profil type d'activité",
    'facture_lead': 'profil de la facture',
}


#: ACAL1608 (suite à la relecture) — la courbe lue sur la conception du lead, sans source dite
#: (``courbe_charge.conso_de_la_conception_sans_source``) ; même phrase que l'écran.
ORIGINE_CONSO_DE_LA_CONCEPTION = {'fr': 'consommation de la conception du lead',
                                  'en': "consumption from the lead's design"}


def _n(valeur, langue='fr'):
    return nombre_tel_que_servi(valeur, langue)


def _table(entetes, lignes):
    tete = ''.join('<th>%s</th>' % escape(e) for e in entetes)
    corps = ''.join('<tr>%s</tr>' % ''.join(cellules) for cellules in lignes)
    return ('<table class="consommation generique"><tr>%s</tr>%s</table>'
            % (tete, corps))


def _texte(valeur):
    if valeur is None or valeur == '':
        return '—'
    return escape(str(valeur))


def _origine(bloc, langue):
    """L'origine de la courbe en mots ; les kWh DÉCLARÉS de la fiche (relecture lot 25 B1) :
    la phrase de l'écran, jamais « profil de la facture »."""
    from ..courbe_charge import conso_de_la_conception_sans_source, kwh_declares_servis

    if kwh_declares_servis(bloc):
        return libelle('cons_origine_kwh_declares', langue)
    if conso_de_la_conception_sans_source(bloc):
        # ACAL1608 (suite à la relecture) — la conception ne dit pas sa source : jamais « facture ».
        return ORIGINE_CONSO_DE_LA_CONCEPTION.get(langue, ORIGINE_CONSO_DE_LA_CONCEPTION['fr'])
    origine = bloc.get('courbe_origine')
    code = 'cons_origine_%s' % origine
    if code in LIBELLES:
        return libelle(code, langue)
    return ORIGINES_COURBE.get(origine, origine)


def _totaux(bloc, langue='fr', partielle=False):
    # Lot 22 (R62) — sept mois de fichier météo ne font pas une année.
    total = 'cons_periode' if partielle else 'cons_annuelle'
    lignes = [
        (libelle('cons_origine', langue),
         _texte(_origine(bloc, langue))),
        (libelle(total, langue), _n(bloc.get('total_kwh'), langue)),
        (libelle('cons_base', langue), _n(bloc.get('total_base_kwh'), langue)),
        (libelle('cons_charges', langue),
         _n(bloc.get('total_charges_kwh'), langue)),
    ]
    return ''.join('<tr><th>%s</th><td>%s</td></tr>' % (escape(libelle_), v)
                   for libelle_, v in lignes)


def _joindre_hypotheses(hypotheses):
    """ACAL379 — les hypothèses d'une charge, bout à bout, sans « .; ».

    Les phrases servies se terminent par un point : on les enchaîne par une
    espace (elles portent déjà leur ponctuation) ; une hypothèse sans point
    final est séparée de la suivante par un point-virgule.
    """
    textes = [str(h).strip() for h in hypotheses if str(h).strip()]
    sortie = ''
    for texte in textes:
        if sortie:
            sortie += ' ' if sortie.endswith(('.', '!', '?')) else '; '
        sortie += texte
    return sortie


def _charges(charges, langue='fr'):
    if not charges:
        return '<p class="note">%s</p>' % libelle('cons_aucune_charge', langue)
    lignes = []
    for charge in charges:
        hypotheses = charge.get('hypotheses')
        lignes.append([
            '<td>%s</td>' % _texte(charge.get('libelle')),
            '<td class="valeur">%s</td>' % _n(charge.get('kwh_an'), langue),
            '<td>%s</td>' % _texte(charge.get('methode')),
            '<td>%s</td>' % _texte(charge.get('source')),
            '<td>%s</td>' % (escape(_joindre_hypotheses(hypotheses))
                             if hypotheses else '—'),
        ])
    return _table([libelle(c, langue) for c in (
        'cons_charge', 'cons_kwh_an', 'cons_methode', 'gen_source',
        'cons_hypotheses')], lignes)


def _profil(profil, langue='fr'):
    return _table([libelle('gen_mois', langue),
                   libelle('auto_consommation', langue)], [
        ['<td>%s</td>' % _mois_libelle(m.get('mois'), langue),  # ACAL1744
         '<td class="valeur">%s</td>' % _n(m.get('kwh'), langue)]
        for m in profil])


def html_de_section(contexte):
    """Le corps de la section ``consommation`` — servi, jamais recalculé."""
    bloc = (contexte.get('resultat') or {}).get('consommation') or {}
    langue = contexte.get('langue') or 'fr'
    charges = [c for c in bloc.get('charges') or () if isinstance(c, dict)]
    profil = [m for m in bloc.get('profil_mensuel') or ()
              if isinstance(m, dict)]
    resultat = contexte.get('resultat') or {}
    note = note_de_periode(resultat, langue)
    blocs = [note, '<table class="consommation generique">%s</table>'
             % _totaux(bloc, langue, partielle=bool(note)),
             _charges(charges, langue)]
    if profil:
        blocs.append(_profil(profil, langue))
    return ''.join(blocs)

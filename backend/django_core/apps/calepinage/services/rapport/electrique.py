"""CALX303 — la section « Électrique » du rapport, schéma unifilaire inclus.

Le constat
==========
Le schéma unifilaire est le SVG NATIF du calepinage
(``services/sld.py::schema_du_calepinage`` — conception électrique réelle,
édition appliquée, servi aussi par ``views/schema.py``). Le dossier
réglementaire l'encapsule pour l'impression comme une pièce SÉPARÉE,
fusionnée en PDF, pas un fragment HTML embarqué.

DEUX SURFACES, POUR DEUX RAISONS (même discipline que ``systeme.py``,
CALX299)
=========================================================================
* ``html_de_section(contexte)`` — la forme APPELÉE par l'assembleur
  (``services/rapport/__init__.py``) : PURE, elle ne lit QUE
  ``contexte['resultat']['electrique']`` — chaînage, table des onduleurs
  (ratio DC/AC compris) et table des verdicts, servis TELS QUELS, sans rien
  recalculer ;
* ``bloc_schema_unifilaire(calepinage, …)``/``rendre_rapport_avec_schema`` —
  la jonction du schéma exige la base : ces fonctions prennent le CALEPINAGE
  et lisent ``schema_du_calepinage`` — AVEC OU SANS devis lié (ACAL163,
  C-ACAL-061 : l'ancienne lecture ``schema_unifilaire_svg(devis=…)`` est
  supprimée). ``bloc_schema_unifilaire`` est l'UNIQUE fonction qui encapsule
  le schéma : ``rendre_rapport`` (ACAL227, via ``rendre_rapport_avec_schema``)
  et la pièce ``schema_unifilaire`` du dossier réglementaire
  (``reglementaire._rendus_du_module``) l'appellent tous deux.

Le motif
========
``MOTIF_SCHEMA_INDISPONIBLE`` ouvre la phrase ; quand le service du schéma
NOMME ses ``bloquants``/``manquantes``, ils la complètent TELS QUELS — le
dossier réglementaire et ce rapport lisent donc la même phrase pour la même
absence (une seule fonction la compose).
"""
from __future__ import annotations

from html import escape

from ..planche_mentions import _chainage_lu
from . import nombre_tel_que_servi

__all__ = [
    'CSS_SECTION', 'MOTIF_SCHEMA_INDISPONIBLE', 'MENTION_NON_VERIFIABLE',
    'html_de_section', 'bloc_schema_unifilaire',
    'html_motif_schema', 'motif_du_schema', 'rendre_rapport_avec_schema',
]

#: La feuille de la section — hachure d'un verdict non vérifiable, mêmes gris
#: que la charte d'impression du rapport (voir ``pertes.CSS_SECTION``).
CSS_SECTION = (
    '.electrique-onduleurs td.num,.electrique-onduleurs th.num,'
    '.electrique-chainage td.num{text-align:right;}'
    '.electrique-verdicts tr.non-verifiable td{background:'
    'repeating-linear-gradient(45deg,#f2f2f2 0,#f2f2f2 1.2mm,#999 1.2mm,'
    '#999 1.5mm);}'
    '.electrique-verdicts tr.non-conforme td{font-weight:bold;}'
    '.electrique-verdicts .detail,.electrique-onduleurs .detail{display:block;font-size:7.5pt;color:#555;}'
    '.schema-unifilaire{margin-top:4mm;}'
)

#: Le vocabulaire du MOTEUR (``core/electrique/chaines.py::_borne_texte``) —
#: jamais « OK », jamais une valeur devinée.
MENTION_NON_VERIFIABLE = 'non vérifiable'

#: L'ouverture du motif — voir la docstring du module (ACAL163).
MOTIF_SCHEMA_INDISPONIBLE = (
    "Aucun schéma unifilaire n'est disponible pour ce calepinage.")


def _table_chainage(chainage, langue):
    if not isinstance(chainage, dict) or not chainage:
        return ''
    lignes = (
        ('Modules chaînés', chainage.get('modules')),
        ('Modules par chaîne', chainage.get('modules_par_chaine')),
        ('Nombre de chaînes', chainage.get('chaines')),
        ('Modules hors chaîne', chainage.get('reste')),
    )
    corps = ''.join(
        '<tr><th>%s</th><td class="num">%s</td></tr>'
        % (escape(libelle), nombre_tel_que_servi(valeur, langue))
        for libelle, valeur in lignes)
    return '<table class="electrique-chainage">%s</table>' % corps


#: Lot 22 (R62 défaut 2) — les trois états d'un onduleur, lus sur les MÊMES
#: verdicts que la table « Verdicts » (jamais « oui » contre un non conforme).
CONFORME, A_VERIFIER, NON_CONFORME = 'conforme', 'à vérifier', 'non conforme'


def _conformite_onduleur(onduleur, verdicts):
    """``(mot, détails)`` d'un onduleur servi.

    ``non conforme`` : l'évaluation de l'onduleur le refuse, ou un verdict
    BLOQUANT de ``electrique.verdicts`` est non conforme ; ``à vérifier`` : un
    verdict non bloquant est non conforme, un verdict ou l'onduleur est non
    vérifiable ; ``conforme`` sinon. Les détails nomment les verdicts en
    cause (leur libellé servi). PURE."""
    verdicts = [v for v in verdicts or () if isinstance(v, dict)]

    def nom(verdict):
        return str(verdict.get('libelle') or verdict.get('code') or '')

    propre = onduleur.get('conforme')
    motif = [str(onduleur['motif'])] if onduleur.get('motif') else []
    bloquants = [nom(v) for v in verdicts
                 if v.get('conforme') is False and v.get('bloquant')]
    if propre is False or bloquants:
        return NON_CONFORME, motif + bloquants
    alertes = [nom(v) for v in verdicts
               if v.get('conforme') is False
               or (v.get('conforme') is None and 'conforme' in v)]
    if propre is None:
        alertes.insert(0, MENTION_NON_VERIFIABLE)
    if alertes:
        return A_VERIFIER, motif + alertes
    return CONFORME, motif


def cellule_conformite(onduleur, verdicts):
    """La cellule HTML (mot + détail échappé) de :func:`_conformite_onduleur`."""
    mot, details = _conformite_onduleur(onduleur, verdicts)
    details = [d for d in details if d]
    if details:
        return '%s<span class="detail">%s</span>' % (
            escape(mot), escape(', '.join(details)))
    return escape(mot)


def _table_onduleurs(onduleurs, langue, verdicts=(), mot='Onduleur'):
    if not onduleurs:
        return ''
    entete = (
        '<tr><th>%s</th><th class="num">Nombre</th>'
        '<th class="num">DC (kWc)</th><th class="num">Ratio DC/AC</th>'
        '<th>Conformité</th></tr>') % mot
    lignes = []
    for onduleur in onduleurs:
        if not isinstance(onduleur, dict):
            continue
        texte = cellule_conformite(onduleur, verdicts)
        lignes.append(
            '<tr><td>%s</td><td class="num">%s</td><td class="num">%s</td>'
            '<td class="num">%s</td><td>%s</td></tr>'
            % (escape(str(onduleur.get('reference') or '')),
               nombre_tel_que_servi(onduleur.get('nombre'), langue),
               nombre_tel_que_servi(onduleur.get('puissance_dc_kwc'),
                                    langue),
               nombre_tel_que_servi(onduleur.get('ratio_dc_ac'), langue),
               texte))
    return '<table class="electrique-onduleurs">%s%s</table>' % (
        entete, ''.join(lignes))


def _html_table_verdicts(verdicts, langue='fr'):
    """La table des verdicts, ``bloquant``/``conforme``/``source``/``detail``
    SERVIS TELS QUELS — un ``conforme: null`` imprime ``« non vérifiable »``,
    jamais « OK » et jamais une valeur devinée (vocabulaire du moteur,
    ``core/electrique/chaines.py``). PURE — aucune base, aucun recalcul.
    """
    from ..pret_a_envoyer import _avec_temperature

    verdicts = [v for v in verdicts or () if isinstance(v, dict)]
    if not verdicts:
        return ''
    entete = ('<tr><th>Contrôle</th><th>Verdict</th><th>Bloquant</th>'
              '<th>Source</th><th>Détail</th></tr>')
    lignes = []
    for verdict in verdicts:
        conforme = verdict.get('conforme')
        if conforme is None:
            texte, classe = MENTION_NON_VERIFIABLE, 'non-verifiable'
        elif conforme:
            texte, classe = 'conforme', ''
        else:
            texte, classe = 'non conforme', 'non-conforme'
        bloquant = verdict.get('bloquant')
        texte_bloquant = ('oui' if bloquant else 'non'
                          if bloquant is not None else '—')
        detail = str(verdict.get('detail') or '')
        if detail:  # D-ACAL-421 : la température du contrôle, écrite comme à l'écran
            detail = _avec_temperature(detail, verdict.get('temperature_c'))
        mention_temp = str(verdict.get('temperature_mention') or '')
        if mention_temp:
            detail = (detail + ' — ' + mention_temp) if detail \
                else mention_temp
        lignes.append(
            '<tr%s><td>%s</td><td>%s</td><td>%s</td><td>%s</td>'
            '<td>%s</td></tr>'
            % (' class="%s"' % classe if classe else '',
               escape(str(verdict.get('libelle') or verdict.get('code')
                          or '')),
               texte, texte_bloquant,
               escape(str(verdict.get('source') or '—')),
               escape(detail) if detail else '—'))
    return '<table class="electrique-verdicts">%s%s</table>' % (
        entete, ''.join(lignes))


def html_de_section(contexte):
    """Le corps de la section ``electrique`` (le titre est posé par
    l'assembleur). PUR — ne lit que ``contexte['resultat']['electrique']``.
    """
    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'
    electrique = resultat.get('electrique') or {}

    blocs = [_table_chainage(_chainage_lu(electrique), langue)]
    onduleurs = [o for o in electrique.get('onduleurs') or ()
                 if isinstance(o, dict)]
    if onduleurs:
        # En pompage il n'y a pas d'onduleur : le matériel servi là est un variateur.
        mot = 'Variateur' if contexte.get('pompage') else 'Onduleur'
        blocs.append('<h3>%ss</h3>' % mot)
        blocs.append(_table_onduleurs(onduleurs, langue,
                                      electrique.get('verdicts'), mot))
    verdicts = electrique.get('verdicts')
    table_verdicts = _html_table_verdicts(verdicts, langue)
    if table_verdicts:
        blocs.append('<h3>Verdicts</h3>')
        blocs.append(table_verdicts)
    # ACAL227 — le schéma non joint est DIT ici (jamais une page vide).
    blocs.append(html_motif_schema(contexte.get('motif_schema')))
    return ''.join(b for b in blocs if b)


def html_motif_schema(motif):
    """ACAL227 — le paragraphe qui dit pourquoi le schéma unifilaire n'est
    pas joint au rapport ; ``''`` quand il l'est."""
    if not motif:
        return ''
    return ('<p class="motif schema-unifilaire" '
            'data-motif="schema_unifilaire">%s</p>' % escape(str(motif)))


# ── Le schéma unifilaire — lit la base, prend le calepinage ─────────────────

def motif_du_schema(schema):
    """Le motif d'un schéma NON dessiné : l'ouverture, complétée des
    ``bloquants``/``manquantes`` du service, tels quels (ACAL163) — sauf
    une cause de ``sld.MOTIFS_SCHEMA_SANS_DESSIN`` (aucun panneau posé,
    aucune chaîne calculée), dite par sa rédaction ``document`` : un rapport
    ne parle pas des étapes de l'écran (lot 22)."""
    from ..sld import MOTIFS_SCHEMA_SANS_DESSIN

    bloquants = schema.get('bloquants') or ()
    for cause in MOTIFS_SCHEMA_SANS_DESSIN.values():
        if cause['ecran'] in bloquants:
            return cause['document']
    raisons = [str(r) for r in (schema.get('bloquants') or ()) if r]
    raisons += [str(m) for m in (schema.get('manquantes') or ()) if m]
    if not raisons:
        return MOTIF_SCHEMA_INDISPONIBLE
    return '%s — %s' % (MOTIF_SCHEMA_INDISPONIBLE[:-1], ' ; '.join(raisons))


def bloc_schema_unifilaire(calepinage, *, company=None, schema=None):
    """``(octets_pdf, motif)`` — le schéma unifilaire NATIF du calepinage
    (``sld.schema_du_calepinage`` : conception réelle, édition appliquée),
    encapsulé par ``html_de_planche`` + ``render_pdf`` ; ou ``(None, motif)``
    quand le service ne le dessine pas (``svg`` ``None``), le motif NOMMANT
    ses bloquants/manquantes. Avec ou sans devis lié (ACAL163).

    ``schema`` — la réponse de ``schema_du_calepinage`` déjà lue par
    l'appelant (ACAL227 : le rapport la lit UNE fois pour le motif ET la
    page) ; à défaut, elle est lue ici.
    """
    from core.pdf import render_pdf

    from ..planche import html_de_planche
    from ..sld import schema_du_calepinage

    if schema is None:
        schema = schema_du_calepinage(calepinage)
    svg = schema.get('svg')
    if not svg:
        return None, motif_du_schema(schema)
    octets = render_pdf(
        html=html_de_planche(svg),
        company=company or getattr(calepinage, 'company', None))
    return octets, None


def rendre_rapport_avec_schema(calepinage, octets_rapport, *, company=None,
                               construire_bloc=None):
    """Le rapport + le schéma unifilaire — SANS AUCUNE PAGE VIDE quand il
    n'est pas disponible (rend ``octets_rapport`` inchangé, avec le motif).

    Rend ``(octets, motif)`` — ``motif`` est ``''`` quand le schéma a été
    joint. ``construire_bloc`` — point d'injection pour les essais (par
    défaut ``bloc_schema_unifilaire``, qui parle à la base).
    """
    from .systeme import fusionner_octets_pdf

    construire_bloc = construire_bloc or bloc_schema_unifilaire
    octets_schema, motif = construire_bloc(calepinage, company=company)
    if not octets_schema:
        return octets_rapport, motif or ''
    return fusionner_octets_pdf([octets_rapport, octets_schema]), ''

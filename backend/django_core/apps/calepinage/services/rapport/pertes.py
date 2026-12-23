"""CALX300 — la section « Chaîne de pertes » du rapport, SÉQUENTIELLE, en table.

Le constat
==========
La note de calcul imprime les pertes comme une liste PLATE de trois colonnes
(poste, part, source) : aucune cascade où chaque poste consomme l'énergie qui
lui ARRIVE. Or la simulation (CALX5) la publie — ``resultat['cascade']``
(contrat ``contract_samples/calepinage_pertes_cascade.json``, CALX141,
produite par ``services/chaine_pertes.py::appliquer_chaine`` qui enchaîne les
étapes de ``services/etapes/*``).

Ce que la section imprime
=========================
Six colonnes, de l'irradiance incidente à l'énergie livrée — étape, poste,
part, énergie avant, énergie après, source — puis la ligne de TOTAL, puis le
diagramme de la même cascade dessiné par le serveur (CALX308). Le
contrat réel de la cascade nomme ses champs ``etape`` / ``perte_pct`` là où
l'énoncé disait ``code`` / ``pct`` : ce sont les MÊMES grandeurs, lues sous
leur nom publié.

AUCUNE ARITHMÉTIQUE ICI
=======================
* chaque nombre est imprimé TEL QUE SERVI (``nombre_tel_que_servi`` : ni
  arrondi, ni cumul) ;
* le total est ``cascade.total_pct`` SERVI — jamais une somme refaite (dans
  une cascade, les parts ne s'additionnent d'ailleurs pas) ;
* l'énergie livrée est le DERNIER ``kwh_apres`` CONNU de la cascade (règle 1
  du contrat : une étape omise laisse la série inchangée) — une lecture, pas
  un calcul ; l'irradiance incidente est le ``kwh_avant`` de la première
  étape.

Rien n'est masqué
=================
* une étape OMISE est imprimée « omis » avec son motif, jamais « 0 % » ;
* un poste SANS SOURCE (``source: null``) est imprimé HACHURÉ et NOMMÉ
  (« source non renseignée »), jamais sauté ;
* sans cascade, la section imprime la liste plate des postes déclarés EN
  DISANT que la cascade n'a pas été produite ; sans l'une ni l'autre, la
  phrase de motif de la section.
"""
from __future__ import annotations

import re
from html import escape

from . import energie_kwh_fr, nombre_tel_que_servi, pourcentage_fr
from .champs_lisibles import SOURCES_LISIBLES, libelle_de_poste, motif_lisible

__all__ = ['CSS_SECTION', 'MENTION_CASCADE_ABSENTE',
           'html_de_section']

#: La largeur imprimée de la 2e colonne (le nom du poste) : une mise en page,
#: jamais un taux.
LARGEUR_DU_NOM = '{width:20%;}'

#: La feuille de la section, RAMASSÉE par l'assembleur dans le ``<head>`` —
#: hachure d'un poste sans source aux gris de la charte d'impression.
CSS_SECTION = (
    '.pertes-cascade td.kwh,.pertes-cascade th.kwh{text-align:right;}'
    # Lot 19 — la trame ne couvre pas le NOM du poste (2e cellule) : elle ne
    # barre que les autres cellules, le nom reste sur fond uni lisible.
    '.pertes-cascade tr.non-source td{background:repeating-linear-gradient('
    '45deg,#f2f2f2 0,#f2f2f2 1.2mm,#999 1.2mm,#999 1.5mm);}'
    '.pertes-cascade tr.non-source td.poste{background:#f2f2f2;}'
    '.pertes-cascade tr.total td,.pertes-cascade tr.total th'
    '{font-weight:bold;border-top:0.5mm solid #111;}'
    '.pertes-cascade .detail{display:block;font-size:7.5pt;color:#555;}'
    '.diagramme-pertes{margin-top:4mm;page-break-inside:avoid;'
    'break-inside:avoid;}'
    '.diagramme-pertes svg{display:block;}'
    # ACAL1635 — rien ne sort de la page : le schéma « où va l'énergie »
    # (768 px de dessin) tient dans la largeur, et une référence sans espace
    # (URL) se coupe dans sa cellule au lieu de pousser la colonne hors page.
    '.diagramme-energie svg{display:block;width:100%;height:auto;}'
    '.pertes-cascade{width:100%;}'
    '.pertes-cascade td,.pertes-cascade th{word-wrap:break-word;'
    'overflow-wrap:anywhere;}'
    # Lot 19 — les colonnes courtes (rang, part, kWh) tiennent sur UNE ligne :
    # « overflow-wrap:anywhere » réduisait leur largeur minimale à une lettre
    # (« o / mi / s ») ; un nombre ou un en-tête court ne se coupe jamais.
    '.pertes-cascade tr:not(.total)>:nth-child(1),'
    '.pertes-cascade tr:not(.total)>:nth-child(3),'
    '.pertes-cascade .kwh{white-space:nowrap;overflow-wrap:normal;'
    'word-wrap:normal;}'
    # Largeurs FIXES : en mise en page automatique, « overflow-wrap:anywhere »
    # sur de longs textes faisait mesurer chaque cellule lettre par lettre
    # (rapport coupé par le serveur à 120 s). La dernière colonne (source)
    # prend le reste ; un en-tête kWh passe à la ligne entre deux mots.
    '.pertes-cascade{table-layout:fixed;}'
    '.pertes-cascade th:nth-child(1){width:6%;}'
    '.pertes-cascade th:nth-child(2)' + LARGEUR_DU_NOM +
    '.pertes-cascade th:nth-child(3){width:8%;}'
    '.pertes-cascade th.kwh{width:12%;white-space:normal;}'
    '.pertes-cascade .kwh .detail{white-space:normal;}'
    # La liste plate a d'autres colonnes (poste, part, source) : ses textes
    # reviennent à la ligne, une URL ne sort pas de la page.
    '.pertes-plates th:nth-child(1){width:34%;}'
    '.pertes-plates th:nth-child(2){width:11%;}'
    # Jamais de largeur sur la dernière colonne : les marges internes
    # s'ajoutent aux pourcentages et la table sortirait de la page.
    '.pertes-plates th:nth-child(3){width:auto;}'
    '.pertes-cascade.pertes-plates tr>:nth-child(n)'
    '{white-space:normal;overflow-wrap:anywhere;word-wrap:break-word;}'
    # La table IAM (deux colonnes de nombres) garde sa largeur naturelle.
    '.table-iam .pertes-cascade{width:auto;table-layout:auto;}'
    '.table-iam .pertes-cascade th{width:auto;}'
)

#: La mention de repli — la cascade n'existe pas, la liste plate si.
MENTION_CASCADE_ABSENTE = (
    "La cascade séquentielle des pertes n'a pas été produite pour ce "
    "calepinage (aucune simulation, ou simulation périmée) : la liste "
    "ci-dessous est celle des postes déclarés, sans ordre d'application ni "
    "énergie consommée par poste.")


def _libelle(contexte, code):
    fonction = contexte.get('libelle')
    if fonction is not None:
        return fonction(code)
    from ..documents.libelles_document import libelle

    return libelle(code, contexte.get('langue') or 'fr')


def _source(contexte, etape):
    """La source lisible, ou l'aveu qu'elle manque — jamais une source devinée."""
    from ..note_calcul import LIBELLE_SOURCE

    code = str(etape.get('source') or '').strip()
    if not code:
        return escape(_libelle(contexte, 'source_non_renseignee'))
    # ACAL1656 — un poste SAISI sur le calepinage se dit tel ; sinon la table
    # d'ACAL1654 (« texte » → « page publiée »…), puis le glossaire de la note.
    texte = ('saisie du calepinage' if _du_calepinage(contexte, etape, code)
             else SOURCES_LISIBLES.get(code.lower()) or LIBELLE_SOURCE.get(code.lower(), code))
    reference = motif_lisible(str(etape.get('reference') or '').strip())
    if reference:
        return '%s<span class="detail">%s</span>' % (
            escape(texte), escape(reference))
    return escape(texte)


def _du_calepinage(contexte, etape, code):
    """ACAL1656 — l'étape tient sa valeur d'un poste saisi sur le calepinage :
    elle le publie (``entree.origine_du_reglage``), ou son poste du catalogue
    figure dans les postes saisis servis (``resultat.pertes``) avec la MÊME
    source."""
    from ..chaine_pertes import POSTE_PAR_ETAPE
    from ..etapes import ORIGINE_POSTE_CALEPINAGE

    entree = etape.get('entree') if isinstance(etape.get('entree'), dict) else {}
    if entree.get('origine_du_reglage') == ORIGINE_POSTE_CALEPINAGE:
        return True
    poste = POSTE_PAR_ETAPE.get(etape.get('etape'))
    saisis = (contexte.get('resultat') or {}).get('pertes') or ()
    return bool(poste) and any(
        isinstance(p, dict) and p.get('poste') == poste
        and str(p.get('source') or '').strip() == code for p in saisis)


def _etapes(cascade):
    if not isinstance(cascade, dict):
        return []
    return [e for e in cascade.get('etapes') or () if isinstance(e, dict)]


def _energie_livree(cascade):
    """Le dernier ``kwh_apres`` CONNU de la cascade, tel que servi, ou ``None``.

    Une LECTURE : la règle 1 du contrat (une étape omise laisse la série
    inchangée) fait du dernier ``kwh_apres`` non nul l'énergie qui sort de la
    chaîne. Aucune addition, aucune soustraction.
    """
    for etape in reversed(_etapes(cascade)):
        if etape.get('kwh_apres') is not None:
            return etape['kwh_apres']
    return None


def _ligne_etape(contexte, etape, langue, rang=''):
    # ACAL1656 — la première colonne porte le RANG de l'étape, jamais son code.
    omise = bool(str(etape.get('motif_omission') or '').strip())
    non_source = not str(etape.get('source') or '').strip()
    classes = ' '.join(filter(None, ('omise' if omise else '',
                                     'non-source' if non_source else '')))
    code = str(etape.get('etape') or '')
    poste = escape(str(etape.get('libelle') or libelle_de_poste(code)
                       or code.replace('_', ' ')))
    if omise:
        poste += '<span class="detail">%s</span>' % escape(
            motif_lisible(etape['motif_omission']))
    else:
        # R69 — une étape comptée sur une partie des modules dit sa réserve
        # sur sa ligne : la MÊME phrase que l'écran (``couverture.texte``,
        # écrite par la chaîne de pertes), imprimée telle que servie.
        entree = etape.get('entree') if isinstance(etape.get('entree'),
                                                   dict) else {}
        couverture = entree.get('couverture')
        reserve = str(couverture.get('texte') or '').strip() if isinstance(
            couverture, dict) else ''
        if reserve:
            poste += '<span class="detail">%s</span>' % escape(reserve)
        # ACAL1968 — une valeur de départ (« supposé ») le DIT au rapport
        # comme à l'écran : la mention servie par l'étape, telle quelle.
        mention = str(entree.get('mention') or '').strip()
        if entree.get('supposee') is True and mention:
            poste += '<span class="detail">%s</span>' % escape(mention)
    if omise and etape.get('perte_pct') is None:
        part = escape(_libelle(contexte, 'poste_omis'))
    else:
        part = pourcentage_fr(etape.get('perte_pct'), langue)
        if etape.get('gain'):
            part += ' (%s)' % escape(_libelle(contexte, 'gain'))
    return ('<tr%s data-etape="%s"><td>%s</td><td class="poste">%s</td><td>%s</td>'
            '<td class="kwh kwh-avant">%s</td><td class="kwh kwh-apres">%s'
            '</td><td>%s</td></tr>'
            % (' class="%s"' % classes if classes else '',
               escape(str(etape.get('etape') or ''), quote=True),
               escape(str(rang)), poste, part,
               energie_kwh_fr(etape.get('kwh_avant'), langue),
               energie_kwh_fr(etape.get('kwh_apres'), langue),
               _source(contexte, etape)))


_MODELES_IAM = {'fresnel': 'Fresnel', 'ashrae': 'ASHRAE'}


def _table_iam(contexte, cascade, langue):
    """ACAL772 — la loi IAM retenue, telle que servie par l'étape ``iam`` ;
    rien si l'étape est omise ou ne porte pas ``table_iam"""
    etape = next((e for e in _etapes(cascade) if e.get('etape') == 'iam'), {})
    entree = etape.get('entree') if isinstance(etape.get('entree'), dict) else {}
    table = entree.get('table_iam')
    if str(etape.get('motif_omission') or '').strip() or not table:
        return ''
    modele = str(entree.get('modele') or '')
    legende = '%s : %s · %s %s' % (
        escape(_libelle(contexte, 'iam_modele')),
        escape(_MODELES_IAM.get(modele, modele)),
        escape(_libelle(contexte, 'iam_indice_verre')),
        nombre_tel_que_servi(entree.get('indice_verre'), langue))
    if entree.get('b0') is not None:
        legende += ' · b0 %s' % nombre_tel_que_servi(entree['b0'], langue)
    lignes = ''.join(
        '<tr><td class="kwh">%s</td><td class="kwh">%s</td></tr>'
        % (nombre_tel_que_servi(ligne.get('angle_deg'), langue),
           nombre_tel_que_servi(ligne.get('facteur'), langue))
        for ligne in table if isinstance(ligne, dict))
    return ('<div class="table-iam"><h4>%s</h4><table class="pertes-cascade">'
            '<tr><th>%s</th><th class="kwh">%s</th></tr>%s</table>'
            '<p class="note">%s</p></div>'
            % (escape(_libelle(contexte, 'iam_titre')),
               escape(_libelle(contexte, 'iam_col_angle')),
               escape(_libelle(contexte, 'iam_col_facteur')), lignes, legende))


def _ligne_etape_sans_kwh(contexte, etape, langue, rang=''):
    """Décision fondateur 6 — la ligne d'étape d'un calepinage de POMPAGE :
    les mêmes cellules, sans les deux colonnes kWh (l'énergie qui sort de la
    chaîne EST la production, sans objet pour une pompe)."""
    return re.sub(r'<td class="kwh kwh-(?:avant|apres)">.*?</td>', '',
                  _ligne_etape(contexte, etape, langue, rang))


def _table_cascade_pompage(contexte, cascade, langue):
    """La chaîne de pertes d'un calepinage de POMPAGE : postes, parts et
    sources telles que servies ; ni kWh, ni « énergie livrée », ni diagramme
    de la cascade (il imprime ces kWh), ni « où va l'énergie »
    (autoconsommation, export)."""
    entete = ''.join('<th>%s</th>' % escape(_libelle(contexte, code))
                     for code in ('col_etape', 'col_poste', 'col_part',
                                  'col_source'))
    lignes = ''.join(_ligne_etape_sans_kwh(contexte, etape, langue, rang)
                     for rang, etape in enumerate(_etapes(cascade), start=1))
    total = ('<tr class="total"><th colspan="2">%s</th><td>%s</td><td>—</td>'
             '</tr>' % (escape(_libelle(contexte, 'total_chaine')),
                        pourcentage_fr(cascade.get('total_pct'), langue)))
    return ('<table class="pertes-cascade"><tr>%s</tr>%s%s</table>%s'
            % (entete, lignes, total, _table_iam(contexte, cascade, langue)))


def _table_cascade(contexte, cascade, langue):
    if contexte.get('pompage'):
        return _table_cascade_pompage(contexte, cascade, langue)
    etapes = _etapes(cascade)
    entete = ''.join(
        '<th%s>%s</th>' % (' class="kwh"' if code.startswith('col_kwh')
                           else '', escape(_libelle(contexte, code)))
        for code in ('col_etape', 'col_poste', 'col_part', 'col_kwh_avant',
                     'col_kwh_apres', 'col_source'))
    lignes = ''.join(_ligne_etape(contexte, etape, langue, rang)
                     for rang, etape in enumerate(etapes, start=1))
    incidente = etapes[0].get('kwh_avant') if etapes else None
    total = ('<tr class="total"><th colspan="2">%s</th><td>%s</td>'
             '<td class="kwh kwh-avant">%s<span class="detail">%s</span></td>'
             '<td class="kwh kwh-apres">%s<span class="detail">%s</span></td>'
             '<td>—</td></tr>'
             % (escape(_libelle(contexte, 'total_chaine')),
                pourcentage_fr(cascade.get('total_pct'), langue),
                energie_kwh_fr(incidente, langue),
                escape(_libelle(contexte, 'irradiance_incidente')),
                energie_kwh_fr(_energie_livree(cascade), langue),
                escape(_libelle(contexte, 'energie_livree'))))
    blocs = ['<table class="pertes-cascade"><tr>%s</tr>%s%s</table>'
             % (entete, lignes, total)]
    non_sources = [libelle_de_poste(str(p)) or str(p).replace('_', ' ')
                   for p in cascade.get('postes_non_sources') or ()
                   if str(p).strip()]
    if non_sources:
        blocs.append('<p class="note">%s : %s</p>' % (
            escape(_libelle(contexte, 'source_non_renseignee')),
            escape(', '.join(non_sources))))
    # CALX308 — le diagramme de la MÊME cascade, dessiné par le serveur
    # (``services/diagramme_pertes.py``) et embarqué tel quel : aucune part
    # n'y est recalculée.
    from ..diagramme_pertes import svg_de_cascade, svg_embarquable

    blocs.append('<div class="diagramme-pertes">%s</div>' % svg_embarquable(
        svg_de_cascade(cascade, langue=langue)))
    blocs.append(_table_iam(contexte, cascade, langue))
    # ACAL773 — « où va l'énergie » (ACAL761) sous la cascade ; un schéma
    # refusé imprime son motif, la table reste.
    from ..diagramme_energie import svg_d_energie
    from ..diagramme_pertes import DiagrammeRefuse

    try:
        schema = svg_embarquable(svg_d_energie(
            contexte.get('resultat') or {}, langue=langue))
    except DiagrammeRefuse as refus:
        schema = '<p class="motif">%s</p>' % escape(str(refus))
    blocs.append('<div class="diagramme-energie"><h4>%s</h4>%s</div>' % (
        escape(_libelle(contexte, 'energie_titre')), schema))
    return ''.join(blocs)


def _liste_plate(contexte, pertes, langue):
    from ..note_calcul import LIBELLE_SOURCE

    lignes = []
    for perte in pertes:
        code = str(perte.get('source') or '').strip()
        source = (LIBELLE_SOURCE.get(code.lower(), code) if code
                  else _libelle(contexte, 'source_non_renseignee'))
        lignes.append(
            '<tr%s><td>%s</td><td>%s</td><td>%s</td></tr>'
            % ('' if code else ' class="non-source"',
               escape(str(perte.get('libelle') or perte.get('poste') or '')),
               pourcentage_fr(perte.get('pct'), langue),
               escape(source)))
    return ('<p class="motif">%s</p><table class="pertes-cascade pertes-plates">'
            '<tr><th>%s</th><th>%s</th><th>%s</th></tr>%s</table>'
            % (escape(MENTION_CASCADE_ABSENTE),
               escape(_libelle(contexte, 'col_poste')),
               escape(_libelle(contexte, 'col_part')),
               escape(_libelle(contexte, 'col_source')), ''.join(lignes)))


def html_de_section(contexte):
    """Le corps de la section ``pertes`` (le titre est posé par l'assembleur)."""
    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'
    cascade = resultat.get('cascade')
    if _etapes(cascade):
        return _table_cascade(contexte, cascade, langue)
    pertes = [p for p in resultat.get('pertes') or () if isinstance(p, dict)]
    if pertes:
        return _liste_plate(contexte, pertes, langue)
    section = contexte.get('section') or {}
    return '<p class="motif">%s</p>' % escape(
        section.get('motif_si_absent') or '')

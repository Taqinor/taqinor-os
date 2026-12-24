"""CALX330 — l'annexe « hypothèses, sources et omissions » du rapport.

Le constat
==========
Les sources sont publiées POSTE PAR POSTE (chaque perte de
``contract_samples/calepinage_resultat.json`` porte ``source`` ∈ ``pvgis``/
``fiche``/``saisie``/``mesure``/``hypothese``, libellés
``note_calcul.LIBELLE_SOURCE``) mais dispersées dans les tables du rapport
(la chaîne de pertes les imprime déjà, CALX300), et ce qui a été OMIS
n'apparaît NULLE PART : un lecteur ne peut pas dire ce que le rapport n'a
pas pu calculer. Parité : PVsyst (le rapport imprimable est une table
exhaustive de TOUS les paramètres employés).

DEUX TABLES, UNE SEULE SOURCE CHACUNE
======================================
1. **Hypothèses employées** — une ligne par grandeur SOURCÉE que le moteur
   a effectivement utilisée : la chaîne de pertes (``resultat['cascade']``,
   ses étapes RÉELLEMENT appliquées — une étape OMISE n'est pas une
   hypothèse « employée ») quand elle existe, sinon la liste plate
   ``resultat['pertes']`` — la MÊME préférence que la section ``pertes``
   (CALX300, ``pertes._etapes``). Valeur et unité TELLES QUE SERVIES
   (``nombre_tel_que_servi``), source lisible (même glossaire que la note
   de calcul et la chaîne de pertes — ``note_calcul.LIBELLE_SOURCE``), et
   la date de saisie SI le poste la publie (``date_saisie`` — aucune n'est
   fabriquée quand le champ manque, « quand elle existe » est pris au mot).
2. **Non calculé** — une ligne par CHEMIN d'``entrees_exigees`` absent
   d'une section du contrat (``rapport_etude.json``, hors ``garde`` et
   cette annexe elle-même, dont les listes sont vides par construction),
   avec le MOTIF de la section propriétaire (``motif_si_absent`` — le même
   texte que la section imprime déjà à sa place, ici RASSEMBLÉ en un seul
   endroit) et le NOM du chemin, qui dit lui-même où aller le saisir (les
   chemins du contrat suivent le nom de l'onglet : ``production.*`` →
   onglet Production, ``electrique.*`` → onglet Électrique…).

   Cette table lit ``entrees_manquantes``/``sections_declarees`` —
   EXACTEMENT les fonctions que l'assembleur (``services/rapport/
   __init__.py``) utilise déjà pour décider si CHAQUE section est
   ``disponible`` : la même vérité pour l'écran (chaque section affiche
   son propre motif à sa place) et pour cette pièce (qui les RASSEMBLE).
   CALX321 (inventaire des documents, une autre lane de ce lot) construira
   sa propre liste ``manque`` des mêmes ``entrees_exigees`` — un chemin
   qui manque au rapport est le MÊME chemin qui manque à l'inventaire.

RIEN N'EST INVENTÉ, RIEN NE SE CONTREDIT
=========================================
* une source ``null``/vide s'imprime « source non renseignée » (même texte
  que ``note_calcul._source_lisible``), JAMAIS une source devinée ;
* une étape OMISE de la cascade (``motif_omission``) n'entre PAS dans la
  table des hypothèses employées : elle n'a rien apporté au calcul ;
* les deux tables sont DISJOINTES PAR CONSTRUCTION — la première ne
  contient que ce que le moteur a réellement utilisé (présent), la seconde
  que ce qui manque (absent) : aucune grandeur ne peut se trouver dans les
  deux à la fois ;
* aucun montant : la section hérite du pare-feu déjà passé sur
  ``resultat``/``resultat_stocke`` avant que la moindre section ne rende
  (``verifier_etancheite``, ``services/rapport/__init__.py``) — elle ne
  relit rien qui n'ait pas déjà traversé ce pare-feu.
"""
from __future__ import annotations

from html import escape

from . import (
    SECTIONS_OMISES_SANS_DONNEES, entrees_manquantes, nombre_tel_que_servi,
    sections_declarees,
)
from ..documents.libelles_document import LibelleInconnu, libelle
from ..note_calcul import LIBELLE_SOURCE
from .champs_lisibles import (
    SOURCES_LISIBLES, champ_en_clair, motif_lisible, motif_pour_le_client,
)

__all__ = ['CSS_SECTION', 'SOURCE_NON_RENSEIGNEE', 'html_de_section']

#: La feuille de la section — mêmes gris que la charte d'impression.
CSS_SECTION = (
    '.annexe-hypotheses td,.annexe-hypotheses th{padding:1.2mm;'
    'border:0.2mm solid #999;text-align:left;}'
    '.annexe-hypotheses tr.non-source td{background:repeating-linear-gradient('
    '45deg,#f2f2f2 0,#f2f2f2 1.2mm,#999 1.2mm,#999 1.5mm);}'
    '.annexe-hypotheses .detail{display:block;font-size:7.5pt;color:#555;}'
)

#: Le texte, IDENTIQUE à ``note_calcul._source_lisible`` — un lecteur qui
#: compare la note et le rapport ne doit jamais lire deux mots différents
#: pour la même absence.
SOURCE_NON_RENSEIGNEE = 'source non renseignée'

#: Les codes de section qui n'entrent JAMAIS dans la table « non calculé » —
#: ``garde`` et cette annexe elle-même déclarent ``entrees_exigees: []``
#: (elles s'impriment toujours), les lister serait un bruit sans grandeur.
CODES_EXCLUS = ('garde', 'hypotheses')

#: ACAL1626 — la ligne d'un résultat sans grandeur ni étape non calculée.
AUCUNE_LIGNE = '<tr><td colspan="2">aucune</td></tr>'


def _source_traduite(code, langue):
    """ACAL380 — le libellé de source dans la langue du rapport : le même
    mot que ``_source_lisible`` en français, sa traduction en anglais, et
    le texte servi tel quel si aucune traduction n'existe pour ce code."""
    texte = _source_lisible(code)
    if texte is None or langue != 'en':
        return texte
    cle = str(code or '').strip().lower()
    try:
        return libelle('hyp_src_%s' % cle, langue)
    except LibelleInconnu:
        return texte


def _source_lisible(code):
    """Le libellé de ``code`` (glossaire de la note de calcul), ou ``None``.

    ``None`` — jamais une chaîne devinée — laisse l'appelant imprimer
    ``SOURCE_NON_RENSEIGNEE``.
    """
    code = str(code or '').strip()
    if not code:
        return None
    # ACAL1656 — la MÊME table que l'écran et la section des pertes.
    return SOURCES_LISIBLES.get(code.lower()) or LIBELLE_SOURCE.get(code.lower(), code)


def _postes_employes(resultat):
    """Les postes RÉELLEMENT employés — la cascade sinon la liste plate.

    Même préférence que ``pertes._etapes`` (CALX300) : une étape OMISE de
    la cascade n'est pas une hypothèse employée, elle n'entre pas ici.
    """
    cascade = resultat.get('cascade')
    etapes = cascade.get('etapes') if isinstance(cascade, dict) else None
    etapes = [e for e in etapes or () if isinstance(e, dict)]
    if etapes:
        return [
            {'grandeur': e.get('libelle') or e.get('etape'),
             'valeur': e.get('perte_pct'), 'unite': '%',
             'source': e.get('source'), 'reference': e.get('reference'),
             'date_saisie': e.get('date_saisie')}
            for e in etapes if not str(e.get('motif_omission') or '').strip()
        ]
    pertes = [p for p in resultat.get('pertes') or () if isinstance(p, dict)]
    return [
        {'grandeur': p.get('libelle') or p.get('poste'),
         'valeur': p.get('pct'), 'unite': '%', 'source': p.get('source'),
         'reference': None, 'date_saisie': p.get('date_saisie')}
        for p in pertes
    ]


def _ligne_hypothese(poste, langue):
    source = _source_traduite(poste.get('source'), langue)
    texte_source = (escape(source) if source
                    else escape(libelle('hyp_source_non_renseignee', langue)))
    reference = str(poste.get('reference') or '').strip()
    if reference:
        texte_source += '<span class="detail">%s</span>' % escape(motif_lisible(reference))
    date_saisie = str(poste.get('date_saisie') or '').strip()
    return (
        '<tr%s><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>'
        % ('' if source else ' class="non-source"',
           escape(str(poste.get('grandeur') or '')),
           nombre_tel_que_servi(poste.get('valeur'), langue),
           escape(str(poste.get('unite') or '')), texte_source,
           escape(date_saisie) if date_saisie else '—'))


def _table_hypotheses(postes, langue):
    entete = '<tr>%s</tr>' % ''.join(
        '<th>%s</th>' % libelle(c, langue) for c in (
            'hyp_grandeur', 'gen_valeur', 'hyp_unite', 'gen_source',
            'hyp_date_saisie'))
    lignes = ''.join(_ligne_hypothese(poste, langue) for poste in postes)
    return '<table class="annexe-hypotheses">%s%s</table>' % (entete, lignes)


def _non_calcule(resultat, pompage=False, sans_simulation=False):
    """``[(chemin, motif)]`` — une ligne par ``entrees_exigees`` absent, puis
    (ACAL1626) une par étape de cascade OMISE, son motif rendu lisible.
    L11 N1 — un pompage omet ici les MÊMES sections que l'assembleur (jamais
    « désignez l'onduleur » pour une pompe)."""
    from . import (SECTIONS_SANS_OBJET_POMPAGE,
                   SECTIONS_SANS_OBJET_POMPAGE_SANS_SIMULATION,
                   motif_de_section)
    omises = set(CODES_EXCLUS)
    if pompage:
        omises |= SECTIONS_SANS_OBJET_POMPAGE
        if sans_simulation:
            omises |= SECTIONS_SANS_OBJET_POMPAGE_SANS_SIMULATION
    lignes = []
    for section in sections_declarees():
        if section['code'] in omises:
            continue
        manque = entrees_manquantes(resultat, section)
        if pompage:  # la synthèse d'une pompe ne lit jamais la production
            manque = [m for m in manque if not m.startswith('production.')]
        if manque and section['code'] in SECTIONS_OMISES_SANS_DONNEES:
            continue  # ACAL832 — section omise : rien à lister
        motif = motif_de_section(resultat, section, manque)
        for chemin in manque:
            lignes.append((chemin, motif))
    return lignes + _etapes_omises(resultat)


def _pompage_non_calcule(contexte):
    """P99-07 — les grandeurs que la synthèse d'une pompe imprime « non calculé »
    faute de dimensionnement enregistré : listées ici aussi, jamais « aucune »."""
    if (contexte.get('resultat_stocke') or {}).get('pompage_dernier'):
        return []
    langue = contexte.get('langue') or 'fr'
    motif = libelle('syn_sans_pompage', langue)
    return [(libelle(code, langue), motif)
            for code in ('syn_debit', 'syn_hmt', 'syn_volume_jour')]


def _etapes_omises(resultat):
    """ACAL1626 — chaque étape de ``cascade.etapes`` omise, UNE fois, avec son
    libellé et ``motif_lisible`` de son motif (jamais de code interne)."""
    cascade = resultat.get('cascade') if isinstance(resultat.get('cascade'), dict) else {}
    lignes, vues = [], set()
    for etape in cascade.get('etapes') or ():
        if not isinstance(etape, dict) or not etape.get('motif_omission'):
            continue
        cle = etape.get('etape') or etape.get('libelle')
        if cle in vues:
            continue
        vues.add(cle)
        lignes.append((str(etape.get('libelle') or cle),
                       motif_lisible(etape['motif_omission'])))
    return lignes


def _grandeur_en_clair(chemin, langue='fr'):
    """ACAL1716 — l'intitulé de métier d'une grandeur ; jamais un chemin brut
    (``production.base``) : sans intitulé connu, « une donnée »."""
    clair = champ_en_clair(chemin)
    if clair:
        return clair
    brut = str(chemin or '')
    return (libelle('hyp_une_donnee', langue)
            if any(c in brut for c in '._[]') else brut)


def _table_non_calcule(lignes, langue='fr'):
    entete = '<tr><th>%s</th><th>%s</th></tr>' % (
        libelle('hyp_grandeur', langue), libelle('hyp_motif', langue))
    corps = ''.join(
        '<tr><td>%s</td><td>%s</td></tr>' % (
            escape(_grandeur_en_clair(chemin, langue)),
            escape(motif_pour_le_client(motif) or 'non calculé'))
        for chemin, motif in lignes) or (
            AUCUNE_LIGNE if langue != 'en' else AUCUNE_LIGNE.replace(
                'aucune', libelle('hyp_aucune', langue)))  # ACAL1626
    return '<table class="annexe-hypotheses">%s%s</table>' % (entete, corps)


#: ACAL313 — la provenance d'un coefficient de norme, en clair.
SOURCES_COEFFICIENT = {
    'societe': 'saisi par la société',
    'noyau': 'valeur du calcul électrique',
}

#: ACAL313 — la phrase imprimée quand aucune norme n'est applicable.
MOTIF_SANS_NORME = ("aucune norme électrique applicable : aucun coefficient "
                    "de section ni de chute n'a été employé")


#: ACAL1716 — le libellé en mots de CHAQUE coefficient de ``norme.COEFFICIENTS`` (le test de classe
#: ``AucuneCleBruteDansLesCoefficientsTest`` échoue si une clé publiée n'en a pas).
LIBELLES_COEFFICIENTS = {
    'chute_dc_cible_pct': 'Chute de tension DC visée (%)',
    'chute_dc_max_pct': 'Chute de tension DC maximale (%)',
    'chute_ac_cible_pct': 'Chute de tension AC visée (%)',
    'chute_ac_max_pct': 'Chute de tension AC maximale (%)',
    'coeff_isc_dimensionnement': 'Coefficient de courant de court-circuit pour dimensionner les câbles DC',
    'section_min_dc_mm2': 'Section minimale des câbles DC (mm²)',
}

#: Une clé sans libellé ne s'imprime jamais telle quelle.
LIBELLE_COEFFICIENT_INCONNU = 'Coefficient de la norme'


def _coefficient_en_clair(cle, langue='fr'):
    if langue == 'en':  # ACAL380 — la même clé, en anglais
        try:
            return libelle('hyp_coef_%s' % cle, langue)
        except LibelleInconnu:
            return libelle('hyp_coefficient_inconnu', langue)
    return LIBELLES_COEFFICIENTS.get(cle) or LIBELLE_COEFFICIENT_INCONNU


def _source_du_coefficient(source, langue):
    """ACAL380 — la provenance d'un coefficient, dans la langue du rapport."""
    if langue == 'en':
        for code, texte in SOURCES_COEFFICIENT.items():
            if source == texte:
                return libelle('hyp_source_%s' % code, langue)
    return source


def _coefficients_appliques(resultat, pompage=False):
    """``[(clé, valeur, référence, source)]`` des coefficients APPLIQUÉS.

    ACAL313 — lus sur ``resultat['norme']['coefficients']``, c'est-à-dire la
    sortie de ``services/norme.py::coefficients_publies`` (saisi société
    avec référence, sinon noyau) telle que le résultat la publie : la même
    vérité que celle qui a dimensionné les tronçons.
    """
    norme = resultat.get('norme')
    norme = norme if isinstance(norme, dict) else {}
    if not norme.get('applicable'):
        return [], str(norme.get('motif') or MOTIF_SANS_NORME)
    lignes = []
    for cle, entree in sorted((norme.get('coefficients') or {}).items()):
        if not isinstance(entree, dict) or (pompage and '_ac_' in cle):
            continue  # P99-07 — une pompe n'a pas de liaison AC d'onduleur
        lignes.append((cle, entree.get('valeur'),
                       motif_lisible(str(entree.get('reference') or '')),
                       SOURCES_COEFFICIENT.get(entree.get('source'),
                                               str(entree.get('source') or ''))))
    return lignes, ''


def _table_coefficients(lignes, motif, langue):
    entete = '<tr>%s</tr>' % ''.join(
        '<th>%s</th>' % libelle(c, langue) for c in (
            'hyp_coefficient', 'gen_valeur', 'hyp_reference', 'gen_source'))
    if not lignes:
        if langue == 'en' and motif == MOTIF_SANS_NORME:
            motif = libelle('hyp_sans_norme', langue)  # ACAL380
        corps = '<tr><td colspan="4">%s</td></tr>' % escape(motif)
    else:
        corps = ''.join(
            '<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>'
            % (escape(_coefficient_en_clair(cle, langue)),
               nombre_tel_que_servi(valeur, langue),
               escape(reference), escape(_source_du_coefficient(source, langue)))
            for cle, valeur, reference, source in lignes)
    return '<table class="annexe-hypotheses">%s%s</table>' % (entete, corps)


#: ACAL751 — le titre et la mention de la liste des limites, par langue du
#: rapport (``fr`` pour toute autre langue, comme les autres titres).
TEXTES_LIMITES = {
    'fr': ('Limites connues de la simulation',
           'aucune limite déclarée par cette version'),
    'en': ('Known limitations of the simulation',
           'no limitation declared by this version'),
}


def _liste_limites(resultat, langue):
    """ACAL751 — ``cascade.limites_connues`` TELLE QUE SERVIE (ACAL749)."""
    code = 'en' if langue == 'en' else 'fr'
    titre, mention = TEXTES_LIMITES[code]
    cascade = resultat.get('cascade')
    limites = cascade.get('limites_connues') if isinstance(cascade, dict) else None
    textes = [str(lim.get('texte_%s' % code) or '').strip()
              for lim in limites or () if isinstance(lim, dict)]
    textes = [t for t in textes if t]
    corps = ('<ul>%s</ul>' % ''.join('<li>%s</li>' % escape(t) for t in textes)
             if textes else '<p>%s</p>' % escape(mention))
    return '<p class="grandeur">%s</p>%s' % (escape(titre), corps)


def html_de_section(contexte):
    """Le corps de la section ``hypotheses`` (le titre vient de l'assembleur).

    Toujours TROIS tables (ACAL313 : + les coefficients de la norme, avec
    leur référence) — même sans grandeur employée ni grandeur omise,
    chacune s'imprime avec son seul en-tête : l'annexe ``entrees_exigees:
    []`` du contrat est toujours ``disponible``, elle ne tombe jamais sur
    le rendu générique. ACAL751 : + la liste des limites connues de la
    simulation, avant la table « Non calculé ».
    """
    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'

    postes = _postes_employes(resultat)
    non_calcule = _non_calcule(resultat, bool(contexte.get('pompage')),
                               bool(contexte.get('sans_simulation')))
    coefficients, motif_norme = _coefficients_appliques(
        resultat, bool(contexte.get('pompage')))
    if contexte.get('pompage'):
        non_calcule += _pompage_non_calcule(contexte)

    return (
        '<p class="grandeur">%s</p>%s'
        '<p class="grandeur">%s</p>%s'
        '%s<p class="grandeur">%s</p>%s'
        % (libelle('hyp_employees', langue),
           _table_hypotheses(postes, langue),
           libelle('hyp_coefficients_norme', langue),
           _table_coefficients(coefficients, motif_norme, langue),
           _liste_limites(resultat, langue),
           libelle('hyp_non_calcule', langue),
           _table_non_calcule(non_calcule, langue))
    )

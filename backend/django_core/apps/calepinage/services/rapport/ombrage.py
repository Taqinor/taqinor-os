"""CALX302 — la section « Ombrage » du rapport d'étude : accès solaire moyen
par pan, TOF/TSRF, la matrice d'ombrage 12×24 et la carte de chaleur déposée
par le navigateur (``POST image-document/``, ``services/images_document.py``).

Ce que la section imprime — LU, jamais recalculé
==================================================
* l'accès solaire moyen par pan et TOF/TSRF, LUS de ``production.par_pan[]
  .{tof, tsrf}`` (CALX58) et de ``ombrage.par_pan[].acces_solaire_moyen_pct``
  — une ligne SANS TOF/TSRF publie son ``motif_omission`` plutôt qu'un blanc ;
* la matrice d'ombrage horaire 12×24 (``roof_layout.shading12x24``), en
  chiffres — absente ou incomplète, la section le DIT plutôt que d'imprimer
  une grille à moitié fausse (même discipline que
  ``services/export_csv.py::_export_ombrage``) ;
* la carte de chaleur la plus récente déposée pour ce calepinage (genre
  ``ombrage``, CALX302) — absente, la section le DIT et n'invente aucune
  image.

``resultat['ombrage']['par_pan']`` (CALX58, non VIDE) est l'entrée EXIGÉE de
cette section (contrat ``rapport_etude.json``, ``entrees_exigees``) :
l'assembleur (``services/rapport/__init__.py``) n'appelle cette section QUE
si elle est publiée et non vide — la matrice et l'image restent, elles,
INDÉPENDAMMENT omettables (deux données qui n'existent pas encore pour tous
les calepinages).

``roof_layout`` ET L'IMAGE NE VOYAGENT PAS DANS ``resultat``
--------------------------------------------------------------
``shading12x24`` et l'image déposée vivent HORS du contrat
``calepinage_resultat.json`` (CALX70) — sur ``Calepinage.roof_layout`` et
``records.Attachment``. Cette section les relit ELLE-MÊME, par le PK publié
dans ``resultat['calepinage']`` (même résultat que le calepinage qui a
produit ce rapport — aucune fuite inter-société possible : ce PK est celui
de l'objet DÉJÀ borné société par la vue appelante). Toute lecture est
BEST-EFFORT : un incident (calepinage supprimé entre-temps, MinIO
injoignable) omet la pièce concernée plutôt que de faire tomber tout le
rapport — même discipline que ``versions_document``/``journal``.

AUCUN MONTANT (D5) — cette section ne lit que des pourcentages, des
facteurs d'ombrage et une image : aucune clé de coût n'y transite.
"""
from __future__ import annotations

from html import escape

from . import nombre_tel_que_servi
from ..documents.libelles_document import libelle
from .champs_lisibles import motif_lisible, motif_pour_le_client

__all__ = ['CSS_SECTION', 'html_de_section']

CSS_SECTION = (
    '.ombrage-orientation td.valeur,.ombrage-matrice td.valeur'
    '{text-align:right;}'
    '.ombrage-matrice{font-size:7pt;}'
    '.ombrage-matrice th{padding:0.6mm;}'
    '.ombrage-matrice td{padding:0.6mm;}'
    '.ombrage-image{max-width:100%;margin-top:2mm;border:0.2mm solid #999;}'
)


def _production_par_pan(resultat):
    """``{pan: ligne}`` depuis ``production.par_pan[]`` — TOF/TSRF (CALX58),
    LUS, jamais recalculés."""
    production = resultat.get('production') or {}
    return {str(p.get('pan') or ''): p
            for p in production.get('par_pan') or () if isinstance(p, dict)}


def _ligne_orientation(ligne_ombrage, production_par_pan, langue='fr'):
    pan = str(ligne_ombrage.get('pan') or '')
    prod = production_par_pan.get(pan) or {}
    tof, tsrf = prod.get('tof'), prod.get('tsrf')
    acces = ligne_ombrage.get('acces_solaire_moyen_pct')
    motif = motif_pour_le_client(motif_lisible(
        str(ligne_ombrage.get('motif_omission') or '').strip()))
    cellule_tof = (nombre_tel_que_servi(tof, langue)
                   if tof is not None else '—')
    cellule_tsrf = (nombre_tel_que_servi(tsrf, langue)
                    if tsrf is not None else '—')
    note = ('<div class="note">%s</div>' % escape(motif)
            if tof is None and motif else '')
    return ('<tr><td>%s</td><td class="valeur">%s</td>'
            '<td class="valeur">%s</td><td class="valeur">%s%s</td></tr>'
            % (escape(pan),
               nombre_tel_que_servi(acces, langue)
               if acces is not None else '—',
               cellule_tof, cellule_tsrf, note))


def _table_orientation(ombrage_par_pan, production_par_pan, langue='fr'):
    entete = ('<th>%s</th><th>%s</th><th>TOF</th><th>TSRF</th>' % (
        libelle('omb_pan', langue), libelle('omb_acces', langue)))
    lignes = ''.join(_ligne_orientation(ligne, production_par_pan, langue)
                     for ligne in ombrage_par_pan)
    return ('<table class="ombrage-orientation generique"><tr>%s</tr>%s'
            '</table>' % (entete, lignes))


def _paragraphe_ombrage_electrique(resultat, nombre_de_pans, langue='fr'):
    """ACAL462 — les deux bornes d'ombrage électrique de l'étape
    ``mismatch_ombrage``, LUES de la cascade servie (jamais recalculées).

    Étape absente de la cascade : aucun paragraphe. Omise : « non calculé »
    et son motif. Plusieurs pans : la cascade de la somme ne recopie que le
    premier pan appliqué, donc aucun chiffre n'est imprimé.
    """
    cascade = resultat.get('cascade')
    etape = next((e for e in (cascade or {}).get('etapes') or ()
                  if isinstance(e, dict)
                  and e.get('etape') == 'mismatch_ombrage'), None)
    if etape is None:
        return ''
    titre = '<p class="grandeur">%s</p>' % libelle('omb_titre_electrique',
                                                   langue)
    motif = motif_lisible(str(etape.get('motif_omission') or '').strip())
    if motif:
        return titre + '<p class="note">%s</p>' % (
            libelle('omb_non_calcule', langue) % escape(motif))
    entree = etape.get('entree')
    if nombre_de_pans > 1 or not isinstance(entree, dict):
        return titre + '<p class="note">%s</p>' % libelle(
            'omb_bornes_non_publiees', langue)
    bornes = entree.get('bornes') or {}
    seuil = entree.get('seuil_acces_derivation') or {}
    source = ' — '.join(str(x) for x in (seuil.get('source'),
                                         seuil.get('reference')) if x)
    return titre + '<p>%s</p>' % (
        libelle('omb_bornes', langue) % (
            nombre_tel_que_servi((bornes.get('basse') or {}).get(
                'perte_chaine_pct'), langue),
            nombre_tel_que_servi((bornes.get('haute') or {}).get(
                'perte_chaine_pct'), langue),
            nombre_tel_que_servi(entree.get('ecart_bornes_pct'), langue),
            escape(str(entree.get('granularite') or '—')),
            nombre_tel_que_servi(seuil.get('valeur'), langue),
            escape(source) if source else '—',
            escape(str(entree.get('hypothese') or ''))))


def _paragraphe_ciel_et_table(roof_layout, langue='fr'):
    """ACAL461/ACAL467 — par pan, ce que la chaîne de pertes LIT du document :
    le facteur de vue du ciel (étape « ombrage du diffus ») et la table
    d'ombrage direct par direction du soleil (étape « ombrage proche »).

    Même lecture que les étapes (``facteur_du_pan``, ``table_du_pan``) : le
    facteur est imprimé tel que le document le porte, une table illisible est
    DITE (la matrice 12 × 24 sert alors). Aucun pan n'en porte : rien.
    """
    from ..etapes.ombrage_diffus import facteur_du_pan
    from ..etapes.ombrage_table import table_du_pan

    zones = [z for z in ((roof_layout or {}).get('zones') or ())
             if isinstance(z, dict) and isinstance(z.get('geometry'), dict)
             and ('skyViewFactor' in z['geometry']
                  or 'shadeTable' in z['geometry'])]
    lignes = []
    for zone in zones:
        repere = str(zone.get('id') or zone.get('label') or '')
        if not repere:
            continue
        contexte = {'layout': roof_layout, 'plan': {'id': repere}}
        bloc = facteur_du_pan(contexte)
        methode = (bloc or {}).get('methode')
        if not isinstance(bloc, dict) or bloc.get('facteur') is None:
            ciel = libelle('omb_non_releve', langue)
        elif isinstance(methode, dict) and methode.get('horizon') is True:
            ciel = (libelle('omb_ciel_horizon', langue)
                    % nombre_tel_que_servi(bloc['facteur'], langue))
        else:
            ciel = nombre_tel_que_servi(bloc['facteur'], langue)
        table = table_du_pan(contexte)
        if table is not None:
            direct = libelle('omb_direct_lue', langue) % (
                len(table[1]), len(table[0]))
        elif 'shadeTable' in zone['geometry']:
            direct = libelle('omb_direct_illisible', langue)
        else:
            direct = libelle('omb_direct_absente', langue)
        lignes.append('<tr><td>%s</td><td class="valeur">%s</td><td>%s</td>'
                      '</tr>' % (escape(str(zone.get('label') or repere)),
                                 ciel, escape(direct)))
    if not lignes:
        return ''
    return ('<p class="grandeur">%s</p>'
            '<table class="ombrage-orientation generique"><tr><th>%s</th>'
            '<th>%s</th><th>%s</th></tr>%s</table>' % (
                libelle('omb_titre_diffus', langue),
                libelle('omb_pan', langue), libelle('omb_facteur_ciel', langue),
                libelle('omb_table_directe', langue), ''.join(lignes)))


def _calepinage_et_roof_layout(resultat, company_id=None):
    """Le calepinage QUI A PRODUIT ce résultat, relu pour SON
    ``roof_layout`` (``shading12x24`` n'est pas publié par ``resultat``,
    CALX70), dans la société du rapport. ``None`` sur tout incident (société
    inconnue comprise) : best-effort, jamais bloquant."""
    pk = resultat.get('calepinage') if isinstance(resultat, dict) else None
    if not pk or not company_id:
        return None
    try:
        from ...models import Calepinage

        return (Calepinage.objects
                .filter(pk=pk, company_id=company_id)
                .only('id', 'roof_layout', 'company_id')
                .first())
    except Exception:  # matrice omise, jamais rapport cassé
        logger = _logger()
        logger.warning('CALX302 : relecture de roof_layout impossible '
                       '(calepinage %s)', pk)
        return None


def _logger():
    import logging

    return logging.getLogger(__name__)


def html_de_section(contexte):
    """Le corps de la section ``ombrage`` (le titre est posé par
    l'assembleur). ACAL224 — matrice et carte de chaleur viennent des
    helpers SURVIVANTS du rapport d'ombrage (``services/rapport_ombrage``) :
    les deux pièces impriment la même table et la même règle de fraîcheur."""
    from ..rapport_ombrage import (
        MOTIF_CARTE_ABSENTE, _matrice_12x24, _table_matrice,
        html_carte_de_chaleur,
    )

    resultat = contexte.get('resultat') or {}
    langue = contexte.get('langue') or 'fr'
    ombrage = resultat.get('ombrage') or {}
    ombrage_par_pan = [p for p in ombrage.get('par_pan') or ()
                       if isinstance(p, dict)]
    production_par_pan = _production_par_pan(resultat)
    calepinage = _calepinage_et_roof_layout(
        resultat, contexte.get('company_id'))
    roof_layout = getattr(calepinage, 'roof_layout', None) \
        if calepinage is not None else None

    blocs = []
    if ombrage_par_pan:
        blocs.append(_table_orientation(ombrage_par_pan, production_par_pan,
                                        langue))
    else:
        blocs.append('<p class="note">%s</p>' % _dit_sur_la_surface(
            libelle('omb_aucun_acces', langue), roof_layout))

    blocs.append(_paragraphe_ombrage_electrique(
        resultat, len(ombrage_par_pan), langue))

    blocs.append(_paragraphe_ciel_et_table(roof_layout, langue))
    matrice = _matrice_12x24(roof_layout)
    if matrice is not None:
        blocs.append('<p class="grandeur">%s</p>'
                     % libelle('omb_titre_matrice', langue))
        blocs.append(_table_matrice(matrice))
    else:
        blocs.append('<p class="note">%s</p>' % _dit_sur_la_surface(
            libelle('omb_matrice_absente', langue), roof_layout))

    if calepinage is not None:
        blocs.append('<p class="grandeur">%s</p>'
                     % libelle('omb_titre_carte', langue))
        blocs.append(html_carte_de_chaleur(calepinage))
    else:
        blocs.append('<p class="note">%s</p>' % escape(MOTIF_CARTE_ABSENTE))

    return ''.join(blocs)


def _dit_sur_la_surface(phrase, roof_layout):
    """Une phrase de la section qui nomme « ce toit » nomme la surface posée quand la conception n'a aucun pan de toit
    (mots de ``etapes.thermique``, les mêmes que la section des pertes)."""
    from ..etapes.thermique import SURFACES_DITES, _surfaces_dites
    from ..mesures import mesures_du_document, sans_pan_de_toit

    if not sans_pan_de_toit(roof_layout):
        return phrase
    genres = {pan.get('kind') for pan in mesures_du_document(roof_layout)['pans']}
    lieu = _surfaces_dites(genres, SURFACES_DITES) or 'cette installation'
    return phrase.replace('ce toit', lieu).replace('this roof', 'this installation')

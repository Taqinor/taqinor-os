"""CALX301 — la section « Production » du rapport : mensuel, PR, P50/P90.

Le constat
==========
La note de calcul n'imprime que 5 lignes annuelles
(``services/note_calcul.py:558-566``) alors que le résultat publie déjà le
mensuel et le détail par pan (``contract_samples/calepinage_resultat.json`` :
``production.mensuel[]`` avec ``mois``/``p50_kwh``, ``production.par_pan[]``
avec ``p50_kwh``, ``performance_ratio``, ``specific_yield_kwh_kwc``,
``shading_annual_loss_pct``) — et ``_construire_note_calcul`` COLLECTE
``par_pan`` (``:313``) sans jamais l'imprimer.

Ce que la section imprime — LU, jamais recalculé
==================================================
* une table 12 mois (``production.mensuel[]``, dans l'ordre SERVI) ;
* une table par pan (``production.par_pan[]``) ;
* le productible spécifique et le PR annuels (``production.total``) ;
* P50/P75/P90 (``production.total``) avec la variabilité interannuelle
  (``annual_variability``) et sa NATURE — mesurée sur N années ou hypothèse,
  le champ ``source`` de la composante ``variabilite_interannuelle`` du
  contrat d'incertitude (``resultat['incertitude']['composantes'][]``,
  CALX144) — jamais une nature devinée quand la composante manque ;
* une phrase qui dit que les quantiles ne valent QUE pour l'annuel (PVsyst :
  P50/P90 sont des valeurs de dépassement annuelles, jamais une garantie sur
  la durée de vie de l'installation).

Rien n'est inventé
===================
Une valeur absente imprime « — » (``nombre_tel_que_servi``), JAMAIS un 0 :
un ``p90_kwh`` non calculé n'est pas une production nulle.
"""
from __future__ import annotations

from decimal import Decimal
from html import escape

from . import energie_kwh_fr, nombre_tel_que_servi, pourcentage_fr, puissance_kwc_fr
from ..documents.libelles_document import libelle
from ..ecart_devis import MOTIFS_ECART_DEVIS
from .champs_lisibles import motif_lisible
from ..etapes.vieillissement import phrase_du_motif_duree
from ..valeurs import nombre

__all__ = ['CSS_SECTION', 'MENTION_QUANTILES_ANNUELS', 'MOTIF_PAR_DEFAUT',
           'html_de_section', 'mention_borne_haute',
           'texte_non_publie']

#: ACAL50 — le motif imprimé quand un résultat incomplet ne porte pas le sien
#: (jamais une valeur : « non publié » reste « non publié »).
MOTIF_PAR_DEFAUT = 'résultat incomplet'


def _resultat_incomplet(total):
    """ACAL50 / D-ACAL-7 — ``production.total.complete`` est-il FAUX ?

    La complétude est LUE (publiée par la simulation, ACAL49), jamais
    recalculée ici ; une clé absente (résultat antérieur) n'est pas un
    résultat incomplet.
    """
    return isinstance(total, dict) and total.get('complete') is False


def mention_borne_haute(total):
    """La mention « borne haute — N pertes non renseignées », mot pour mot,
    ou ``''`` sur un résultat complet."""
    if not _resultat_incomplet(total):
        return ''
    return str(total.get('mention') or '')


def texte_non_publie(total, cle, langue='fr'):
    """« non publié — <motif> » à la place de ``cle`` (PR, P75, P90, P95)
    sur un résultat incomplet ; ``None`` sinon (la valeur s'imprime comme
    avant). Jamais 100 %, jamais 0 : sur un résultat incomplet, la valeur
    n'est jamais imprimée. ``langue`` traduit « non publié » et le motif par
    défaut ; le motif SERVI par le moteur reste dans sa langue."""
    if not _resultat_incomplet(total):
        return None
    # ACAL1928 — imprimé en mots : « Pertes non renseignées (salissure, LID
    # (première exposition)…) », jamais les codes de poste ni un chemin pointé.
    motif = motif_lisible(total.get('%s_motif' % cle) or libelle(
        'prod_resultat_incomplet', langue))
    return '%s — %s' % (libelle('prod_non_publie', langue), motif)


def _valeur_ou_non_publie(total, cle, langue='fr'):
    texte = texte_non_publie(total, cle, langue)
    if texte is not None:
        return '<span class="non-publie">%s</span>' % escape(texte)
    return (energie_kwh_fr if cle.endswith('_kwh') else nombre_tel_que_servi)(total.get(cle), langue)


def _p50_et_mention(total, cle='p50_kwh', langue='fr'):
    """La valeur ``cle`` servie et, sur un résultat incomplet, la mention
    « borne haute » (ACAL1701 : le productible spécifique est le P50 divisé
    par les kWc — la même borne haute, jamais imprimée comme une mesure)."""
    p50 = (energie_kwh_fr if cle.endswith('_kwh') else nombre_tel_que_servi)(total.get(cle), langue)
    mention = mention_borne_haute(total)
    if not mention:
        return p50
    return '%s <span class="detail mention-borne-haute">%s</span>' % (
        p50, escape(mention))


CSS_SECTION = (
    '.production-mensuelle td.valeur,.production-par-pan td.valeur,'
    '.production-pluriannuelle td.valeur,'
    '.production-quantiles td.valeur{text-align:right;}'
    # ACAL1701 — la mention « borne haute » se lit : 9 pt, plus 7,5 pt gris.
    '.production-quantiles .detail,.production-totaux .detail'
    '{display:block;font-size:9pt;color:#555;}'
)

#: PVsyst : P50/P75/P90 sont des quantiles ANNUELS (valeurs de dépassement),
#: jamais une garantie sur la durée de vie de l'installation.
MENTION_QUANTILES_ANNUELS = (
    "Les valeurs P50, P75 et P90 ci-dessus sont des quantiles annuels : "
    "elles décrivent la variabilité d'une année d'exploitation, pas une "
    "garantie sur la durée de vie de l'installation.")

#: La nature d'une composante d'incertitude (contrat ``calepinage_
#: incertitude.json``, CALX144) — trois origines seulement, aucune quatrième
#: inventée.
_NATURE_SOURCE = {
    'pvgis': 'prod_nature_pvgis',
    'societe': 'prod_nature_societe',
    'texte': 'prod_nature_texte',
}

_NUMEROS_DE_MOIS = frozenset(range(1, 13))


def _ligne(code, valeur, langue='fr'):
    return '<tr><th>%s</th><td>%s</td></tr>' % (
        escape(libelle(code, langue)), valeur)


def _mois_libelle(mois, langue='fr'):
    if mois in _NUMEROS_DE_MOIS:
        return libelle('mois_%d' % mois, langue)
    return nombre_tel_que_servi(mois, langue)


def facteur_co2_imprimable(facteur):
    """D-ACAL-374 — daté ET sourcé ; sinon le chiffre n'est pas traçable et
    ne s'imprime sur aucun document client."""
    return bool(facteur and facteur.get('date')
                and str(facteur.get('source') or '').strip())


def _ligne_co2(total, facteur, langue='fr'):
    """ACAL765 (D-ACAL-358) — CO₂ évité la première année : le P50 servi ×
    le facteur réglé par la société (tonnes au dixième, comme
    ``ventes…ci.mentions.co2_evite``) ; ``''`` sans P50, ou sans facteur daté
    et sourcé (D-ACAL-374)."""
    p50 = nombre(total.get('p50_kwh'))
    if not facteur_co2_imprimable(facteur) or p50 is None:
        return ''
    tonnes = round(p50 * float(facteur['g_kwh']) / 1e6, 1)
    date = ', %s %s' % (libelle('prod_co2_date', langue),
                        facteur['date'].strftime('%d/%m/%Y'))
    valeur = libelle('prod_co2_detail', langue) % (
        nombre_tel_que_servi(tonnes, langue),
        nombre_tel_que_servi(facteur['kg_kwh'].normalize(), langue),
        escape(facteur['source']), date)
    mention = mention_borne_haute(total)
    if mention:
        valeur += ' <span class="detail mention-borne-haute">%s</span>' % (
            escape(mention))
    return _ligne('prod_co2', valeur, langue)


def _bloc_totaux(total, langue='fr', facteur_co2=None):
    lignes = [
        # ACAL50 — la mention « borne haute » SOUS le P50 ; le PR d'un
        # résultat incomplet est « non publié — <motif> ».
        _ligne('prod_p50_annuel', _p50_et_mention(total, langue=langue),
               langue),
        _ligne('syn_pr',
               _valeur_ou_non_publie(total, 'performance_ratio', langue),
               langue),
        _ligne('prod_specifique', _p50_et_mention(
            total, 'specific_yield_kwh_kwc', langue), langue),
        _ligne_co2(total, facteur_co2, langue),
    ]
    return '<table class="production-totaux generique">%s</table>' % \
        ''.join(lignes)


def _par_mois(blocs, cle):
    """``[{mois, <cle>}]`` -> ``{mois: valeur}``, ou ``None`` si le bloc est
    absent (la colonne est alors omise)."""
    if not blocs:
        return None
    return {e.get('mois'): e.get(cle) for e in blocs if isinstance(e, dict)}


def _table_mensuelle(mensuel, irradiation=None, bilan=None, ghi=None,
                     langue='fr'):
    """ACAL452 — ``irradiation`` : ``production.irradiation_mensuelle``
    (liste ``{mois, irradiation_plan_kwh_m2}``) ou ``None`` : sans elle la
    colonne est omise. ACAL708 — ``bilan`` (``production.bilan_mensuel`` :
    ``temperature_ambiante_c``, ``pr``) et ``ghi``
    (``production.gain_inclinaison.ghi_mensuel`` : ``ghi_kwh_m2``) ajoutent
    leurs colonnes ; un bloc absent omet sa colonne, une valeur ``null``
    imprime « — ». Les valeurs sont imprimées telles que servies."""
    par_mois = _par_mois(irradiation, 'irradiation_plan_kwh_m2')
    colonnes = [('prod_p50_mensuel', {m.get('mois'): m.get('p50_kwh')
                                      for m in mensuel})]
    energies = {'prod_p50_mensuel'}  # D5 — l'énergie mensuelle s'imprime en entier
    if par_mois is not None:
        colonnes.append(('prod_irradiation_plan', par_mois))
    for titre, blocs, cle in (
            ('prod_irradiation_horizontale', ghi, 'ghi_kwh_m2'),
            ('prod_temperature', bilan, 'temperature_ambiante_c'),
            ('prod_pr', bilan, 'pr')):
        valeurs = _par_mois(blocs, cle)
        if valeurs is not None:
            colonnes.append((titre, valeurs))
    lignes = ''.join(
        '<tr><td>%s</td>%s</tr>'
        % (escape(_mois_libelle(m.get('mois'), langue)),
           ''.join('<td class="valeur">%s</td>'
                   % (energie_kwh_fr if titre in energies else nombre_tel_que_servi)(valeurs.get(m.get('mois')), langue)
                   for titre, valeurs in colonnes))
        for m in mensuel)
    entete = '<th>%s</th>' % libelle('prod_mois', langue) + ''.join(
        '<th>%s</th>' % escape(libelle(titre, langue))
        for titre, _ in colonnes)
    table = ('<table class="production-mensuelle generique"><tr>%s</tr>%s'
             '</table>' % (entete, lignes))
    if par_mois is None:
        table += '<p class="note">%s</p>' % libelle(
            'prod_irradiation_absente', langue)
    return table


def _table_par_pan(par_pan, langue='fr'):
    lignes = ''.join(
        '<tr><td>%s</td><td class="valeur">%s</td>'
        '<td class="valeur">%s</td><td class="valeur">%s</td>'
        '<td class="valeur">%s</td><td class="valeur">%s</td></tr>'
        % (escape(str(p.get('pan') or '')),
           nombre_tel_que_servi(p.get('modules'), langue),
           puissance_kwc_fr(p.get('kwc'), langue),
           energie_kwh_fr(p.get('p50_kwh'), langue),
           nombre_tel_que_servi(p.get('performance_ratio'), langue),
           nombre_tel_que_servi(p.get('specific_yield_kwh_kwc'), langue))
        for p in par_pan)
    entete = ''.join('<th>%s</th>' % libelle(code, langue) for code in (
        'prod_pan', 'prod_modules', 'prod_puissance', 'prod_p50_mensuel',
        'prod_pr', 'prod_specifique'))
    return ('<table class="production-par-pan generique"><tr>%s</tr>%s'
            '</table>' % (entete, lignes))


def _table_pluriannuelle(projection, duree, langue='fr'):
    """ACAL694 — « Production année par année » : ``production.projection``
    et ``production.duree_de_vie`` TELS QUE SERVIS (aucune arithmétique, aucun
    verdict « garantie tenue »). Un ``motif_omission`` servi remplace la
    table ; sans table ni motif, rien n'est imprimé."""
    duree = duree if isinstance(duree, dict) else {}
    motif = duree.get('motif_omission')
    titre = '<h3>%s</h3>' % libelle('prod_annee_par_annee', langue)
    if motif:
        # Reprise d'ACAL1634 — « sans dégradation » : la phrase de l'écran, pas le motif rangé.
        motif = phrase_du_motif_duree(motif, duree.get('horizon_annees'))
        return '%s<p class="note">%s</p>' % (titre, escape(motif_lisible(motif)))
    lignes = [p for p in projection or () if isinstance(p, dict)]
    if not lignes:
        return ''
    garantie = duree.get('garantie')
    garantie = garantie if isinstance(garantie, dict) else {}
    par_annee = {10: garantie.get('pct_a_10_ans'),
                 25: garantie.get('pct_a_25_ans')}
    corps = ''
    for ligne in lignes:
        annee = ligne.get('annee')
        servi = par_annee.get(annee) if annee in par_annee else None
        corps += ('<tr><td>%s</td><td class="valeur">%s</td>'
                  '<td class="valeur">%s</td><td class="valeur">%s</td></tr>'
                  % (nombre_tel_que_servi(annee, langue),
                     energie_kwh_fr(ligne.get('p50_kwh'), langue),
                     nombre_tel_que_servi(ligne.get('facteur'), langue),
                     nombre_tel_que_servi(servi, langue)))
    entete = ''.join('<th>%s</th>' % libelle(code, langue) for code in (
        'prod_annee', 'prod_p50_mensuel', 'prod_facteur', 'prod_garantie'))
    return ('%s<table class="production-pluriannuelle generique"><tr>%s</tr>'
            '%s</table><p class="note">%s</p>' % (
                titre, entete, corps, libelle('prod_annee_rang', langue)))


def _composante_variabilite(incertitude):
    for composante in (incertitude or {}).get('composantes') or ():
        if isinstance(composante, dict) \
                and composante.get('nom') == 'variabilite_interannuelle':
            return composante
    return None


def _nature_variabilite(composante, langue='fr'):
    absente = libelle('prod_source_absente', langue)
    if not composante:
        return escape(absente)
    source = composante.get('source')
    nature = (libelle(_NATURE_SOURCE[source], langue)
              if source in _NATURE_SOURCE
              else escape(str(source)) if source else absente)
    annees = composante.get('annees')
    if annees is not None:
        return escape('%s (%s %s)' % (nature, nombre_tel_que_servi(
            annees, langue), libelle('prod_annees', langue)))
    return escape(nature)


def _variabilite_en_pourcent(fraction, langue='fr'):
    """R3-18 (Q3) — la fraction servie (0,0753) imprimée en pourcentage
    lisible (7,53 %) : un décalage EXACT de la virgule (``Decimal``), jamais
    un arrondi ni un flottant ``* 100`` ; la fraction non numérique reste
    imprimée telle que servie."""
    if isinstance(fraction, bool) or not isinstance(
            fraction, (int, float)):
        return nombre_tel_que_servi(fraction, langue)
    pourcent = format(Decimal(repr(float(fraction))).scaleb(2).normalize(),
                      'f')
    return '%s %%' % pourcentage_fr(float(pourcent), langue)


def _bloc_quantiles(total, incertitude, langue='fr'):
    composante = _composante_variabilite(incertitude)
    variabilite = '%s <span class="detail">%s</span>' % (
        _variabilite_en_pourcent(total.get('annual_variability'), langue),
        _nature_variabilite(composante, langue))
    lignes = [
        _ligne('prod_p50', _p50_et_mention(total, langue=langue), langue),
        _ligne('prod_p75', _valeur_ou_non_publie(total, 'p75_kwh', langue),
               langue),
        _ligne('prod_p90', _valeur_ou_non_publie(total, 'p90_kwh', langue),
               langue),
        _ligne('prod_p95', _valeur_ou_non_publie(total, 'p95_kwh', langue),
               langue),
        _ligne('prod_variabilite', variabilite, langue),
    ]
    return ('<table class="production-quantiles generique">%s</table>'
            '<p class="note">%s</p>'
            % (''.join(lignes),
               escape(libelle('prod_quantiles_annuels', langue))))


def _signe(pct):
    return '+' if pct > 0 else ''


def _meme_chiffre(devis_kwh, p50_kwh):
    """D-ACAL-86 — devis et simulation portent-ils le même chiffre au kWh
    près (comparaison des valeurs SERVIES, rien n'est recalculé) ?"""
    return (isinstance(devis_kwh, (int, float)) and isinstance(p50_kwh, (int, float))
            and round(devis_kwh) == round(p50_kwh))


def _ligne_devis(texte, valeur):
    """Une ligne dont le libellé porte déjà la référence du devis."""
    return '<tr><th>%s</th><td>%s</td></tr>' % (escape(texte), valeur)


def _bloc_ecart_devis(ecart, total, langue='fr'):
    """ACAL104 + ACAL1755 (D-ACAL-86, D-ACAL-96) — la production du DEVIS et
    celle de la SIMULATION DE LA POSE, LUES dans ``resultat.ecart_devis``
    (mêmes valeurs que ``GET resultat/``). Égales au kWh près : UN seul
    chiffre. Sinon les deux, chacun nommé, l'écart, et la mention servie (le
    devis envoyé n'est pas modifié : une révision est proposée). La mention
    « borne haute » suit la simulation quand des pertes manquent (D-ACAL-7)."""
    if not isinstance(ecart, dict):
        return ''
    reference = ecart.get('reference') or ''
    devis_kwh, p50_kwh = ecart.get('production_devis_kwh'), ecart.get('p50_calepinage_kwh')
    simulation = _p50_et_mention(dict(total or {}, p50_kwh=p50_kwh),
                                 langue=langue)
    if _meme_chiffre(devis_kwh, p50_kwh):
        return ('<table class="production-ecart-devis generique">%s</table>'
                % _ligne_devis(libelle('prod_devis_et_simulation', langue)
                               % reference, simulation))
    pct = ecart.get('ecart_pct')
    texte_pct = ('%s%s %%' % (_signe(pct), pourcentage_fr(pct, langue))
                 if isinstance(pct, (int, float)) else
                 nombre_tel_que_servi(pct, langue))
    lignes = [
        _ligne_devis(libelle('prod_devis_remis' if ecart.get('recu') is True else 'prod_devis_brouillon',
                             langue) % reference,
                     energie_kwh_fr(devis_kwh, langue)),
        _ligne('prod_simulee', simulation, langue),
    ]
    if pct != 0:  # ACAL2150 — un écart arrondi à 0,0 % ne s'imprime pas
        lignes.append(_ligne('prod_ecart_devis', escape(texte_pct), langue))
    mention = ecart.get('mention') or ''
    return ('<table class="production-ecart-devis generique">%s</table>%s'
            % (''.join(lignes), '<p class="note">%s</p>' % escape(mention) if mention else ''))


def _note_sans_ecart_devis(resultat, langue='fr', envoye_nomme=False):
    """ACAL2035 (D-ACAL-96) — devis LIÉ sans écart servi (``ecart_devis``
    nul) : le rapport dit pourquoi, la phrase servie à l'écran
    (``ecart_devis_motif``, ACAL1915), jamais en silence et jamais avec une
    production que le devis n'imprime pas (règle 5). Sans devis lié : rien.
    Rejeu 27 — la garde « autre conception » se dit sans mot interne : avec le
    devis envoyé nommé, ce qu'il en est de lui ; sinon, le devis lié."""
    motif = resultat.get('ecart_devis_motif') or ''
    if motif == MOTIFS_ECART_DEVIS['a_resynchroniser']:
        motif = libelle('prod_devis_envoye_autre_conception' if envoye_nomme
                        else 'prod_devis_lie_autre_conception', langue)
        if envoye_nomme and _version_plus_recente(resultat):
            motif = ''  # R27-2 : la phrase de la version plus récente le dit
    return '<p class="note note-ecart-devis-motif">%s</p>' % escape(motif) if motif else ''


#: Lot 90, A58 — où le devis range la production qu'il a retenue (``production_origine`` servi) → son libellé.
SOURCES_PRODUCTION_DEVIS = {'etude_horaire': 'prod_source_etude_horaire',
                            'etude_horaire_sans': 'prod_source_etude_horaire',
                            'production_annuelle': 'prod_source_enregistree', 'etude_ci': 'prod_source_etude_ci'}


def _version_plus_recente(resultat):
    conception = resultat.get('conception')
    envoye = conception.get('devis_envoye') if isinstance(conception, dict) else None
    plus_recente = envoye.get('version_plus_recente') if isinstance(envoye, dict) else None
    return plus_recente if isinstance(plus_recente, dict) else None


def _note_version_plus_recente(resultat, langue='fr'):
    """R27-2 — le devis envoyé est déjà révisé : la version qui le remplace est NOMMÉE (servie
    ``conception.devis_envoye.version_plus_recente``), aucune seconde révision n'est proposée."""
    plus_recente = _version_plus_recente(resultat)
    if not plus_recente:
        return ''
    return '<p class="note note-version-plus-recente">%s</p>' % escape(
        libelle('prod_version_plus_recente', langue) % (plus_recente.get('reference') or ''))


def _note_raison_ecart(resultat, langue='fr'):
    """R28-3 (ACAL1956) — pourquoi la pose ne donne pas la production du devis envoyé, la raison
    SERVIE (``conception.devis_envoye.raison_ecart``, comptes de panneaux), dite dans la langue du
    rapport par le même libellé que la phrase de l'écran ; ``''`` sans raison servie."""
    conception = resultat.get('conception')
    envoye = conception.get('devis_envoye') if isinstance(conception, dict) else None
    raison = envoye.get('raison_ecart') if isinstance(envoye, dict) else None
    if not isinstance(raison, dict) or raison.get('de') not in ('pose', 'conception'):
        return ''
    return '<p class="note note-raison-ecart">%s</p>' % escape(
        libelle('prod_raison_ecart_%s' % raison['de'], langue) % (raison.get('panneaux_devis'), raison.get('panneaux')))


def _date_d_envoi(iso):
    """``envoye_le`` servi (ISO) → jj/mm/aaaa à l'heure métier ; ``''`` illisible."""
    import datetime as _dt

    from core.dates import TZ_METIER

    try:
        instant = _dt.datetime.fromisoformat(str(iso).replace('Z', '+00:00'))
    except ValueError:
        return ''
    if instant.tzinfo is not None:
        instant = instant.astimezone(TZ_METIER)
    return instant.strftime('%d/%m/%Y')


def _bloc_devis_envoye(resultat, total, langue='fr'):
    """Rejeu 27 (ACAL2035, cas 1) — le devis ENVOYÉ dont la production diffère de
    la conception : les DEUX chiffres nommés comme l'étape Résultats
    (``ProductionDeLaConception``), LUS dans ``conception`` de la même réponse
    (``GET resultat/``), jamais recalculés. Même règle « différent » que l'écran :
    au kWh près, contre la conception et contre la simulation servie. ``''``
    sans devis envoyé, sans production du devis, ou chiffres égaux."""
    conception = resultat.get('conception')
    envoye = conception.get('devis_envoye') if isinstance(conception, dict) else None
    du_devis = nombre(envoye.get('production_annuelle_kwh')) if isinstance(envoye, dict) else None
    if du_devis is None:
        return ''
    kwh, p50 = nombre(conception.get('production_annuelle_kwh')), nombre((total or {}).get('p50_kwh'))
    if kwh is not None and round(du_devis) == round(kwh) and (p50 is None or round(du_devis) == round(p50)):
        return ''
    option = envoye.get('option')
    suffixe = (libelle('prod_option_%s' % option, langue)
               if option in ('sans', 'avec') and option != conception.get('option') else '')
    reference, date = envoye.get('reference') or '', _date_d_envoi(envoye.get('envoye_le'))
    titre = (libelle('prod_devis_envoye_le', langue) % (reference, date, suffixe) if date
             else libelle('prod_devis_envoye', langue) % (reference, suffixe))
    return ('<table class="production-devis-envoye generique">%s%s</table>'
            % (_ligne('prod_de_la_conception', energie_kwh_fr(
                conception.get('production_annuelle_kwh'), langue), langue),
               _ligne_devis(titre, energie_kwh_fr(envoye['production_annuelle_kwh'], langue))))


def _note_production_retenue(resultat, total, nomme, langue='fr'):
    """Lot 90, A58 (ACAL2035, D2) — le devis REÇU dont la production n'est encore dans aucun tableau (même chiffre
    que l'étude, ou dossier sans conception rangée) : sa phrase, chiffre SERVI (``production_devis``) et source.
    ``nomme`` : un tableau l'a déjà dit, il ne manque que la source. ``''`` sans devis reçu, sans production, ou
    quand le devis imprime un autre chiffre que celui qu'il range (règle 5)."""
    devis = resultat.get('production_devis')
    kwh = nombre(devis.get('production_annuelle_kwh')) if isinstance(devis, dict) else None
    origine = str(devis.get('production_origine') or '').split('.')[0] if kwh is not None else ''
    source = SOURCES_PRODUCTION_DEVIS.get(origine)
    if source is None or resultat.get('ecart_devis_motif') == MOTIFS_ECART_DEVIS['production_recalculee_au_rendu']:
        return ''
    if nomme:
        phrase = libelle('prod_devis_source', langue) % libelle(source, langue)
    else:
        egal = _meme_chiffre(kwh, nombre((total or {}).get('p50_kwh')))
        phrase = libelle('prod_devis_retenue_egale' if egal else 'prod_devis_retenue', langue) % (
            devis.get('reference') or '', energie_kwh_fr(kwh, langue), libelle(source, langue))
    return '<p class="note note-production-devis">%s</p>' % escape(phrase)


def html_de_section(contexte):
    """Le corps de la section ``production`` (le titre est posé par
    l'assembleur)."""
    langue = contexte.get('langue') or 'fr'
    resultat = contexte.get('resultat') or {}
    production = resultat.get('production') or {}
    total = production.get('total') or {}
    mensuel = [m for m in production.get('mensuel') or () if isinstance(
        m, dict)]
    par_pan = [p for p in production.get('par_pan') or () if isinstance(
        p, dict)]
    incertitude = resultat.get('incertitude') or {}

    blocs = [_bloc_totaux(total, langue, contexte.get('facteur_co2'))]
    if mensuel:
        gain = production.get('gain_inclinaison')
        blocs.append(_table_mensuelle(
            mensuel, production.get('irradiation_mensuelle'),
            production.get('bilan_mensuel'),
            (gain or {}).get('ghi_mensuel')
            if isinstance(gain, dict) else None, langue))
    if par_pan:
        blocs.append(_table_par_pan(par_pan, langue))
    blocs.append(_bloc_quantiles(total, incertitude, langue))
    # ACAL104 — l'écart devis / étude, seulement quand il est servi.
    ecart_servi = resultat.get('ecart_devis')
    ecart = _bloc_ecart_devis(ecart_servi, total, langue)
    # R27-2 — le devis ENVOYÉ est nommé même quand l'écart porte sur un autre devis lié (une V2
    # brouillon) ; jamais deux fois le même devis.
    meme_devis = (isinstance(ecart_servi, dict) and ecart_servi.get('devis')
                  == ((resultat.get('conception') or {}).get('devis_envoye') or {}).get('devis'))
    envoye = '' if ecart and meme_devis else _bloc_devis_envoye(resultat, total, langue)
    blocs.append((ecart or '') + envoye + ('' if ecart else _note_sans_ecart_devis(resultat, langue, bool(envoye)))
                 + _note_production_retenue(
                     resultat, total, bool(envoye or (ecart and ecart_servi.get('recu'))), langue)
                 + (_note_raison_ecart(resultat, langue) if envoye or (ecart and meme_devis) else '')
                 + (_note_version_plus_recente(resultat, langue) if envoye else ''))
    # ACAL694 — le tableau pluriannuel, en fin de section.
    blocs.append(_table_pluriannuelle(production.get('projection'),
                                      production.get('duree_de_vie'), langue))
    return ''.join(blocs)

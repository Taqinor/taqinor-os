"""CALX315 — la PRÉSENTATION COMPACTE : synthèse INTERNE à deux pages, sans
aucun montant.

Le constat
==========
Le module n'a que des pièces d'ingénierie (planche, note, DXF, tableur) :
rien de COURT à poser devant un client en visite. Le PDF de devis reste hors
de portée — règle #4 : ``/proposal`` est le SEUL PDF client de devis, et
cette présentation ne le remplace jamais.

Ce que cette pièce fait, et ce qu'elle ne fait pas
====================================================
* page 1 — le plan de pose (SVG « en regard », comme le document as-built) et
  les totaux (modules, kWc, pans), LUS par ``services.mesures
  .mesures_du_document`` (ACAL259) : AUCUNE simulation requise, donc
  cette page existe même pour un calepinage non simulé ;
* page 2 — la production P50 mensuelle, le ratio de performance et le taux
  d'autoconsommation S'IL est publié — LUS du résultat de moteur ; sans
  résultat, la page NOMME ce qui manque plutôt que de disparaître ;
* le pare-feu de montants du rapport d'étude (``services.rapport
  .verifier_etancheite``, repris de ``note_calcul``) est appliqué au résultat
  AVANT lecture ;
* une mention de pied, présente sur les DEUX pages, dit en toutes lettres que
  la pièce n'est PAS un devis et ne vaut PAS offre de prix.

EXACTEMENT deux pages, toujours — jamais une garde séparée (celle du rapport
d'étude compterait comme une troisième page).
"""
from __future__ import annotations

from html import escape

from ..rapport import energie_kwh_fr, nombre_tel_que_servi, puissance_kwc_fr, verifier_etancheite
from ..rapport.autoconsommation import taux_du_rapport
from ..rapport.production import mention_borne_haute, texte_non_publie
from ..rapport.synthese import phrase_production_comptee

__all__ = [
    'CODE_DOCUMENT', 'MENTION_PAS_UN_DEVIS', 'MOTIF_SANS_RESULTAT',
    'html_de_presentation_compacte',
    'rendre_presentation_compacte',
]

#: Le code du document dans l'inventaire (contrat ``calepinage_documents``).
CODE_DOCUMENT = 'presentation_compacte'

#: La mention imprimée EN TOUTES LETTRES sur les deux pages — cette pièce
#: n'est PAS le PDF de devis client (règle #4, ``/proposal`` seul chemin).
MENTION_PAS_UN_DEVIS = (
    "Présentation technique interne : ce document ne vaut pas offre de prix "
    "et ne remplace pas le devis officiel."
)

#: Le motif de la page 2 quand aucun résultat de moteur n'est enregistré —
#: jamais une page vide, jamais une production inventée.
MOTIF_SANS_RESULTAT = (
    "Aucun calcul enregistré pour ce calepinage : la production "
    "P50 mensuelle, le ratio de performance et le taux d'autoconsommation ne "
    "sont pas encore disponibles. Lancez la simulation pour les voir "
    "apparaître ici."
)

#: D-ACAL-275 — la page 2 d'un BROUILLON lié que la pose ne porte plus : sa production n'est pas
#: celle de la pose (ACON42 interdit d'imprimer le P50 du calepinage à la place).
MOTIF_DEVIS_A_RESYNCHRONISER = (
    "Ce devis brouillon ne porte plus la pose enregistrée : à resynchroniser avant de le "
    "présenter. Sa production n’est pas celle de la pose actuelle."
)

_LIBELLE_MOIS = {
    1: 'Janvier', 2: 'Février', 3: 'Mars', 4: 'Avril', 5: 'Mai', 6: 'Juin',
    7: 'Juillet', 8: 'Août', 9: 'Septembre', 10: 'Octobre', 11: 'Novembre',
    12: 'Décembre',
}

#: Lot 25 — le nom des deux options d'un devis « les deux », tel que le document du devis les nomme.
_LIBELLE_OPTION = {'sans': 'sans batterie', 'avec': 'avec batterie'}

#: Sentinelle « lire ``calepinage.resultat`` en base » — distingue « non
#: fourni » de ``None``/``{}`` (l'essai qui FORCE un calepinage non simulé).
_LIRE = object()


def _totaux_de_pose(roof_layout, resultat=None):
    """Modules, kWc et pans — ACAL259 : LUS par ``mesures.mesures_du_document``
    (LA lecture du module), AUCUNE simulation requise. Le kWc est celui de la
    FICHE du module de chaque pan (bloc ``pose`` du résultat servi, sinon la
    fiche déclarée par le document) — jamais ``geometry.kwc`` ni
    ``panelWatt`` (wattage de l'outil)."""
    from ..mesures import mesures_du_document

    mesures = mesures_du_document(roof_layout, resultat)
    return {
        'pans': mesures['pans'],
        'total_modules': mesures['modules'] or 0,
        'total_kwc': mesures['kwc'],
        'nombre_pans': mesures['nombre_pans'],
    }


def _construire_presentation(calepinage, *, resultat=_LIRE, roof_layout=None,
                             svg_planche=None, styles=None, provenance=None,
                             etat=None):
    """L'agrégat prêt à mettre en page.

    Args:
        calepinage: le pivot (société, titre, résultat/roof_layout stockés).
        resultat: ``_LIRE`` (défaut) pour LIRE le résultat SERVI
            (``selectors.resultat_servi``, lecteur tolérant, ACAL215) : une
            simulation périmée donne le MOTIF servi, jamais un tableau
            mensuel périmé ; un ``dict`` explicite (essai pur) ;
            ``None``/``{}`` pour FORCER un calepinage non simulé (page 2
            nomme ce qui manque).
        roof_layout / svg_planche / styles / provenance: déjà lus par
            l'appelant (essai pur) — sinon LUS ici.
        etat: ACAL235 - l'état de la conception (verrouillée, archivée) ; LU
            par ``gabarit_document.etat_de_conception`` quand il n'est pas
            fourni. Il ajoute sa mention au pied, il ne refuse jamais rien.

    Raises:
        RapportRefuse: le résultat porte une clé de coût (pare-feu repris de
            ``note_calcul`` via ``services.rapport.verifier_etancheite``).
    """
    motif_perime = ''
    empreinte_servie = ''
    if resultat is _LIRE:
        from ... import selectors

        servi = selectors.resultat_servi(calepinage)
        verifier_etancheite(servi)
        if servi.get('simulation_perimee'):
            motif_perime = str(servi.get('motif') or '')
        if servi.get('simule') and not servi.get('simulation_perimee'):
            resultat = servi
            empreinte_servie = servi.get('hash_entree') or ''
        else:
            resultat = None
    resultat = resultat if isinstance(resultat, dict) else None
    if resultat:
        verifier_etancheite(resultat)

    if roof_layout is None:
        roof_layout = getattr(calepinage, 'roof_layout', None)
    if svg_planche is None:
        from ..planche import planche_svg_ou_vide

        svg_planche = planche_svg_ou_vide(calepinage)

    from .gabarit_document import (
        etat_de_conception, reference_du_dossier, styles_de_societe,
    )

    if etat is None:
        etat = etat_de_conception(calepinage)
    if styles is None:
        styles = styles_de_societe(getattr(calepinage, 'company', None))
    if provenance is None:
        provenance = {
            # ACAL215 — l'empreinte de la SIMULATION servie quand il y en a
            # une ; sinon celle du layout (page 1 seule porte la conception).
            'hash_entree': (empreinte_servie
                            or getattr(calepinage, 'layout_hash', '') or ''),
            'version_moteur': getattr(calepinage, 'version_moteur', '') or '',
        }

    return {
        'code': CODE_DOCUMENT,
        'reference_pied': reference_du_dossier(calepinage),
        'production_devis': _production_du_devis_lie(calepinage),  # ACON42
        # ACAL259 — le résultat SERVI porte le bloc ``pose`` (fiche du stock).
        'totaux': _totaux_de_pose(roof_layout, resultat),
        'svg_planche': svg_planche or '',
        'resultat': resultat,
        'motif_perime': motif_perime,
        'etat': dict(etat or {}),
        'styles': dict(styles or {}),
        'provenance': dict(provenance or {}),
    }


def _table_pans(pans):
    if not pans:
        return ''
    lignes = ''.join(
        '<tr><td>%s</td><td class="num">%s</td><td class="num">%s</td></tr>'
        % (escape(str(p.get('pan') or '')),
           nombre_tel_que_servi(p.get('modules')),
           puissance_kwc_fr(p.get('kwc')))
        for p in pans)
    return ('<table class="presentation-pans"><tr><th>Pan</th>'
            '<th class="num">Modules</th><th class="num">kWc</th></tr>%s'
            '</table>' % lignes)


def _page1_html(document):
    totaux = document['totaux']
    resume = ('<p class="grandeur">%s module%s — %s kWc — %s pan%s</p>'
              % (nombre_tel_que_servi(totaux['total_modules']), '' if totaux['total_modules'] in (0, 1) else 's',
                 puissance_kwc_fr(totaux['total_kwc']),
                 nombre_tel_que_servi(totaux['nombre_pans']), '' if totaux['nombre_pans'] in (0, 1) else 's'))
    plan = ('<div class="plan-embarque">%s</div>' % document['svg_planche']
            if document['svg_planche'] else '')
    return (
        '<section class="page-1" data-section="pose" '
        'style="break-after:page;page-break-after:always;">'
        '<h1>Présentation compacte</h1>%s%s%s</section>'
        % (resume, plan, _table_pans(totaux['pans'])))


def _table_mensuelle(mensuel):
    lignes = ''.join(
        '<tr><td>%s</td><td class="num">%s</td></tr>'
        % (escape(_LIBELLE_MOIS.get(m.get('mois'),
                                    nombre_tel_que_servi(m.get('mois')))),
           energie_kwh_fr(m.get('p50_kwh')))
        for m in mensuel if isinstance(m, dict))
    return ('<table class="presentation-mensuelle"><tr><th>Mois</th>'
            '<th class="num">Production P50 (kWh)</th></tr>%s</table>'
            % lignes)


def _production_du_devis_lie(calepinage):
    """ACON42 (D-ACAL-6) — ``{reference, kwh}`` du devis lié actif, ou
    ``None`` : un calepinage lié n'imprime jamais SON P50, la production
    est celle que le PDF du devis IMPRIME (``production_imprimee_du_devis``,
    R2-14) ; sans production imprimée (pompage…), ``kwh`` vaut ``None`` et
    aucun nombre n'est écrit."""
    if not getattr(calepinage, 'devis_id', None):
        return None
    from apps.ventes.selectors_calepinage import (
        option_acceptee_du_devis, production_imprimee_detaillee, production_imprimee_du_devis)

    from ..devis import _devis_lie_actif

    devis = _devis_lie_actif(calepinage)
    if devis is None:
        return None
    from ..devis_retenu import conception_du_devis_lie

    # T4-X5-015 — la TAILLE du devis (modules de sa conception retenue) voyage avec sa production.
    conception = conception_du_devis_lie(calepinage, devis) or {}
    module = conception.get('module') or {}
    # Lot 25 — options aux productions divergentes : le kWh de l'option RETENUE (celle dont les modules
    # sont imprimés), tel que le PDF du devis l'imprime ; sans option retenue, les deux, étiquetées.
    # La clé du contrat ``calepinage_conception_retenue.json`` est ``option`` (``option_retenue`` est celle de
    # la conception du LEAD, une autre forme).
    option = conception.get('option')
    modules = module.get('quantite') or None
    # Devis ACCEPTÉ : l'option acceptée (ce qui sera facturé) décide, pas la recommandée. Les modules de la
    # conception retenue sont ceux de l'option RECOMMANDÉE : s'ils ne sont pas ceux de l'option imprimée, la
    # taille est omise (jamais la taille d'une option à côté de la production d'une autre).
    acceptee = option_acceptee_du_devis(devis)
    if acceptee:
        if acceptee != option:
            modules = None
        option = acceptee
    kwh_par_option = None
    if option in ('sans', 'avec'):
        kwh = production_imprimee_du_devis(devis, option=option)
    else:
        kwh, par_option = production_imprimee_detaillee(devis)
        kwh_par_option = par_option or None
    bloc = {'reference': devis.reference, 'kwh': kwh, 'kwh_par_option': kwh_par_option, 'modules': modules}
    # D-ACAL-275 (rejeu 21) — un BROUILLON que la pose ne porte plus (LA règle du badge
    # « à resynchroniser », ``devis_a_jour``) ; un devis envoyé ou accepté n'est jamais relu ici.
    if getattr(devis, 'statut', None) == 'brouillon':
        from apps.ventes.selectors_calepinage import devis_a_jour
        if devis_a_jour(devis, calepinage) is False:
            bloc['a_resynchroniser'] = True
    return bloc


def _taille(modules, kwc):
    """« 6 modules — 4,26 kWc » (le kWc omis quand il n'est pas connu)."""
    return '%s module%s%s' % (modules, '' if modules in (0, 1) else 's',
                              ' — %s kWc' % puissance_kwc_fr(kwc) if kwc is not None else '')


def _production_du_devis_html(production_devis, totaux):
    """T4-X5-015 — « celle du devis X (kWh/an, SA taille) » ; quand la pose de la synthèse compte
    un autre nombre de modules, la phrase le dit : jamais la production d'une taille à côté de la
    puissance d'une autre sans les deux tailles."""
    kwh, modules = production_devis.get('kwh'), production_devis.get('modules')
    par_option = production_devis.get('kwh_par_option') or {}
    if kwh is not None:
        production = '%s kWh/an' % energie_kwh_fr(kwh)
    else:  # options divergentes sans option retenue : les deux, chacune sous son nom
        production = ' · '.join('%s : %s kWh/an' % (_LIBELLE_OPTION[opt], energie_kwh_fr(par_option[opt]))
                                for opt in ('sans', 'avec') if par_option.get(opt) is not None)
    details = [production, _taille(modules, None) if modules else '']
    details = ', '.join(d for d in details if d)
    reference = escape(str(production_devis.get('reference') or ''))
    texte = 'Production : celle du devis %s%s' % (reference, ' (%s)' % details if details else '')
    poses = (totaux or {}).get('total_modules')
    if modules and poses and poses != modules:
        texte += (' — la pose de cette synthèse compte %s : sa production n’est pas celle du devis'
                  % _taille(poses, (totaux or {}).get('total_kwc')))
    return texte


def _page2_html(resultat, motif_perime='', production_devis=None, totaux=None):
    if production_devis:
        # ACAL2023 — « 14 des 15 panneaux posés » : la pose ne compte que ses raccordés, la page 2
        # le dit aussi sous la production du devis (la phrase de la synthèse, une seule source).
        comptee = phrase_production_comptee(resultat, resultat.get('pose')) if resultat else ''
        comptee = '<p class="production-comptee">%s</p>' % escape(comptee) if comptee else ''
        if production_devis.get('a_resynchroniser'):  # D-ACAL-275 : jamais la phrase d'une autre production
            comptee = '<p class="devis-a-resynchroniser">%s</p>' % escape(MOTIF_DEVIS_A_RESYNCHRONISER)
        return ('<section class="page-2" data-section="production">'
                '<h2>Production</h2><p>%s</p>%s</section>'
                % (_production_du_devis_html(production_devis, totaux), comptee))
    if not resultat:
        return ('<section class="page-2" data-section="production">'
                '<h2>Production</h2><p class="motif">%s</p></section>'
                % escape(motif_perime or MOTIF_SANS_RESULTAT))
    production = resultat.get('production') or {}
    total = production.get('total') or {}
    mensuel = production.get('mensuel') or ()
    blocs = []
    if mensuel:
        blocs.append(_table_mensuelle(mensuel))
    # ACAL50 / D-ACAL-7 — un résultat incomplet : la mention « borne haute »
    # SOUS le P50, et le PR « non publié — <motif> » (jamais 100 %). La
    # complétude est LUE (production.total.complete), jamais recalculée.
    mention = mention_borne_haute(total)
    if mention:
        blocs.append('<p class="mention-borne-haute">%s</p>'
                     % escape(mention))
    # Lot 50 (rejeu 19) — ACAL1602 / ACAL1912 : un P50 compté sur les seuls
    # panneaux raccordés le dit, la phrase de la synthèse du rapport ; la
    # page 1 imprime les panneaux POSÉS.
    comptee = phrase_production_comptee(resultat, resultat.get('pose'))
    if comptee:
        blocs.append('<p class="production-comptee">%s</p>' % escape(comptee))
    pr_non_publie = texte_non_publie(total, 'performance_ratio')
    if pr_non_publie is not None:
        blocs.append('<p>Ratio de performance (PR) : %s</p>'
                     % escape(pr_non_publie))
    elif total.get('performance_ratio') is not None:
        blocs.append('<p>Ratio de performance (PR) : %s</p>'
                     % nombre_tel_que_servi(total.get('performance_ratio')))
    # ACAL2024 — la garde du rapport d'étude : les taux de la conception restent à l'écran de l'atelier.
    taux = (taux_du_rapport(resultat).get('autoconsommation') or {}).get(
        'taux_autoconsommation')
    if taux is not None:
        blocs.append("<p>Taux d'autoconsommation : %s</p>"
                     % nombre_tel_que_servi(taux))
    if not blocs:
        blocs.append('<p class="motif">%s</p>' % escape(MOTIF_SANS_RESULTAT))
    return ('<section class="page-2" data-section="production">'
            '<h2>Production</h2>%s</section>' % ''.join(blocs))


#: La feuille propre à la présentation — mêmes gris que la charte
#: d'impression, aucune couleur de plus.
CSS_PRESENTATION = (
    '.presentation-pans td.num,.presentation-pans th.num,'
    '.presentation-mensuelle td.num,.presentation-mensuelle th.num'
    '{text-align:right;}'
    '.plan-embarque{max-height:85mm;overflow:hidden;margin:2mm 0;}'
    '.plan-embarque svg{width:100%;height:auto;}'
)


def _html_de_presentation(document):
    """Le HTML AUTONOME, habillé du gabarit société — SANS garde (deux pages
    seulement)."""
    from .gabarit_document import document_html

    corps = _page1_html(document) + _page2_html(
        document['resultat'], document.get('motif_perime', ''),
        document.get('production_devis'), document.get('totaux'))
    return document_html(
        corps, titre='Présentation compacte', styles=document['styles'],
        provenance=document['provenance'], mentions=[MENTION_PAS_UN_DEVIS],
        langue='fr', css=CSS_PRESENTATION, etat=document.get('etat'),
        reference=document.get('reference_pied'))


def html_de_presentation_compacte(calepinage, *, langue=None, **options):
    """L'UNIQUE mise en page — le PDF et l'aperçu (CALX323) la partagent.
    ``langue`` est accepté pour la forme commune : cette pièce n'est servie
    qu'en français."""
    return _html_de_presentation(_construire_presentation(calepinage,
                                                          **options))


def rendre_presentation_compacte(calepinage, *, company=None, **options):
    """Octets PDF, via ``core.pdf.render_pdf`` (ARC11)."""
    from core.pdf import render_pdf

    return render_pdf(
        html=html_de_presentation_compacte(calepinage, **options),
        company=company or getattr(calepinage, 'company', None))

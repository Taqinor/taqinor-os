"""QA-COHERENCE — ACAL346 (C-ACAL-146, C-ACAL-035) : trois invariants de
PARITÉ calepinage ↔ devis, en lecture seule.

* ``CAL_MODULES_DEVIS_VS_CALEPINAGE`` — modules POSÉS du document de
  conception (``geometrie.pans_du_document``, la primitive de C-ACAL-035) ≠
  quantité de panneaux de l'option retenue du devis ;
* ``CAL_KWC_DEVIS_VS_CALEPINAGE`` — kWc des FICHES posées
  (``apps.calepinage.selectors.mesures_du_calepinage``, ACAL372 — jamais le
  wattage outil ``geometry.kwc``) ≠ ``puissance_kwc_du_devis`` au-delà de
  ``TOLERANCES['kwc_calepinage_ratio']`` ; sans fiche, aucune violation ;
* ``CAL_EMPREINTE_IMPRIMEE_PERIMEE`` — empreinte imprimée du calepinage
  (``geometrie.layout_hash``, D-ACAL-4) ≠ ``Devis.layout_hash`` : le document
  a bougé sans resynchronisation.

Frontière cross-app (M6) : le calepinage est lu par
``apps.calepinage.selectors.calepinage_du_devis`` (import fonction-local),
jamais par ses modèles. Aucune troisième formule : modules et kWc viennent des
mêmes fonctions que la composition et le moteur. Avertissements, jamais
critiques ; aucune écriture.
"""
from __future__ import annotations

from .registre import GRAVITE_AVERTISSEMENT, PORTEE_DEVIS, TOLERANCES, regle


def _memo(ctx, devis, nom, calcul):
    """ERR-JPB-AUDIT-COHERENCE-TUE-180S — les trois règles relisaient chacune
    le calepinage et ses mesures : lu UNE fois par devis via le contexte
    d'audit (``ctx`` absent — appel direct en test — ⇒ calcul simple)."""
    if ctx is None or not hasattr(ctx, 'memo_devis'):
        return calcul()
    return ctx.memo_devis(devis, nom, calcul)


def _calepinage_du_devis(devis, ctx):
    return _memo(ctx, devis, 'calepinage_lie', lambda: _calepinage_lie(devis))


def _mesures_du_devis(devis, calepinage, ctx):
    return _memo(ctx, devis, 'mesures_calepinage',
                 lambda: _mesures_document(calepinage, _document_chiffre(devis, calepinage)))


def _document_chiffre(devis, calepinage):
    """ACAL968 (Critique D2) — le document que CE devis chiffre : la copie du
    calepinage limitée à SA sélection (``choixConception.surfacesChiffrees``),
    comme ``_conception_a_jour`` ; le document entier sans sélection, ou quand
    elle ne s'applique plus (surface chiffrée retirée : l'écart est réel)."""
    from apps.ventes.selectors_calepinage import selection_lue_du_devis
    selection = selection_lue_du_devis(devis, calepinage)  # ACAL1249 — pan existant ignoré
    if selection is None:
        return calepinage.roof_layout
    from apps.calepinage.selectors import document_de_la_selection
    return document_de_la_selection(calepinage, selection) or calepinage.roof_layout


def _calepinage_lie(devis):
    """Le calepinage OUVERT rattaché DIRECTEMENT à ce devis, ou ``None``
    (devis inactif, sans conception, ou conception re-liée à une révision)."""
    if not getattr(devis, 'is_active', True):
        return None
    from apps.calepinage.selectors import calepinage_du_devis
    calepinage = calepinage_du_devis(devis.pk, devis.company)
    if calepinage is None or str(calepinage.devis_id) != str(devis.pk):
        return None
    if not isinstance(calepinage.roof_layout, dict) or not calepinage.roof_layout:
        return None
    return calepinage


def _mesures_document(calepinage, document=None):
    from apps.calepinage.selectors import mesures_du_calepinage
    from apps.ventes.domain.geometrie import pans_du_document
    document = calepinage.roof_layout if document is None else document
    pans = pans_du_document(document)
    # Critique D1 — un pan existant (ACAL573) n'est pas vendu : hors comparaison.
    modules = sum(int(p.get('modules') or 0) for p in pans if not p.get('existant'))
    # ACAL372 — kWc des FICHES déclarées par le document (ACAL259/273),
    # jamais ``geometry.kwc`` (wattage outil) ; inconnu ⇒ 0 ⇒ aucune violation.
    mesures = mesures_du_calepinage(calepinage, document=document)
    kwc = float(mesures.get('kwc') or 0)
    if kwc:
        kwc = max(0.0, kwc - sum(float(m.get('kwc') or 0) for m, p in zip(
            mesures.get('pans') or (), pans) if p.get('existant')))
    return modules, kwc


def _modules_option_retenue(devis):
    from apps.ventes.domain.composition import (
        VARIANTE_AVEC, VARIANTE_COMMUNE, VARIANTE_SANS)
    from apps.ventes.domain.lignes import comptes_panneaux_du_devis
    from apps.ventes.utils.options import (
        AVEC_BATTERIE, SANS_BATTERIE, option_effective)
    comptes = comptes_panneaux_du_devis(devis) or {}
    variante = {AVEC_BATTERIE: VARIANTE_AVEC,
                SANS_BATTERIE: VARIANTE_SANS}.get(option_effective(devis),
                                                  VARIANTE_COMMUNE)
    valeur = comptes.get(variante)
    if valeur is None:
        valeur = comptes.get(VARIANTE_AVEC)
    return valeur


@regle('CAL_MODULES_DEVIS_VS_CALEPINAGE',
       'Modules posés au calepinage ≠ panneaux du devis (option retenue)',
       gravite=GRAVITE_AVERTISSEMENT, portee=PORTEE_DEVIS)
def modules_devis_vs_calepinage(r, devis, ctx):
    calepinage = _calepinage_du_devis(devis, ctx)
    if calepinage is None:
        return []
    modules_doc, _kwc = _mesures_du_devis(devis, calepinage, ctx)
    modules_devis = _modules_option_retenue(devis)
    if not modules_doc or modules_devis is None or modules_doc == modules_devis:
        return []
    return [r.violation(
        devis, 'Le calepinage pose %d modules, le devis en chiffre %d.'
        % (modules_doc, modules_devis),
        valeurs={'modules_calepinage': modules_doc,
                 'modules_devis': modules_devis,
                 'calepinage_id': calepinage.pk},
        attendu=modules_doc)]


@regle('CAL_KWC_DEVIS_VS_CALEPINAGE',
       'kWc dessiné au calepinage ≠ kWc du devis',
       gravite=GRAVITE_AVERTISSEMENT, portee=PORTEE_DEVIS)
def kwc_devis_vs_calepinage(r, devis, ctx):
    calepinage = _calepinage_du_devis(devis, ctx)
    if calepinage is None:
        return []
    _modules, kwc_doc = _mesures_du_devis(devis, calepinage, ctx)
    from apps.ventes.domain.scenario import puissance_kwc_du_devis
    kwc_devis = puissance_kwc_du_devis(devis)
    if not kwc_doc or kwc_devis is None:
        return []
    ecart = abs(float(kwc_devis) - kwc_doc) / kwc_doc
    if ecart <= TOLERANCES['kwc_calepinage_ratio']:
        return []
    return [r.violation(
        devis, 'Le calepinage dessine %.2f kWc, le devis en porte %.2f.'
        % (kwc_doc, float(kwc_devis)),
        valeurs={'kwc_calepinage': round(kwc_doc, 3),
                 'kwc_devis': round(float(kwc_devis), 3),
                 'ecart_ratio': round(ecart, 4),
                 'calepinage_id': calepinage.pk},
        attendu=round(kwc_doc, 3))]


#: ACAL1011 — l'arrondi au kWh du bloc horaire (les deux côtés appliquent la
#: même formule kWc × base, ACAL1169) : pas une tolérance du registre.
_ECART_ARRONDI_KWH = 1.0


@regle('CAL_PRODUCTION_DEVIS_VS_CALEPINAGE',
       'Production rangée du devis ≠ kWc × base servie du calepinage (pose réelle)',
       gravite=GRAVITE_AVERTISSEMENT, portee=PORTEE_DEVIS)
def production_devis_vs_calepinage(r, devis, ctx):
    """ACAL1011 — BROUILLON de niveau 15 seulement : un devis envoyé garde sa
    base RANGÉE (D-ACAL-36), le comparer à la simulation vivante mentirait."""
    calepinage = _calepinage_du_devis(devis, ctx)
    if calepinage is None or getattr(devis, 'statut', None) != 'brouillon':
        return []
    from apps.ventes.domain.scenario import puissance_kwc_du_devis
    from apps.ventes.horaire.productible_pose import base_de_production
    base = base_de_production(devis)  # None ⇒ niveau ≤ 14, autre marché ou base non servie
    bloc = (getattr(devis, 'etude_params', None) or {}).get('etude_horaire') or {}
    production = (bloc.get('annuel') or {}).get('production_kwh') if isinstance(bloc, dict) else None
    kwc = puissance_kwc_du_devis(devis)
    if not base or production is None or not kwc:
        return []
    attendue = float(kwc) * float(base['kwh_kwc_annuel'])
    ecart = abs(float(production) - attendue)
    if ecart <= _ECART_ARRONDI_KWH:
        return []
    return [r.violation(
        devis, 'Le devis range %.0f kWh/an, la pose réelle du calepinage en donne %.0f.'
        % (float(production), attendue),
        valeurs={'production_devis': round(float(production), 1),
                 'production_attendue': round(attendue, 1),
                 'ecart_kwh': round(ecart, 1), 'calepinage_id': calepinage.pk},
        attendu=round(attendue, 1))]


@regle('CAL_BATTERIE_NON_LUE',
       'Brouillon : l’étude du devis ne lit pas la simulation du calepinage',
       gravite=GRAVITE_AVERTISSEMENT, portee=PORTEE_DEVIS)
def batterie_non_lue(r, devis, ctx):
    """C1 (lot 69, D-ACAL-311) — le repli sur le calcul du devis n'est jamais muet :
    BROUILLON seulement (un devis envoyé garde son bilan rangé), motif rangé dans
    l'étude par ``batterie_servie.batterie_unique``, lu sans rien recalculer."""
    from apps.ventes.horaire.batterie_servie import refus_a_regler
    from apps.ventes.horaire.bilan_sans_batterie import refus_sans_a_regler
    refus = refus_a_regler(devis) or refus_sans_a_regler(devis)  # D-ACAL-324 : le dossier sans batterie
    if refus is None:
        return []
    return [r.violation(devis, f'{refus["cause"][:1].upper()}{refus["cause"][1:]}. À faire : {refus["geste"]}.',
                        valeurs={'motif': refus['cause'], 'geste': refus['geste']})]


@regle('CAL_EMPREINTE_IMPRIMEE_PERIMEE',
       'Empreinte imprimée du calepinage ≠ empreinte du devis (non resynchronisé)',
       gravite=GRAVITE_AVERTISSEMENT, portee=PORTEE_DEVIS)
def empreinte_imprimee_perimee(r, devis, ctx):
    calepinage = _calepinage_du_devis(devis, ctx)
    if calepinage is None or not getattr(devis, 'layout_hash', ''):
        return []
    from apps.ventes.domain.geometrie import layout_hash
    empreinte = layout_hash(_document_chiffre(devis, calepinage))  # ACAL968 : même sélection
    if not empreinte or empreinte == devis.layout_hash:
        return []
    return [r.violation(
        devis, 'La conception a changé depuis la dernière resynchronisation '
        'du devis (empreinte imprimée périmée).',
        valeurs={'empreinte_calepinage': empreinte[:12],
                 'empreinte_devis': (devis.layout_hash or '')[:12],
                 'calepinage_id': calepinage.pk},
        cle={'empreinte_calepinage': empreinte},
        attendu=empreinte[:12])]

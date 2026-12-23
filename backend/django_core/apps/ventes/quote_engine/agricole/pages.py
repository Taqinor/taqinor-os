# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""AGR310 — les trois pages du document agricole (D-AGR-2), en HTML.

P1 — l'eau et l'argent ; P2 — comment ça marche ; P3 — équipement, prix,
garanties, formalités. ``build_html(d)`` assemble les trois pages A4 (gabarit
de cadre et de pied partagé avec le canon v6 : ``residential.theme``).

TOUTES les valeurs viennent de ``d['synthese']`` (``synthese_agricole``,
AGR304-AGR309, posée par ``renderer._augment``) et de la chaîne de totaux
canonique du builder (``totaux_all`` : Sous-total HT → Remise → Total HT →
TVA → Total TTC, QJR162). AUCUN calcul ici : on met en page, on formate.

Ce que ce gabarit n'a PAS, volontairement : aucune mécanique batterie, aucune
courbe ONEE sur 25 ans, aucun donut, aucun CO₂, aucune hypothèse 82-21/ONEE
d'injection, aucune durée de ``theme.WARRANTIES`` (les garanties sont celles
des fiches des lignes, ``synthese['garanties']``).

Les textes client de ``d`` sont DÉJÀ échappés une fois (``data_rendu``,
QJR30) : ils sont imprimés tels quels ; les textes du gabarit sont des
constantes.
"""
from __future__ import annotations

from core.pompage import hypotheses as hypotheses_noyau

from .. import i18n_labels, i18n_labels_agricole
from ..ci.onepage import pdf_historique_lot10
from ..ci.synthese import _pcts_au_reliquat
from ..figures import ancre
from ..lecture_pure import nombre_ou_none
from ..montants import fmt_centimes, lignes_remisees, pct_fr
from ..textes import tronquer_au_mot
from ..residential import theme
from ..sequence import sequence_affichage
from .. import logo as _logo
from . import mentions
from .schema import (TEXTE_COURBE_ABSENTE, courbe_svg, legende, schema_svg,
                     superposer)
from .synthese import (CONDITION_ECONOMIES, MOTIF_SANS_COURBE,
                       debit_declare_sans_courbe, texte_heures_eau)

NB_PAGES = 3

def _t(langue, cle, **valeurs):
    """AGR314 — libellé STRUCTUREL ``cle`` du catalogue unique
    (``quote_engine.i18n_labels``, repli français ; une clé absente lève
    ``KeyError`` au test), ses gabarits remplis de valeurs DÉJÀ formatées."""
    # AGC11 — les clés agricoles ajoutées après le 27/10 vivent dans
    # ``i18n_labels_agricole`` (le catalogue commun ne grossit plus).
    texte = (i18n_labels_agricole.libelle(cle, langue)
             if i18n_labels_agricole.a_la_cle(cle)
             else i18n_labels.libelle(cle, langue))
    return texte.format(**valeurs) if valeurs else texte


# ── formatage (aucun calcul) ────────────────────────────────────────────────

_num = nombre_ou_none


def _n(v, dec=1):
    """Nombre à la française, au plus ``dec`` décimales (« 134,2 », « 60 »)."""
    f = _num(v)
    if f is None:
        return None
    if dec == 0 or f == int(f):
        return theme.fmt(round(f))
    texte = f"{f:.{dec}f}".rstrip("0").rstrip(".")
    entier, _, frac = texte.partition(".")
    entier = theme.fmt(int(entier)) if entier.lstrip("-").isdigit() else entier
    return f"{entier},{frac}" if frac else entier


def _mad(v):
    f = _num(v)
    return None if f is None else fmt_centimes(f)


def _date_fr(iso):
    return mentions._date_jjmmaaaa(iso)


def _omission(synthese, bloc):
    for o in synthese.get("omissions") or []:
        if o.get("bloc") == bloc:
            return o.get("motif")
    return None


def _langue(d):
    return theme.langue_doc(d)


def _qj(poids):
    """Joint élastique (QRES62, même marqueur que le canon v6) : inerte au
    premier rendu, dimensionné ensuite d'après le vide MESURÉ de la page."""
    return f'<div class="qj" data-w="{int(poids)}"></div>'


# ── CSS ─────────────────────────────────────────────────────────────────────

def _css(C, fonts, compact):
    serif, display = fonts["serif"], fonts["display"]
    # Densité adaptative de la page 3 (jamais de débordement : le tableau se
    # resserre avant de pousser la clôture hors de la page).
    # ``compact`` : 0 aéré, 1 resserré, 2 serré (AGR314 — tableau long + 8
    # options, ou police arabe aux lignes plus hautes).
    td_pad = {0: "5px 7px", 1: "2.4px 6px"}.get(compact, "1.4px 5px")
    td_fs = {0: "8.8pt", 1: "7.6pt"}.get(compact, "7pt")
    serre = ("" if compact < 2 else
             ".ag-title{font-size:19pt;}.ag-sec{font-size:11pt;"
             "margin:5px 0 3px;}.ag-li{font-size:7.4pt;}"
             ".ag-small{font-size:7.2pt;}.ag-box{padding:5px 9px;}")
    return f"""
.ag-pad {{ padding:11mm 13mm 0 13mm; }}
.ag-kicker {{ font-size:7.8pt; letter-spacing:.22em; text-transform:uppercase;
  color:{C['gold']}; font-weight:700; }}
.ag-title {{ font-family:{serif}; font-weight:700; font-size:23pt;
  color:{C['navy']}; line-height:1.05; margin:2px 0 6px; }}
.ag-sub {{ font-size:9pt; color:{C['muted']}; }}
.ag-logo {{ margin:0 0 5mm 0; }}
.ag-sec {{ font-family:{serif}; font-weight:700; font-size:13pt;
  color:{C['navy']}; margin:9px 0 5px; }}
.ag-hero {{ margin-top:8px; background:{C['navy']}; color:#fff;
  border-radius:12px; padding:12px 16px; }}
.ag-hero-v {{ font-family:{display}; font-size:38pt; line-height:1; }}
.ag-hero-v small {{ font-size:15pt; }}
.ag-hero-l {{ font-size:11pt; margin-top:4px; color:#dbe3ef; }}
.ag-hero-e {{ display:inline-block; margin-top:6px; padding:2px 9px;
  border-radius:999px; background:{C['gold']}; color:{C['navy']};
  font-size:7.4pt; font-weight:700; letter-spacing:.04em; }}
.ag-cards {{ display:table; width:100%; border-spacing:6px 0;
  margin:8px -6px 0 -6px; }}
.ag-card {{ display:table-cell; border:1px solid {C['line']};
  border-radius:10px; background:#fff; padding:7px 9px; vertical-align:top; }}
.ag-card-l {{ font-size:7.6pt; color:{C['muted']}; text-transform:uppercase;
  letter-spacing:.08em; }}
.ag-card-v {{ font-family:{display}; font-size:17pt; color:{C['navy']};
  margin-top:2px; }}
.ag-card-s {{ font-size:7.6pt; color:{C['muted_2']}; margin-top:1px; }}
.ag-box {{ border:1px solid {C['line']}; border-radius:10px; background:#fff;
  padding:8px 11px; margin-top:7px; }}
.ag-box-gold {{ border-left:4px solid {C['gold']}; }}
.ag-tbl {{ width:100%; border-collapse:collapse; font-size:9pt; }}
.ag-tbl td {{ padding:4px 5px; border-bottom:1px solid {C['line_soft']};
  vertical-align:top; }}
.ag-tbl td.r {{ text-align:right; white-space:nowrap; font-weight:700;
  color:{C['navy']}; }}
.ag-note {{ font-size:7.8pt; color:{C['muted']}; line-height:1.35;
  margin-top:4px; }}
.ag-li {{ font-size:8.6pt; line-height:1.4; padding-left:10px;
  position:relative; margin-top:2px; }}
.ag-li:before {{ content:''; position:absolute; left:0; top:5px; width:5px;
  height:5px; border-radius:50%; background:{C['gold']}; }}
.ag-cols {{ display:table; width:100%; border-spacing:8px 0;
  margin:0 -8px; }}
.ag-col {{ display:table-cell; vertical-align:top; width:50%; }}
.ag-svg svg {{ width:100%; height:auto; }}
.ag-omis {{ font-size:8.4pt; color:{C['muted']}; font-style:italic;
  border:1px dashed {C['line']}; border-radius:8px; padding:7px 9px; }}
.ag-lines {{ width:100%; border-collapse:collapse; font-size:{td_fs};
  margin-top:4px; }}
.ag-lines th {{ text-align:left; color:{C['muted']}; font-size:6.8pt;
  text-transform:uppercase; letter-spacing:.04em; padding:{td_pad};
  border-bottom:1px solid {C['line']}; }}
.ag-lines th.r, .ag-lines td.r {{ text-align:right; white-space:nowrap; }}
.ag-lines td {{ padding:{td_pad}; border-bottom:1px solid {C['line_soft']};
  vertical-align:top; }}
.ag-lines td.t {{ font-weight:700; color:{C['navy']}; }}
.ag-mq {{ font-size:6.6pt; color:{C['muted_2']}; }}
.ag-was {{ text-decoration:line-through; color:{C['muted_2']}; }}
.ag-tot {{ display:table; width:100%; margin-top:5px; }}
.ag-tot-g {{ display:table-cell; width:52%; vertical-align:top;
  padding-right:10px; }}
.ag-tot-d {{ display:table-cell; width:48%; vertical-align:top; }}
.ag-tot-t {{ width:100%; border-collapse:collapse; font-size:8.6pt; }}
.ag-tot-t td {{ padding:2.5px 6px; }}
.ag-tot-t td.r {{ text-align:right; white-space:nowrap; }}
.ag-tot-ttc td {{ border-top:2px solid {C['navy']}; font-family:{display};
  font-size:12pt; color:{C['navy']}; padding-top:4px; }}
.ag-small {{ font-size:7.8pt; line-height:1.35; color:{C['ink']}; }}
/* AGR311 — clôture « Bon pour accord » */
.ag-accord {{ border:1.5px solid {C['navy']}; border-radius:11px;
  background:#fff; padding:7px 10px; margin-top:6px; }}
.ag-accord-hd {{ display:table; width:100%; margin-bottom:4px; }}
.ag-accord-t {{ display:table-cell; font-family:{serif}; font-weight:700;
  font-size:12pt; color:{C['navy']}; }}
.ag-accord-v {{ display:table-cell; text-align:right; font-size:8pt;
  color:{C['ink']}; vertical-align:middle; }}
.ag-opts {{ width:100%; border-collapse:collapse; margin:2px 0 4px; }}
.ag-opt {{ font-size:{('7.8pt', '7.2pt')[min(compact, 1)] if compact < 2 else '6.8pt'}; padding:1.5px 4px 1.5px 0;
  width:50%; vertical-align:top; }}
.ag-case {{ display:inline-block; width:8px; height:8px;
  border:1.2px solid {C['navy']}; border-radius:2px; margin-right:5px;
  vertical-align:-1px; }}
.ag-ech {{ width:100%; border-collapse:separate; border-spacing:4px 0;
  margin:2px -4px 4px; }}
.ag-ech td {{ background:{C['wash']}; border-radius:7px; padding:4px 7px;
  width:33%; }}
.ag-ech-l {{ font-size:6.8pt; color:{C['muted']}; text-transform:uppercase;
  letter-spacing:.04em; }}
.ag-ech-v {{ font-size:8.4pt; font-weight:700; color:{C['navy']}; }}
.ag-sigs {{ width:100%; border-collapse:separate; border-spacing:6px 0;
  margin:0 -6px; }}
.ag-sig {{ border:1px solid {C['line']}; border-radius:8px; padding:5px 8px;
  vertical-align:top; }}
.ag-sig-w {{ font-size:6.8pt; color:{C['muted']}; text-transform:uppercase;
  letter-spacing:.06em; }}
.ag-sig-n {{ font-size:8.6pt; font-weight:700; color:{C['navy']};
  margin-top:1px; }}
.ag-sig-z {{ height:{('17mm', '13mm', '9mm')[min(compact, 2)]}; }}
.ag-sig-h {{ font-size:6.6pt; color:{C['muted_2']}; }}
.ag-qr {{ width:26mm; text-align:center; vertical-align:middle;
  font-size:6.8pt; color:{C['navy']}; font-weight:700; }}
.ag-qr img {{ width:22mm; height:22mm; }}
""" + serre


# ── page 1 — l'eau et l'argent ──────────────────────────────────────────────

def _volume_declare_sans_courbe(synthese):
    """D-AMOT-7 = a (lot 69, M4) — pompe SANS courbe constructeur (omission
    ``point_fonctionnement`` de la synthèse) et volume par jour DÉCLARÉ par
    le client (provenance « déclaré ») : ce volume, tel que servi ; sinon
    None. Jamais un m³/jour calculé."""
    sans_courbe = any(
        isinstance(o, dict) and o.get("bloc") == "point_fonctionnement"
        and o.get("motif") == MOTIF_SANS_COURBE
        for o in synthese.get("omissions") or [])
    p = (synthese.get("provenance") or {}).get("volume_m3_jour")
    if not sans_courbe or mentions.cle_provenance(p) != "declare":
        return None
    return _n(p.get("valeur"))


def _hero(synthese, lg, declare=False):
    eau = synthese.get("eau") or {}
    m3 = _n(eau.get("m3_jour"))
    hmt = _n(eau.get("hmt_m"))
    heures = _n(eau.get("heures_pompage"))
    vol = _volume_declare_sans_courbe(synthese) if m3 is None else None
    if vol is not None:
        # M4 — la page de garde dit le volume DÉCLARÉ (pastille « estimation ·
        # débit déclaré par vous ») et la règle, plus « non calculé ».
        return (f'<div class="ag-hero" data-volume-declare>'
                f'<div class="ag-hero-v">{vol} <small>'
                f'{_t(lg, "agr_hero_m3_jour")}</small></div>'
                f'<div class="ag-hero-l">'
                f'{_t(lg, "agr_hero_volume_declare_sans_courbe")}</div>'
                f'<span class="ag-hero-e">{_t(lg, "estimation")} · '
                f'{_t(lg, "lg_debit_declare_par_vous")}</span></div>')
    if m3 is None:
        return (f'<div class="ag-hero"><div class="ag-hero-v">'
                f'{_t(lg, "agr_hero_sans_volume_titre")}</div>'
                f'<div class="ag-hero-l">{_t(lg, "agr_hero_sans_volume")}'
                f'</div></div>')
    a_hmt = (f' {_t(lg, "agr_hero_a_hmt", hmt=hmt)}'
             f'{ancre("pompe_hmt_m", hmt)}' if hmt is not None else "")
    # AGQ28/AGQ3 — heures ÉQUIVALENTES à plein débit, pas des heures de
    # marche ; AGQ3 (D-AGQ-2) — le mois de conception et le plus bas nommés.
    sur = texte_heures_eau(eau, lg, _n) or (
        _t(lg, "agr_heures_equivalentes", heures=heures)
        if heures is not None else "")
    # AMOT56 (D-AMOT-7 = a) — m³/jour sur débit DÉCLARÉ (pompe sans courbe) :
    # la pastille le dit (« estimation · débit déclaré par vous »).
    pastille = (f'<span class="ag-hero-e">{_t(lg, "estimation")}'
                + (f' · {_t(lg, "lg_debit_declare_par_vous")}' if declare
                   else "") + '</span>'
                if eau.get("estimation") or declare else "")
    return (f'<div class="ag-hero"><div class="ag-hero-v">{m3}'
            f'{ancre("pompe_volume_m3_jour", m3)} <small>'
            f'{_t(lg, "agr_hero_m3_jour")}{a_hmt}</small></div>'
            f'<div class="ag-hero-l">{sur}</div>{pastille}</div>')


def _cartes(synthese, lg):
    eau = synthese.get("eau") or {}
    pompe = synthese.get("pompe") or {}
    champ = synthese.get("champ") or {}
    cartes = []
    # AGQ13 — unités traduites (« 10,2 حصان », « 4,4 هكتار »).
    u_cv, u_m3h = _t(lg, "unite_cv"), _t(lg, "unite_m3h")
    cv, kw = _n(pompe.get("cv")), _n(pompe.get("kw"))
    if cv is not None or kw is not None:
        v = f"{cv} {u_cv}" if cv is not None else f"{kw} kW"
        s = f"{kw} kW" if cv is not None and kw is not None else ""
        cartes.append((_t(lg, "puissance_pompe"), v, s))
    debit, hmt = _n(eau.get("debit_hmt_m3h")), _n(eau.get("hmt_m"))
    if debit is not None:
        cartes.append((_t(lg, "debit_a_hmt", hmt=hmt) if hmt
                       else _t(lg, "agr_debit"),
                       f'{debit} {u_m3h}{ancre("pompe_debit_m3h", debit)}',
                       ""))
    kwc = _n(champ.get("kwc"), 2)
    if kwc is not None:
        nb = _n(champ.get("nb_panneaux"), 0)
        cartes.append((_t(lg, "champ_pv"), f'{kwc} {_t(lg, "unite_kwc")}',
                       _t(lg, "agr_panneaux_n", n=nb) if nb else ""))
    ha = _n(((synthese.get("besoin_vs_livre") or {})
             .get("hectares_irrigables")))
    if ha is not None:
        # AGQ28 (D-AGQ-7) — servie seulement d'un besoin agronomique :
        # toujours étiquetée estimation FAO-56.
        cartes.append((_t(lg, "agr_surface_irrigable"),
                       f'≈ {ha} {_t(lg, "unite_ha")}',
                       _t(lg, "agr_estimation_fao56")))
    if not cartes:
        return ""
    cellules = "".join(
        f'<div class="ag-card"><div class="ag-card-l">{l}</div>'
        f'<div class="ag-card-v">{v}</div>'
        + (f'<div class="ag-card-s">{s}</div>' if s else "") + '</div>'
        for l, v, s in cartes)
    return f'<div class="ag-cards">{cellules}</div>'


def _composant(lg, cle):
    return (_t(lg, f"agr_composant_{cle}")
            if f"agr_composant_{cle}" in i18n_labels.LIBELLES else cle)


def _argent_nouveau_forage(eco, lg):
    """AGQ17 — nouveau forage : le coût de l'eau solaire SEUL, avec sa
    formule ; ni remplacement, ni économie, ni retour, ni phrase carburant
    (le client n'a aucune énergie actuelle)."""
    solaire = _n((eco.get("mad_par_m3") or {}).get("solaire"), 2)
    if solaire is None:
        return ""
    horizon = _n((eco.get("economie") or {}).get("horizon_ans"), 0)
    note = (f'<div class="ag-note">'
            f'{_t(lg, "agr_formule_m3_solaire", horizon=horizon)}</div>'
            if horizon is not None else "")
    return (f'<div class="ag-sec">{_t(lg, "agr_votre_argent")}</div>'
            f'<div class="ag-box ag-box-gold"><table class="ag-tbl">'
            f'<tr><td>{_t(lg, "agr_cout_eau_solaire")}</td>'
            f'<td class="r">{_t(lg, "agr_mad_par_m3", n=solaire)}</td></tr>'
            f'</table>{note}</div>')


def _economie_et_retour(economie, lg):
    """AGQ20 — « Économie nette, année 1 » = ``economie_nette_an1`` servie
    (économie − charges, hors remplacement) ; retour « 1 an » / « N ans » ;
    sans retour sur l'horizon (flux calculé, cumul final négatif) : « au-delà
    de N ans » — jamais une ligne omise en silence."""
    lignes = []
    nette = _mad(economie.get("economie_nette_an1"))
    if nette is not None:
        lignes.append((_t(lg, "agr_economie_nette_an1"), f"{nette} MAD"))
    retour = _num(economie.get("retour_ans"))
    flux = [f for f in economie.get("flux") or [] if isinstance(f, dict)]
    horizon = _n(economie.get("horizon_ans"), 0)
    if retour is not None:
        cle = "agr_n_an" if retour == 1 else "agr_n_ans"
        lignes.append((_t(lg, "agr_retour_sans_aide"),
                       _t(lg, cle, n=_n(retour))))
    elif flux and horizon is not None \
            and (_num(flux[-1].get("cumul_mad")) or 0) < 0:
        lignes.append((_t(lg, "agr_retour_sans_aide"),
                       _t(lg, "agr_au_dela_de_n_ans", n=horizon)))
    return lignes


def _mois_declares(eco, lg, final=False):
    """AGQ18 — « Mois d'irrigation : déclarés par vous le JJ/MM/AAAA. » lu
    sur l'entrée ``mois_irrigation`` du bloc (des mois du calendrier non
    confirmés rendent le bloc non publiable : ils n'arrivent jamais ici)."""
    entree = next((e for e in eco.get("entrees_declarees") or []
                   if isinstance(e, dict)
                   and e.get("cle") == "mois_irrigation"), None)
    if entree is None:
        return ""
    jour = _date_fr(entree.get("saisi_le")
                    or (entree.get("provenance") or {}).get("date"))
    if not jour and final:
        return ""   # devis final : plus de « à confirmer par la visite »
    phrase = (_t(lg, "agr_declares_par_vous_le", date=jour) if jour
              else mentions.phrase_provenance("a_confirmer", lg))
    return " " + _t(lg, "agr_mois_irrigation_phrase", phrase=phrase)


def _depense_declaree(synthese, lg):
    """AGC11 (D-AGC-6) — bloc argent omis mais dépense actuelle DÉCLARÉE :
    une ligne neutre qui ne dit QUE la somme déclarée, jamais une économie.
    Lue sur ``synthese['depense_declaree']`` (AGC15 — la MÊME clé que la page
    /proposition) ; rien sans elle."""
    dep = synthese.get("depense_declaree")
    mad = _mad(dep.get("annuelle_mad")) if isinstance(dep, dict) else None
    if mad is None:
        return ""
    return (f'<div class="ag-sec">{_t(lg, "agr_votre_argent")}</div>'
            f'<div class="ag-box ag-box-gold" data-agc-depense-declaree>'
            f'{_t(lg, "agr_depense_declaree_neutre", mad=f"{mad} MAD")}'
            f'</div>')


def _argent(synthese, lg):
    eco = synthese.get("economies")
    if not isinstance(eco, dict):
        return ""
    if eco.get("cas") == "nouveau_forage":
        return _argent_nouveau_forage(eco, lg)
    lignes = []
    dep = eco.get("depense_actuelle") or {}
    energie = (synthese.get("energie_actuelle") or {}).get("valeur")
    if _mad(dep.get("annuelle_mad")) is not None:
        cle_energie = f"agr_energie_{energie}"
        quoi = (_t(lg, cle_energie)
                if cle_energie in i18n_labels.LIBELLES else "")
        lignes.append((_t(lg, "agr_depense_actuelle")
                       + (f" — {quoi}" if quoi else ""),
                       f"{_mad(dep.get('annuelle_mad'))} MAD"))
    charges = eco.get("charges_solaires") or {}
    if _mad(charges.get("total_mad_an")) is not None:
        lignes.append((_t(lg, "agr_charges_solaires"),
                       f"{_mad(charges.get('total_mad_an'))} MAD"))
    lignes.extend(_economie_et_retour(eco.get("economie") or {}, lg))
    m3 = eco.get("mad_par_m3") or {}
    if _num(m3.get("actuel")) is not None and _num(m3.get("solaire")) is not None:
        lignes.append((_t(lg, "agr_cout_m3"),
                       f"{_n(m3.get('actuel'), 2)} / {_n(m3.get('solaire'), 2)}"
                       " MAD"))
    for r in eco.get("remplacements") or []:
        if not isinstance(r, dict):
            continue
        montant = _mad(r.get("montant_ttc_mad"))
        if r.get("annee") and montant is not None:
            lignes.append((_t(lg, "agr_remplacement",
                              composant=_composant(lg, r.get("composant")),
                              annee=r.get("annee")),
                           f"{montant} MAD TTC"))
    if not lignes:
        return ""
    corps = "".join(f'<tr><td>{l}</td><td class="r">{v}</td></tr>'
                    for l, v in lignes)
    # La date de déclaration la plus récente (ISO, lue telle quelle).
    dates = sorted(str(e.get("saisi_le"))[:10]
                   for e in eco.get("entrees_declarees") or []
                   if isinstance(e, dict) and _date_fr(e.get("saisi_le")))
    declare = _t(lg, "agr_conso_prix_paye", phrase=mentions.phrase_provenance(
        "declare", lg, date=dates[-1] if dates else None))
    declare += _mois_declares(eco, lg, synthese.get("devis_final") is True)
    notes = (f'{declare} {_t(lg, "agr_indexation")} '
             f'{_t(lg, "agr_fda_non_comptee")} '
             f'{CONDITION_ECONOMIES.get(lg) or CONDITION_ECONOMIES["fr"]}')
    return (f'<div class="ag-sec">{_t(lg, "agr_votre_argent")}</div>'
            f'<div class="ag-box ag-box-gold"><table class="ag-tbl">{corps}'
            f'</table><div class="ag-note">{notes}</div></div>')


def _entree(lg, cle):
    """Libellé d'une entrée de provenance (contrat AGR2) ; une clé hors
    catalogue (donnée nouvelle) est imprimée lisible, jamais traduite."""
    cle_i18n = f"agr_entree_{cle}"
    if cle_i18n in i18n_labels.LIBELLES:
        return _t(lg, cle_i18n)
    return str(cle).replace("_", " ")


#: AGQ28 — unité imprimée à côté de la valeur d'une entrée de provenance.
_UNITE_ENTREE = {"volume_m3_jour": "unite_m3j", "niveau_statique_m": "unite_m",
                 "niveau_dynamique_m": "unite_m", "profondeur_forage_m": "unite_m",
                 "hmt_m": "unite_m", "debit_exploitation_m3h": "unite_m3h"}


def _valeur_provenance(lg, cle, valeur):
    """AGQ28 — « 135 m³/j », « 36 m³/h », « butane (bouteilles) » ; None
    quand la valeur manque (la provenance seule s'imprime)."""
    if cle == "energie_actuelle":
        cle_i18n = f"agr_energie_{valeur}"
        return (_t(lg, cle_i18n) if cle_i18n in i18n_labels.LIBELLES
                else None)
    texte = _n(valeur)
    if texte is None:
        return None
    unite = _UNITE_ENTREE.get(cle)
    return f"{texte} {_t(lg, unite)}" if unite else texte


def _provenance(synthese, lg, nom_societe, sans_reserve=False, une_ligne=False):
    prov = synthese.get("provenance") or {}
    a_confirmer = synthese.get("a_confirmer_par_visite") or []
    reserve, fusionnees = mentions.phrase_provenance("a_confirmer", lg), set()
    lignes = []
    for cle, p in prov.items():
        if not isinstance(p, dict):
            continue
        phrase = mentions.phrase_provenance(
            mentions.cle_provenance(p) or "a_confirmer", lg,
            date=p.get("date"), nom_societe=nom_societe)
        valeur = _valeur_provenance(lg, cle, p.get("valeur"))
        if (synthese.get("devis_final") is True
                and phrase == mentions.phrase_provenance("a_confirmer", lg)):
            # Fondateur 19/11/2026 — devis final (visite faite) : la valeur
            # seule, plus de « à confirmer par la visite ».
            if valeur:
                lignes.append(f'<div class="ag-li"><b>{_entree(lg, cle)}</b>'
                              f' : {valeur}</div>')
            continue
        if une_ligne and cle in a_confirmer:
            # ACAL1266 (nouveaux rendus) — non mesurée : la réserve sur SA ligne, une fois.
            phrase += "" if phrase == reserve else ("، " if lg == "ar" else ", ") + reserve
            fusionnees.add(cle)
        lignes.append(f'<div class="ag-li"><b>{_entree(lg, cle)}</b> : '
                      + (f'{valeur} — ' if valeur else "")
                      + f'{phrase}</div>')
    controle = synthese.get("controle_forage")
    if isinstance(controle, dict):
        cle = ("agr_controle_forage_ok" if controle.get("conforme")
               # D-ACAL-113 (nouveaux rendus) — devis final : le fait, sans réserve.
               else "agr_controle_forage_depasse_final"
               if sans_reserve and synthese.get("devis_final") is True
               else "agr_controle_forage_depasse")
        u = _t(lg, "unite_m3h")
        texte = _t(lg, cle,
                   pompe=f'{_n(controle.get("debit_pompe_m3h"))} {u}',
                   forage=f'{_n(controle.get("debit_forage_m3h"))} {u}')
        lignes.append(f'<div class="ag-li">{texte}</div>')
    visite = [_entree(lg, c) for c in a_confirmer if c not in fusionnees]
    bloc_visite = (
        f'<div class="ag-note"><b>{_t(lg, "agr_a_confirmer_visite")}</b> '
        + ", ".join(visite) + ".</div>") if visite else ""
    if not lignes and not bloc_visite:
        return ""
    return (f'<div class="ag-sec">{_t(lg, "agr_provenance_titre")}</div>'
            f'<div class="ag-box">{"".join(lignes)}{bloc_visite}</div>')


def _etapes_suivantes(synthese, lg):
    """AGQ30 — les 5 étapes (visite → FDA si demandé → commande → pose →
    mise en service mesurée) et l'entretien, SANS délai chiffré
    (D-AGR-10) ; texte compact (``ag-small``) : la page 1 tient."""
    etapes = [((e or {}).get("textes") or {}) for e in
              synthese.get("etapes_suivantes") or []]
    lignes = [f'<div>{i}. {t.get(lg) or t.get("fr")}</div>'
              for i, t in enumerate(etapes, start=1)
              if t.get(lg) or t.get("fr")]
    if not lignes:
        return ""
    entretien = mentions.ENTRETIEN.get(lg) or mentions.ENTRETIEN["fr"]
    return (f'<div class="ag-sec">{_t(lg, "agr_etapes_suivantes")}</div>'
            f'<div class="ag-box ag-small">{"".join(lignes)}'
            f'<div class="ag-note">{entretien}</div></div>')


def page1(ctx):
    d, synthese = ctx["d"], ctx["synthese"]
    lg = _langue(d)
    client = theme.titlecase_name(d.get("client_full") or d.get("client_name"))
    validite = (" · " + _t(lg, "agr_valable_court", date=d.get("valid_until"))
                if d.get("valid_until") else "")
    entete = (f'<div class="ag-kicker">{_t(lg, "agr_kicker_p1")}</div>'
              f'<div class="ag-title">{_t(lg, "agr_titre_p1")}</div>'
              f'<div class="ag-sub">{client or ""} · {_t(lg, "reference")} '
              f'{d.get("ref", "")} · {d.get("date", "")}{validite}</div>')
    # ADEV67 (C-ADEV-044) — « Document mis à jour le … / Remplace le devis
    # … » : même décision du builder, même helper que les autres marchés.
    entete += "".join(f'<div class="ag-sub">{m}</div>'
                      for m in theme.marques_correction(d))
    declare = debit_declare_sans_courbe(d)
    # R3 — le logo (société ou Taqinor) en rangée au-dessus du kicker, comme
    # les autres couvertures (jamais à côté du titre, qu'il ferait replier) ;
    # la page 1 garde une large réserve, les joints ``_qj`` absorbent.
    logo = _logo.img_html(ctx.get("logo_clair") or "", "couverture",
                          alt=ctx["ident"].get("brand_name") or "logo")
    if logo:
        entete = f'<div class="ag-logo">{logo}</div>{entete}'
    # AGC12 — un bloc argent absent n'empile plus deux respirations.
    argent = _argent(synthese, lg) or _depense_declaree(synthese, lg)
    # ACAL1266 — nouveaux rendus : une ligne par entrée non mesurée ; un devis marqué par la
    # migration 0164 ET signé électroniquement garde ses deux listes reçues (ACAL2059).
    provenance = _provenance(synthese, lg, ctx["nom_societe"], bool(d.get("phrases_pdf_2511")),
                             une_ligne=not pdf_historique_lot10(d.get("etude"), bool(d.get("pdf_lot10_neuf"))))
    return (f'<div class="ag-pad">{entete}{_qj(10)}{_hero(synthese, lg, declare)}'
            f'{_qj(15)}{_cartes(synthese, lg)}{_qj(25)}'
            f'{argent}{_qj(25) if argent else ""}'
            f'{provenance}{_qj(15)}'
            f'{_etapes_suivantes(synthese, lg)}'
            f'</div>')


# ── page 2 — comment ça marche ──────────────────────────────────────────────

def _barres_besoin(bvl, lg):
    """Barres « besoin / livré » par mois, en SVG (mise à l'échelle seule).
    AGQ13 — en arabe, mois de droite à gauche et noms des mois en HTML."""
    mois = bvl.get("mois") or []
    valeurs = [(_num(m.get("besoin_m3_jour")), _num(m.get("livre_m3_jour")))
               for m in mois if isinstance(m, dict)]
    if len(valeurs) != 12 or any(b is None or q is None for b, q in valeurs):
        return None
    haut = max(max(b, q) for b, q in valeurs) or 1.0
    l_vb, h_vb, x0, y0, y1 = 600, 260, 40, 220, 20
    pas = (l_vb - x0 - 10) / 12
    rtl = i18n_labels.est_rtl(lg)
    legendes = [] if rtl else None
    corps = [f'<line x1="{x0}" y1="{y0}" x2="{l_vb - 10}" y2="{y0}" '
             f'stroke="#1F2937" stroke-width="1.2"/>']
    for i, (b, q) in enumerate(valeurs):
        x = x0 + (11 - i if rtl else i) * pas + 4
        if not b:
            # AGQ32 — mois SANS besoin : bande grisée « eau disponible »
            # (jamais lu comme une donnée manquante).
            corps.append(f'<rect x="{x - 3:.1f}" y="{y1 - 14}" '
                         f'width="{pas - 2:.1f}" height="{y0 - y1 + 14}" '
                         f'fill="#F3F4F6" data-mois-sans-besoin="{i + 1}"/>')
        for j, (v, coul) in enumerate(((b, "#9CA3AF"), (q, "#2C5F8A"))):
            h = (v / haut) * (y0 - y1)
            xb = x + j * (pas / 2 - 3)
            corps.append(f'<rect x="{xb:.1f}" '
                         f'y="{y0 - h:.1f}" width="{pas / 2 - 5:.1f}" '
                         f'height="{h:.1f}" fill="{coul}"/>')
            if v:
                # AGQ32 — la valeur sur la barre (chiffres seuls : sûrs en
                # SVG dans toutes les langues).
                corps.append(
                    f'<text x="{xb + (pas / 2 - 5) / 2:.1f}" '
                    f'y="{y0 - h - 3:.1f}" font-size="8" '
                    f'text-anchor="middle" fill="{coul}" '
                    f'font-family="DejaVu Sans, Arial, sans-serif">'
                    f'{_n(v)}</text>')
        nom = _t(lg, f"agr_moisc_{i + 1}")
        if rtl:
            legendes.append(legende(x + pas / 2 - 4, y0 + 16, nom,
                                    (88, l_vb, h_vb + 10), taille=12,
                                    couleur="#6B7280"))
            continue
        corps.append(f'<text x="{x + pas / 2 - 4:.1f}" y="{y0 + 16}" '
                     f'font-size="12" text-anchor="middle" fill="#6B7280" '
                     f'font-family="DejaVu Sans, Arial, sans-serif">'
                     f'{nom}</text>')
    return superposer(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {l_vb} '
        f'{h_vb + 10}" width="100%">{"".join(corps)}</svg>', legendes)


def _sous_tolerance(bvl, lg):
    """AGQ3 (D-AGQ-2) — « Mois sous la tolérance de conception : octobre :
    80 % de votre besoin. » ; "" quand aucun mois n'est sous la tolérance."""
    mois = [m for m in bvl.get("mois_sous_tolerance") or []
            if isinstance(m, dict) and m.get("mois") in range(1, 13)]
    cle = ("agr_mois_couverture_agro"
           if bvl.get("base_besoin") == "agronomique_plein"
           else "agr_mois_couverture")
    liste = "; ".join(
        _t(lg, cle, mois=_t(lg, f"agr_mois_{m['mois']}"),
           pct=_n(m.get("couverture_pct"), 0))
        if _n(m.get("couverture_pct"), 0) is not None
        else _t(lg, f"agr_mois_{m['mois']}") for m in mois)
    return f' {_t(lg, "agr_mois_sous_tolerance", liste=liste)}' if liste else ""


def _dict_textes(note):
    textes = note.get("textes") if isinstance(note, dict) else None
    return textes if isinstance(textes, dict) else {}


def _notes_html(synthese, lg):
    """AGQ38 — les notes client du noyau (``synthese.notes``), au plus
    quatre, dans la langue du document ; "" sans note (ni titre)."""
    textes = [(_dict_textes(n).get(lg) or _dict_textes(n).get("fr"))
              for n in (synthese.get("notes") or [])[:4]]
    lignes = "".join(f'<div class="ag-li">{t}</div>' for t in textes if t)
    if not lignes:
        return ""
    return (f'<div class="ag-sec">{_t(lg, "agr_notes_titre")}</div>'
            f'<div class="ag-box ag-small">{lignes}</div>{_qj(15)}')


def page2(ctx):
    d, synthese = ctx["d"], ctx["synthese"]
    lg = _langue(d)
    schema = synthese.get("schema_svg") or ""
    courbe = courbe_svg(synthese, langue=lg)
    if i18n_labels.est_rtl(lg):
        # AGQ13 — l'arabe quitte les ``<text>`` SVG (non façonnés par
        # WeasyPrint) pour des légendes HTML superposées ; même dessin.
        leg_schema, leg_courbe = [], []
        if schema:
            schema = superposer(schema_svg(synthese, lg, legendes=leg_schema),
                                leg_schema)
        courbe = superposer(courbe_svg(synthese, langue=lg,
                                       legendes=leg_courbe), leg_courbe)
    if courbe:
        bloc_courbe = f'<div class="ag-svg">{courbe}</div>'
    else:
        motif = TEXTE_COURBE_ABSENTE.get(lg) or TEXTE_COURBE_ABSENTE["fr"]
        bloc_courbe = (f'<div class="ag-omis">{motif} '
                       f'{_t(lg, "agr_point_omis")}</div>')
    bvl = synthese.get("besoin_vs_livre")
    barres = _barres_besoin(bvl, lg) if isinstance(bvl, dict) else None
    if barres:
        try:
            serre = int(bvl.get("mois_le_plus_serre"))
            serre_txt = (_t(lg, f"agr_mois_{serre}")
                         if 1 <= serre <= 12 else None)
        except (TypeError, ValueError):
            serre_txt = None
        # AMOT44 (C-AMOT-056) — un besoin AGRONOMIQUE PLEIN (FAO-56) n'est
        # pas « votre besoin » : la légende le qualifie comme la page web.
        if bvl.get("base_besoin") == "agronomique_plein":
            _phrase = mentions.PHRASES_PROVENANCE["agronomique"]
            _leg = _t(lg, "agr_base_besoin_agronomique",
                      phrase=_phrase.get(lg) or _phrase["fr"])
        else:
            _leg = _t(lg, "agr_legende_barres")
        sans_besoin = any(not (m or {}).get("besoin_m3_jour")
                          for m in bvl.get("mois") or [])
        legende = (f'<div class="ag-note">{_leg}'
                   + (f' {_t(lg, "agr_mois_sans_besoin")}'
                      if sans_besoin else "")
                   + (f' {_t(lg, "agr_mois_serre", mois=serre_txt)}'
                      if serre_txt else "")
                   + _sous_tolerance(bvl, lg) + '</div>')
        bloc_besoin = f'<div class="ag-svg">{barres}</div>{legende}'
    else:
        motif = _omission(synthese, "besoin_vs_livre")
        # Le motif de la synthèse est écrit en français : il n'est imprimé
        # tel quel que dans un document français.
        texte = (_t(lg, "agr_besoin_omis_motif", motif=motif)
                 if motif and lg == "fr" else _t(lg, "agr_besoin_omis"))
        bloc_besoin = f'<div class="ag-omis">{texte}</div>'
    plaque_html = ""
    if synthese.get("mode_pompe") == "existante":
        titre = f'<div class="ag-sec">{_t(lg, "agr_pompe_existante")}</div>'
        plaque = (synthese.get("pompe") or {}).get("plaque")
        if isinstance(plaque, dict):
            elems = []
            if _n(plaque.get("kw")) is not None:
                elems.append(f"{_n(plaque.get('kw'))} kW")
            if _n(plaque.get("tension_v"), 0) is not None:
                elems.append(f"{_n(plaque.get('tension_v'), 0)} V")
            if plaque.get("phases"):
                elems.append(str(plaque.get("phases")))
            plaque_html = (titre + '<div class="ag-box">' + _t(
                lg, "agr_plaque_relevee",
                plaque=" · ".join(elems) or _t(lg, "agr_plaque_illisible"))
                + '</div>')
        else:
            plaque_html = (titre + '<div class="ag-omis">'
                           + _t(lg, "agr_plaque_non_relevee") + '</div>')
    aide = (synthese.get("aide_fda") or {}).get("textes") or {}
    aide_txt = aide.get(lg) or aide.get("fr") or ""
    aide_html = (f'<div class="ag-sec">{_t(lg, "agr_aide_titre")}</div>'
                 f'<div class="ag-box ag-small">{aide_txt}</div>'
                 if aide_txt else "")
    return (f'<div class="ag-pad">'
            f'<div class="ag-kicker">{_t(lg, "agr_kicker_p2")}</div>'
            f'<div class="ag-title">{_t(lg, "agr_titre_p2")}</div>{_qj(10)}'
            f'<div class="ag-box ag-svg">{schema}</div>{_qj(30)}'
            f'<div class="ag-cols"><div class="ag-col">'
            f'<div class="ag-sec">{_t(lg, "agr_point_fonctionnement")}</div>'
            f'{bloc_courbe}</div><div class="ag-col">'
            f'<div class="ag-sec">{_t(lg, "agr_besoin_livre_titre")}</div>'
            f'{bloc_besoin}</div></div>{_qj(30)}{plaque_html}{_qj(15)}'
            f'{_notes_html(synthese, lg)}{aide_html}</div>')


# ── page 3 — équipement, prix, garanties ────────────────────────────────────

def _items(d):
    return [it for it in (d.get("all_items") or [])
            if isinstance(it, dict) and (_num(it.get("quantite")) or 0) > 0]


#: AMOT37 (C-AMOT-046) — libellé DÉCLARÉ de la ligne de regroupement (le
#: détail reste sur la proposition en ligne). en/ar à relire (CIQM22).
_LIBELLE_REGROUPEMENT = {
    "fr": "Autres équipements ({n} lignes) — détail sur la proposition en "
          "ligne",
    "en": "Other equipment ({n} lines) — details in the online proposal",
    "ar": "معدات أخرى ({n} سطر) — التفاصيل في العرض عبر الإنترنت",
}


def _ligne_regroupee(reste, lg, catalogue_seul=False):
    """AMOT37 — UNE ligne qui regroupe ``reste`` : total HT = Σ des lignes
    regroupées (aucun dirham ne disparaît), TVA affichée si unique."""
    total = sum(ligne[4] for ligne in lignes_remisees(
        reste, catalogue_seul=catalogue_seul))
    taux = {(_num(it.get("taux_tva")) or 0) for it in reste}
    taux_txt = f"{taux.pop():g} %" if len(taux) == 1 else "—"
    libelle = _LIBELLE_REGROUPEMENT.get(lg, _LIBELLE_REGROUPEMENT["fr"])
    return (f'<tr><td>{libelle.format(n=len(reste))}</td>'
            f'<td class="r"></td><td class="r"></td>'
            f'<td class="r">{taux_txt}</td>'
            f'<td class="r t">{fmt_centimes(total)}</td></tr>')


def _lignes(d):
    items = _items(d)
    # Décision fondateur 08/10/2026 — devis envoyé avant AMOT45 : prix
    # catalogue, comme le client l'a reçu.
    _catalogue_seul = bool(d.get("regles_calcul_origine"))
    # AMOT37 — regroupement DÉCLARÉ posé par le renderer quand même la
    # densité serrée ne tient pas en 3 pages : les ``garder`` premières
    # lignes restent, la suite tient en UNE ligne au total exact.
    garder = d.get("_regrouper_apres")
    reste = []
    if isinstance(garder, int) and 0 <= garder < len(items) - 1:
        items, reste = items[:garder], items[garder:]
    structure = d.get("lignes_structure") or []
    seq = (sequence_affichage(items, structure) if structure
           else [("item", it) for it in items])
    rows = []
    for kind, it in seq:
        if kind == "struct":
            rows.append(f'<tr><td colspan="5"><b>{it.get("texte") or ""}'
                        f'</b></td></tr>')
            continue
        qte = _num(it.get("quantite")) or 0
        taux = _num(it.get("taux_tva")) or 0
        marque = (it.get("marque") or "").strip()
        mq = f' <span class="ag-mq">{marque}</span>' if marque else ""
        # AMOT45 (C-AMOT-057) — la remise globale LIGNE PAR LIGNE (QJRREM),
        # par LE helper unique : P.U. catalogue barré + P.U. remisé, et
        # Σ des totaux de ligne = Total HT.
        (_it, pu_cat, pu_rem, _tot_cat, tot_rem,
         remisee) = lignes_remisees([it], catalogue_seul=_catalogue_seul)[0]
        pu_txt = (f'<span class="ag-was">{fmt_centimes(pu_cat)}</span> '
                  f'{fmt_centimes(pu_rem)}' if remisee
                  else fmt_centimes(pu_rem))
        rows.append(
            f'<tr><td>{it.get("designation") or ""}{mq}</td>'
            f'<td class="r">{qte:g}</td><td class="r">{pu_txt}</td>'
            f'<td class="r">{taux:g} %</td>'
            f'<td class="r t">{fmt_centimes(tot_rem)}</td></tr>')
    if reste:
        rows.append(_ligne_regroupee(reste, _langue(d), _catalogue_seul))
    return "".join(rows)


def _totaux(d, lg):
    tot = d.get("totaux_all") or {}
    lignes = [("sous_total_ht", tot.get("ht_brut"), "")]
    if (_num(tot.get("remise")) or 0) > 0:
        lignes.append(("remise", tot.get("remise"), "- "))
    _arrondi = _num(tot.get("arrondi")) or 0
    if _arrondi:  # ADVS3 — négatif : des centimes remontés à la centaine.
        lignes.append(("arrondi", abs(_arrondi), "- " if _arrondi > 0 else "+ "))
    lignes.append(("total_ht", tot.get("ht_net"), ""))
    # AGQ32 — la TVA ventilée par taux du builder (``tva_par_taux``), comme
    # le une-page ; un seul taux : la ligne unique d'hier.
    paliers = [b for b in tot.get("tva_par_taux") or []
               if isinstance(b, dict) and _num(b.get("taux")) is not None]
    if len(paliers) <= 1:
        lignes.append(("tva", tot.get("tva"), ""))
    corps = ""
    for cle, val, signe in lignes:
        f = fmt_centimes(_num(val) or 0)
        corps += (f'<tr><td>{_t(lg, cle)}{ancre(cle, f)}</td>'
                  f'<td class="r">{signe}{f} MAD</td></tr>')
    for b in paliers if len(paliers) > 1 else []:
        f = fmt_centimes(_num(b.get("montant")) or 0)
        corps += (f'<tr><td>{_t(lg, "lg_tva_pct", r=pct_fr(b["taux"]))}'
                  f'{ancre("tva_taux", f, taux=b["taux"])}</td>'
                  f'<td class="r">{f} MAD</td></tr>')
    ttc = fmt_centimes(_num(tot.get("ttc")) or 0)
    corps += (f'<tr class="ag-tot-ttc"><td>{_t(lg, "total_ttc")}'
              f'{ancre("total_ttc", ttc)}</td><td class="r">{ttc} MAD</td></tr>')
    return f'<table class="ag-tot-t">{corps}</table>'


def _duree(lg, mois):
    """La durée d'une garantie (mois structurés de la fiche) en mots."""
    if mois % 12 == 0:
        ans = mois // 12
        return _t(lg, "agr_n_an" if ans == 1 else "agr_n_ans", n=ans)
    return _t(lg, "agr_n_mois", n=mois)


def _libelle_garantie(lg, g):
    cle = f"agr_garantie_{g.get('composant')}"
    mois = g.get("mois")
    if cle in i18n_labels.LIBELLES and isinstance(mois, int) and mois > 0:
        return _t(lg, cle, duree=_duree(lg, mois))
    return g.get("libelle") or ""


def _sav(synthese, lg):
    """D-AGQ-13 — « Service après-vente : intervention sous N h » (délai saisi
    par la société) ; rien sans délai saisi."""
    sav = synthese.get("sav") if isinstance(synthese.get("sav"), dict) else {}
    heures = sav.get("delai_intervention_heures")
    if not heures:
        return ""
    return (f'<div class="ag-small">'
            f'{_t(lg, "agr_sav_delai", n=heures)}</div>')


def _garanties(synthese, lg):
    gar = [g for g in synthese.get("garanties") or [] if isinstance(g, dict)]
    lignes = [_libelle_garantie(lg, g) for g in gar]
    # AGQ14 (D-AGQ-4) — pompe / variateur sans durée structurée : l'omission
    # est NOMMÉE, « selon fiche fournisseur » — jamais une durée inventée.
    omis = {o.get("bloc") for o in synthese.get("omissions") or []
            if isinstance(o, dict)}
    for comp in ("pompe", "variateur"):
        if f"garanties.{comp}" in omis:
            lignes.append(_t(lg, f"agr_garantie_{comp}",
                             duree=_t(lg, "agr_selon_fiche_fournisseur")))
    if not lignes:
        return (f'<div class="ag-small"><b>{_t(lg, "agr_garanties")}</b> : '
                f'{_t(lg, "agr_garanties_fiches")}</div>')
    return (f'<div class="ag-small"><b>{_t(lg, "agr_garanties")}</b></div>'
            + "".join(f'<div class="ag-li">{l}</div>' for l in lignes))


def _formalites(synthese, lg):
    items = []
    for f in synthese.get("formalites") or []:
        textes = (f or {}).get("textes") or {}
        texte = textes.get(lg) or textes.get("fr")
        if texte:
            items.append(f'<div class="ag-li" data-formalite="{f.get("cle")}">'
                         f'{texte}</div>')
    if not items:
        return ""
    return (f'<div class="ag-sec">{_t(lg, "agr_formalites")}</div>'
            f'<div class="ag-box">{"".join(items)}</div>')


def _libelle_non_inclus(lg, cle):
    """AGQ11 — forage, génie civil, puis les éléments du kit absents des
    lignes (libellé de l'option, en minuscule dans la phrase)."""
    if (f"agr_non_inclus_{cle}" in i18n_labels.LIBELLES
            or i18n_labels_agricole.a_la_cle(f"agr_non_inclus_{cle}")):
        return _t(lg, f"agr_non_inclus_{cle}")
    if f"agr_option_{cle}" in i18n_labels.LIBELLES:
        texte = _t(lg, f"agr_option_{cle}")
        # « DC/AC » reste un sigle : minuscule seulement devant un mot.
        return (texte[:1].lower() + texte[1:] if texte[1:2].islower()
                else texte)
    return str(cle).replace("_", " ")


def page3(ctx):
    d, synthese = ctx["d"], ctx["synthese"]
    lg = _langue(d)
    non_inclus = ", ".join(
        _libelle_non_inclus(lg, c) for c in synthese.get("non_inclus") or [])
    non_inclus_html = (f'<div class="ag-small" style="margin-top:4px;">'
                       f'<b>{_t(lg, "agr_non_inclus")}</b> : {non_inclus}.'
                       f'</div>' if non_inclus else "")
    entetes = "".join(
        (f'<th>{_t(lg, cle)}</th>' if cle == "designation"
         else f'<th class="r">{_t(lg, cle)}</th>')
        for cle in ("designation", "qte", "pu_ht", "tva", "total_ht"))
    return (f'<div class="ag-pad">'
            f'<div class="ag-kicker">{_t(lg, "agr_kicker_p3")}</div>'
            f'<div class="ag-title">{_t(lg, "agr_titre_p3")}</div>'
            f'<table class="ag-lines"><tr>{entetes}</tr>'
            f'{_lignes(d)}</table>{_qj(20)}'
            f'<div class="ag-tot"><div class="ag-tot-g">'
            f'{_garanties(synthese, lg)}{_sav(synthese, lg)}'
            f'{non_inclus_html}</div>'
            f'<div class="ag-tot-d">{_totaux(d, lg)}</div></div>{_qj(20)}'
            f'{_formalites(synthese, lg)}{_note_et_clauses(d, lg)}'
            f'{_qj(30)}{cloture(ctx)}</div>')


def _note_et_clauses(d, lg):
    """ADEV67 (C-ADEV-044) — la note CLIENT (déjà échappée par le builder)
    et les clauses/CGV gelées (QJR668), comme les autres marchés ; rien
    quand ni l'une ni les autres n'existent (jamais un bloc vide)."""
    from ..clauses_cgv import bloc_clauses_html, cgv_imprimees
    note = (d.get("note_client") or "").strip()
    note_html = (f'<div class="ag-small" style="margin-top:6px;">'
                 f'<b>{_t(lg, "ci_note")}</b> : {note}</div>'
                 if note else "")
    # APDF13 — LES conditions générales (``cgv_imprimees``), comme les
    # autres marchés : une ligne compacte, jamais un bloc vide.
    cgv = cgv_imprimees(d)
    cgv_html = (f'<div class="ag-small" style="margin-top:6px;">'
                f'<b>{cgv["titre"]}</b> : '
                + " &middot; ".join(cgv["puces"]) + '</div>'
                if cgv["puces"] else "")
    clauses_html = bloc_clauses_html(
        d.get("clauses_cgv"), couleur_titre="#1A2B4A", couleur_texte="#334155",
        taille_pt="7", langue=lg)
    return note_html + cgv_html + clauses_html


# ── AGR311 — clôture de la page 3 (canon v6) ────────────────────────────────

#: Créneaux de l'échéancier (``PAYMENT_TERMS_BY_MODE['agricole']``, résolu
#: par le builder dans ``payment_terms``), dans l'ordre.
CRENEAUX = ("acompte", "materiel", "solde")


def _lien_signature(d):
    """Le lien TOKENISÉ de la proposition (QRP1), sinon None : un repli
    « /signer/<réf> » n'est pas un lien de signature, aucun QR n'est imprimé."""
    lien = ((d.get("links") or {}).get("signer") or "").strip()
    return lien if "/proposition/" in lien else None


def _libelle_option(lg, o):
    """AGQ11 — une option du kit SANS ligne chiffrée est nommée par son
    libellé structurel traduit ; une ligne saisie garde sa désignation."""
    cle = o.get("cle")
    if (cle and o.get("ligne_id") is None
            and f"agr_option_{cle}" in i18n_labels.LIBELLES):
        return _t(lg, f"agr_option_{cle}")
    return o.get("designation")


def _options_a_cocher(synthese, lg):
    options = [o for o in synthese.get("options_kit") or []
               if isinstance(o, dict) and o.get("designation")]
    if not options:
        return ""
    cases = []
    for o in options:
        prix = _mad(o.get("total_ttc"))
        # AGQ11 — jamais omise : supplément chiffré, sinon « prix sur devis ».
        supplement = (f'<b>+ {prix} MAD TTC</b>' if prix is not None
                      else f'<i>{_t(lg, "agr_prix_sur_devis")}</i>')
        cle_mention = f"agr_option_mention_{o.get('cle')}"
        mention = (f' <span class="ag-mq">{_t(lg, cle_mention)}</span>'
                   if o.get("mention") and cle_mention in i18n_labels.LIBELLES
                   else "")
        cases.append(f'<td class="ag-opt"><span class="ag-case"></span>'
                     f'{_libelle_option(lg, o)} {supplement}{mention}</td>')
    lignes = "".join(
        "<tr>" + "".join(cases[i:i + 2])
        + ("<td></td>" if len(cases[i:i + 2]) == 1 else "") + "</tr>"
        for i in range(0, len(cases), 2))
    return (f'<div class="ag-small">{_t(lg, "agr_options_kit")}</div>'
            f'<table class="ag-opts">{lignes}</table>')


def _echeancier(d, lg):
    termes = d.get("payment_terms") or {}
    tot = _num((d.get("totaux_all") or {}).get("ttc"))
    montants = None
    for branche in ("sans", "avec"):
        m = (d.get("montants_tranches") or {}).get(branche) or {}
        if tot is not None and _num(m.get("total")) is not None \
                and abs(_num(m.get("total")) - tot) < 0.005:
            montants = m
            break
    # AGNR66 — niveau 12 : un créneau coupé par la borne (``bornees``) reste
    # imprimé, à son % dérivé et à son montant borné (0 compris).
    bornees = ((montants or {}).get("bornees") or ()) \
        if not d.get("regles_0411_historique") else ()
    cles = [cle for cle in CRENEAUX if _num(termes.get(cle)) or cle in bornees]
    pcts = [_num(termes.get(cle)) for cle in cles]
    if not d.get("regles_echeancier_historique"):  # AGNR52 : % dérivé, dernier au reliquat (bloc C&I)
        pcts = _pcts_au_reliquat(pcts)
    cases = []
    for cle, pct in zip(cles, pcts):
        montant = _mad((montants or {}).get(cle)) if montants else None
        cases.append(f'<td><div class="ag-ech-l">'
                     f'{_t(lg, f"agr_creneau_{cle}")}</div>'
                     f'<div class="ag-ech-v">{_n(pct)} %'
                     + (f' · {montant} MAD' if montant else "")
                     + '</div></td>')
    if not cases:
        return ""
    # AGQ30 — l'acompte suit l'accord FDA quand le client demande l'aide
    # (accord AVANT travaux, D-AGR-6).
    fda = (f'<div class="ag-sig-h" style="margin:-2px 0 3px;">'
           f'{_t(lg, "agr_acompte_apres_fda")}</div>'
           if _num(termes.get("acompte")) else "")
    # T4-U1-009 — « Devis final » : le RIB du profil sous l'échéancier
    # (nouveaux rendus, clé ``rib_sous_echeancier`` du builder) ; sinon rien.
    from ..rib_devis_final import bloc_agricole
    return (f'<table class="ag-ech"><tr>{"".join(cases)}</tr></table>'
            f'{fda}{bloc_agricole(d, _t(lg, "res_virement"))}')


def cloture(ctx):
    """AGR311 — « Bon pour accord », options à cocher, date butoir ABSOLUE,
    QR « Scannez pour signer » (lien tokenisé seulement), échéancier. AUCUNE
    annexe de rétractation 31-08 : un achat d'exploitation n'est pas un achat
    « non professionnel » (art. 2) — question confiée au juriste."""
    d, synthese = ctx["d"], ctx["synthese"]
    lg = _langue(d)
    brand = ctx["ident"].get("brand_name") or ""
    client = theme.titlecase_name(d.get("client_full") or d.get("client_name"))
    validite = (_t(lg, "agr_valable", date=d.get("valid_until"))
                if d.get("valid_until") else "")
    lien = _lien_signature(d)
    qr_html = ""
    if lien:
        uri = theme.qr_data_uri(lien, logo=theme.logo_qr(d), front=(26, 43, 74))
        if uri:
            qr_html = (f'<td class="ag-qr"><img src="{uri}" alt="QR">'
                       f'<div>{_t(lg, "agr_scannez")}</div></td>')
    sig = (
        '<table class="ag-sigs"><tr>'
        f'<td class="ag-sig"><div class="ag-sig-w">{_t(lg, "agr_bpa_client")}'
        f'</div><div class="ag-sig-n">{client or ""}</div>'
        f'<div class="ag-sig-z"></div><div class="ag-sig-h">'
        f'{_t(lg, "agr_bpa_mention")}</div></td>'
        f'<td class="ag-sig"><div class="ag-sig-w">'
        f'{_t(lg, "agr_bpa_pour", societe=brand)}</div>'
        f'<div class="ag-sig-n">{_t(lg, "agr_bpa_cachet")}</div>'
        f'<div class="ag-sig-z"></div><div class="ag-sig-h">'
        f'{_t(lg, "bpa_date")}</div></td>'
        f'{qr_html}</tr></table>')
    # ERR-APDF-AGRICOLE-BANDE-LEGALE (D-APDF-1) — la bande légale du vendeur
    # (raison sociale, forme, capital, RC, ICE) : LA composition partagée des
    # autres familles (``premium_base.bande_legale``), sous la signature.
    from ..premium_base import bande_legale
    legal = bande_legale(d, ctx["ident"])
    legal_html = (f'<div class="ag-legal" style="margin-top:6px;font-size:6.8pt;'
                  f'line-height:1.35;color:{ctx.get("C", theme.C)["muted"]};">{legal}</div>'
                  if legal else "")
    return (f'<div class="ag-accord"><div class="ag-accord-hd">'
            f'<span class="ag-accord-t">{_t(lg, "bon_pour_accord")}</span>'
            f'<span class="ag-accord-v">{validite}</span></div>'
            f'{_options_a_cocher(synthese, lg)}{_echeancier(d, lg)}{sig}'
            f'{legal_html}</div>')


# ── AGR319 — annexe « Note de calcul du kit de pompage » (dossier FDA) ─────

#: Composantes de la HMT (contrat AGR2 › ``hmt.composantes``), dans l'ordre.
COMPOSANTES_HMT = ("niveau_dynamique_m", "denivele_m", "pertes_lineaires_m",
                   "pertes_singulieres_m", "pression_service_m")


def _ligne_role(d, role):
    for it in _items(d):
        if it.get("role_pompage") == role:
            return it
    return None


def _equipement_annexe(d, synthese, lg):
    lignes = []
    champ = synthese.get("champ") or {}
    kwc, nb = _n(champ.get("kwc"), 2), _n(champ.get("nb_panneaux"), 0)
    if kwc is not None and nb is not None:
        lignes.append(_t(lg, "agr_annexe_champ", kwc=kwc, n=nb))
    for role in ("pompe", "variateur_pompage"):
        it = _ligne_role(d, role)
        if it is None:
            continue
        texte = it.get("designation") or ""
        marque = (it.get("marque") or "").strip()
        if marque:
            texte += f" — {marque}"
        mois = it.get("garantie_mois")
        if isinstance(mois, int) and not isinstance(mois, bool) and mois > 0:
            texte += " · " + _t(lg, "agr_annexe_garantie",
                                duree=_duree(lg, mois))
        lignes.append(texte)
    if not lignes:
        lignes.append(_t(lg, "agr_annexe_omis"))
    return "".join(f'<div class="ag-li">{l}</div>' for l in lignes)


def _hmt_annexe(d, synthese, lg, nom_societe):
    etude = d.get("etude") or {}
    hmt = _n((synthese.get("eau") or {}).get("hmt_m"))
    if hmt is None:
        return f'<div class="ag-omis">{_t(lg, "agr_annexe_omis")}</div>'
    comp = etude.get("hmt_composantes") or {}
    lignes = "".join(
        f'<tr><td>{_t(lg, f"agr_comp_{c}")}</td>'
        f'<td class="r">{_n(comp.get(c), 2)} m</td></tr>'
        for c in COMPOSANTES_HMT if _n(comp.get(c), 2) is not None)
    prov = (synthese.get("provenance") or {}).get("hmt_m")
    phrase = ""
    # Une HMT CALCULÉE se lit par ses composantes ci-dessus ; seule une HMT
    # mesurée ou déclarée porte une phrase de provenance (jamais « à
    # confirmer » plaqué sur un calcul).
    cle = mentions.cle_provenance(prov)
    if cle:
        phrase = _t(lg, "agr_annexe_provenance",
                    phrase=mentions.phrase_provenance(
                        cle, lg, date=prov.get("date"),
                        nom_societe=nom_societe))
    # AGQ31 — une HMT SAISIE (aucune composante) le dit, jamais un calcul.
    if not lignes and (etude.get("hmt") or {}).get("source") == "saisie":
        phrase = phrase or _t(lg, "agr_annexe_hmt_saisie")
    return (f'<div class="ag-small"><b>{_t(lg, "agr_annexe_hmt", hmt=hmt)}'
            f'</b></div>'
            + (f'<table class="ag-tbl">{lignes}</table>' if lignes else "")
            + (f'<div class="ag-note">{phrase}</div>' if phrase else ""))


def _debit_et_mois_annexe(d, synthese, lg):
    etude = d.get("etude") or {}
    conception = etude.get("conception") or {}
    q = _n(conception.get("debit_conception_m3h"))
    blocs = []
    try:
        mois = int(conception.get("mois_critique"))
        mois_txt = _t(lg, f"agr_mois_{mois}") if 1 <= mois <= 12 else None
    except (TypeError, ValueError):
        mois_txt = None
    if q is not None and mois_txt:
        blocs.append(f'<div class="ag-small">'
                     f'{_t(lg, "agr_annexe_debit_conception", q=q, mois=mois_txt)}'
                     f'</div>')
    serie = (etude.get("production") or {}).get("m3_jour_mois")
    if isinstance(serie, (list, tuple)) and len(serie) == 12 and all(
            _num(v) is not None for v in serie):
        entetes = "".join(f'<td class="r"><b>{_t(lg, f"agr_moisc_{i}")}</b>'
                          f'</td>' for i in range(1, 13))
        # AGQ31 — besoin / livré / couverture par mois, LUS (synthèse AGR304,
        # ``couverture_pct_mois`` du moteur) ; une ligne absente est omise.
        bvl = (synthese.get("besoin_vs_livre") or {}).get("mois") or []
        besoin = [m.get("besoin_m3_jour") for m in bvl if isinstance(m, dict)]
        couv = etude.get("couverture_pct_mois")
        rangs = [("agr_annexe_ligne_livre", serie, 1)]
        if len(besoin) == 12 and all(_num(v) is not None for v in besoin):
            rangs.insert(0, ("agr_annexe_ligne_besoin", besoin, 1))
        if isinstance(couv, (list, tuple)) and len(couv) == 12:
            rangs.append(("agr_annexe_ligne_couverture", couv, 0))
        corps_tbl = "".join(
            f'<tr><td>{_t(lg, cle)}</td>' + "".join(
                f'<td class="r">{_n(v, dec) if _num(v) is not None else "—"}'
                f'{" %" if cle.endswith("couverture") and _num(v) is not None else ""}</td>'
                for v in valeurs) + '</tr>'
            for cle, valeurs, dec in rangs)
        titre = ("agr_annexe_besoin_livre_mois" if len(rangs) > 1
                 else "agr_annexe_m3_mois")
        blocs.append(f'<div class="ag-small" style="margin-top:4px;">'
                     f'{_t(lg, titre)}</div>'
                     f'<table class="ag-tbl"><tr><td></td>{entetes}</tr>'
                     f'{corps_tbl}</table>')
    if not blocs:
        return f'<div class="ag-omis">{_t(lg, "agr_annexe_omis")}</div>'
    return "".join(blocs)


def _texte_hyp(h, champ, lg, repli):
    """AGQ12 (C-AGQ-011) — texte CLIENT ``champ`` (``libelle`` ou
    ``source_client``) en langue ``lg`` : servi par le payload, sinon lu dans
    la table du noyau par sa clé (devis d'hier sans ces champs), sinon
    ``repli``. Jamais ``source`` (trace interne : chemins, décisions)."""
    textes = h.get(champ)
    if not isinstance(textes, dict):
        try:
            textes = getattr(hypotheses_noyau.hypothese(h.get("cle")), champ)
        except KeyError:
            textes = {}
    return textes.get(lg) or textes.get("fr") or repli


def _valeur_hyp(valeur):
    """AGQ12 — une plage s'imprime « 1,2 – 1,5 », une liste « 0,75, 1,1, … »."""
    if isinstance(valeur, dict) and "min" in valeur:
        return f'{_n(valeur.get("min"), 3)} – {_n(valeur.get("max"), 3)}'
    if isinstance(valeur, (list, tuple)):
        return ", ".join(str(_n(v, 3)) for v in valeur)
    if _num(valeur) is not None:
        return _n(valeur, 3)
    return theme._esc(valeur if valeur is not None else "")


def _hypotheses_annexe(d, lg):
    hyps = [h for h in ((d.get("etude") or {}).get("hypotheses_pompage")
                        or []) if isinstance(h, dict) and h.get("cle")]
    if not hyps:
        return f'<div class="ag-omis">{_t(lg, "agr_annexe_omis")}</div>'
    lignes = [f'<tr><th>{_t(lg, "agr_annexe_hyp_libelle")}</th>'
              f'<th class="r">{_t(lg, "agr_annexe_hyp_valeur")}</th>'
              f'<th>{_t(lg, "agr_annexe_hyp_source")}</th></tr>']
    for h in hyps:
        # AGQ12 — libellé et source lisibles par le client ; une estimation
        # reste marquée « EST. » ; jamais la clé brute ni la trace interne.
        libelle = theme._esc(_texte_hyp(
            h, "libelle", lg, str(h["cle"]).replace("_", " ")))
        source = theme._esc(_texte_hyp(h, "source_client", lg, ""))
        if h.get("statut") in ("estimation", "EST.") or not source:
            source = _t(lg, "agr_annexe_est") + (f" — {source}" if source else "")
        lignes.append(f'<tr><td>{libelle}</td>'
                      f'<td class="r">{_valeur_hyp(h.get("valeur"))}</td>'
                      f'<td>{source}</td></tr>')
    return f'<table class="ag-tbl">{"".join(lignes)}</table>'


def _fiches_annexe(d, lg):
    fiches = []
    # Au plus six fiches, 220 caractères chacune : l'annexe tient sur UNE page.
    for it in _items(d):
        if len(fiches) >= 6:
            break
        description = (it.get("description") or "").strip()
        if not description:
            continue
        marque = (it.get("marque") or "").strip()
        titre = it.get("designation") or ""
        if marque:
            titre += f" — {marque}"
        fiches.append(f'<div class="ag-li"><b>{titre}</b> : '
                      # AMOT46 — troncature sur le texte BRUT, au mot.
                      f'{tronquer_au_mot(description, 220)}</div>')
    if not fiches:
        return f'<div class="ag-omis">{_t(lg, "agr_annexe_omis")}</div>'
    return "".join(fiches)


def _references_annexe(d, lg):
    refs = [r for r in d.get("references_pompage") or []
            if isinstance(r, dict) and r.get("titre")]
    if not refs:
        # AGQ32 — aucune référence : aucune phrase (la section est omise).
        return ""
    return "".join(
        f'<div class="ag-li">{theme._esc(r.get("titre"))}'
        + (f' — {theme._esc(r.get("ville"))}' if r.get("ville") else "")
        + (f' ({theme._esc(r.get("mise_en_service"))})'
           if r.get("mise_en_service") else "")
        + '</div>' for r in refs)


def _lis(lignes):
    return "".join(f'<div class="ag-li">{l}</div>' for l in lignes)


def _site_et_besoin_annexe(d, lg):
    """AGQ31 — site, cultures/surface/irrigation déclarées, nature du besoin
    (déclaré ou FAO-56 avec sa source ET0), source d'ensoleillement : LUS."""
    etude = d.get("etude") or {}
    lignes = []
    loc = ((etude.get("entrees_resolues") or {}).get("localisation") or {})
    loc = loc.get("valeur") if isinstance(loc, dict) else None
    # Rejeu live AGQ41 — la ville PERSISTÉE par le moteur (``ville_calcul``),
    # repli sur une localisation servie (aperçu, données de test).
    if not isinstance(loc, dict):
        loc = etude.get("localisation") if isinstance(
            etude.get("localisation"), dict) else {}
    # ``ville_calcul`` est servie en objet {ville, reference} (vu au rejeu
    # live du 24/10 : « Site : {'ville': …} » imprimé tel quel).
    vc = etude.get("ville_calcul")
    if isinstance(vc, dict):
        vc = vc.get("ville") or vc.get("reference")
    ville = vc or loc.get("ville")
    if ville:
        lignes.append(_t(lg, "agr_annexe_site", ville=theme._esc(str(ville))))
    cultures = [c for c in ((etude.get("besoin") or {}).get("cultures") or [])
                if isinstance(c, dict) and c.get("culture")]
    if cultures:
        parts = []
        for c in cultures:
            txt = theme._esc(str(c["culture"]))
            if _n(c.get("surface_ha"), 2) is not None:
                txt += f' · {_n(c.get("surface_ha"), 2)} ha'
            if c.get("irrigation"):
                txt += f' · {theme._esc(str(c["irrigation"]))}'
            parts.append(txt)
        lignes.append(_t(lg, "agr_annexe_cultures", liste="; ".join(parts)))
    mensuel = etude.get("besoin_mensuel") or {}
    if mensuel.get("nature") == "declare":
        lignes.append(_t(lg, "agr_annexe_besoin_declare"))
    elif mensuel.get("nature") == "debit_souhaite":
        # Rejeu live AGQ41 (D-AGQ-1) — jamais « FAO-56 » pour un besoin issu
        # du débit souhaité déclaré.
        lignes.append(_t(lg, "agr_annexe_besoin_debit_souhaite"))
    elif mensuel.get("nature"):
        et0 = mensuel.get("source_et0")
        lignes.append(_t(lg, "agr_annexe_besoin_fao56", et0=theme._esc(str(et0))
                         if et0 else _t(lg, "agr_annexe_est")))
    src = (etude.get("production") or {}).get("source_irradiation")
    if src:
        lignes.append(_t(lg, "agr_annexe_irradiation_pvgis" if src == "pvgis"
                         else "agr_annexe_irradiation_repli"))
    return _lis(lignes) if lignes else f'<div class="ag-omis">{_t(lg, "agr_annexe_omis")}</div>'


def _dimensionnement_annexe(d, synthese, lg):
    """AGQ31 — calage de la pompe, chaînes PV contre l'entrée du variateur
    (série × parallèle, Voc froid, Vmp chaud), point de fonctionnement, et la
    phrase qui distingue débit de conception et débit livré : LUS."""
    etude = d.get("etude") or {}
    lignes = []
    calage = _n((etude.get("source") or {}).get("profondeur_calage_m"))
    if calage is not None:
        lignes.append(_t(lg, "agr_annexe_calage", m=calage))
    ch = (etude.get("champ") or {}).get("chaines") or {}
    nom = theme._esc(str((etude.get("variateur") or {}).get("nom") or ""))
    if ch.get("verifiable") and _n(ch.get("serie"), 0) is not None:
        lignes.append(_t(lg, "agr_annexe_chaines", serie=_n(ch.get("serie"), 0),
                         paralleles=_n(ch.get("paralleles"), 0),
                         voc=_n(ch.get("voc_froid_v"), 0),
                         vmp=_n(ch.get("vmp_chaud_v"), 0),
                         variateur=nom or _t(lg, "agr_annexe_omis")))
    elif ch.get("motif"):
        lignes.append(_t(lg, "agr_annexe_chaines_non_verifiees",
                         motif=theme._esc(str(ch["motif"]))))
    pt = (synthese.get("point_fonctionnement") or {}).get("point") or {}
    if _n(pt.get("debit_m3h")) is not None and _n(pt.get("hmt_m")) is not None:
        lignes.append(_t(lg, "agr_annexe_point", q=_n(pt.get("debit_m3h")),
                         hmt=_n(pt.get("hmt_m"))))
    lignes.append(_t(lg, "agr_annexe_debits_explique"))
    return _lis(lignes)


def _garanties_et_cartouche_annexe(d, synthese, lg, nom_societe):
    """AGQ31 — garanties par composant (lues sur les lignes, AGR305) et le
    cartouche « Étude réalisée par … le … »."""
    # Même libellé TRADUIT que la page 3 (``_libelle_garantie``) : plus de
    # libellé français brut ni de durée répétée dans l'annexe (rejeu 24/10).
    gars = [_libelle_garantie(lg, g) for g in synthese.get("garanties") or []
            if isinstance(g, dict) and g.get("libelle")]
    html = (f'<div class="ag-li">{_t(lg, "agr_annexe_garanties", liste="; ".join(gars))}'
            f'</div>' if gars else "")
    return html + (f'<div class="ag-note">{_t(lg, "agr_annexe_cartouche", societe=theme._esc(str(nom_societe or "")), date=theme._esc(str(d.get("date") or "")))}</div>')


def page_annexe_note_calcul(ctx):
    """AGR319 — annexe rendue SEULEMENT sur ``include_note_calcul`` : kWc et
    panneaux, pompe et variateur (marque, garantie), HMT retenue et ses
    composantes avec provenance, débit de conception, m³/jour par mois,
    hypothèses et leurs sources (ou EST.), fiches produits, références de la
    société. JAMAIS un montant d'aide, jamais ``prix_achat``."""
    d, synthese = ctx["d"], ctx["synthese"]
    lg = _langue(d)
    sec = '<div class="ag-sec">{}</div>'.format
    refs = _references_annexe(d, lg)
    refs_html = (f'{sec(_t(lg, "agr_annexe_references"))}'
                 f'<div class="ag-box">{refs}</div>' if refs else "")
    return (f'<div class="ag-pad">'
            f'<div class="ag-kicker">{_t(lg, "agr_annexe_kicker")}</div>'
            f'<div class="ag-title">{_t(lg, "agr_annexe_titre")}</div>'
            f'{sec(_t(lg, "agr_annexe_equipement"))}'
            f'<div class="ag-box">{_equipement_annexe(d, synthese, lg)}'
            f'{_garanties_et_cartouche_annexe(d, synthese, lg, ctx["nom_societe"])}</div>'
            f'{sec(_t(lg, "agr_annexe_site_titre"))}'
            f'<div class="ag-box ag-small">{_site_et_besoin_annexe(d, lg)}</div>'
            f'{sec(_t(lg, "agr_entree_hmt_m"))}'
            f'<div class="ag-box">'
            f'{_hmt_annexe(d, synthese, lg, ctx["nom_societe"])}</div>'
            f'{sec(_t(lg, "agr_debit"))}'
            f'<div class="ag-box">{_debit_et_mois_annexe(d, synthese, lg)}'
            f'</div>'
            f'{sec(_t(lg, "agr_annexe_dimensionnement_titre"))}'
            f'<div class="ag-box ag-small">'
            f'{_dimensionnement_annexe(d, synthese, lg)}</div>'
            f'{sec(_t(lg, "agr_annexe_hypotheses"))}'
            f'<div class="ag-box">{_hypotheses_annexe(d, lg)}</div>'
            f'{sec(_t(lg, "agr_annexe_fiches"))}'
            f'<div class="ag-box">{_fiches_annexe(d, lg)}</div>'
            f'{refs_html}</div>')


# ── assemblage ──────────────────────────────────────────────────────────────

def densite_compacte(d) -> int:
    """Densité de la page 3 : 0 aérée, 1 resserrée (≥ 9 lignes affichées, ou
    ≥ 12 lignes + options), 2 serrée (≥ 16 lignes + options)."""
    lignes = len(_items(d)) + len(d.get("lignes_structure") or [])
    options = len((d.get("synthese") or {}).get("options_kit") or [])
    if i18n_labels.est_rtl(_langue(d)):
        # AGR314 — la police arabe a des lignes plus hautes : on resserre
        # plus tôt (mesuré : 12 lignes + 8 options à ~275 mm sur 284).
        seuils = (7, 9, 13)
    else:
        seuils = (9, 12, 16)
    if lignes + options >= seuils[2]:
        return 2
    return 1 if lignes >= seuils[0] or lignes + options >= seuils[1] else 0


def build_ctx(d):
    ident = theme.company_identity(d)
    return {
        "d": d,
        "synthese": d.get("synthese") or {},
        "C": theme.C,
        "fonts": {"display": theme.FONT_DISPLAY, "serif": theme.FONT_SERIF,
                  "sans": theme.FONT_SANS},
        "ident": ident,
        "nom_societe": (d.get("entreprise") or {}).get("nom"),
        # R3 — logo de la page 1 (fond clair) : société, sinon TAQINOR couleur.
        "logo_clair": theme.logo_imprime_b64(d, sombre=False),
        # AMOT37 — le renderer peut IMPOSER une densité plus serrée quand
        # le contenu déborde de la bande de pied.
        "compact": max(densite_compacte(d), int(d.get("_compact_min") or 0)),
    }


def build_html(d: dict, elastic: dict | None = None) -> str:
    """``elastic`` : {numéro de page: mm de vide MESURÉ à répartir sur les
    joints ``.qj``} (second passage du renderer) ; None → joints inertes."""
    from ..residential.render import _apply_elastic

    ctx = build_ctx(d)
    pages = [page1(ctx), page2(ctx), page3(ctx)]
    # AGR319 — +1 page SEULEMENT sur l'option explicite ``include_note_calcul``.
    if d.get("include_note_calcul"):
        pages.append(page_annexe_note_calcul(ctx))
    total = len(pages)
    elastic = elastic or {}
    body = "".join(
        '<div class="page">'
        + _apply_elastic(inner, float(elastic.get(n, 0.0)))
        + theme.page_footer(d, ctx["ident"], total_pages=total,
                            traduire=True).replace("{page}", str(n))
        + '</div>'
        for n, inner in enumerate(pages, start=1))
    langue = _langue(d)
    # AGR314 — même traitement de langue que le une-page legacy
    # (``_attributs_langue_html``) : ``lang`` + ``dir="rtl"`` en arabe, d'où
    # WeasyPrint tire l'alignement à droite et l'ordre miroir des tableaux ;
    # la police arabe vendorisée s'applique à tout le document arabe.
    if langue == "fr":
        racine = "<html>"
    else:
        racine = (f'<html lang="{langue}" '
                  f'dir="{i18n_labels.direction(langue)}">')
    # APDF6 — LA CSS arabe partagée (police système, letter-spacing 0) ;
    # ``theme.css_langue`` porte déjà la part « libellés ».
    from ..premium_base import css_arabe as _css_arabe_partagee
    # AGQ13 — le SVG porteur de légendes HTML est un bloc (aucun jeu de
    # ligne de base sous le dessin : les positions en % tombent juste).
    css_arabe = (_css_arabe_partagee(libelles=True, document=True)
                 + ".ag-sch svg{display:block;}"
                 if i18n_labels.est_rtl(langue) else "")
    return (f"<!doctype html>{racine}<head><meta charset='utf-8'>"
            f"<style>{theme.base_css()}{theme.css_langue(d)}"
            f"{_css(ctx['C'], ctx['fonts'], ctx['compact'])}{css_arabe}"
            f"</style></head><body>{body}</body></html>")

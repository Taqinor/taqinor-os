# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""v2 PROTOTYPE charts (matplotlib -> transparent PNG data-URIs).

v3 elevation: calmer, more premium styling — restrained palette, hairline
grids, no chartjunk, generous breathing room, brand-coloured accents.
"""
from __future__ import annotations
import base64
import io
import os
import tempfile

os.environ.setdefault("MPLCONFIGDIR", tempfile.gettempdir())
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

NAVY = "#1A2B4A"
GOLD = "#F5A623"
GREEN = "#16A34A"
GREY = "#D7DEE8"
GREY_2 = "#AEB8C7"
INK = "#1f2937"
MUTED = "#7A8699"
GRID = "#EEF1F6"
# CJ2b — or ASSOMBRI pour les chiffres d'économie écrits sur le graphe mensuel.
# Le GOLD des barres (#F5A623) est trop clair pour du texte de 5 pt à
# l'impression ; ce ton reste de la même famille et passe le contraste.
ECO_INK = "#B4770F"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 8,
    "text.color": INK,
    "axes.edgecolor": "#D8DEE8",
    "axes.linewidth": 0.8,
    "xtick.color": MUTED,
    "ytick.color": MUTED,
    "axes.titlecolor": NAVY,
})

def _langue_image(data) -> str:
    """Langue des TEXTES DESSINÉS dans les images matplotlib : celle du
    document. Matplotlib ne met pas l'arabe en forme (lettres non liées, sens
    inversé) : ``_t`` / ``_mois`` passent le texte arabe par
    ``arabe_image.mettre_en_forme`` (ERR-PDF-AR-RESIDENTIEL-ANGLAIS)."""
    from . import theme
    return theme.langue_doc(data)


def _ar(txt: str, langue: str = "fr") -> str:
    """Texte prêt à dessiner : mis en forme si la langue est l'arabe."""
    if langue != "ar":
        return txt
    from . import arabe_image
    return arabe_image.mettre_en_forme(txt)


def _t(cle: str, langue: str = "fr", **valeurs) -> str:
    from .. import i18n_labels
    txt = i18n_labels.libelle(cle, langue)
    return _ar(txt.format(**valeurs) if valeurs else txt, langue)


def _mois(langue: str = "fr") -> list:
    from .. import i18n_labels
    return [_ar(m, langue)
            for m in i18n_labels.libelle("rpdf_ch_mois", langue).split(",")]


def _milliers(v, langue: str = "fr") -> str:
    """Entier groupé par milliers : espace en fr, virgule en en."""
    return f"{int(v):,}".replace(",", "," if langue == "en" else " ")


def _uri(fig, dpi=210) -> str:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=dpi, transparent=True,
                bbox_inches="tight", pad_inches=0.05)
    plt.close(fig)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def _clean(ax, keep_bottom=True):
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.spines["bottom"].set_visible(keep_bottom)
    ax.spines["bottom"].set_color("#D8DEE8")
    ax.tick_params(length=0)
    ax.grid(axis="y", color=GRID, linewidth=0.9)
    ax.set_axisbelow(True)


#: Suffixe historique de la note du graphe mensuel (facture d'hiver seule).
VARIATION_ESTIMEE = "variation mensuelle estimée"


def note_variation_mensuelle(data: dict):
    """AGNR6 (D-AGNR-1 option (a)) — suffixe de la note du graphe mensuel, ou
    ``None`` quand la variation mensuelle est mesurée
    (``factures_mensuelles_estimation`` faux).

    Source ``facture_hiver_ete`` (deux factures répétées en marches) : le
    libellé client ``res_estimation_deux_factures`` du catalogue, via
    ``theme.libelle_doc`` — jamais « réelles ». Autre source estimée (facture
    d'hiver seule) : :data:`VARIATION_ESTIMEE`, inchangé. L'image matplotlib
    ne met pas l'arabe en forme : un document RTL passe par ``_ar``
    (mise en forme maison), comme le reste de ce graphe."""
    if not data.get("factures_mensuelles_estimation"):
        return None
    if data.get("source_consommation") != "facture_hiver_ete":
        return _t("rpdf_ch_variation_estimee", _langue_image(data))
    from . import theme
    from .. import i18n_labels
    fr = i18n_labels.libelle("res_estimation_deux_factures", "fr")
    if i18n_labels.est_rtl(theme.langue_doc(data)):
        return _ar(i18n_labels.libelle("res_estimation_deux_factures", "ar"),
                   "ar")
    return theme.libelle_doc(data, "res_estimation_deux_factures", fr)


def bill_before_after(bills_before, bills_after, economies=None,
                      variation_estimee=False, w=6.6, h=2.0,
                      langue="fr") -> str:
    """QRES19 — barres APPARIÉES (gris|or côte à côte) : la superposition
    pouvait se lire comme un empilement. L'axe Y est étiqueté MAD.

    CJ2b (ORDRE FONDATEUR, 21/08/2026) — ``economies`` : les douze économies
    MAD du mois, ÉCRITES au-dessus de chaque paire de barres. C'est le « annual
    saving chart (per month) » que le fondateur redemande : il vivait déjà dans
    l'écart entre les deux barres, sans qu'un seul chiffre soit lisible.

    L'appelant passe l'écart RÉELLEMENT dessiné (``before − after``, cf.
    ``renderer.synthese_economies``) : les nombres imprimés ne peuvent donc pas
    contredire les barres qu'ils surmontent. ``economies=None`` ⇒ rendu
    strictement identique à avant CJ2b (aucun devis existant ne bouge).

    L'ancienne étiquette « −X % » du mois de pointe est REMPLACÉE par cette
    série : elle occupait exactement la place des chiffres et le même
    pourcentage figure déjà en grand sur la couverture (``pct_cut``).
    """
    import numpy as np
    x = np.arange(12)
    fig, ax = plt.subplots(figsize=(w, h))
    bw = 0.34
    grey = "#BFC9D6"          # ~12 % plus sombre que l'ancien gris (netteté)
    for xi, (b, a) in enumerate(zip(bills_before, bills_after)):
        ax.bar(xi - 0.19, b, bw, color=grey, edgecolor="none", zorder=2)
        ax.bar(xi + 0.19, a, bw, color=GOLD, edgecolor="none", zorder=3)
    ymax = max(list(bills_before) + [1])
    # Douze nombres à écrire au-dessus des barres : il leur faut plus de ciel
    # que l'unique étiquette « −X % » d'avant (1,22 → 1,30). La HAUTEUR de
    # l'image ne change pas (``h`` inchangé, CSS ``height:33.5mm`` inchangé) —
    # seule l'échelle interne respire, donc la pagination du document non plus.
    _eco = list(economies) if economies else []
    ax.set_ylim(0, ymax * (1.30 if len(_eco) == 12 else 1.22))
    if len(_eco) == 12:
        for xi, (b, eco) in enumerate(zip(bills_before, _eco)):
            valeur = round(float(eco))
            if valeur <= 0:
                continue      # aucun gain ce mois-là : on n'écrit rien
            # 7,6 pt DANS la figure ⇒ ≈ 5 pt une fois l'image ramenée à
            # 33,5 mm de haut par le CSS (facteur 0,66) : lisible à
            # l'impression, ce que 6 pt ne serait pas.
            ax.annotate(_milliers(valeur, langue), (xi, b),
                        textcoords="offset points", xytext=(0, 4),
                        ha="center", fontsize=7.6, color=ECO_INK,
                        fontweight="bold", zorder=4)
        # La légende de cette troisième série vit DANS l'image, pas dans
        # l'en-tête HTML de la carte : cet en-tête est une rangée flex déjà
        # pleine (titre + deux pastilles), et RENDERING_NOTES.md rappelle que
        # WeasyPrint gère mal ces rangées. Une ligne de plus la ferait passer
        # à deux lignes et pousserait toute la couverture — alors qu'ici elle
        # ne coûte rien : l'image reste haute de 33,5 mm par le CSS.
        note = _t("rpdf_ch_eco_mois", langue)
        if variation_estimee:
            # Motif Z2 — le NIVEAU vient d'une facture réellement payée, mais
            # la variation d'un mois à l'autre est une hypothèse tant que le
            # client n'a pas donné douze points. On le dit, on ne le tait pas.
            # AGNR6 — un texte (``note_variation_mensuelle``) nomme la source.
            suite = (variation_estimee if isinstance(variation_estimee, str)
                     else _t("rpdf_ch_variation_estimee", langue))
            # Arabe : textes déjà en ordre visuel, la note se lit de droite
            # à gauche — la suite se place donc à GAUCHE de la note.
            note = (suite + "  ·  " + note if langue == "ar"
                    else note + "  ·  " + suite)
        ax.text(1.0, 1.03, note, transform=ax.transAxes, fontsize=7,
                color=ECO_INK, ha="right", va="bottom", fontweight="bold")
    else:
        # Repli historique : étiquette « −X % » sur le mois de pointe.
        peak = int(np.argmax(bills_before))
        pb, pa = bills_before[peak], bills_after[peak]
        if pb > 0 and pa < pb:
            cut = round((1 - pa / pb) * 100)
            ax.annotate(f"−{cut} %", (peak, pb), textcoords="offset points",
                        xytext=(0, 4), ha="center", fontsize=8.2, color=GOLD,
                        fontweight="bold")
    ax.set_xticks(x); ax.set_xticklabels(_mois(langue), fontsize=7.5, color=MUTED)
    ax.tick_params(axis="y", labelsize=7, colors=MUTED)
    ax.yaxis.set_major_formatter(
        plt.FuncFormatter(lambda v, _: _milliers(v, langue)))
    ax.text(0.0, 1.03, "MAD", transform=ax.transAxes, fontsize=7,
            color=MUTED, ha="left", va="bottom")
    _clean(ax)
    ax.margins(x=0.02)
    # No in-chart legend — the card header already labels the two series, so the
    # plot stays clean and gets the full height.
    fig.tight_layout()
    return _uri(fig)


def production_mensuelle(valeurs, w=10.0, h=1.05, langue="fr") -> str:
    """PRODMOIS — production solaire MOIS PAR MOIS (12 barres, kWh).

    ``valeurs`` = les douze productibles mensuels RÉELS du devis, dérivés par
    ``quote_engine.productible.production_mensuelle`` (production annuelle du
    devis distribuée sur les poids GHI Maroc) — EXACTEMENT la série que
    ``public_views._monthly_production`` sert à la proposition en ligne. Le
    graphe ne calcule rien : il DESSINE ce qu'on lui passe.

    Série absente ou incomplète ⇒ '' : l'appelant omet alors la carte entière
    (discipline « barre manquante = carte omise », jamais douze barres
    fabriquées).

    Ratio volontairement plat (~9,5:1) : rendue à 19 mm de haut par le CSS,
    l'image occupe toute la largeur utile de la page sans coûter la hauteur
    d'un vrai graphe — c'est ce qui la laisse tenir dans le budget de
    pagination de la page « détail ».
    """
    valeurs = list(valeurs or [])
    if len(valeurs) != 12 or not any(v > 0 for v in valeurs):
        return ""
    import numpy as np
    x = np.arange(12)
    fig, ax = plt.subplots(figsize=(w, h))
    ax.bar(x, valeurs, 0.62, color=GOLD, edgecolor="none", zorder=2)
    ax.set_ylim(0, max(valeurs) * 1.18)
    ax.set_xticks(x)
    ax.set_xticklabels(_mois(langue), fontsize=8, color=MUTED)
    ax.tick_params(axis="y", labelsize=7.5, colors=MUTED)
    ax.yaxis.set_major_formatter(
        plt.FuncFormatter(lambda v, _: _milliers(v, langue)))
    ax.text(0.0, 1.04, "kWh", transform=ax.transAxes, fontsize=7.5,
            color=MUTED, ha="left", va="bottom")
    # Le titre vit DANS l'image (comme la note du graphe des factures) : une
    # ligne de titre HTML au-dessus coûterait ~4 mm au budget de la page.
    ax.text(1.0, 1.04, _t("rpdf_ch_prod_titre", langue),
            transform=ax.transAxes, fontsize=8.5, color=NAVY, ha="right",
            va="bottom", fontweight="bold")
    _clean(ax)
    ax.margins(x=0.012)
    fig.tight_layout()
    return _uri(fig)


def coverage_donut(pct, w=1.95, h=1.95, langue="fr") -> str:
    pct = max(0, min(100, int(round(pct))))
    fig, ax = plt.subplots(figsize=(w, h))
    # QRES21 — anneau +25 % plus épais, piste résiduelle légèrement teintée
    # navy : l'anneau se lit mieux à taille imprimée.
    ax.pie([pct, 100 - pct], colors=[GOLD, "#DEE4ED"], startangle=90,
           counterclock=False,
           wedgeprops=dict(width=0.32, edgecolor="white", linewidth=1.4))
    # Typographie française : espace fine avant le %.
    ax.text(0, 0.08, f"{pct}%" if langue == "en" else f"{pct} %", ha="center", va="center",
            fontsize=22, color=NAVY, fontweight="bold")
    ax.text(0, -0.32, _t("rpdf_ch_couverture", langue), ha="center", va="center",
            fontsize=8.5, color=MUTED)
    ax.set(aspect="equal")
    return _uri(fig)


def payback_curve(total_sans, total_avec, eco_s, eco_a, roi_s, roi_a,
                  w=6.9, h=2.35, cashflow_sans=None, cashflow_avec=None,
                  deux=True, avec_ok=True,
                  libelle_avec="Avec batterie", langue="fr") -> str:
    import numpy as np
    years = np.arange(0, 26)
    # QX39 — quand le cumul du cashflow 25 ans réel est fourni (dégradation
    # panneau + escalade tarifaire + rendement batterie + remplacement
    # onduleur), on le TRACE tel quel (la courbe cesse d'impliquer des économies
    # plates sur 25 ans). Repli : ancienne droite linéaire éco × année.
    if cashflow_sans and cashflow_avec and len(cashflow_sans) >= 25:
        cs = np.array([-total_sans / 1000]
                      + [v / 1000 for v in cashflow_sans[:25]])
        ca = np.array([-total_avec / 1000]
                      + [v / 1000 for v in cashflow_avec[:25]])
    else:
        cs = np.array([(-total_sans + eco_s * y) / 1000 for y in years])
        ca = np.array([(-total_avec + eco_a * y) / 1000 for y in years])

    # QRES3 — un devis MONO-option ne trace qu'UNE courbe (celle de l'option
    # réelle) : plus de scénario « Avec batterie » fantôme ni de double
    # étiquette « rentabilisé » qui se chevauchent sur un devis réseau seul.
    if deux:
        series = [(cs, NAVY, _t("rpdf_ch_sans_batterie", langue), roi_s, 13),
                  (ca, GOLD, _ar(libelle_avec, langue), roi_a, -24)]
        fill_curve = ca
    else:
        one = (ca, GOLD, None, roi_a, 13) if avec_ok else (cs, NAVY, None, roi_s, 13)
        series = [one]
        fill_curve = one[0]

    fig, ax = plt.subplots(figsize=(w, h))

    # QRES20 — la courbe raconte le REMBOURSEMENT : zone d'investissement
    # (sous zéro) lavée de bleu, zone de gain (au-dessus) lavée d'or, ligne de
    # zéro = « seuil de rentabilité » nommé, et le point de bascule posé SUR
    # le franchissement du zéro (là où l'œil cherche le moment du payback).
    ax.fill_between(years, fill_curve, 0, where=(fill_curve > 0), color=GOLD,
                    alpha=0.10, zorder=1, interpolate=True)
    ax.fill_between(years, fill_curve, 0, where=(fill_curve < 0), color=NAVY,
                    alpha=0.05, zorder=1, interpolate=True)
    ax.axhline(0, color="#9AA6B5", linewidth=1.3, zorder=2)
    # QRES51 — polices de la courbe AGRANDIES partout (retour fondateur : le
    # graphe n'était pas assez lisible). Décalée du bord droit pour ne jamais
    # frôler le repère « 25 » de l'axe.
    # AU-DESSUS de la ligne de zéro (sous elle, l'étiquette tombait sur les
    # repères de l'axe quand le zéro est bas — payback très court).
    ax.annotate(_t("rpdf_ch_seuil", langue), (24.2, 0),
                textcoords="offset points", xytext=(0, 4), fontsize=8.2,
                color=MUTED, ha="right", va="bottom")

    for curve, col, label, _roi, _dy in series:
        ax.plot(years, curve, color=col, linewidth=2.9, label=label,
                zorder=4, solid_capstyle="round")

    # Break-even dots ON the zero crossing (that IS the payback moment).
    # QRES60 — deux ROI proches → points plus petits (ils fusionnaient
    # visuellement à pleine taille).
    rois = [roi for _c, _col, _l, roi, _d in series if roi]
    _dot_s = 80 if (len(rois) < 2 or abs(rois[0] - rois[1]) >= 0.8) else 52
    for curve, col, _label, roi, _dy in series:
        if not roi:
            continue
        ax.scatter([roi], [0], s=_dot_s, color=col, zorder=6,
                   edgecolor="white", linewidth=1.6, marker="o")
    # QRES15/20 — UNE étiquette intelligente : ROI proches → un libellé
    # combiné (plus jamais deux textes qui se chevauchent) ; mono-option →
    # le sien. Posée au-dessus du zéro, à droite du dernier point.
    if rois:
        def _fr(v):
            return f"{v:g}" if langue == "en" else f"{v:g}".replace(".", ",")
        uniq = sorted(set(rois))
        if len(uniq) == 1:
            lbl = _t("rpdf_ch_rentab_un", langue, a=_fr(uniq[0]))
        else:
            lbl = _t("rpdf_ch_rentab_deux", langue,
                     a=_fr(uniq[0]), b=_fr(uniq[1]))
        # Posée SOUS la ligne de zéro (le lavis d'investissement y est vide) —
        # au-dessus, elle recoupait les courbes qui montent.
        ax.annotate(lbl, (max(uniq), 0), textcoords="offset points",
                    xytext=(11, -14), fontsize=9, color=INK,
                    fontweight="bold")

    ax.set_xlim(0, 25)
    ymin = min(float(min(c[0] for c, *_ in series)) * 1.15, -1.0)
    ymax_v = max(float(max(c[-1] for c, *_ in series)), 1.0)
    ax.set_ylim(ymin, ymax_v * 1.08)
    ax.set_xlabel(_t("rpdf_ch_annees", langue), fontsize=9.5, color=MUTED)
    # QRES19 — plus d'axe vertical pivoté : étiquette horizontale compacte.
    ax.text(0.0, 1.03, "k MAD", transform=ax.transAxes, fontsize=8.5,
            color=MUTED, ha="left", va="bottom")
    ax.tick_params(labelsize=9, colors=MUTED)
    ax.yaxis.set_major_formatter(
        plt.FuncFormatter(lambda v, _: _milliers(v, langue)))
    _clean(ax)
    if deux:
        ax.legend(loc="upper left", frameon=False, fontsize=10,
                  labelcolor=INK, handlelength=1.4)
    fig.tight_layout()
    return _uri(fig)


def roof_layout(nb_panneaux, w=2.9, h=2.2) -> str:
    """Clean top-down roof + panel array schematic.

    QRES22 — glyphe ILLUSTRATIF : au-delà de 16 panneaux, une grille figée de
    12 cellules élégantes (le nombre exact vit dans la stat voisine) — plus
    jamais le « blob QR » de 70 cellules illisibles.
    """
    import math
    if nb_panneaux > 16:
        nb_panneaux = 12
    cols = max(1, round(math.sqrt(nb_panneaux * 1.7)))
    rows = max(1, math.ceil(nb_panneaux / cols))
    fig, ax = plt.subplots(figsize=(w, h))
    ax.add_patch(FancyBboxPatch((0.03, 0.03), 0.94, 0.94,
                 boxstyle="round,pad=0,rounding_size=0.03",
                 linewidth=1.2, edgecolor="#CCD6E4", facecolor="#F4F7FB"))
    pad, gap = 0.10, 0.014
    gw = (0.94 - 2 * pad) / cols
    gh = (0.94 - 2 * pad) / rows
    placed = 0
    for r in range(rows):
        for c in range(cols):
            if placed >= nb_panneaux:
                break
            x = pad + 0.03 + c * gw
            y = pad + 0.03 + (rows - 1 - r) * gh
            ax.add_patch(FancyBboxPatch((x + gap, y + gap),
                         gw - 2 * gap, gh - 2 * gap,
                         boxstyle="round,pad=0,rounding_size=0.006",
                         linewidth=0.5, edgecolor=GOLD, facecolor=NAVY))
            placed += 1
    ax.set_xlim(0, 1); ax.set_ylim(0, 1)
    ax.axis("off"); ax.set(aspect="equal")
    return _uri(fig)


def build_all(data: dict) -> dict:
    # Z2 (ORDRE FONDATEUR, 20/08/2026) — sans donnée réelle d'ancrage, la couche
    # économique du document est omise : les trois graphiques qui en descendent
    # (avant/après mensuel, donut de couverture, courbe de rentabilité) ne sont
    # même pas calculés — seul le calepinage, dérivé du nombre RÉEL de panneaux,
    # est produit. Aucun appelant ne lit les clés absentes (cover/options les
    # référencent uniquement dans leurs branches non masquées).
    # PRODMOIS — la production mensuelle ne descend PAS de la couche
    # économique : elle dérive de la production annuelle du devis (donnée
    # technique). Elle est donc calculée dans les DEUX branches — et vaut ''
    # dès que la production annuelle manque (carte omise, jamais fabriquée).
    from ..productible import production_mensuelle as _prod_mens
    lg = _langue_image(data)
    prod_chart = production_mensuelle(_prod_mens(data.get("prod_kwh"), data.get("prod_profil_mensuel")),
                                      langue=lg)
    if data.get("masquer_synthese"):
        return {"roof": roof_layout(data["nb_panneaux"]),
                "production": prod_chart}
    _pb_kw = dict(
        cashflow_sans=data.get("cashflow_sans"),
        cashflow_avec=data.get("cashflow_avec"),
        deux=bool(data.get("deux_options", True)),
        avec_ok=bool(data.get("avec_ok", True)),
        # BAT-DIFF — légende de la courbe « avec » = libellé du builder.
        libelle_avec=data.get("libelle_avec") or "Avec batterie",
        langue=lg)
    # ERR-QAC-PAYBACK-JAMAIS-REMBOURSE-25-ANS — une option jamais remboursée
    # sur 25 ans n'a PAS de point de rentabilité : son ROI part à ``None``
    # (aucun point, aucune étiquette « rentabilisé en 25 ans »).
    _pb_args = (data["total_sans"], data["total_avec"],
                data["eco_s_ann"], data["eco_a_ann"],
                None if data.get("roi_s_jamais") else data["roi_s"],
                None if data.get("roi_a_jamais") else data["roi_a"])
    return {
        # CJ2b — la SÉRIE d'économies chiffrée revient sur le graphe mensuel.
        # ``eco_mensuelles`` est l'écart réellement dessiné, publié par
        # ``renderer.synthese_economies`` ; absent (vieux dict d'appelant) ⇒
        # ``bill_before_after`` retombe sur son rendu d'avant.
        "bill": bill_before_after(
            data["bills_before"], data["bills_after"],
            data.get("eco_mensuelles"),
            variation_estimee=note_variation_mensuelle(data), langue=lg),
        "coverage": coverage_donut(data["coverage_pct"], langue=lg),
        "payback": payback_curve(*_pb_args, **_pb_kw),
        # QRES51 — variante PLEINE PAGE pour la page rentabilité dédiée :
        # ratio plus haut (la courbe affichée sur 182 mm gagne ~20 mm de
        # hauteur), mêmes données, mêmes polices (déjà agrandies — affichées
        # plus grand encore à cette échelle).
        "payback_xl": payback_curve(*_pb_args, h=3.2, **_pb_kw),
        "roof": roof_layout(data["nb_panneaux"]),
        # PRODMOIS — bande « production mois par mois » de la page détail.
        "production": prod_chart,
    }

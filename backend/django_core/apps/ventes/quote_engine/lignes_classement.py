"""SPL162 — helpers de CLASSEMENT de ligne du moteur de devis (move only).

Déplacés tels quels de ``builder.py`` : lecture de puissance panneau (fiche
puis désignation), marque, prédicats de classification (alias de
``apps.ventes.solar_classification``), capacité batterie, coût onduleur,
adaptateur monétaire ``_LigneArgentPdf``, conversion ``LigneDevis`` → item et
comptage des panneaux. Les helpers de COMPOSITION (``_variante_de_ligne``,
``_repartir_options``…) restent dans ``builder``.

Ce module n'importe JAMAIS ``builder`` (casse-cycle de SPL163/SPL164) ni
``apps.ventes.utils.options`` en tête (``utils/options.py`` importe ces
prédicats au niveau module) : ``_item_classement`` / ``_item_marque`` gardent
leurs imports LOCAUX.
"""
from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal

# QJR78 — LA table de classification produit du backend (une seule).
# ``solar_classification`` (SPL261) est du stdlib pur : cet import ne tire ni
# Django, ni modèle, ni I/O, et ne peut donc pas boucler.
from apps.ventes import solar_classification as _sc
# Politique monétaire (docs/money-convention.md) : 2 décimales, moitié vers le
# haut — LA fonction de la base, jamais ``round()`` (check_money_rounding).
from core.money import quantize_mad

_WATT_RE = re.compile(r"(\d{3,4})\s*(?:wc|w)\b", re.IGNORECASE)
# Repli SÛR quand une ligne panneau n'a aucune puissance lisible dans sa
# désignation ni dans le nom du produit lié : on prend le STANDARD du catalogue
# (710 W — « Panneau Canadien Solar 710W »/« Panneau Jinko 710W », cf.
# seed_catalogue + generate_devis_premium.watt_par_panneau), JAMAIS l'ancien 450
# obsolète. Le chemin normal lit la VRAIE puissance sur la fiche technique du
# produit (PV11, _fiche_watt) puis, à défaut, via _parse_watt(nom produit).
_DEFAULT_WATT = 710


# Brand tokens from the simulator catalogue — longest/most specific first so
# 'Deyness'/'Dyness' win over the substring 'Deye'.
# TOLÉRANCE HISTORIQUE : la marque de batteries s'écrit « Dyness » (correction
# fondateur 2026-08-18) mais les désignations FIGÉES des devis déjà émis disent
# « Deyness ». Les deux jetons restent reconnus — un vieux devis doit continuer
# d'afficher sa marque —, le premier de la liste étant l'orthographe correcte.
_BRAND_TOKENS = [
    "Canadien Solar", "Canadian Solar", "Dyness", "Deyness", "Jinko",
    "Huawei", "Deye", "Lithium", "Gel",
]


def _parse_marque(*texts) -> str:
    """Extract the product brand from designation/product name (one-page badge)."""
    blob = " ".join(t for t in texts if t).lower()
    for brand in _BRAND_TOKENS:
        if brand.lower() in blob:
            return brand
    return ""


def _parse_watt(*texts) -> int | None:
    """Pull a panel wattage (e.g. '450W', '550 Wc') from any of the given strings."""
    for t in texts:
        if not t:
            continue
        m = _WATT_RE.search(str(t))
        if m:
            return int(m.group(1))
    return None


# PV11 — types de fiche technique dont le Pmax décrit bien un MODULE : les
# fiches historiques (antérieures à PV5) ont un ``type_fiche`` vide et portent
# déjà un ``pmax_wc`` de panneau ; une fiche onduleur/batterie n'en décrit pas un.
_WATT_FICHE_TYPES = ("", "module")


def _fiche_watt(produit) -> int | None:
    """PV11 — puissance panneau LUE SUR LA FICHE TECHNIQUE (Pmax Wc réel).

    La fiche constructeur (``stock.FicheTechnique``, OneToOne ``fiche_technique``)
    porte la VRAIE puissance du module ; elle prime donc sur la regex de
    désignation, qui reste le repli. Accès identique à celui déjà pratiqué ici
    pour ``marque``/``description``/``garantie`` (attributs du produit lié, via
    ``getattr`` gardés) — aucun import ni requête supplémentaire.

    Renvoie ``None`` (→ repli regex, comportement inchangé) dès que la valeur
    n'est pas exploitable : produit absent, pas de fiche, fiche onduleur ou
    batterie, ``pmax_wc`` nul, négatif ou illisible.
    """
    fiche = getattr(produit, "fiche_technique", None)
    if fiche is None:
        return None
    if (getattr(fiche, "type_fiche", "") or "") not in _WATT_FICHE_TYPES:
        return None
    pmax = getattr(fiche, "pmax_wc", None)
    if pmax is None:
        return None
    try:
        watt = int(round(float(pmax)))
    except (TypeError, ValueError):
        return None
    return watt if watt > 0 else None


# QJR78 — LA CLASSIFICATION PRODUIT N'A PLUS QU'UNE TABLE BACKEND. Elle vit
# dans ``apps/ventes/solar_design.py`` ; ce module l'IMPORTE au lieu d'en garder
# une copie. C'est la copie qui avait divergé : le 19/08/2026 la détection
# panneau a été élargie ICI seulement, laissant `solar_design` et l'ex-
# `services.py` à la version étroite — un « Module PV 550 W » était panneau pour
# le PDF et pas pour l'écran. Les alias ci-dessous gardent les noms locaux, donc
# aucun appelant de ce fichier ne change.
_is_battery = _sc.is_battery


# Capacité batterie lisible sur une désignation (« Batterie 5 kWh », « 10kwh »).
# Même expression que ``solar.js KWH_RE`` — la parité des deux lecteurs est
# VÉRIFIÉE par la fixture de contrat
# ``apps/ventes/contract_samples/classification_lignes.json`` (QJR2) et le test
# de parité QJR91, jamais par cette phrase.


# QJR609 / ENF20 — UN lecteur de kWh : feuille pure ``domain.kwh_lecture`` (SPL162 :
# aucun ``def`` ici ni dans builder.py ; ``domain.catalogue`` lit la même feuille).
from apps.ventes.domain.kwh_lecture import _KWH_RE as _KWH_RE_LECTURE, _parse_kwh  # noqa: E402 — anti-cycle (D-ENF22)
_KWH_RE = _KWH_RE_LECTURE  # SPL162 : nom DÉFINI ici (même objet que la feuille pure)


def _battery_kwh_from_items(rows, blob=None, devis=None) -> float:
    """Capacité batterie TOTALE (kWh) d'une liste d'items : Σ quantité × kWh
    LUS sur la désignation.

    QJR92b (29/08/2026) — RÈGLE FONDATEUR « zéro chiffre inventé ». Une ligne
    batterie dont la désignation ne porte AUCUN kWh lisible (« Batterie Deye
    BOS-B-Pack ») contribuait un défaut fabriqué de 5,0 kWh, publié tel quel
    sur le PDF client : un nombre qu'aucune donnée ne soutient. Elle contribue
    désormais 0 — la capacité SOUS-ESTIME au lieu d'inventer, et les deux
    appelants (``or None``) rendent alors ``None``, donc le document OMET la
    valeur au lieu d'en afficher une fausse. C'est la règle BAT5DEF que
    ``solar.js batteryKwhFromLines`` applique depuis le 26/08 ; la parité des
    deux lecteurs est VÉRIFIÉE par
    ``apps/ventes/contract_samples/classification_lignes.json`` (QJR2) et le
    test de parité QJR91.

    Lecteurs en aval — le rôle RANGÉ de l'item d'abord (``domain.classe_ligne``,
    ``devis`` porte la coupure ; absent : les mots-clés d'hier).
    """
    from apps.ventes.domain.classe_ligne import est
    total = 0.0
    for it in rows or []:
        text = blob(it) if blob else (it.get("designation") or "")
        if not est(it, _is_battery, lambda text=text: _is_battery(text), devis=devis):
            continue
        try:
            qty = float(it.get("quantite") or 0)
        except (TypeError, ValueError):
            qty = 0.0
        if qty <= 0:
            continue
        total += qty * (_parse_kwh(text) or 0.0)
    return total


def _cout_onduleur(rows, blob=None, devis=None):
    """Q1 — prix TTC RÉEL des lignes onduleur d'une option, ou ``None``.

    Décision fondateur du 20/08/2026 : la provision de remplacement de
    l'onduleur (année 12, principe mi-vie IEA PVPS) vaut le PRIX FACTURÉ de
    l'onduleur de ce devis — plus un pourcentage du CAPEX, qui ne correspondait
    au prix d'aucun onduleur réel. Aucune ligne onduleur identifiable ⇒ ``None``
    ⇒ aucune provision, et l'hypothèse affichée le dit. Le rôle RANGÉ de l'item
    d'abord (``domain.classe_ligne``), comme :func:`_battery_kwh_from_items`.
    """
    from apps.ventes.domain.classe_ligne import est
    total = 0.0
    for it in rows or []:
        text = blob(it) if blob else (it.get("designation") or "")
        if not est(it, _is_inverter, lambda text=text: _is_inverter(text), devis=devis):
            continue
        try:
            qty = float(it.get("quantite") or 0)
            pu = float(it.get("prix_unit_ttc") or 0)
        except (TypeError, ValueError):
            continue
        if qty > 0 and pu > 0:
            total += qty * pu
    return float(quantize_mad(total)) if total > 0 else None


class _LigneArgentPdf:
    """QJR53 — UNE ligne d'items du PDF, vue par le NOYAU monétaire.

    ``domain.argent`` (donc ``selectors._canonical_totaux``) lit deux
    attributs sur une ligne : ``total_ht`` et ``taux_tva_effectif``. Les
    « lignes » du moteur PDF sont des dicts (``quantite`` × ``prix_unit_ht``,
    déjà nets de la remise de LIGNE) : cet adaptateur les présente sous la
    forme attendue, sans copier une seule règle de calcul.

    Il ne porte NI ``optionnelle`` NI ``type_ligne`` : le noyau les lit par
    ``getattr(..., défaut)`` et compte donc chaque ligne fournie — c'est
    exactement ce que le moteur veut, ses ``rows`` étant DÉJÀ la population
    qu'il a décidé d'imprimer.
    """

    __slots__ = ("total_ht", "taux_tva_effectif")

    def __init__(self, row, taux_defaut):
        from decimal import Decimal as _D
        self.total_ht = (_D(str(row.get("quantite") or 0))
                         * _D(str(row.get("prix_unit_ht") or 0)))
        self.taux_tva_effectif = _D(str(row.get("taux_tva", taux_defaut)))


_is_hybrid_inverter = _sc.is_hybrid_inverter
_is_reseau_inverter = _sc.is_reseau_inverter
# QJR-OFFGRID — la TROISIÈME famille d'onduleur (autonome / site isolé).
_is_offgrid_inverter = _sc.is_offgrid_inverter


# ── M2 — DÉTECTION PANNEAU ÉLARGIE (audit adversarial du 19/08/2026) ─────────
# Le seul mot « panneau » laissait passer les désignations que les vendeurs
# écrivent vraiment (« Module PV 550 W », « Canadian Solar TOPHiKu7 710 Wc ») :
# le devis n'avait alors AUCUNE ligne panneau à ses yeux, et l'ancien repli
# fabriquait un kWc depuis le prix. Élargir la détection, c'est supprimer la
# cause la plus fréquente de cette invention. Les marques ne suffisent JAMAIS
# seules — Canadian Solar, Huawei et consorts vendent aussi des onduleurs.
#
# QJR78 — CE JEU DE MOTS-CLÉS EST DÉSORMAIS CELUI DE ``solar_design`` : il y a
# été DÉPLACÉ tel quel (mêmes qualifiants, mêmes marques, mêmes exclusions,
# même ordre), et les trois lecteurs backend l'importent de là. Le PDF ne perd
# donc rien de l'élargissement du 19/08 ; l'écran, lui, le gagne.
_PANEL_MODULE_QUALIFIERS = _sc._PANEL_MODULE_QUALIFIERS
_PANEL_BRANDS = _sc._PANEL_BRANDS
_is_panel = _sc.is_panel
_is_inverter = _sc.is_inverter
_is_smart_meter = _sc.is_smart_meter
_is_wifi_dongle = _sc.is_wifi_dongle


# QJR301 — LES DEUX SEULS ADAPTATEURS D'ITEM (dicts) de la convention de texte
# du noyau. Le texte lui-même est déclaré UNE fois, dans
# ``apps.ventes.utils.options`` (``texte_classement`` / ``texte_marque``) ; il
# n'y a plus de copie ici. Import fonction-local : ``utils.options`` importe ce
# module à son sommet (cycle).
def _item_classement(it) -> str:
    """Texte de CLASSEMENT d'un item — désignation + nom du produit lié.

    QJR301 — c'était la désignation SEULE : un mot-clé qui ne vit que dans le
    NOM du produit était vu par le noyau et PAS par les paniers du PDF, donc
    les deux moitiés classaient la même ligne différemment.
    """
    from apps.ventes.utils.options import texte_classement
    return texte_classement(it.get("designation", ""),
                            it.get("_produit_nom", ""))


def _item_marque(it) -> str:
    """Texte de MARQUE d'un item : désignation + marque + nom du produit lié."""
    from apps.ventes.utils.options import texte_marque
    return texte_marque(it.get("designation", ""), it.get("marque", ""),
                        it.get("_produit_nom", ""))


#: P94-03 — « 30 ans performance linéaire (87,4 %) » et « 12 ans produit » dans
#: le texte libre ``garantie`` d'une fiche : la durée, son objet, son taux.
_GARANTIE_PERFORMANCE_RE = re.compile(
    r"(\d{1,2})(\s*ans\b[^·;,\n(\d]*\bperformance\b[^·;,\n(\d]*)"
    r"(\([^)]*%[^)]*\))?", re.IGNORECASE)
_GARANTIE_PRODUIT_RE = re.compile(
    r"(\d{1,2})(\s*ans\s+produit\b)", re.IGNORECASE)


def garantie_concordante(texte, garantie_mois, garantie_production_mois) -> str:
    """P94-03 — le texte ``garantie`` d'une fiche, ses durées alignées sur les
    champs STRUCTURÉS de la même fiche (ceux des badges du PDF complet) : le
    PDF une page n'annonce plus 30 ans quand le PDF complet en garantit 25.

    Un champ vide, une durée concordante ou un texte qui n'en cite pas : le
    texte revient tel quel. Le taux (« 87,4 % ») est celui de la durée
    remplacée : il part avec elle, aucun autre n'est inventé."""
    texte = texte or ""

    def aligne(mois, motif, chaine):
        if not mois or int(mois) % 12:
            return chaine
        annees = str(int(mois) // 12)
        return motif.sub(
            lambda m: (m.group(0) if m.group(1) == annees
                       else (annees + m.group(2)).rstrip()), chaine)

    texte = aligne(garantie_mois, _GARANTIE_PRODUIT_RE, texte)
    return aligne(garantie_production_mois, _GARANTIE_PERFORMANCE_RE, texte)


#: D-ACAL-356 — un nombre suivi d'une grandeur qui n'est pas une durée (« 6 000
#: cycles », « 87,4 % », « 25 °C ») ne contredit pas la garantie.
_MESURE_RE = re.compile(
    r"(?<![\d.,])\d{1,3}(?:[\s.,]?\d{3})*(?:[.,]\d+)?\s*"
    r"(?:cycles\b|%(?:\s*(?:/|par)\s*an\b)?|°?\s*C\b|[km]?W[hc]?\b|Ah\b|V\b)", re.IGNORECASE)
#: Ce qui peut dire une AUTRE durée que le champ : un nombre, un mot de temps, un
#: texte en arabe. Lu pour ÉCARTER le texte, jamais pour en tirer une durée.
_AUTRE_DUREE_RE = re.compile(
    r"\d|\b(?:ans?|ann[ée]es?|mois|jours?|years?|yrs?|months?|days?|d[ée]cennale?|trentenaire|lifetime)\b"
    r"|\bà\s+vie\b|[\u0600-\u08FF]", re.IGNORECASE)
_PERFORMANCE_DITE_RE = re.compile(
    r"\b(?:perform\w*|puissance|power|output|production|rendement|lin[ée]aire|linear)\b", re.IGNORECASE)
#: Les cycles garantis d'une batterie, avec leur réserve (« jusqu'à », « ≥ »), leur
#: fourchette et leurs conditions d'essai : pas une durée, recopiés tels quels.
_CYCLES_RE = re.compile(
    r"(?:(?:jusqu['’]à|environ|[≥>≤<~≈])\s*)?(?<![\d.,])(?:\d[\d\s.,]*(?:-|–|à)\s*)?"
    r"\d{1,3}(?:[\s.,]?\d{3})*\s*cycles\b(?:\s*\((?![^)]*\b(?:ans?|ann[ée]es?|mois|years?)\b)[^)]*\))?",
    re.IGNORECASE)
_PRODUIT_DIT_RE = re.compile(r"\b(?:produits?|products?|mat[ée]riels?)\b", re.IGNORECASE)


def _duree_garantie(mois) -> str:
    """« 25 ans », « 1 an », ou « 18 mois » quand l'année n'est pas pleine."""
    mois = int(mois)
    if mois % 12:
        return f"{mois} mois"
    return f"{mois // 12} an" + ("s" if mois > 12 else "")


def _duree_citee_re(mois):
    """Le motif de la durée d'un champ dans un texte : « 10 ans » ou « 120 mois »."""
    annees = "" if int(mois) % 12 else rf"(?<![\d.,]){int(mois) // 12}\s*(?:ans?|ann[ée]es?)\b|"
    return re.compile(annees + rf"(?<![\d.,]){int(mois)}\s*mois\b", re.IGNORECASE)


def _avec_cycles(garantie, texte) -> str:
    """``garantie`` réécrite depuis les champs, suivie des cycles que disait ``texte``."""
    cycles = _CYCLES_RE.search(texte)
    return f"{garantie} · {cycles.group(0)}" if cycles else garantie


#: Ce qui sépare deux garanties dans un texte de fiche, hors parenthèses et hors
#: décimale (« 87,4 % ») ni taux annuel (« %/an »).
_SEPARATEUR_GARANTIES_RE = re.compile(
    r"([·•;&\n]|,(?!\d)|(?<!\d),|\.(?=\s)|/(?!\s*(?:an|ann[ée]e|year)\b)|\s(?:et|and|[-–—+|])(?=\s))(?![^()]*\))",
    re.IGNORECASE)
_DUREE_DITE = (r"(?<!\w)(?:\d+|cinq|dix|douze|quinze|vingt(?:[ -]cinq)?|trente)[\s-]*"
               r"(?:ans?|ann[ée]es?|mois|years?|yrs?|months?)\b")
_DUREE_DITE_RE = re.compile(_DUREE_DITE, re.IGNORECASE)
_TAUX_ENTRE_PARENTHESES_RE = re.compile(r"\([^)]*%[^)]*\)")
#: « Garantie constructeur 15 ans » : celle du produit, sauf si une autre l'est mieux.
_CONSTRUCTEUR_DIT_RE = re.compile(r"\b(?:constructeur|fabricant|manufacturer)\b", re.IGNORECASE)
#: Une garantie dont l'objet n'est pas nommé (« Garantie panneau 15 ans ») : à côté
#: d'une garantie de performance, c'est celle du produit.
_GARANTIE_NUE_RE = re.compile(
    rf"(?:{_DUREE_DITE}|garantie|warranty|panneaux?|modules?|panels?|d[eu]\b|[\s:])+", re.IGNORECASE)


#: Un objet qui a SA garantie, ni celle du produit ni celle de la performance.
_AUTRE_OBJET_RE = re.compile(
    r"\b(?:connecteurs?|connectors?|c[âa]bl(?:es?|age)|main[- ]d['’]?\s*(?:œ|oe)uvre|labou?r|pose|installation"
    r"|(?:micro-?)?onduleurs?|(?:micro-?)?inverters?|optimiseurs?|batteries?|structures?|fixations?|accessoires?"
    r"|remplacement|remboursement)\b",
    re.IGNORECASE)


_HAUTE_PUISSANCE_RE = re.compile(r"\b(?:haute|high)[ -](?:puissance|performance|power)\b", re.IGNORECASE)


def _parenthese_detachee(morceau) -> list:
    """``[avant, dedans, après]`` quand la parenthèse parle d'une AUTRE garantie que ce
    qui la précède : « 15 ans produit (30 ans à 87,4 %) »,
    ou des deux : « Garantie (15 ans produit, 30 ans performance) ». Sinon ``[]``."""
    coupe = re.fullmatch(r"([^()]*)\(([^()]*)\)([^()]*)", morceau)
    if not coupe or _AUTRE_OBJET_RE.search(coupe[1]):
        return []
    avant, dedans, _ = coupe.groups()
    nature, nature_dedans = _nature_garantie(avant), _nature_garantie(dedans)
    durees, autres = ({d.casefold() for d in _DUREE_DITE_RE.findall(partie)} for partie in (avant, dedans))
    if nature_dedans == "les deux":
        detachee = nature in (None, "constructeur", "nue") and not durees
    elif not durees or nature not in ("produit", "constructeur", "nue"):
        detachee = False
    elif _AUTRE_OBJET_RE.search(dedans):
        detachee = bool(autres)
    else:
        detachee = nature_dedans == "performance" and bool(autres - durees)
    return list(coupe.groups()) if detachee else []


def _morceaux_garantie(texte) -> list:
    """Le texte découpé en ``[séparateur, morceau]``. Un morceau qui parle du produit
    ET de la performance (« 15 ans produit 30 ans performance ») est coupé là où
    commence la seconde garantie, jamais au milieu d'une parenthèse."""
    brut = ["", *_SEPARATEUR_GARANTIES_RE.split(texte)]
    morceaux = []
    for separateur, morceau in zip(brut[::2], brut[1::2]):
        detaches = _parenthese_detachee(morceau)
        if detaches:
            avant, dedans, apres = detaches
            suite = _morceaux_garantie(dedans)
            morceaux += [[separateur, avant], ["(", suite[0][1]], *suite[1:], [")", apres]]
            continue
        coupe = None
        if _PRODUIT_DIT_RE.search(morceau) and _PERFORMANCE_DITE_RE.search(morceau):
            reperes = sorted(
                (m.start(), nature) for nature, motif in (
                    ("duree", _DUREE_DITE_RE), ("produit", _PRODUIT_DIT_RE), ("performance", _PERFORMANCE_DITE_RE))
                for m in motif.finditer(morceau))
            suite = [r for i, r in enumerate(reperes) if not i or r[1] != reperes[i - 1][1]]
            if len(suite) == 4 and (suite[0][1] == "duree") == (suite[2][1] == "duree"):
                coupe = suite[2][0]
                if morceau[:coupe].count("(") != morceau[:coupe].count(")"):
                    coupe = None
        morceaux += [[separateur, morceau]] if coupe is None else [
            [separateur, morceau[:coupe]], ["", morceau[coupe:]]]
    return morceaux


def _nature_garantie(morceau):
    """La garantie dont parle un morceau : « produit », « performance », « les deux »,
    « constructeur », « nue » (sans objet), « nombre » (« 15 » de « 15/30 ans »), ou None :
    un autre objet (« connecteurs 10 ans ») garde sa garantie telle quelle."""
    if _AUTRE_OBJET_RE.search(re.sub(r"\([^)]*\)", "", morceau)):
        return None
    morceau = _HAUTE_PUISSANCE_RE.sub(" ", morceau)
    produit, performance = _PRODUIT_DIT_RE.search(morceau), _PERFORMANCE_DITE_RE.search(morceau)
    if produit:
        return "les deux" if performance else "produit"
    if performance:
        return "performance"
    if _CONSTRUCTEUR_DIT_RE.search(morceau) and "%" not in morceau:
        return "constructeur" if _GARANTIE_NUE_RE.fullmatch(_CONSTRUCTEUR_DIT_RE.sub(" ", morceau)) else None
    if "%" in morceau:
        return "performance"
    if re.fullmatch(r"\s*\d+\s*", morceau):
        return "nombre"
    return "nue" if _GARANTIE_NUE_RE.fullmatch(morceau) else None


def _morceaux_du_champ(morceaux, nature):
    """Les rangs des morceaux qui parlent de la garantie ``nature`` et d'elle seule ;
    liste vide quand rien ne les isole sans doute : le texte ne sera pas réécrit."""
    natures = [_nature_garantie(morceau) for _, morceau in morceaux]
    # « 30 ans performance (87,4 % à 30 ans) » : la parenthèse date le taux du champ
    # performance. Pour le champ produit, c'est une autre garantie : elle compte.
    durees = [len(_DUREE_DITE_RE.findall(
        morceau if nature == "produit" else _TAUX_ENTRE_PARENTHESES_RE.sub("", morceau))) for _, morceau in morceaux]

    def rangs(*voulues, datees=False):
        return [i for i, n in enumerate(natures) if n in voulues and (durees[i] or not datees)]
    autre = "performance" if nature == "produit" else "produit"
    # « 25 ans produit et performance » : une seule durée pour deux garanties.
    if rangs("les deux", "nombre") or (rangs(autre) and not rangs(autre, datees=True)):
        return []
    du_champ, nues = rangs(nature), rangs("nue", datees=True)
    if nature == "produit":
        # Une durée seule après une autre garantie (« performance 30 ans, 25 ans ») n'est pas nommée.
        nommees = [i for i in nues if not i or not _DUREE_DITE_RE.fullmatch(morceaux[i][1].strip())]
        du_champ = du_champ or rangs("constructeur") or nommees
        # Deux durées pour le produit : laquelle est la sienne ne se devine pas.
        if sum(durees[i] for i in {*du_champ, *rangs("constructeur", "nue")}) > 1:
            return []
    if any(durees[i] > max(1, morceaux[i][1].count("%") if nature == "performance" else 1) for i in du_champ):
        return []
    if nature == "performance" and any(
            durees[i] > 1 and "%" in morceaux[i][1] and _DUREE_DITE_RE.search(morceaux[i][1].split("%")[0])
            for i in du_champ):
        return []
    if nues and du_champ and not any(durees[i] for i in du_champ):
        # « 30 ans, performance linéaire » : la virgule coupe une seule garantie.
        seule = len(nues) == 1 and _DUREE_DITE_RE.fullmatch(morceaux[nues[0]][1].strip())
        return sorted({*nues, *du_champ}) if seule and len(morceaux) == 1 + len(du_champ) else []
    return du_champ


def _morceau_du_champ(morceau, mois, nature) -> str:
    """Le morceau avec la durée du champ : ses mots restent quand seule la durée
    change, sinon le champ s'imprime (« 25 ans performance »)."""
    aligne = garantie_concordante(
        morceau, *((mois, None) if nature == "produit" else (None, mois)))
    reste, citations = _duree_citee_re(mois).subn(" ", aligne)
    if citations == 1 and not _AUTRE_DUREE_RE.search(reste):
        return aligne + (" " if morceau[-1:].isspace() and not aligne[-1:].isspace() else "")
    blancs = morceau[:len(morceau) - len(morceau.lstrip())], morceau[len(morceau.rstrip()):]
    return _avec_cycles(f"{_duree_garantie(mois)} {nature}", morceau).join(blancs)


def _garantie_a_champ_vide(texte, garantie_mois, garantie_production_mois) -> str:
    """D-ACAL-356 — fiche dont un champ attendu est vide : la durée du champ REMPLI
    ne remplace que le morceau du texte qui parle de SA garantie ; ce que le texte
    dit d'autre reste tel quel. Morceau impossible à isoler sans doute, ou durée
    déjà dite : le texte revient inchangé, jamais une durée sur la mauvaise garantie."""
    mois = garantie_mois or garantie_production_mois
    if not texte or not mois:
        return texte
    nature = "produit" if garantie_mois else "performance"
    morceaux = _morceaux_garantie(texte)
    du_champ = _morceaux_du_champ(morceaux, nature)
    citee = _duree_citee_re(mois)
    if not du_champ or any(citee.search(morceaux[i][1]) for i in du_champ):
        return texte
    morceaux[du_champ[0]][1] = _morceau_du_champ(morceaux[du_champ[0]][1], mois, nature)
    return "".join(s + m for i, (s, m) in enumerate(morceaux) if i not in du_champ[1:])


def garantie_imprimee(texte, produit_nom, garantie_mois, garantie_production_mois, est_panneau=None) -> str:
    """R104-8, D-ACAL-356 — la garantie imprimée d'une ligne : ses durées sont
    celles des champs STRUCTURÉS de la fiche (les mêmes que les badges), jamais
    une durée tirée du texte libre. Le texte reste, avec ce qu'il dit d'autre
    (taux, cycles), seulement s'il dit exactement les durées des champs et aucune
    autre ; sinon les champs s'impriment : « 12 ans produit · 25 ans performance »,
    suivis des cycles que disait le texte.

    Texte vide : il le reste (le gabarit lit déjà le champ). Champ attendu vide
    (la performance n'est attendue que d'un panneau) :
    :func:`_garantie_a_champ_vide`. ``est_panneau`` : le verdict d'une ligne dont le devis est connu."""
    texte = texte or ""
    est_panneau = _is_panel(produit_nom) if est_panneau is None else est_panneau
    if not garantie_mois or (not garantie_production_mois and est_panneau):
        return _garantie_a_champ_vide(texte, garantie_mois, garantie_production_mois)
    if not texte.strip():
        return texte
    produit = _duree_garantie(garantie_mois)
    if not garantie_production_mois:
        reste, citations = _duree_citee_re(garantie_mois).subn(" ", texte)
        d_accord = citations == 1 and not _AUTRE_DUREE_RE.search(_MESURE_RE.sub(" ", reste))
        return texte if d_accord else _avec_cycles(produit, texte)
    # Deux durées : laquelle est laquelle ne se devine pas, le texte doit être
    # la phrase attendue (« linéaire » et le taux entre parenthèses admis).
    performance = _duree_garantie(garantie_production_mois)
    attendue = (rf"{produit}\s+produit\s*[·,;/+-]\s*{performance}\s+(performance|production)"
                r"(\s+linéaire)?(\s*\(\s*\d+([.,]\d+)?\s*%\s*\))?")
    if re.fullmatch(attendue, _CYCLES_RE.sub("", texte, count=1).strip(" ·"), re.IGNORECASE):
        return texte
    return _avec_cycles(f"{produit} produit · {performance} performance", texte)


#: ADVS7 — les champs de fiche produit figés à l'envoi (ADVS2).
_CHAMPS_FICHE_FIGEE = ("marque", "description", "garantie", "garantie_mois",
                       "garantie_production_mois")
#: T4-V2-010 — la preuve figée à l'envoi (``envoi.figer_reglages_rendu``) de la
#: protection marche à sec ; absente d'un instantané plus ancien.
_PREUVE_FIGEE = "protection_marche_a_sec"


def fiches_figees(devis) -> dict:
    """ADVS7 (D-ADVS-1) — les fiches produit de l'envoi ``{produit_id(str): {…}}``,
    ``{}`` pour un brouillon ou un envoyé d'avant ce gel (fiche du jour).
    Feuille pure : ``utils.options`` importe ce module, donc ``ventes.models``
    l'atteint — jamais ``domain.envoi`` ici (contrat import-linter M3)."""
    from apps.ventes.domain.reglages_figes_lecture import reglages_figes
    return reglages_figes(devis).get("produits") or {}


#: T4-V2-010 — l'affirmation « protection (contre la) marche à sec » d'une
#: description de variateur, avec la virgule qui l'introduit.
_PROTECTION_MARCHE_A_SEC_RE = re.compile(
    r",?\s*protection\s+(?:contre\s+la\s+)?marche\s+[àa]\s+sec", re.IGNORECASE)


def _description_prouvee(description: str, produit, protection) -> str:
    """T4-V2-010 — ``description`` sans « protection marche à sec » quand le
    produit est un variateur de pompage et que la preuve ``protection`` (le
    champ ``var_protection_marche_a_sec`` de sa fiche : figé à l'envoi, sinon
    celui du jour) n'est pas vraie : le PDF n'affirme rien que la fiche ne
    prouve, comme l'écran du devis qui dit « la fiche ne dit pas s'il protège
    la pompe ». Toute autre description revient telle quelle ; une ligne vidée
    par le retrait disparaît."""
    if not description or not _PROTECTION_MARCHE_A_SEC_RE.search(description):
        return description
    fiche = getattr(produit, "fiche_technique", None)
    variateur = ((getattr(produit, "role_pompage", None) or "") == "variateur_pompage"
                 or (getattr(fiche, "type_fiche", None) or "") == "variateur_pompage")
    if not variateur or protection is True:
        return description
    lignes = [_ligne_sans_clause(ligne) for ligne in description.split("\n")]
    return "\n".join(ligne for ligne in lignes if ligne.strip())


#: Séparateurs qu'un retrait peut laisser orphelins (« ( / cuve pleine) »).
_SEP = r"[/,;:\-–]"
_NETTOYAGE_CLAUSE = (
    (re.compile(r"\(\s*" + _SEP + r"+\s*"), "("),
    (re.compile(r"\s*" + _SEP + r"+\s*\)"), ")"),
    (re.compile(r"\s*\(\s*\)"), ""),
    (re.compile(r"^\s*" + _SEP + r"+\s*"), ""),
    (re.compile(r"\s*" + _SEP + r"+\s*$"), ""),
    (re.compile(r"\s*,(\s*,)+"), ","),
    (re.compile(r"\s+([),.;:])"), r"\1"),
    (re.compile(r"\s{2,}"), " "),
)


def _ligne_sans_clause(ligne: str) -> str:
    """T4-V2-010 (revue) — UNE ligne de description sans « protection marche à
    sec », toujours grammaticale : ni parenthèses vides, ni séparateur en tête
    ou en fin, ni double espace ; une ligne qui COMMENÇAIT par la clause garde
    une majuscule. Une ligne sans la clause revient à l'octet."""
    if not _PROTECTION_MARCHE_A_SEC_RE.search(ligne):
        return ligne
    en_tete = _PROTECTION_MARCHE_A_SEC_RE.match(ligne.lstrip()) is not None
    texte = _PROTECTION_MARCHE_A_SEC_RE.sub("", ligne)
    for motif, remplacement in _NETTOYAGE_CLAUSE:
        texte = motif.sub(remplacement, texte)
    texte = texte.strip()
    return texte[:1].upper() + texte[1:] if en_tete else texte


def _line_to_item(ligne, taux_tva: Decimal, fiches=None, *,
                  protection_fiche=False) -> dict:
    """Convert an OS LigneDevis (HT prices) into a premium item dict.

    Carries both HT and TTC unit prices (the PDFs show per-line HT with an
    HT → TVA → TTC totals block) plus the product's commercial sheet
    (brand, description lines, warranty) for rich rendering.

    Réforme TVA : le taux de la LIGNE prime quand il existe (10 % panneaux,
    20 % le reste) ; une ligne historique (taux NULL) garde le taux du devis —
    son rendu ne change pas d'un centime.
    """
    ligne_taux = getattr(ligne, "taux_tva", None)
    if ligne_taux is None:
        ligne_taux = taux_tva
    # AMOT12 (C-AMOT-007) — même tolérance que le noyau monnaie : une ligne
    # produit SANS prix ou SANS quantité (``null=True`` au modèle) vaut 0 et
    # est DITE par ``avertissements_internes`` (``lignes_sans_montant``) —
    # jamais un 500 au rendu.
    _prix = ligne.prix_unitaire if ligne.prix_unitaire is not None else 0
    _remise = getattr(ligne, "remise", None) or 0
    pu_ht = Decimal(_prix) * (Decimal(1) - Decimal(_remise) / Decimal(100))
    pu_ttc = pu_ht * (Decimal(1) + Decimal(ligne_taux) / Decimal(100))
    produit = getattr(ligne, "produit", None)
    produit_nom = getattr(produit, "nom", "") or ""
    item = {
        "designation": ligne.designation,
        "marque": (getattr(produit, "marque", "") or ""),
        "description": (getattr(produit, "description", "") or ""),
        "garantie": (getattr(produit, "garantie", "") or ""),
        # GAMMES (fondateur 2026-08-18) — durées STRUCTURÉES du catalogue : la
        # bande « Nos garanties » du PDF les dérive de la composition réelle
        # (theme.warranties_for) au lieu d'une constante unique, pour qu'une
        # gamme d'une autre marque affiche SES vraies garanties. None quand le
        # produit ne les renseigne pas → repli sur la constante, jamais un
        # chiffre inventé.
        "garantie_mois": getattr(produit, "garantie_mois", None),
        "garantie_production_mois": getattr(
            produit, "garantie_production_mois", None),
        "quantite": float(ligne.quantite or 0),
        # QJR410 (b) / S8-F8 — LE PRIX UNITAIRE REMISÉ N'EST PLUS ARRONDI
        # AVANT D'ÊTRE MULTIPLIÉ. Il l'était à 2 décimales ici, et
        # ``_LigneArgentPdf`` alimentait ensuite le noyau monnaie
        # (``domain.argent.totaux``) avec ce PU DÉJÀ arrondi, là où
        # ``Devis.total_ht`` appelle LE MÊME ``totaux()`` sur les lignes
        # BRUTES : même fonction, deux entrées — sur toute ligne remisée de
        # quantité > 1 les deux totaux dérivaient. L'ARRONDI EST UN FAIT
        # D'AFFICHAGE : les gabarits formatent déjà ce nombre à 2 décimales
        # (``residential/options.fmt``), et le total de ligne imprimé
        # (``prix_unit_ht × quantite``) devient du même coup celui que le
        # devis facture. Une ligne non remisée à prix rond est byte-identique.
        "prix_unit_ht": float(pu_ht),
        "prix_unit_ttc": float(quantize_mad(pu_ttc)),
        "taux_tva": float(ligne_taux),
        # XSAL14 — position d'affichage (0 par défaut) : sert à intercaler les
        # intertitres de section/notes au bon endroit dans la liste une-page.
        "ordre": getattr(ligne, "ordre", 0) or 0,
        # STKCAT23 — LE RÔLE STOCKÉ DE LA LIGNE, transporté tel quel. Le moteur
        # ne fait que le LIRE (règle #4 : il rend, il ne décide de rien) ; la
        # table d'icônes le consulte AVANT ses mots-clés. ``None`` sur toute
        # ligne historique ⇒ mots-clés, rendu inchangé.
        "role_devis": getattr(ligne, "role_devis", None) or None,
        # AGR304 — rôle POMPAGE et courbe constructeur COPIÉS du produit
        # (contrat stock ``produit_pompage.json`` › ``item_ligne_devis_rendu``,
        # AGR7) : ``agricole/synthese`` lit la ligne pompe et sa courbe sur
        # l'item, sans relire le catalogue ni reclasser par le nom. ``None``
        # quand le produit ne les porte pas (résidentiel, pompe sans courbe).
        "role_pompage": (getattr(produit, "role_pompage", None) or None),
        "courbe_pompe": (getattr(produit, "courbe_pompe", None) or None),
        "_produit_nom": produit_nom,
    }
    # Lot 90, C8 — posée SEULEMENT sur une prestation qu'on prenait hier pour un panneau.
    from apps.ventes.domain.classe_ligne import cle_prestation
    item.update(cle_prestation(ligne))
    # AMOT12 — une ligne SANS quantité (``None``) reste IMPRIMÉE à 0,00 avec
    # sa désignation (une quantité 0 SAISIE reste, elle, omise de la liste
    # comme avant). Clé interne posée SEULEMENT dans ce cas : toute autre
    # ligne garde un item octet-identique.
    if getattr(ligne, "quantite", None) is None:
        item["_sans_quantite"] = True
    # Fondateur 26/10/2026 — le rôle C&I du produit (prestations regroupées
    # en « Installation clé en main » au rendu client, ``ci/installation``).
    # Posé SEULEMENT quand le produit en porte un : résidentiel et agricole
    # gardent un item octet-identique.
    if getattr(produit, "role_ci", None):
        item["role_ci"] = produit.role_ci
    # ADVS7 — ``fiches`` (:func:`fiches_figees`) : la fiche de l'envoi remplace
    # celle du jour ; un produit absent de l'instantané garde celle du jour.
    fiche = (fiches or {}).get(str(getattr(produit, "pk", "")))
    if fiche:
        item.update({cle: fiche.get(cle) for cle in _CHAMPS_FICHE_FIGEE})
    # T4-V2-010 — ``protection_fiche`` (``regles_calcul.protection_fiche_ouverte``,
    # nouveaux rendus seulement) : la description, fiche figée comprise,
    # n'affirme pas une protection que la fiche technique ne publie pas.
    if protection_fiche and item.get("description"):
        # La preuve FIGÉE à l'envoi quand l'instantané la porte (un envoyé
        # relit ce que son client a reçu, quoi qu'il arrive à la fiche) ; la
        # fiche du jour pour un brouillon ou un instantané plus ancien.
        protection = (fiche[_PREUVE_FIGEE] if fiche and _PREUVE_FIGEE in fiche
                      else getattr(getattr(produit, "fiche_technique", None),
                                   "var_protection_marche_a_sec", None))
        item["description"] = _description_prouvee(item["description"], produit, protection)
    return item


def _garde_sa_garantie(devis) -> bool:
    """D-ACAL-356 — le texte de garantie de ce devis reste-t-il celui de son
    rendu ? Oui s'il a été ACCEPTÉ ou SIGNÉ avant la mise en service de la règle
    (D-ACAL-194, ``selectors_deploiement.instant_garantie_imprimee``), et pour un
    devis AGRICOLE sorti du brouillon. Tout autre devis prend la règle
    d'aujourd'hui (D-ACAL-181) et la garde une fois signé : le client reçoit le
    texte qu'il a lu.

    Un devis accepté sans signature (un jour, sans heure) le jour MÊME de la mise
    en service compte comme « avant », comme pour ``schema_textes_entiers_ouvert``."""
    if getattr(devis, "statut", "brouillon") == "brouillon":
        return False
    if getattr(devis, "mode_installation", None) == "agricole":
        return True
    from apps.ventes.domain.regles_calcul import FUSEAU_SIGNATURE, accepte_ou_signe_avant_retrait
    from apps.ventes.selectors_deploiement import instant_garantie_imprimee
    if accepte_ou_signe_avant_retrait(devis, instant_garantie_imprimee):
        return True
    if devis.statut != "accepte" or getattr(devis, "signature", None) is not None:
        return False
    # Ni date ni instant absents ici : la fonction partagée les compte comme « avant ».
    accepte_le = devis.date_acceptation
    if isinstance(accepte_le, datetime):
        accepte_le = accepte_le.date()
    return accepte_le <= instant_garantie_imprimee().astimezone(FUSEAU_SIGNATURE).date()


def _item_du_devis(ligne, taux_tva: Decimal, devis) -> dict:
    """L'item de rendu d'une ligne de ``devis`` : fiches figées de l'envoi
    (ADVS7) et, pour les nouveaux rendus, description prouvée par la fiche
    (T4-V2-010, ``regles_calcul.protection_fiche_ouverte``).

    P94-03, R104-8, D-ACAL-356 — la garantie imprimée porte les durées
    structurées de la fiche (:func:`garantie_imprimee`), celles figées à l'envoi
    pour un devis envoyé, sauf si :func:`_garde_sa_garantie`."""
    from apps.ventes.domain.classe_ligne import texte_de_panneau
    from apps.ventes.domain.regles_calcul import protection_fiche_ouverte
    item = _line_to_item(ligne, taux_tva, fiches_figees(devis),
                         protection_fiche=protection_fiche_ouverte(devis))
    if not _garde_sa_garantie(devis):
        item["garantie"] = garantie_imprimee(
            item["garantie"], item["_produit_nom"], item["garantie_mois"],
            item["garantie_production_mois"],
            est_panneau=texte_de_panneau(ligne, item["_produit_nom"], devis=devis))
    return item


def puissance_panneaux_lignes(lignes) -> tuple[int, int]:
    """``(nb_panneaux, watt)`` dérivés des lignes PANNEAU parmi ``lignes``.

    PVUNI (fondateur, 18/08/2026) — extrait de ``build_quote_data`` (la boucle
    « Derive power from the panel line(s) ») en fonction RÉUTILISABLE : la
    puissance SERVIE (page/PDF, via ``build_quote_data``) et celle des KPI
    internes (``reports.py`` « conçu vs vendu », ARC40) doivent juger le MÊME
    devis avec l'EXACTE même règle — une seconde dérivation qui diverge est
    précisément le défaut de l'incident DEV-202608-0007 (deux nombres de
    panneaux, deux coûts, dans le même document). ``lignes`` est la liste DÉJÀ
    filtrée (lignes produit non optionnelles, ``LigneDevis.compte_dans_totaux``)
    que l'appelant possède ; aucune requête n'est faite ici.

    ``watt`` retombe sur ``_DEFAULT_WATT`` (710 W) quand aucune ligne panneau
    n'est exploitable. CE REPLI NE SORT JAMAIS SUR UN DOCUMENT CLIENT : depuis
    M3 (audit du 19/08/2026) le moteur de devis lit ``panneaux_et_watt_lu``,
    qui rend ``None`` au lieu du défaut. Ce contrat-ci reste inchangé pour le
    KPI INTERNE « conçu vs vendu » (``apps/ventes/reports.py``), qui a besoin
    d'un ordre de grandeur et n'imprime rien au client.
    """
    nb_panneaux, watt = panneaux_et_watt_lu(lignes)
    return nb_panneaux, (watt or _DEFAULT_WATT)


def panneaux_et_watt_lu(lignes) -> tuple:
    """``(nb_panneaux, watt LU)`` — ``watt`` vaut ``None`` s'il est ILLISIBLE.

    M3 (audit adversarial du 19/08/2026) — « × 710 W » était imprimé sur des
    devis dont AUCUNE ligne ni fiche produit ne porte 710 W : le défaut
    catalogue passait pour une lecture. Une puissance unitaire non lue est
    désormais absente, et le document écrit « N panneaux » tout court.

    Ordre de lecture, inchangé : fiche technique du produit (PV11) puis
    désignation / nom du produit. Une ligne PANNEAU : son rôle RANGÉ, sinon les
    mots-clés (:func:`_est_panneau_lu`).
    """
    nb_panneaux = 0
    watt = None
    for li in lignes:
        designation = getattr(li, "designation", "") or ""
        produit = getattr(li, "produit", None)
        produit_nom = getattr(produit, "nom", "") or ""
        if _est_panneau_lu(li, designation, produit_nom):
            nb_panneaux += int(round(float(getattr(li, "quantite", 0) or 0)))
            watt = (watt
                    or _fiche_watt(produit)
                    or _parse_watt(designation, produit_nom))
    return nb_panneaux, watt


def _est_panneau_lu(ligne, designation, produit_nom):
    """Lecteurs en aval — ``ligne`` est-elle un panneau ? Le rôle RANGÉ sur la
    ligne (``domain.classe_ligne``), sinon ``_is_panel`` sur désignation + nom."""
    from apps.ventes.domain.classe_ligne import est
    return est(ligne, _is_panel, lambda: _is_panel(designation, produit_nom))


def paires_panneaux_lues(lignes):
    """``[(quantité entière, watt lu | None)]`` de CHAQUE ligne panneau (fiche, puis désignation / nom) :
    la lecture que :func:`kwc_lu_des_panneaux` somme, exposée pour comparer des entiers exacts."""
    paires = []
    for li in lignes:
        designation = getattr(li, "designation", "") or ""
        produit = getattr(li, "produit", None)
        produit_nom = getattr(produit, "nom", "") or ""
        if _est_panneau_lu(li, designation, produit_nom):
            paires.append((int(round(float(getattr(li, "quantite", 0) or 0))),
                           _fiche_watt(produit) or _parse_watt(designation, produit_nom)))
    return paires


def kwc_lu_des_panneaux(lignes):
    """AGNR69 — kWc = Σ quantité × watt lu de CHAQUE ligne panneau (fiche,
    puis désignation / nom), la règle de ``solar.js::kwcPanneauxOption`` ; une
    ligne au watt illisible prend le watt de la 1re ligne lisible. ``None``
    sans panneau ou sans aucun watt lu (M3 : aucun watt inventé)."""
    paires = paires_panneaux_lues(lignes)
    premier = next((w for _n, w in paires if w), None)
    if not premier or not sum(n for n, _w in paires):
        return None
    return round(sum(n * (w or premier) for n, w in paires) / 1000, 2)


def kwc_des_lignes(lignes, nb, watt, devis):
    """AGNR69 — le kWc imprimé : ``None`` sans panneau / watt lu ; niveau 12
    (``REGLES_ECARTS_0411``) : :func:`kwc_lu_des_panneaux` ; avant : compte ×
    watt de la 1re ligne lisible (rendu d'hier)."""
    from apps.ventes.domain.regles_calcul import (
        REGLES_ECARTS_0411, regles_au_moins)
    if not (nb and nb > 0 and watt):
        return None
    if devis is not None and regles_au_moins(devis, REGLES_ECARTS_0411):
        return kwc_lu_des_panneaux(lignes)
    return round(nb * watt / 1000, 2)


def _drapeau_classe_par_role(devis):
    """Lecteurs en aval — ``{"classe_par_role": True}`` quand ce devis classe ses
    lignes par le rôle rangé (``regles_calcul.classe_par_role_ouverte``), sinon
    ``{}`` : un devis envoyé avant la coupure reste octet-identique."""
    from apps.ventes.domain.regles_calcul import classe_par_role_ouverte
    return {"classe_par_role": True} if classe_par_role_ouverte(devis) else {}

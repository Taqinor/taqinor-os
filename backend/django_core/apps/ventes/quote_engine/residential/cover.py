# -*- coding: utf-8 -*-
# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""
quote_engine residential — PAGE 1 (cover + financial hook).

`build(ctx) -> str` returns the INNER HTML of one A4 page (210mm × 297mm).
NO `<div class="page">` wrapper, NO `<html>`, NO footer — the harness paints a
13mm footer at the very bottom, so all content here stays in the top ~283mm.

Design language (kept on-brand with the existing premium engine): dark-navy
hero, gold accents, ROI-green, DM Serif Display / Playfair headlines, DM Sans
body, generous whitespace, rounded 12px cards with 1px hairline borders.

Every class is prefixed `c1-` so it can never clash with pages 2/3.
Every money number goes through `ctx["fmt"]`; currency is MAD; language FR.
"""

import logging

from ..i18n_labels_residentiel import accord_annees_ar
from ..montants import decimale
from .. import logo as _logo

logger = logging.getLogger(__name__)


def libelle_fixe(d, cle, fr, **valeurs):
    """APDF8 — libellé FIXE du gabarit résidentiel dans la langue du document.

    ``fr`` est le texte historique DÉJÀ composé : un document français reste
    octet pour octet celui d'hier. En / ar : la clé ``cle`` d'``i18n_labels``
    (via ``theme.libelle_doc``, isolée en RTL pour l'arabe), dont les ``{…}``
    reçoivent ``valeurs`` (date, nombre, marque déjà formatés)."""
    from . import theme
    if theme.langue_doc(d) == "fr":
        return fr
    valeur = theme.libelle_doc(d, cle, fr)
    return valeur.format(**valeurs) if valeurs else valeur


def pastille_validite(d, date):
    """ERR-CADV83-COUVERTURES — la réserve « prix révisable au-delà » ; un devis
    sous le niveau 11 garde la pastille qu'il a reçue. Lot 22 (fondateur
    06/12/2026) : devis accepté (``validite_prix_convenu``, posé par le
    builder), le prix est convenu — la date seule."""
    if d.get("regles_validite_historique") or d.get("validite_prix_convenu"):
        return libelle_fixe(d, "res_valable_jusqu", f"Valable jusqu'au {date}", date=date)
    return libelle_fixe(
        d, "op_validite_jusqu",
        f"Validit&#233;&#160;: jusqu&#8217;au {date} &#183; prix r&#233;visable au-del&#224;",
        date=date)


def libelle_cat(d, cle, **valeurs):
    """ERR-APDF-LIBELLES-FR-RESTANTS-EN-AR — libellé fixe lu au catalogue
    ``i18n_labels`` dans TOUTES les langues : sa valeur française EST le
    littéral d'origine du gabarit (octet pour octet), sans double saisie."""
    from .. import i18n_labels
    fr = i18n_labels.libelle(cle, "fr")
    return libelle_fixe(d, cle, fr.format(**valeurs) if valeurs else fr,
                        **valeurs)


#: CE2E7 — premiers mots d'un nom de BIEN ou de société (« Villa Bennani »,
#: « Résidence … », « Domaine … ») : jamais un prénom à saluer.
_MOTS_NON_PRENOM = frozenset((
    "villa", "residence", "domaine", "maison", "riad", "ferme", "appartement",
    "immeuble", "hotel", "societe", "ste", "sarl", "entreprise", "groupe",
    "lotissement", "propriete", "projet", "chantier", "clinique", "ecole"))


def _sans_accents(texte):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", str(texte or ""))
                   if unicodedata.category(c) != "Mn")


def _prenom_et_telephone(d, prenom, telephone):
    """CE2E7 (niveau 3) — ``(prénom salué, téléphone imprimé)`` : « +212 6 … »
    par LE formateur du PDF C&I ; prénom vide (« Bonjour, ») quand le nom
    commence par un bien ou une société. Devis envoyé avant : inchangés."""
    if d.get("regles_avant_2710") or d.get("regles_calcul_origine"):
        return prenom, telephone
    from ..ci.couverture import format_telephone
    if _sans_accents(prenom).lower() in _MOTS_NON_PRENOM:
        prenom = ""
    return prenom, format_telephone(telephone)


def fragment_ice_client(d, prefixe=""):
    """Demande du fondateur (24/11/2026) — devis RÉSIDENTIEL d'une entreprise :
    l'ICE du client (``client_ice``, posé par le builder pour tous les marchés
    et échappé au rendu comme ``client_full``) s'imprime sur la couverture et
    au bloc de signature, avec le libellé et la forme de la ligne du moteur
    legacy (« ICE&#160;: » en gras 600, même littéral dans les trois langues).

    ``prefixe`` (séparateur, espace) est porté À L'INTÉRIEUR du fragment :
    sans ICE la fonction rend ``""`` et le HTML reste octet pour octet celui
    d'avant. Fragment insécable et EN LIGNE (jamais un bloc) : il ne coûte une
    ligne que si la place manque, jamais une page."""
    ice = str(d.get("client_ice") or "").strip()
    if not ice:
        return ""
    return (f'{prefixe}<span class="ice-client" style="white-space:nowrap;">'
            f'<span style="font-weight:600;">ICE&#160;:</span>&#160;{ice}'
            f'</span>')


def nom_option(d, option, minuscule=False):
    """Nom de l'option ``"sans"`` / ``"avec"`` dans la langue du document :
    « Sans batterie » ou le libellé du builder (``libelle_avec``, BAT-DIFF)
    passent par ``i18n_labels.CLES_OPTION`` ; un nom saisi reste tel quel."""
    from . import theme
    from .. import i18n_labels
    nom = ("Sans batterie" if option == "sans"
           else str(d.get("libelle_avec") or "Avec batterie"))
    if nom in i18n_labels.CLES_OPTION and theme.langue_doc(d) != "fr":
        nom = theme.libelle_doc(d, i18n_labels.CLES_OPTION[nom], nom)
    return nom[:1].lower() + nom[1:] if minuscule else nom


def facture_recalculee(d):
    """D-ACAL-111 — la facture actuelle imprimée est-elle RECALCULÉE au tarif
    par tranches (moteur horaire, ``factures_source = etude_horaire``) sur un
    nouveau rendu (``phrases_pdf_2511``) ? Lu par la couverture et par les deux
    blocs « Comment nous calculons » (premium page 3, format avec étude)."""
    return bool(d.get("phrases_pdf_2511")) and d.get("factures_source") == "etude_horaire"


def _note_facture_recalculee(d, masquer_eco):
    """D-ACAL-111 (nouveaux rendus, ``phrases_pdf_2511``) — sous la facture
    « aujourd'hui » RECALCULÉE au tarif par tranches (moteur horaire,
    ``factures_source = etude_horaire``), la ligne approuvée par le fondateur ;
    '' sous les douze factures saisies, sans économie, ou pour un devis envoyé
    avant la coupure."""
    if masquer_eco or not facture_recalculee(d):
        return ""
    return ('<div class="c1-bigcut-note">'
            + libelle_cat(d, "res_facture_recalculee_tranches") + '</div>')


def build(ctx):
    from . import theme
    from .. import constants
    # QA-FIGURES — ancres ``data-figure`` masquées posées À CÔTÉ de chaque
    # chiffre client (jamais dedans : aucune chaîne existante ne change, aucun
    # rendu visible ne bouge). Voir ``quote_engine/figures.py``.
    from ..figures import ancre, option_economique

    d = ctx["d"]
    C = ctx["C"]
    fmt = ctx["fmt"]
    # QJR614 — le prix TTC des cartes d'option s'imprime au centime.
    fmt_mad = ctx.get("fmt_mad") or fmt
    fonts = ctx["fonts"]
    # R3 — héros photo de 53 mm (boîte « hero ») : le lockup TAQINOR (embarqué
    # ou téléversé) devient le mot-marque seul ; un logo société reste tel quel.
    logo_dark = _logo.pour_role(ctx["logo_dark"], "hero")
    charts = ctx["charts"]
    hero_img = ctx.get("hero_img", "")
    # QX4 — identité société (multi-tenant) : marque affichée sur la cover
    # (logo alt + « avec <marque> »), repli sur TAQINOR quand aucun profil.
    ident = ctx.get("ident") or {}
    brand = ident.get("brand_name") or "TAQINOR"

    # ── tokens ──────────────────────────────────────────────────────────────
    navy = C["navy"]
    navy_900 = C.get("navy_900", "#0F1E35")
    gold = C["gold"]
    gold_soft = C.get("gold_soft", "#FDF3E3")
    green = C["green"]
    green_bg = C.get("green_bg", "#E8F5EC")
    ink = C.get("ink", "#1F2937")
    muted = C.get("muted", "#6B7280")
    muted_2 = C.get("muted_2", "#9BA3AE")
    line = C.get("line", "#E5E7EB")
    line_soft = C.get("line_soft", "#EEF1F5")
    paper = C.get("paper", "#FFFFFF")
    wash = C.get("wash", "#F7F9FC")

    f_display = fonts["display"]   # DM Serif Display
    f_serif = fonts["serif"]       # Playfair Display
    f_sans = fonts["sans"]         # DM Sans

    # ── data ────────────────────────────────────────────────────────────────
    ref = d["ref"]
    date = d["date"]
    # QJR628 — correction après envoi / révision : le builder décide.
    marques_correction = "".join(
        f'<div class="c1-date">{m}</div>'
        for m in theme.marques_correction(d))
    client_full = theme.titlecase_name(d["client_full"])
    first_name = (client_full.split() or [client_full])[0]
    client_addr = d.get("client_addr", "")
    client_city = d.get("client_ville_libelle") or d.get("client_city", "")  # QJR591
    first_name, client_phone = _prenom_et_telephone(d, first_name, d.get("client_phone", ""))
    inst_type = (libelle_cat(d, "res_tag_residentielle")
                 if d.get("inst_type") == "Résidentielle"
                 else d.get("inst_type", ""))
    # One clean meta line — no dangling comma when address or city is empty.
    client_meta = theme.join_meta(client_addr, client_city, client_phone)
    kwc = d["puissance_kwc"]
    nb_pan = d["nb_panneaux"]
    wp = d["watt_par_panneau"]
    prod_kwh = d["prod_kwh"]
    total_sans = d["total_sans"]
    total_avec = d["total_avec"]
    roi_s = d["roi_s"]
    roi_a = d["roi_a"]
    eco_a_ann = d["eco_a_ann"]
    # Z2 (ORDRE FONDATEUR, 20/08/2026) — sans AUCUNE donnée réelle d'ancrage, la
    # synthèse économies n'existe pas (``renderer.synthese_economies`` → None) :
    # le −N %, l'avant/après, la couverture, le graphe mensuel, l'économie
    # annuelle et la rentabilité sont OMIS D'UN SEUL BLOC — jamais un « 0 »,
    # jamais un demi-bloc, jamais un avertissement à la place.
    # QJR209 — le drapeau MT (``masquer_economies``, levé par le builder sur un
    # dossier moyenne tension sans économies d'étude) masque la MÊME couche :
    # lu ici en plus de ``masquer_synthese`` pour qu'un appelant qui monterait
    # un ``d`` sans passer par ``renderer._augment`` ne puisse pas imprimer un
    # chiffre BT sur un dossier MT.
    masquer_eco = bool(d.get("masquer_synthese") or d.get("masquer_economies"))
    # QJR666 (décision fondateur 01/10) — « graphe mensuel » DÉCOCHÉ au
    # dialogue PDF (``show_monthly = False``) : la carte « Votre facture mois
    # par mois » n'est pas imprimée. Défaut ``True`` : page inchangée.
    masquer_mensuel = d.get("show_monthly") is False
    # QA-FIGURES — l'option que décrit la synthèse −N % / donut (``eco_option``).
    _eco_opt = option_economique(d)
    annual_before = d.get("annual_before") or 0
    annual_after = d.get("annual_after") or 0
    coverage_pct = d.get("coverage_pct") or 0
    # PVCOV — même valeur que la proposition en ligne (synthese_economies) ;
    # repli sur la formule historique si un appelant fournit un d incomplet.
    pct_cut = d.get("pct_cut")
    if pct_cut is None:
        pct_cut = round((1 - annual_after / max(1, annual_before)) * 100)
    # Tangible monthly framing (research: a monthly figure lands harder than an
    # annual one) — derived straight from the annual before/after, never invented.
    month_before = round(annual_before / 12)
    month_after = round(annual_after / 12)
    # Environmental impact — a CALCULATION, not an invented statistic: the
    # Moroccan grid factor lives in quote_engine.constants (M8, 19/08/2026),
    # source UNIQUE partagée avec apps/web.
    #
    # CO2SRC (règle « chiffres vérifiés », 2026-08-26) — L'ÉQUIVALENCE EN
    # ARBRES EST RETIRÉE. « ≈ N arbres plantés » reposait sur 22 kg de CO₂
    # absorbés par arbre et par an : un ordre de grandeur de vulgarisation que
    # rien, ni ici ni sur le site, ne source — alors qu'il variait d'un facteur
    # 5 selon l'essence, l'âge et le climat. La tonne annuelle, elle, se dérive
    # d'une production RÉELLE et reste imprimée (son facteur reste à sourcer
    # précisément, cf. constants.CO2_T_PAR_MWH). La bande s'omet entièrement
    # sans production — jamais un « 0 tonne ».
    co2_t = prod_kwh * constants.CO2_T_PAR_MWH / 1000.0
    co2_txt = (decimale(f"{co2_t:.1f}") if co2_t < 10
               else fmt(co2_t))
    impact_html = (f"""
    <!-- IMPACT STRIP ───────────────────────────────────────────────────── -->
    <div class="c1-impact">
      <svg viewBox="0 0 24 24" fill="none"><path d="M12 21c5-1 8-5 8-11V5l-5 1c-5 1-8 4-8 9 0 .7.1 1.4.3 2"
        stroke="{green}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M7 21c0-4 2-7 6-9" stroke="{green}" stroke-width="1.7" stroke-linecap="round"/></svg>
      <div class="c1-impact-t">{libelle_cat(d, 'res_impact_planete', co2=co2_txt)}</div>
    </div>""" if co2_t > 0 else "")
    # M7 (audit du 19/08/2026) — la validité vient du DEVIS (date_validite,
    # sinon création + réglage société), servie par le builder ; plus de
    # « 30 jours » par défaut. Indéterminable ⇒ la pastille disparaît.
    validity_days = d.get("validity_days")
    # QRES31 — échéance absolue sur la pastille (une date butoir concrète
    # engage plus que « 30 jours ») ; repli sur la durée si date illisible.
    _valid_until = (d.get("valid_until") or "").strip() or (
        theme.valid_until(date, validity_days) if validity_days else "")
    validity_pill = pastille_validite(d, _valid_until) if _valid_until else ""
    sans_bullets = d.get("sans_bullets", []) or []
    avec_bullets = d.get("avec_bullets", []) or []
    # QX5 — n'imprime JAMAIS d'option fantôme : deux cartes seulement quand le
    # devis porte réellement deux options (réseau ET hybride+batterie). Un devis
    # mono-option (batterie seule / réseau seul / choix vendeur restreint) rend
    # UNE carte pleine largeur pour l'option réelle — jamais une « Sans batterie »
    # fabriquée sans onduleur. Repli sûr : sans drapeau explicite, comportement
    # deux-options historique.
    deux_options = bool(d.get("deux_options", True))
    avec_ok = bool(d.get("avec_ok", True))
    # QX7a — couverture solaire : étiquetée « estimation » quand la conso réelle
    # est inconnue (dérivée d'une facture, pas d'une conso kWh réelle).
    cov_est_txt = (libelle_cat(d, "op_estimation")
                   if d.get("coverage_estimated") else "")
    # QRES4 — cohérence donut / gros pourcentage : quand la couverture (part de
    # la conso produite) dépasse nettement la baisse de facture (part
    # autoconsommée valorisée), une ligne explique l'écart au lieu de laisser
    # « −85 % » côtoyer « 100 % » sans lien apparent.
    # QRES24 — le MENSUEL devient la ligne primaire du hook (l'ancrage le plus
    # parlant pour un ménage) ; l'annuel passe en secondaire. Quand le devis
    # porte deux options, une légende dit sur QUELLE option les chiffres du
    # hook sont calculés (ils lisent l'option recommandée avec batterie).
    # CJ2b — le libellé de cette légende SUIT désormais la série réellement
    # employée par la synthèse (``eco_option``, publié par
    # ``renderer.synthese_economies``) au lieu de supposer « avec batterie ».
    # Les deux coïncidaient toujours, mais par coïncidence : si la règle Q2
    # changeait d'option, la légende aurait continué d'annoncer l'autre. La
    # CONDITION d'affichage, elle, ne bouge pas (deux options) — la couverture
    # est une page pleine, on ne lui ajoute pas une ligne au passage.
    opt_caption = ""
    if deux_options:
        # AMOT21 — libellé SERVEUR de l'option 2 (BAT-DIFF : « hybride,
        # batterie plus tard »), jamais « avec batterie » codé en dur.
        _opt_txt = nom_option(
            d, "avec" if d.get("eco_option", "avec") == "avec" else "sans",
            minuscule=True)
        # Guillemets DOUBLES à l'extérieur : aucun antislash dans la f-string
        # (RENDERING_NOTES.md §3 — la prod rend les PDF sur Python 3.11, où un
        # antislash dans une f-string est une SyntaxError).
        # AMOT33 — « recommandée » seulement quand le serveur recommande
        # CETTE option ; sinon les chiffres décrivent l'option titrée.
        from ..figures import option_recommandee as _reco_de
        _qual = ("res_chiffres_reco"
                 if _reco_de(d) == d.get("eco_option", "avec")
                 else "res_chiffres_presentee")
        opt_caption = ('<div class="c1-bigcut-cap">'
                       + libelle_cat(d, _qual, option=_opt_txt) + '</div>')

    cov_gap_note = _note_facture_recalculee(d, masquer_eco)  # D-ACAL-111
    if not masquer_eco and coverage_pct - pct_cut >= 10:
        cov_gap_note = '<div class="c1-bigcut-note">' + libelle_fixe(
            d, "res_pourquoi_pas_cov", (
                'Pourquoi pas −{cov} % ? Seuls les kWh '
                'autoconsommés réduisent la facture (loi 82-21) — le surplus '
                'injecté n\'est pas rémunéré.').format(cov=coverage_pct),
            cov=coverage_pct) + '</div>' + cov_gap_note

    kwc_str = decimale(f"{kwc:.2f}".rstrip("0").rstrip("."))
    # ── F1/L-2OPT (26/08/2026) — LE PRIX AU kWc D'UNE OPTION SE CALCULE SUR LE
    # kWc DE CETTE OPTION ────────────────────────────────────────────────────
    # ``kwc`` est le scalaire legacy : quand les deux options ne portent pas le
    # même nombre de panneaux, il vaut celui de l'option AVEC (repli documenté
    # du builder). La carte « Option 1 — Sans batterie » divisait donc SON
    # total par le kWc de l'AUTRE option : un prix au kWc ~15 % trop bas, sur
    # le seul chiffre qu'un client compare d'un devis à l'autre.
    # Options égales (tout l'existant) ⇒ les deux valeurs sont ``kwc``, rendu
    # byte-identique. Option sans kWc lisible ⇒ repli sur le scalaire, jamais
    # un chiffre fabriqué.
    _divergent = bool(d.get("panneaux_divergents"))
    kwc_sans = (d.get("puissance_kwc_sans") or kwc) if _divergent else kwc
    kwc_avec = (d.get("puissance_kwc_avec") or kwc) if _divergent else kwc
    pkwc_sans = fmt(total_sans / kwc_sans) if kwc_sans else "—"
    pkwc_avec = fmt(total_avec / kwc_avec) if kwc_avec else "—"

    # ── F1/L-2OPT (26/08/2026) — LA VIGNETTE « PUISSANCE » PORTE LES DEUX
    # VALEURS QUAND ELLES DIVERGENT ──────────────────────────────────────────
    # Sur un document à DEUX options de tailles différentes, cette vignette
    # annonçait un kWc unique (celui de l'option AVEC) pendant que la bande de
    # la page 2 affiche honnêtement « 15,62 · 18,46 » : deux pages, deux
    # vérités. Même format, même style sobre que la page 2
    # (``residential.options``). Sur un document mono-option, le builder a déjà
    # recalé le scalaire sur la variante rendue : rien à faire ici. Devis non
    # divergent (tout l'existant) ⇒ HTML byte-identique.
    def _num_kwc(v):
        return decimale(f'{v:g}')

    _nb_s, _nb_a = d.get("nb_panneaux_sans"), d.get("nb_panneaux_avec")
    kpi_kwc_v = kwc_str
    # QJR17 (c) — MÊME DOCTRINE que la vignette du moteur legacy (M3) et que la
    # puce du builder : une puissance unitaire ILLISIBLE (None) s'imprimait
    # littéralement « × None W ». On écrit « N panneaux » tout court, et rien
    # du tout quand le compte lui-même manque — jamais un défaut catalogue.
    if nb_pan and wp:
        kpi_kwc_l = libelle_cat(d, "res_kpi_puissance_nw", n=nb_pan, w=wp)
    elif nb_pan:
        kpi_kwc_l = libelle_cat(d, "res_kpi_puissance_n", n=nb_pan)
    else:
        kpi_kwc_l = libelle_cat(d, "res_kpi_puissance")
    # La vignette ne GRANDIT pas : deux valeurs tiennent en réduisant le corps
    # du nombre (17 → 13 pt, style en ligne), et la ligne de légende reste sur
    # UNE ligne — la page 1 est une page pleine, un retour à la ligne de plus y
    # coûterait une 4ᵉ page (garde des trois pages). La puissance unitaire
    # (« × 710 W ») n'est pas répétée ici : elle est déjà portée, par option,
    # par la bande et le tableau comparatif de la page 2.
    kpi_kwc_style = ""
    kpi_kwc_ancres = ancre("puissance_kwc", kpi_kwc_v)
    if _divergent and deux_options and kwc_sans and kwc_avec and _nb_s and _nb_a:
        kpi_kwc_v = f"{_num_kwc(kwc_sans)} · {_num_kwc(kwc_avec)}"
        kpi_kwc_ancres = (ancre("puissance_kwc", _num_kwc(kwc_sans), "sans")
                          + ancre("puissance_kwc", _num_kwc(kwc_avec), "avec"))
        kpi_kwc_style = ' style="font-size:13pt;"'
        kpi_kwc_l = libelle_cat(d, "res_kpi_puissance_sans_avec",
                                s=f"{_nb_s:g}", a=f"{_nb_a:g}")

    # ── PDFPROD (27/08/2026) — LA VIGNETTE « PRODUCTION » SUIT LES DEUX
    # OPTIONS, EXACTEMENT COMME LA VIGNETTE « PUISSANCE » ─────────────────────
    # La production DÉRIVE du kWc : sur un devis dont les deux options ne
    # portent pas le même champ PV, le scalaire ``prod_kwh`` ne décrit qu'UNE
    # des deux (celle de l'option AVEC — repli documenté du builder). La page 1
    # annonçait donc une production unique juste sous une puissance affichée
    # « sans · avec ». Le builder publie déjà les deux valeurs
    # (``prod_kwh_sans`` / ``prod_kwh_avec``) : on les rend du même geste.
    # Deux gardes en plus du miroir kWc :
    #   · les deux valeurs doivent DIFFÉRER — une production SAISIE dans
    #     l'étude vaut pour les deux options (builder : réalignement), et
    #     « 8 065 · 8 065 » n'aurait aucun sens ;
    #   · corps réduit à 12 pt (et non 13) : une production s'écrit sur 5 à 6
    #     chiffres, la paire est plus longue que celle des kWc et la vignette
    #     ne doit ni s'élargir ni passer à la ligne (garde des trois pages).
    # Devis non divergent (tout l'existant) ⇒ HTML byte-identique.
    _prod_s, _prod_a = d.get("prod_kwh_sans"), d.get("prod_kwh_avec")
    kpi_prod_v = fmt(prod_kwh)
    kpi_prod_l = libelle_cat(d, "res_kpi_production")
    kpi_prod_style = ""
    kpi_prod_ancres = ancre("production_annuelle_kwh", kpi_prod_v)
    if (_divergent and deux_options and _prod_s and _prod_a
            and _prod_s != _prod_a):
        kpi_prod_v = f"{fmt(_prod_s)} · {fmt(_prod_a)}"
        kpi_prod_ancres = (
            ancre("production_annuelle_kwh", fmt(_prod_s), "sans")
            + ancre("production_annuelle_kwh", fmt(_prod_a), "avec"))
        kpi_prod_style = ' style="font-size:12pt;"'
        kpi_prod_l = libelle_cat(d, "res_kpi_production_sans_avec")

    # ── QRP1 — LIEN TOKENISÉ + QR SUR LA PAGE 1 ─────────────────────────────
    # Le lien vers la proposition INTERACTIVE (page client tokenisée) ne vivait
    # que sur la page signature : un client qui repose le document après la
    # page 1 ne savait pas qu'une version en ligne existe. La vignette se pose
    # dans la carte « facture mois par mois », À DROITE du graphe : ce dernier
    # est rendu à 33,5 mm de haut pour ~118 mm de large dans une carte de
    # 182 mm — la place était DÉJÀ vide. La rangée prend la hauteur du graphe,
    # donc la page 1 ne grandit PAS d'un millimètre (garde des trois pages).
    #
    # SOURCE DU LIEN : ``d['links']['signer']``, posé par ``builder`` (QX6 —
    # ShareLink tokenisé, ``utils.client_links.chemin_proposition``). On ne
    # forge RIEN ici et on n'ajoute AUCUN paramètre de requête : le QR encode
    # l'URL telle quelle. Ce que cette URL contient, exactement : le SLUG du
    # nom du client dans le CHEMIN (PV84 — cosmétique, jamais vérifié côté
    # serveur) puis le jeton. Aucune adresse, aucune coordonnée GPS, et rien en
    # query. La forme AFFICHÉE sous le code, elle, est tronquée à
    # « <hôte>/proposition » : ni le nom ni le jeton ne s'impriment en clair.
    # Le repli historique de ``renderer._augment`` (« <site>/signer/<ref> »,
    # jamais servi par le site) est explicitement EXCLU : sans vraie
    # proposition en ligne, la vignette s'omet plutôt que d'imprimer un QR
    # qui mène à un 404.
    _signer = ((d.get("links") or {}).get("signer") or "").strip()
    qr_uri = ""
    qr_href = ""
    qr_disp = ""
    if "/proposition/" in _signer:
        qr_href = theme.normaliser_lien(_signer)
        qr_disp = theme.lien_affiche(_signer)
        # Correction M sans logo central : le MÊME lien tient en beaucoup moins
        # de modules qu'en H+logo (la vignette de la page 3). MESURÉ, zone de
        # silence comprise : 41 modules de large pour un lien courant (61
        # caractères), 45 avec le slug du nom, 53 dans le pire cas réaliste
        # (domaine locataire long + slug long + jeton) — soit de 0,46 à
        # 0,36 mm par module à 19 mm de côté. A6 — ``border=4`` : 4 modules de
        # zone de silence au lieu de 2, la marge que réclament les lecteurs
        # quand le code est posé dans une carte bordée. Vide si la roue
        # ``qrcode`` manque → tout le bloc s'omet (le lien de la page 3 reste,
        # lui, entier).
        qr_uri = theme.qr_data_uri(qr_href, logo=False, correction="M",
                                   box_size=10, border=4)

    qr_inner = ""
    if qr_uri:
        qr_inner = (
            '<div class="c1-qr-t">'
            + libelle_fixe(d, "res_consultez_proposition",
                           'Consultez votre<br>proposition interactive')
            + '</div>'
            f'<img class="c1-qr-i" src="{qr_uri}" '
            'alt="QR — votre proposition en ligne">'
            f'<div class="c1-qr-u"><a href="{qr_href}">{qr_disp}</a></div>')

    # check + arrow glyphs (inline SVG renders crisply in WeasyPrint)
    check = (f'<svg class="c1-chk" viewBox="0 0 14 14">'
             f'<circle cx="7" cy="7" r="7" fill="{green_bg}"/>'
             f'<path d="M4 7.2l2 2 4-4.4" stroke="{green}" stroke-width="1.6" '
             f'fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>')
    arrow = (f'<svg viewBox="0 0 28 16" class="c1-arrow">'
             f'<path d="M2 8h20M16 2l7 6-7 6" stroke="{gold}" stroke-width="2.4" '
             f'fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>')

    def bullets(items):
        items = items[:3]
        return "".join(
            f'<li>{check}<span>{b}</span></li>' for b in items
        )

    # ── Hero background: real installation photo + navy gradient overlay so
    # the logo, ref and "Bonjour …" stay readable. No photo -> flat navy. ─────
    # QRES23 — duotone navy CONTRÔLÉ : voiles renforcés (l'image refroidit,
    # le bord droit reste navy — jamais de dérive brune sous le texte).
    if hero_img:
        hero_bg = (
            "linear-gradient(180deg,rgba(15,30,53,0.78) 0%,"
            "rgba(15,30,53,0.44) 42%,rgba(15,30,53,0.94) 100%),"
            "linear-gradient(100deg,rgba(15,30,53,0.90) 0%,"
            "rgba(20,36,62,0.52) 58%,rgba(26,43,74,0.34) 100%),"
            f"url('data:image/jpeg;base64,{hero_img}') center 38%/cover no-repeat"
        )
    else:
        hero_bg = navy_900

    # Z2 — règles ajoutées UNIQUEMENT quand la couche économique est omise :
    # le document normal garde une feuille de style inchangée au caractère près.
    sobre_css = ("" if not masquer_eco else """
/* Z2 — page 1 sans couche économique (aucune donnée réelle d'ancrage) : le
   bloc « −N % », la donut et le graphe mensuel sont absents ; l'espace rendu
   revient aux vignettes techniques et aux cartes d'option. */
.c1-wrap-sobre{padding-top:14mm;}
.c1-wrap-sobre .c1-kpis{margin-top:0;}
.c1-wrap-sobre .c1-impact{margin-top:9mm;}
.c1-wrap-sobre .c1-opts{margin-top:11mm;}""")

    # ── CSS (all classes prefixed c1-) ──────────────────────────────────────
    css = f"""
<style>
.c1-root{{font-family:'{f_sans}',sans-serif;color:{ink};width:210mm;
  height:297mm;position:relative;background:transparent;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;}}
/* QRES26 — profondeur matière : ombre douce commune aux cartes du hook. */
.c1-hook-left,.c1-bill,.c1-kpi,.c1-opt,.c1-impact{{
  box-shadow:0 1px 2px rgba(26,43,74,.04),0 5px 14px rgba(26,43,74,.05);}}
.c1-root *{{box-sizing:border-box;}}
.c1-serif{{font-family:'{f_display}','{f_serif}',Georgia,serif;font-weight:400;}}
.c1-kicker{{font-size:7pt;letter-spacing:2.6px;font-weight:700;text-transform:uppercase;}}

/* ── HERO ──────────────────────────────────────────────────────────────── */
.c1-hero{{position:relative;background:{hero_bg};height:53mm;overflow:hidden;
  padding:8mm 14mm 0 14mm;border-bottom:2.5px solid {gold};}}
.c1-hero-glow{{position:absolute;top:-30px;right:-40px;width:300px;height:210px;
  background:radial-gradient(ellipse at 75% 18%,rgba(245,166,35,0.30) 0%,transparent 64%);
  pointer-events:none;}}
.c1-hero-top{{display:flex;align-items:flex-start;justify-content:space-between;
  position:relative;z-index:1;}}
.c1-logo{{{_logo.css_boite("hero")}}}
.c1-hero-meta{{text-align:right;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,0.45);}}
.c1-hero-meta .c1-ref-l{{font-size:6.5pt;letter-spacing:1.5px;text-transform:uppercase;
  color:{muted_2};}}
.c1-hero-meta .c1-ref-v{{font-size:11.5pt;font-weight:700;color:#fff;margin-top:1px;
  letter-spacing:.3px;}}
.c1-hero-meta .c1-date{{font-size:8pt;color:rgba(255,255,255,0.72);margin-top:3px;}}
.c1-pill-gold{{display:inline-block;margin-top:6px;background:{gold};color:{navy_900};
  border-radius:20px;padding:3px 11px;font-size:7pt;font-weight:700;letter-spacing:.3px;}}
.c1-hero-body{{position:absolute;left:14mm;right:14mm;bottom:6.5mm;z-index:1;
  text-shadow:0 1px 6px rgba(0,0,0,0.40);}}
.c1-hero-kicker{{color:{gold};margin-bottom:6px;}}
.c1-hello{{font-size:37pt;color:#fff;line-height:0.98;letter-spacing:-0.6px;}}
.c1-sub{{font-size:11pt;color:rgba(255,255,255,0.88);margin-top:7px;font-weight:400;}}

/* ── CLIENT + CREDIBILITY LINE ─────────────────────────────────────────── */
/* QRES41 — rangée identité sûre pour les LONGUES adresses : le méta est un
   bloc flex:1/min-width:0 qui REPLIE proprement (le téléphone ne chevauche
   plus jamais le nom), la pastille reste calée en haut à droite. */
/* QRES41 — TABLE CSS, pas flex (RENDERING_NOTES §1 : le flex WeasyPrint
   superposait le méta replié sur le nom). Nom insécable | adresse qui replie
   proprement | pastille calée à droite. */
/* QRES60 — marge haute réduite : une adresse sur DEUX lignes ne pousse plus
   les cartes d'option dans le pied de page (leur bord bas restait rogné). */
.c1-client{{display:table;table-layout:auto;width:182mm;margin:3.5mm 14mm 0;
  font-size:8.5pt;color:{muted};line-height:1.3;}}
.c1-client-nom{{display:table-cell;white-space:nowrap;vertical-align:top;
  color:{ink};font-weight:700;padding-right:8px;}}
.c1-client-meta{{display:table-cell;width:100%;vertical-align:top;}}
.c1-tag-cell{{display:table-cell;white-space:nowrap;vertical-align:top;
  padding-left:9px;}}
.c1-dot{{color:{line};font-weight:700;}}
.c1-tag{{display:inline-block;background:{wash};border:1px solid {line};
  border-radius:20px;padding:2px 10px;font-size:7pt;font-weight:600;
  color:{navy};letter-spacing:.3px;}}
.c1-trust{{display:flex;align-items:center;gap:8px;padding:2mm 14mm 0 14mm;}}
.c1-trust-line{{flex:1 1 0;height:1px;background:{line_soft};}}
.c1-trust-txt{{font-size:7pt;letter-spacing:.12em;text-transform:uppercase;
  font-weight:700;color:{muted_2};white-space:nowrap;word-spacing:.35em;}}
.c1-trust-txt b{{color:{muted_2};font-weight:700;}}

/* ── MONEY HOOK ────────────────────────────────────────────────────────── */
.c1-wrap{{padding:3.5mm 14mm 0 14mm;}}{sobre_css}
/* CSS table (not flex) so the two cards auto-equalise height — WeasyPrint flex
   align-stretch left the donut card ~24pt short of the hook card. */
.c1-hook{{display:table;width:100%;border-spacing:0;}}
.c1-hook-left{{display:table-cell;vertical-align:middle;border:1px solid {line};
  border-radius:14px;padding:15px 18px;background:#fff;}}
.c1-hook-gap{{display:table-cell;width:14px;}}
.c1-hook-head{{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px;}}
.c1-hook-eyebrow{{color:{muted};font-size:6.5pt;letter-spacing:2px;text-transform:uppercase;
  font-weight:700;}}
.c1-bigcut{{display:flex;align-items:center;gap:18px;margin-top:8px;}}
.c1-bigcut-n{{font-family:'{f_display}','{f_serif}',serif;font-size:46pt;color:{gold};
  line-height:.82;letter-spacing:-1.5px;white-space:nowrap;margin-right:20px;}}
.c1-bigcut-n span{{font-size:22pt;vertical-align:top;}}
.c1-bigcut-t{{font-size:11.5pt;font-weight:700;color:{navy};line-height:1.15;}}
/* QRES42 — le NOUVEAU mensuel devient le héros chiffré (serif or, 29pt) ;
   l'ancien, barré, le surplombe en gris discret. */
.c1-bigcut-old{{font-size:8.5pt;color:{muted};margin-top:5px;white-space:nowrap;}}
.c1-bigcut-old s{{color:{muted_2};text-decoration-thickness:1.3px;}}
.c1-bigcut-new{{font-family:'{f_display}','{f_serif}',serif;font-size:29pt;
  color:{gold};line-height:1.02;margin-top:2px;letter-spacing:-0.5px;
  white-space:nowrap;}}
.c1-bigcut-new span{{font-size:11pt;color:{muted};font-family:'{f_sans}',sans-serif;}}
.c1-bigcut-m{{font-size:8pt;color:{muted};margin-top:3px;white-space:nowrap;}}
.c1-bigcut-m s{{color:{muted_2};text-decoration-thickness:1.2px;}}
.c1-bigcut-m b{{color:{navy};font-weight:700;}}
.c1-bigcut-cap{{font-size:6.8pt;color:{muted_2};margin-top:4px;}}
.c1-bigcut-note{{font-size:6.8pt;color:{muted_2};margin-top:6px;line-height:1.3;}}
.c1-cut{{background:{gold};color:{navy_900};font-weight:700;font-size:9.5pt;
  padding:3px 11px;border-radius:20px;letter-spacing:.2px;white-space:nowrap;}}
.c1-cmp{{display:flex;align-items:center;gap:12px;}}
.c1-cmp-col{{flex:1 1 0;min-width:0;}}
.c1-cmp-lab{{font-size:7.5pt;color:{muted};margin-bottom:2px;}}
.c1-cmp-old{{font-family:'{f_display}','{f_serif}',serif;font-size:17pt;color:{muted_2};
  text-decoration:line-through;text-decoration-thickness:1.5px;line-height:1.0;
  white-space:nowrap;}}
.c1-cmp-old .c1-u{{font-size:8.5pt;letter-spacing:0;}}
.c1-cmp-new{{font-family:'{f_display}','{f_serif}',serif;font-size:25pt;color:{gold};
  line-height:1.0;white-space:nowrap;letter-spacing:-0.5px;}}
.c1-cmp-new .c1-u{{font-size:10pt;color:{gold};}}
.c1-arrow{{width:30px;height:18px;flex-shrink:0;}}

/* Donut card — donut + caption read as ONE tight, centered unit. The PNG
   already bakes in "74%" + "couverture", so the caption only COMPLEMENTS it.
   The card stays a normal flex item (block); an INNER table-cell does the
   reliable vertical centring (WeasyPrint flex column centring is flaky). */
.c1-hook-right{{display:table-cell;vertical-align:middle;width:41mm;
  border:1px solid {line};border-radius:14px;
  background:linear-gradient(180deg,{wash},#ffffff 80%);}}
.c1-donut-tab{{display:table;width:100%;height:100%;}}
.c1-donut-cell{{display:table-cell;vertical-align:middle;text-align:center;
  padding:8px 5px;}}
.c1-donut-k{{font-size:6pt;letter-spacing:2px;text-transform:uppercase;
  font-weight:700;color:{muted_2};margin-bottom:3px;}}
.c1-donut{{height:31mm;width:31mm;display:inline-block;}}
.c1-donut-cap{{font-size:7.5pt;color:{navy};text-align:center;line-height:1.25;
  margin-top:3px;font-weight:600;}}
.c1-donut-cap span{{display:block;font-size:6.8pt;color:{muted};font-weight:400;
  margin-top:1px;}}

/* ── BILL CHART ────────────────────────────────────────────────────────── */
.c1-bill{{margin-top:12px;border:1px solid {line};border-radius:14px;background:#fff;
  padding:10px 16px 8px;}}
.c1-bill-head{{display:flex;align-items:baseline;justify-content:space-between;
  margin-bottom:4px;}}
.c1-bill-t{{font-size:7.5pt;font-weight:700;color:{navy};text-transform:uppercase;
  letter-spacing:.6px;}}
.c1-bill-leg{{font-size:6.5pt;color:{muted};}}
.c1-bill-leg .c1-sw{{display:inline-block;width:8px;height:8px;border-radius:2px;
  vertical-align:middle;margin:0 3px 0 8px;}}
/* Cap chart height (PNG is ~3.3:1) so it stays crisp & airy, never dominates the
   page — centred so the shorter image reads as intentional, not floated. */
.c1-bill img{{height:33.5mm;width:auto;max-width:100%;display:block;margin:0 auto;}}
/* QRP1 — rangée graphe | vignette QR. TABLE, pas flex (RENDERING_NOTES §1) :
   les deux cellules s'égalisent et la hauteur de flux reste juste. La rangée
   prend la hauteur du GRAPHE (33,5 mm) — la vignette, plus courte, n'ajoute
   aucun millimètre à la page. Émise UNIQUEMENT quand le QR existe : sans lui,
   l'image reste l'enfant direct de la carte (rendu historique au bit près). */
.c1-billrow{{display:table;width:100%;table-layout:fixed;}}
.c1-billrow .c1-bill-cc{{display:table-cell;vertical-align:middle;}}
.c1-billrow .c1-qr-cell{{display:table-cell;width:34mm;vertical-align:middle;
  text-align:center;padding-left:5mm;border-left:1px solid {line_soft};}}
.c1-qr-t{{font-size:6.2pt;line-height:1.25;color:{navy};font-weight:700;
  letter-spacing:.02em;}}
.c1-qr-i{{height:19mm !important;width:19mm !important;display:block;
  margin:1.6mm auto 1.2mm !important;}}
.c1-qr-u{{font-size:5.6pt;color:{muted};letter-spacing:.01em;
  word-break:break-all;}}
.c1-qr-u a{{color:{muted};text-decoration:none;}}
/* QRP1 — variante autonome : sur un document SANS couche économique (Z2) la
   carte « facture » n'existe pas ; la vignette devient alors une bande fine
   posée sous le bandeau environnemental, où la page a de la place de reste. */
.c1-qrbox{{display:table;width:100%;margin-top:9px;border:1px solid {line};
  border-radius:12px;background:#fff;padding:8px 14px;}}
.c1-qrbox-t{{display:table-cell;vertical-align:middle;font-size:8pt;
  color:{ink};line-height:1.3;}}
.c1-qrbox-t b{{color:{navy};font-weight:700;}}
.c1-qrbox-t span{{display:block;font-size:6.8pt;color:{muted};margin-top:2px;
  word-break:break-all;}}
.c1-qrbox-q{{display:table-cell;width:20mm;vertical-align:middle;
  text-align:right;}}
.c1-qrbox-q img{{height:18mm;width:18mm;display:inline-block;}}

/* ── KPI CHIPS ─────────────────────────────────────────────────────────── */
.c1-kpis{{display:flex;gap:12px;margin-top:11px;}}
.c1-kpi{{flex:1 1 0;min-width:0;border:1px solid {line};border-left:4px solid {gold};
  border-radius:12px;padding:9px 14px;background:#fff;}}
.c1-kpi-v{{font-family:'{f_display}','{f_serif}',serif;font-size:17pt;color:{navy};
  line-height:1.0;}}
.c1-kpi-v .c1-u{{font-size:9pt;color:{muted};}}
.c1-kpi-l{{font-size:7pt;color:{muted};margin-top:3px;letter-spacing:.4px;}}

/* ── IMPACT STRIP ──────────────────────────────────────────────────────── */
.c1-impact{{display:flex;align-items:center;gap:9px;margin-top:9px;
  border:1px solid {green_bg};border-left:4px solid {green};border-radius:12px;
  background:linear-gradient(100deg,{green_bg},#ffffff 70%);padding:8px 14px;}}
.c1-impact svg{{width:15px;height:15px;flex-shrink:0;}}
.c1-impact-t{{font-size:8pt;color:{ink};line-height:1.25;}}
.c1-impact-t b{{color:{green};font-weight:700;}}

/* ── OPTION CARDS ──────────────────────────────────────────────────────── */
.c1-opts{{display:flex;gap:14px;margin-top:9px;}}
.c1-opt{{flex:1 1 0;min-width:0;border:1px solid {line};border-radius:14px;
  background:#fff;padding:13px 17px 12px;position:relative;display:flex;
  flex-direction:column;}}
.c1-opt.c1-reco{{border:1.5px solid {gold};
  background:linear-gradient(180deg,#FFFCF5,#ffffff 55%);}}
.c1-opt-head{{display:flex;align-items:flex-start;justify-content:space-between;
  margin-bottom:2px;}}
.c1-opt-k{{font-size:6.5pt;letter-spacing:2px;color:{gold};font-weight:700;
  text-transform:uppercase;}}
.c1-opt-name{{font-size:11.5pt;font-weight:700;color:{navy};margin-top:1px;}}
.c1-reco-pill{{background:{gold};color:{navy_900};border-radius:20px;padding:2px 9px;
  font-size:6.5pt;font-weight:700;letter-spacing:.4px;white-space:nowrap;}}
.c1-opt-price{{font-family:'{f_display}','{f_serif}',serif;font-size:24pt;color:{navy};
  line-height:1.0;margin-top:7px;letter-spacing:-0.5px;}}
.c1-opt-price .c1-u{{font-size:10pt;color:{muted};}}
.c1-opt-kwc{{font-size:7pt;color:{muted};margin-top:2px;}}
.c1-roi{{display:inline-flex;align-items:center;align-self:flex-start;gap:5px;
  background:{green_bg};color:{green};border-radius:20px;padding:3px 11px;
  font-size:8pt;font-weight:700;margin-top:8px;white-space:nowrap;}}
.c1-roi svg{{width:11px;height:11px;}}
.c1-opt-eco{{font-size:7.8pt;color:{muted};margin-top:5px;}}
.c1-opt-eco b{{color:{green};font-weight:700;}}
.c1-opt-hr{{height:1px;background:{line_soft};margin:9px 0 7px;}}
.c1-opt ul{{list-style:none;padding:7px 0 0;margin:7px 0 0;
  border-top:1px solid {line_soft};}}
.c1-opt li{{display:flex;align-items:flex-start;gap:7px;font-size:8pt;
  color:{ink};line-height:1.32;margin-bottom:3px;}}
.c1-chk{{width:12px;height:12px;flex-shrink:0;margin-top:1px;}}
.c1-opt li span{{min-width:0;}}
.c1-note{{font-size:6.5pt;color:{muted_2};font-style:italic;margin-top:auto;
  padding-top:5px;}}
/* QX5 — carte d'option unique : pleine largeur (aucune option fantôme). */
.c1-opt-full{{flex:1 1 100%;}}
</style>
"""

    # ── QX5 — cartes d'option (deux OU une seule, jamais fantôme) ───────────
    # QRES43 — chaque carte porte SON économie annuelle : l'option recommandée
    # (plus chère, payback plus long) montre enfin POURQUOI elle gagne.
    eco_s_ann = d.get("eco_s_ann")
    eco_a_ann = d.get("eco_a_ann")

    def _opt_card(kicker, name, price, pkwc, roi_v, bull, eco=None,
                  reco=False, full=False, opt=None):
        cls = "c1-opt" + (" c1-reco" if reco else "") + (" c1-opt-full" if full else "")
        pill = ('<span class="c1-reco-pill">'
                + libelle_fixe(d, "res_recommande", "Recommandé") + '</span>'
                if reco else "")
        # Z2 — économie annuelle et payback descendent du MÊME calcul que la
        # synthèse : sans ancrage réel, ils partent avec elle (le prix, lui,
        # est une donnée du devis et reste affiché).
        # …et le MOT suit le modèle, comme le KPI plus bas : « calculée »
        # quand le moteur horaire a réellement calculé (savings_model
        # 'horaire'), « estimée » sinon — même règle, une seule vérité.
        #
        # QJR210 (contre-visite du 30/08/2026) — LE MOT SUIT LE MODÈLE DE
        # *CETTE* OPTION, pas celui du document. Sur un devis à champs PV
        # divergents portant une étude horaire, ``pricing`` refuse le bloc
        # pour l'option qui ne fait plus la puissance décrite : cette colonne
        # est chiffrée par le moteur de repli pendant que le document déclare
        # encore 'horaire'. Le builder enregistre depuis QJR28 le modèle
        # EFFECTIF de chaque colonne (``savings_model_sans`` /
        # ``savings_model_avec``) — personne ne les lisait, et les deux cartes
        # portaient donc le même mot. Clé absente (dict d'appelant antérieur à
        # QJR28) ⇒ l'étiquette est OMISE : jamais un modèle deviné.
        _modele_opt = d.get(f"savings_model_{opt}") if opt else None
        eco_mot = ("" if not _modele_opt
                   else "_calculee" if _modele_opt == "horaire"
                   else "_estimee")
        eco_html = (
            '<div class="c1-opt-eco">'
            + libelle_cat(d, "res_opt_eco" + eco_mot, v=fmt(eco)) + '</div>'
            + ancre("economie_annuelle", fmt(eco), opt)
            if (eco and not masquer_eco) else "")
        # ERR-QAC-PAYBACK-JAMAIS-REMBOURSE-25-ANS — un cumul 25 ans qui ne
        # croise jamais zéro n'est pas « Rentabilisé en 25 ans » : la carte le
        # DIT, sans nombre d'années ni marqueur de payback.
        _jamais = bool(d.get(f"roi_{'a' if opt == 'avec' else 's'}_jamais"))
        if masquer_eco:
            roi_html = ""
        elif _jamais:
            roi_html = (f'<div class="c1-roi">{_roi_svg(green)}'
                        + libelle_cat(d, "res_non_rentabilise_25") + '</div>')
        else:
            roi_html = (
                f'<div class="c1-roi">{_roi_svg(green)}'
                + accord_annees_ar(libelle_cat(d, "res_rentabilise_en", n=_yrs(roi_v)), roi_v)
                + '</div>' + ancre("payback_ans", _yrs(roi_v), opt))
        return (
            f'<div class="{cls}">'
            f'<div class="c1-opt-head"><div>'
            f'<div class="c1-opt-k">{kicker}</div>'
            f'<div class="c1-opt-name">{name}</div></div>{pill}</div>'
            f'<div class="c1-opt-price">{fmt_mad(price)}<span class="c1-u">&nbsp;MAD</span></div>'
            f'{ancre("total_ttc", fmt_mad(price), opt)}'
            f'<div class="c1-opt-kwc">{libelle_cat(d, "res_prix_kwc", prix=pkwc)}</div>'
            f'{ancre("prix_kwc", pkwc, opt) if pkwc != "—" else ""}'
            f'{roi_html}'
            f'{eco_html}'
            f'<ul>{bullets(bull)}</ul>'
            '<div class="c1-note">'
            + libelle_fixe(d, "res_detail_page2",
                           "Détail &amp; équipement en page 2") + '</div>'
            f'</div>')

    # QJR210 — chaque carte NOMME son option (``opt``) : c'est par elle que le
    # mot « estimée / calculée » va chercher le modèle de SA colonne.
    # BAT-DIFF — le libellé de l'option « avec » vient du builder : « Avec
    # batterie », ou « Hybride, batterie plus tard » quand l'option est servie
    # sans batterie chiffrée. Absent (vieux dict) ⇒ libellé historique.
    if deux_options:
        # AMOT33 — la pastille « Recommandé » suit l'option RECOMMANDÉE par
        # le serveur ; aucune recommandation ⇒ aucune pastille.
        from ..figures import option_recommandee
        _reco = option_recommandee(d)
        opts_html = (
            _opt_card(libelle_cat(d, "res_option_n", n=1),
                      nom_option(d, "sans"), total_sans, pkwc_sans,
                      roi_s, sans_bullets, eco=eco_s_ann,
                      reco=(_reco == "sans"), opt="sans")
            + _opt_card(libelle_cat(d, "res_option_n", n=2),
                        nom_option(d, "avec"), total_avec, pkwc_avec,
                        roi_a, avec_bullets, eco=eco_a_ann,
                        reco=(_reco == "avec"), opt="avec"))
    elif avec_ok:
        # Option unique AVEC batterie : une carte pleine largeur, pas de « Sans »
        # fabriquée (dépourvue d'onduleur).
        opts_html = _opt_card(libelle_fixe(d, "res_votre_installation",
                                           "Votre installation"),
                              nom_option(d, "avec"), total_avec,
                              pkwc_avec, roi_a, avec_bullets, eco=eco_a_ann,
                              full=True, opt="avec")
    else:
        # Option unique SANS batterie (réseau seul) : une carte pleine largeur.
        opts_html = _opt_card(libelle_fixe(d, "res_votre_installation",
                                           "Votre installation"),
                              nom_option(d, "sans"), total_sans,
                              pkwc_sans, roi_s, sans_bullets, eco=eco_s_ann,
                              full=True, opt="sans")

    # GAMMES (fondateur 2026-08-18) — les mentions rédigées de garantie de
    # PERFORMANCE lisent la MÊME source que la bande de la page 3
    # (theme.warranties_for, dérivée de la composition réelle). Sans donnée
    # produit → la constante d'aujourd'hui (30 ans) ; sans panneau reconnu →
    # la mention est OMISE plutôt qu'inventée.
    _perf_ans = theme.performance_warranty_years(d)
    perf_phrase = (libelle_fixe(d, "res_perf_garantie",
                                f"performance garantie {_perf_ans}&nbsp;ans",
                                ans=_perf_ans) if _perf_ans else "")
    perf_sub = (f" —\n        {perf_phrase}." if perf_phrase else ".")
    perf_trust = (libelle_fixe(d, "res_perf_trust",
                               f"Performance garantie {_perf_ans} ans &middot; ",
                               ans=_perf_ans) if _perf_ans else "")

    # ── Z2 — couche économique de la page 1, rendue ou OMISE d'un seul bloc ──
    # Sans ancrage réel : l'accroche chiffrée, le bloc « −N % / avant-après »,
    # la donut de couverture, le graphe mensuel et la vignette « Économie
    # estimée » disparaissent ENSEMBLE. Ce qui reste est intégralement
    # traçable : identité, puissance et production composées, prix du devis.
    # QRP1 — bande QR autonome (documents sans carte « facture », cf. Z2).
    qr_solo_html = ""
    if qr_inner:
        qr_solo_html = (
            '<div class="c1-qrbox"><div class="c1-qrbox-t">'
            '<b>' + libelle_fixe(d, "res_consultez_proposition",
                                 "Consultez votre proposition interactive")
            + '</b>'
            f'<span>{qr_disp} '
            + libelle_fixe(d, "res_scannez_code", "— scannez le code")
            + '</span></div>'
            f'<div class="c1-qrbox-q"><img src="{qr_uri}" '
            'alt="QR — votre proposition en ligne"></div></div>')

    if masquer_eco:
        hero_sub_html = (
            '<div class="c1-sub">'
            + libelle_fixe(d, "res_votre_installation_solaire",
                           "Votre installation solaire")
            + f'{perf_sub}</div>')
        hook_html = ""
        bill_html = ""
        kpi_eco_html = ""
        # L'espace libéré revient au contenu réel : les vignettes techniques
        # et les cartes d'option respirent au lieu de laisser un trou.
        wrap_cls = " c1-wrap-sobre"
    else:
        hero_sub_html = (
            '<div class="c1-sub">'
            + libelle_fixe(d, "res_facture_reduite",
                           f'Votre facture d\'électricité réduite '
                           f'd\'environ {pct_cut}&nbsp;%', pct=pct_cut)
            + f'{perf_sub}</div>'
            + ancre("reduction_facture_pct", pct_cut, _eco_opt))
        hook_html = f"""
    <!-- MONEY HOOK ─────────────────────────────────────────────────────── -->
    <div class="c1-hook">
      <div class="c1-hook-left">
        <div class="c1-hook-eyebrow">{libelle_cat(d, 'res_hook_titre')}</div>
        <div class="c1-bigcut">
          <div class="c1-bigcut-n">&minus;{pct_cut}<span>%</span></div>{ancre("reduction_facture_pct", pct_cut, _eco_opt)}
          <div class="c1-bigcut-x">
            <div class="c1-bigcut-t">{libelle_cat(d, 'res_sur_facture')}</div>
            <div class="c1-bigcut-old">≈&nbsp;<s>{fmt(month_before)} {libelle_cat(d, 'ci_mad_mois')}</s>
              {libelle_cat(d, 'res_aujourdhui')}</div>{ancre("facture_mensuelle_avant", fmt(month_before))}
            <div class="c1-bigcut-new">{fmt(month_after)}<span>&nbsp;{libelle_cat(d, 'ci_mad_mois')}</span></div>{ancre("facture_mensuelle_apres", fmt(month_after), _eco_opt)}
            <div class="c1-bigcut-m">{libelle_cat(d, 'ci_soit')} <s>{fmt(annual_before)} {libelle_cat(d, 'ci_mad_an')}</s>
              &nbsp;&rarr;&nbsp;<b>≈&nbsp;{fmt(annual_after)} {libelle_cat(d, 'ci_mad_an')}</b></div>{ancre("facture_annuelle_avant", fmt(annual_before))}{ancre("facture_annuelle_apres", fmt(annual_after), _eco_opt)}
            {opt_caption}
          </div>
        </div>
        {cov_gap_note}
      </div>
      <div class="c1-hook-gap"></div>
      <div class="c1-hook-right">
        <div class="c1-donut-tab"><div class="c1-donut-cell">
          <div class="c1-donut-k">{libelle_cat(d, 'res_donut_titre')}</div>
          <img class="c1-donut" src="{charts['coverage']}" alt="Couverture solaire">{ancre("couverture_pct", coverage_pct, _eco_opt)}
          <div class="c1-donut-cap">{libelle_cat(d, 'res_donut_cap', est=cov_est_txt)}</div>
        </div></div>
      </div>
    </div>"""
        # QRP1 — corps de la carte : le graphe SEUL (rendu historique) ou une
        # rangée graphe | vignette QR. La rangée prend la hauteur du graphe :
        # la carte ne grandit pas, donc la pagination ne bouge pas.
        if qr_inner:
            bill_body = (
                '<div class="c1-billrow"><div class="c1-bill-cc">'
                f'<img src="{charts["bill"]}" '
                'alt="Facture mensuelle avant / après"></div>'
                f'<div class="c1-qr-cell">{qr_inner}</div></div>')
        else:
            bill_body = (f'<img src="{charts["bill"]}" '
                         'alt="Facture mensuelle avant / après">')
        bill_html = f"""
    <!-- BILL CHART ─────────────────────────────────────────────────────── -->
    <div class="c1-bill">
      <div class="c1-bill-head">
        <div class="c1-bill-t">{libelle_cat(d, 'res_facture_mois')}</div>
        <div class="c1-bill-leg">
          <span class="c1-sw" style="background:#C2CCDA;"></span>{libelle_cat(d, 'res_aujourdhui')}
          <span class="c1-sw" style="background:{gold};"></span>{libelle_cat(d, 'res_avec_marque', marque=brand)}
        </div>
      </div>
      {bill_body}
    </div>"""
        # CJ2b (ORDRE FONDATEUR, 21/08/2026) — « we cannot see the real
        # calculated saving ». Le libellé disait « estimée » même quand le
        # moteur horaire (CJ2a) avait CALCULÉ le chiffre heure par heure sur la
        # production PVGIS du chantier et la courbe de consommation du client.
        # Un calcul présenté comme une estimation est aussi malhonnête qu'une
        # estimation présentée comme un calcul : le mot suit désormais le
        # modèle réellement employé (``savings_model``, posé par ``pricing``).
        eco_kpi_label = (libelle_cat(d, "res_kpi_eco_calculee")
                         if d.get("savings_model") == "horaire"
                         else libelle_cat(d, "res_kpi_eco_estimee"))
        # ERR-QAH-FIG-KPI-ECO-RESEAU-SEUL — la vignette lit l'économie de
        # l'option que décrit la synthèse (``eco_option``, même règle que
        # ``_avec`` de ``synthese_economies``) : sur un devis réseau seul, c'est
        # ``eco_s_ann`` — jamais l'économie d'une batterie non proposée.
        _eco_kpi = d.get("eco_s_ann") if _eco_opt == "sans" else eco_a_ann
        kpi_eco_html = f"""      <div class="c1-kpi">
        <div class="c1-kpi-v">{fmt(_eco_kpi)}<span class="c1-u">&nbsp;{libelle_cat(d, 'ci_mad_an')}</span></div>{ancre("economie_annuelle", fmt(_eco_kpi), _eco_opt)}
        <div class="c1-kpi-l">{eco_kpi_label}</div>
      </div>
"""
        wrap_cls = ""

    # QRP1 — la vignette QR vit DANS la carte « facture » quand celle-ci
    # existe (rangée à hauteur de graphe, coût zéro) ; la bande autonome ne
    # sort QUE sur un document sans couche économique, où la place existe.
    # QJR666 — sans graphe mensuel, la vignette QR (qui vivait dans sa carte)
    # reprend la bande autonome.
    if masquer_mensuel and not masquer_eco:
        bill_html = ""
    qr_strip_html = (qr_solo_html
                     if ((masquer_eco or masquer_mensuel) and qr_solo_html)
                     else "")

    # ── HTML ────────────────────────────────────────────────────────────────
    # APDF8 — les libellés fixes de la couverture suivent la langue du
    # document (``libelle_fixe`` : fr = littéral d'origine, octet pour octet).
    html = f"""{css}
<div class="c1-root">

  <!-- HERO ─────────────────────────────────────────────────────────────── -->
  <div class="c1-hero">
    <div class="c1-hero-glow"></div>
    <div class="c1-hero-top">
      <img class="c1-logo" src="data:image/png;base64,{logo_dark}" alt="{brand}">
      <div class="c1-hero-meta">
        <div class="c1-ref-l">{libelle_fixe(d, 'res_ref_devis', 'Réf. devis')}</div>
        <div class="c1-ref-v">{ref}</div>
        <div class="c1-date">{date}</div>
        {marques_correction}
        {'<div class="c1-pill-gold">' + validity_pill + '</div>' if validity_pill else ''}
      </div>
    </div>
    <div class="c1-hero-body">
      <div class="c1-kicker c1-hero-kicker">{libelle_fixe(d, 'res_kicker', 'Proposition commerciale — Installation solaire')}</div>
      <div class="c1-serif c1-hello">{libelle_fixe(d, 'res_bonjour', 'Bonjour ' + format(first_name) + ',', nom=first_name) if first_name else libelle_cat(d, 'rpdf_bonjour_neutre')}</div>
      {hero_sub_html}
    </div>
  </div>

  <!-- CLIENT LINE ──────────────────────────────────────────────────────── -->
  <div class="c1-client">
    <b class="c1-client-nom">{client_full}</b>
    <span class="c1-client-meta">{client_meta}{fragment_ice_client(d, ' · ' if client_meta else '')}</span>
    <span class="c1-tag-cell"><span class="c1-tag">{inst_type}</span></span>
  </div>

  <!-- CREDIBILITY CUE (number-free) ──────────────────────────────────────── -->
  <div class="c1-trust">
    <div class="c1-trust-line"></div>
    <div class="c1-trust-txt"><b>{libelle_fixe(d, 'res_ingenieurs', 'Ingénieurs solaires')}</b> &middot; {perf_trust}{libelle_fixe(d, 'res_suivi_temps_reel', 'Suivi en temps réel')}</div>
    <div class="c1-trust-line"></div>
  </div>

  <div class="c1-wrap{wrap_cls}">
{hook_html}
{bill_html}

    <!-- KPI CHIPS ──────────────────────────────────────────────────────── -->
    <div class="c1-kpis">
      <div class="c1-kpi">
        <div class="c1-kpi-v"{kpi_kwc_style}>{kpi_kwc_v}<span class="c1-u">{libelle_cat(d, 'res_unite_kwc')}</span></div>{kpi_kwc_ancres}
        <div class="c1-kpi-l">{kpi_kwc_l}</div>
      </div>
      <div class="c1-kpi">
        <div class="c1-kpi-v"{kpi_prod_style}>{kpi_prod_v}<span class="c1-u">{libelle_cat(d, 'ci_unite_kwh_an')}</span></div>{kpi_prod_ancres}
        <div class="c1-kpi-l">{kpi_prod_l}</div>
      </div>
{kpi_eco_html}    </div>

    {impact_html}
    {qr_strip_html}

    <!-- OPTION CARDS ───────────────────────────────────────────────────── -->
    <div class="c1-opts">{opts_html}</div>
  </div>
</div>
"""
    return html


def _yrs(v):
    """ROI like 4.7 → '4,7' (FR decimal comma), 5.0 → '5'."""
    try:
        f = float(v)
    except Exception:
        logger.warning("cover._yrs : erreur ignorée (mode dégradé)", exc_info=True)
        return str(v)
    if f == int(f):
        return str(int(f))
    from ..montants import decimale  # RPDF — suit la langue du rendu
    return decimale(f"{f:.1f}")


def _roi_svg(color):
    return (f'<svg viewBox="0 0 14 14" fill="none">'
            f'<path d="M2 10l3.2-3.6 2.4 2L12 3.6" stroke="{color}" stroke-width="1.6" '
            f'stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="M9 3.6h3v3" stroke="{color}" stroke-width="1.6" '
            f'stroke-linecap="round" stroke-linejoin="round"/></svg>')

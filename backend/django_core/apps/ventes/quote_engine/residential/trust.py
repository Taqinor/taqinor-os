# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""Page 3 — CONFIANCE & ENGAGEMENT (trust + close).

v2 PROTOTYPE page module. Renders the INNER HTML of one A4 page (no .page
wrapper, no footer — the render harness paints those). Returns a single string
with a page-scoped <style> block; every class is prefixed `p3-`.

Design intent: add real trust / social-proof WITHOUT bulking the page — the
proof lives on taqinor.ma and we LINK to it (réalisations, avis, garanties)
rather than stuffing the PDF. We never invent statistics. The page closes with
the conditions, the next steps, and a clean "Bon pour accord" signature block
plus a strong "Signez en ligne" call to action.
"""
from __future__ import annotations

import re

from ..etapes import ordre_etapes


def _link(url: str) -> str:
    """Normalise a bare 'taqinor.ma/...' link into an href."""
    url = (url or "").strip()
    if not url:
        return "#"
    if url.startswith("http://") or url.startswith("https://"):
        return url
    return "https://" + url


def _disp(url: str) -> str:
    """Display form of a link (strip scheme, keep host/path)."""
    url = (url or "").strip()
    for pre in ("https://", "http://"):
        if url.startswith(pre):
            url = url[len(pre):]
    return url


def _disp_short(url: str) -> str:
    """QRES7 — display form of the SIGN link: host + first path segment only
    (« taqinor.ma/proposition »). The tokenized tail lives in the href and the
    QR — printing it made the CTA button overflow under the QR block."""
    disp = _disp(url)
    parts = disp.split("/")
    return "/".join(parts[:2]) if len(parts) > 2 else disp


def _qr_data_uri(url: str, dark: str, logo=True) -> str:
    """Premium scannable QR (rounded navy modules + centre TAQINOR logo) as a
    PNG data-URI. Uses `qrcode[pil]` (free, BSD-licensed, no API/cost). Error
    correction H keeps it scannable WITH the centre logo. Returns '' if the lib
    or URL is unavailable, so the textual 'Signez en ligne' link always remains.

    QRP1 — l'implémentation a migré dans ``theme.qr_data_uri`` (source UNIQUE :
    la page 1 en pose une seconde, plus petite). Les paramètres passés ici sont
    EXACTEMENT ceux de l'appel historique, donc la page 3 est rendue au bit
    près. ``dark`` reste ignoré, comme avant. APDF102 — ``logo`` :
    ``theme.logo_qr`` (logo de la société, sinon TAQINOR)."""
    target = _link(url)
    if not target or target == "#":
        return ""
    from . import theme
    return theme.qr_data_uri(target, logo=logo, correction="H",
                             box_size=16, border=2)


def _compact_css() -> str:
    """ERR114 — surcharge COMPACTE de la page 3, servie UNIQUEMENT quand le
    renderer a mesuré un débordement réel (``ctx['compact_p3']``).

    POURQUOI. La page 3 tenait sur une feuille avec les polices de l'image CI
    et débordait d'environ 25 mm avec celles de l'image PROD : le client
    recevait un PDF de 4 pages dont la dernière ne portait que le bloc « Prêt à
    passer au solaire ? » et la bande légale (contrat : 3 pages exactement,
    gardé par ``test_quote_engine`` et le golden YTEST10). Le défaut est donc
    né d'une hypothèse de HAUTEUR DE POLICE, pas d'un contenu de trop — d'où un
    correctif qui resserre le RYTHME VERTICAL et ne retire AUCUN contenu : tous
    les blocs (garanties, preuve en ligne, conditions, prochaines étapes,
    méthode, bon pour accord, CTA + QR, bande légale) restent imprimés.

    Le bloc n'est émis que sur demande : par défaut la page 3 est rendue au bit
    près comme avant (les joints élastiques QRES62 continuent de distribuer le
    vide résiduel dans le cas normal).
    """
    return """
<style>
/* ERR114 — rythme vertical resserré (page 3 seulement, sur débordement) */
.p3-wrap { padding-top:8mm; }
.p3-gar { margin:6px 0 7px; padding:6px 12px; }
.p3-gar-n { margin-top:3px; }
.p3-block { margin-bottom:7px; }
.p3-trust { padding:7px 16px; }
.p3-tdcard { padding:9px 12px; }
.p3-cond-row { padding:3.2px 0; }
.p3-step { padding:6.5px 0; }
.p3-method { margin-bottom:6px; }
.p3-accord { margin-bottom:7px; }
.p3-accord-hd { padding:7px 16px; }
.p3-accord-pick { padding:5px 16px; }
.p3-sig { padding:8px 18px 8px; }
.p3-sig-zone { height:10mm; margin-top:4px; }
.p3-cta { padding:7px 20px; }
.p3-cta-qr img { width:15mm; height:15mm; }
.p3-legal { margin-top:6px; margin-bottom:2mm; padding-top:5px; }
</style>
"""


def _ligne_rib(d) -> str:
    """QJR666 / APDF2 — la ligne de virement du « Devis final », par LA règle
    unique ``quote_engine.identite.ligne_rib`` (partagée avec le moteur
    legacy) : RIB/banque du profil → sa ligne ; société identifiée SANS RIB
    → aucune ligne ; aucun profil → la ligne historique Taqinor."""
    from ..identite import ligne_rib
    return ligne_rib(d.get("entreprise") or {})


#: APDF13 (fix) — budget de la boîte « Conditions » de la page 3, en
#: caractères VISIBLES des puces CGV (entités et balises exclues). Corps
#: 7,6 pt (≈ 1,34 mm/caractère, interligne 3,6 mm) dans une colonne de
#: ≈ 82 mm : ≈ 61 caractères par ligne, 420 caractères + la ligne de renvoi
#: ≈ 8 lignes ≈ 29 mm, + la clé ≈ 4 mm = 33 mm — SOUS la colonne « Prochaines
#: étapes » (4 étapes ≈ 39,5 mm), qui fixe la hauteur de la rangée. La page 3
#: ne grandit donc jamais à cause des CGV : la bande légale et la clause
#: « non contractuelles » restent dans le cadre A4 (``overflow:hidden``).
#: Le défaut du moteur (≈ 250 caractères, 5 lignes ≈ 22 mm) n'est pas touché.
CGV_MAX_CARACTERES = 420


def _visible(texte) -> str:
    import html as _h
    import re as _re
    return _h.unescape(_re.sub(r"<[^>]+>", "", str(texte)))


def puces_cgv_bornees(d, puces):
    """APDF13 (fix) — les puces CGV de la page 3 dans leur budget
    (:data:`CGV_MAX_CARACTERES`) : puces ENTIÈRES tant qu'elles tiennent ; la
    suite est DÉCLARÉE (« Suite des conditions : proposition en ligne »,
    libellé ``ci_cgv_suite`` du C&I, AMOT36) — jamais coupée en silence."""
    from . import theme
    gardees, total = [], 0
    for puce in puces:
        longueur = len(_visible(puce)) + 3  # « · » séparateur
        if total + longueur > CGV_MAX_CARACTERES:
            break
        gardees.append(puce)
        total += longueur
    if len(gardees) == len(puces):
        return list(puces)
    if not gardees:
        # Une première puce à elle seule trop longue : coupée au dernier mot
        # qui tient, et dite.
        texte = _visible(puces[0])[:CGV_MAX_CARACTERES].rsplit(" ", 1)[0]
        import html as _h
        gardees = [_h.escape(texte, quote=False) + "&#8230;"]
    return gardees + [theme.libelle_doc(
        d, "ci_cgv_suite", "Suite des conditions : proposition en ligne")]


def _bloc_paiement(d, ctx, ident) -> str:
    """QJR666 — « Modalités de paiement » du Devis final : cases au CENTIME
    lues dans ``montants_tranches`` (builder), branche imprimée choisie comme
    le moteur legacy (scénario, sinon option recommandée). Sans montants du
    builder : aucun bloc (jamais une case inventée)."""
    from . import theme
    C = ctx["C"]
    fmt_mad = ctx.get("fmt_mad") or theme.fmt
    scenario = d.get("scenario")
    if d.get("branche_echeancier") in ("sans", "avec"):  # AMOT122 — niveau 12 : LA branche du builder
        branche = d["branche_echeancier"]
    elif scenario == "Sans batterie":
        branche = "sans"
    elif scenario == "Avec batterie":
        branche = "avec"
    elif d.get("recommended") == "Sans batterie":
        branche = "sans"
    else:
        branche = "avec"
    rep = (d.get("montants_tranches") or {}).get(branche) or {}
    if not rep:
        return ""

    def L(cle, fr):
        return theme.libelle_doc(d, cle, fr)

    # D-ACAL-116 — deux options, nouveaux rendus : les cases gardent % et
    # libellé, les montants passent sur une ligne par option, nommée.
    from ..conditions_commerciales import echeanciers_par_option
    par_option = echeanciers_par_option(d, d.get("deux_options", True))

    def case(pct, montant, libelle):
        montant_html = ("" if par_option else
                        f'<div class="p3-pay-m">{fmt_mad(montant)} MAD</div>')
        return (f'<div class="p3-pay-c"><div class="p3-pay-p">{pct}%</div>'
                f'{montant_html}'
                f'<div class="p3-pay-l">{libelle}</div></div>')

    if theme.langue_doc(d) == "fr":
        # Les libellés du moteur legacy, mot pour mot.
        l_ac = "Acompte · À la signature"
        l_mt = "Matériel · Avant installation"
        l_sd = "Solde · Après installation"
        l_sd2 = "Solde · À la livraison"
    else:
        l_ac = L("acompte", "Acompte")
        l_mt = L("a_la_reception_materiel", "")
        l_sd = l_sd2 = L("apres_mise_en_marche", "")
    if (rep.get("materiel") or 0) > 0:
        cases = (case(rep.get("pct_a"), rep.get("acompte"), l_ac)
                 + case(rep.get("pct_m"), rep.get("materiel"), l_mt)
                 + case(rep.get("pct_s"), rep.get("solde"), l_sd))
    else:
        cases = (case(rep.get("pct_a"), rep.get("acompte"), l_ac)
                 + case(rep.get("pct_s2"), rep.get("solde2"), l_sd2))
    from .cover import nom_option
    lignes_html = "".join(
        f'<div class="p3-pay-m" style="margin-top:3px;">{nom_option(d, b)} : '
        + " / ".join(fmt_mad(m) for m in montants) + ' MAD</div>'
        for b, montants in par_option or ())
    rib = _ligne_rib(d)
    rib_html = (f'<div class="p3-pay-rib">{L("res_virement", "Virement bancaire&nbsp;:")} {rib}</div>'
                if rib else "")
    return (
        "<style>"
        f".p3-pay-row {{ display:flex; gap:8px; }}"
        f".p3-pay-c {{ flex:1; text-align:center; background:{C['paper']};"
        f" border:1px solid {C['line']}; border-radius:10px; padding:6px 6px 5px; }}"
        f".p3-pay-p {{ font-family:{ctx['fonts']['serif']}; font-weight:700;"
        f" font-size:15pt; color:{C['gold']}; line-height:1; }}"
        f".p3-pay-m {{ font-size:9.4pt; font-weight:700; color:{C['navy']};"
        " margin-top:2px; }"
        f".p3-pay-l {{ font-size:7.4pt; color:{C['muted']}; margin-top:2px; }}"
        f".p3-pay-rib {{ margin-top:5px; background:{C['wash']};"
        f" border-radius:7px; padding:4px 10px; font-size:7.4pt;"
        f" color:{C['muted']}; }}"
        f".p3-pay-rib b {{ color:{C['navy']}; }}"
        "</style>"
        '<div class="p3-block p3-pay">'
        f'<div class="p3-h">{L("conditions_paiement", "Modalités de paiement")}</div>'
        f'<div class="p3-pay-row">{cases}</div>'
        f'{lignes_html}{rib_html}'
        '</div>')


#: ERR-APDF-LIBELLES-FR-RESTANTS-EN-AR — phrase de méthode du builder (QF3)
#: → clé du catalogue, par modèle RÉELLEMENT employé.
_CLES_METHODE = {"factures": "res_methode_factures",
                 "horaire": "res_methode_horaire",
                 "estimation": "res_methode_estimation"}
_EXEMPLE_FR = re.compile(r"Facture actuelle ≈ (.+?) MAD/an → avec solaire ≈ "
                         r"(.+?) MAD/an → économie ≈ (.+?) MAD/an")


def _exemple_aligne_couverture(d, exemple):
    """RPDF16 — « Facture actuelle ≈ 35 999 → avec solaire ≈ 9 664 » sous une
    couverture qui imprime « 36 000 → 9 665 » (somme des 12 factures
    arrondies) : le MÊME chiffre arrondi deux fois. Quand l'écart est
    d'arrondi (≤ 0,5 %), l'exemple reprend les montants de la couverture ;
    l'économie, différence des deux, ne bouge pas."""
    m = _EXEMPLE_FR.fullmatch(exemple or "")
    av, ap = d.get("annual_before"), d.get("annual_after")
    if not (m and av and ap is not None):
        return exemple
    sep = next((c for c in m[1] if not c.isdigit()), " ")
    try:
        x, y = (float("".join(c for c in m[i] if c.isdigit())) for i in (1, 2))
    except ValueError:
        return exemple
    eco = "".join(c for c in m[3] if c.isdigit())
    if not (x and abs(x - av) <= 0.005 * x and abs(y - ap) <= 0.005 * max(x, 1)
            and eco and int(round(av)) - int(round(ap)) == int(eco)):
        return exemple
    return (f"Facture actuelle ≈ {int(round(av)):,} MAD/an → avec solaire ≈ "
            f"{int(round(ap)):,} MAD/an → économie ≈ {m[3]} MAD/an").replace(",", sep)


def _methode_traduite(d, sm):
    """(phrase de méthode, exemple) du bloc QF3 dans la langue du document.

    Français : les textes du builder, tels quels. En / ar : la phrase du
    modèle employé (``savings_method['model']``) et l'exemple recomposé avec
    les nombres que le builder a ÉCRITS (aucun chiffre reformaté) ; un texte
    hors catalogue reste tel quel."""
    from . import theme
    from .cover import libelle_cat
    ligne = (sm.get("ligne_methode") or "").strip()
    exemple = _exemple_aligne_couverture(d, (sm.get("exemple") or "").strip())
    if theme.langue_doc(d) == "fr" or not ligne:
        return ligne, exemple
    cle = _CLES_METHODE.get(sm.get("model"))
    if sm.get("model") == "etude":
        cle = ("res_methode_etude_corrige" if ligne.startswith(
            "Économies saisies") else "res_methode_etude")
    nombres = _EXEMPLE_FR.fullmatch(exemple)
    # L67-METEO — la phrase horaire nomme la source météo que la phrase française a SERVIE.
    valeurs = {"src": _source_meteo_traduite(d, ligne)} if cle == "res_methode_horaire" else {}
    return (libelle_cat(d, cle, **valeurs) if cle else ligne,
            libelle_cat(d, "res_methode_exemple", a=nombres[1], b=nombres[2],
                        c=nombres[3]) if nombres else exemple)


def _source_meteo_traduite(d, ligne):
    """L67-METEO — la source météo de la phrase horaire servie (« (fichier météo déposé) » ou
    « (données PVGIS) », ``etude_restitution._source_meteo``) dans la langue du document."""
    from . import theme
    from .. import i18n_labels
    cle = ("res_src_fichier" if "(%s)" % i18n_labels.libelle("res_src_fichier", "fr") in ligne
           else "res_src_pvgis")
    return i18n_labels.libelle(cle, theme.langue_doc(d))


def _valeur_methode(d, ligne, exemple, approx):
    """Texte du bloc « Comment nous calculons » : la phrase, puis l'exemple en
    gras. D-ACAL-111 — un exemple dont la « Facture actuelle » est RECALCULÉE
    au tarif par tranches (``cover.facture_recalculee``, nouveaux rendus) est
    suivi de la phrase approuvée, dans le même bloc."""
    if not exemple:
        return ligne
    from .cover import facture_recalculee, libelle_cat
    note = (" " + libelle_cat(d, "res_facture_recalculee_tranches")
            if facture_recalculee(d) else "")
    return f'{ligne} <b>{exemple}{approx}</b>{note}'


#: AMOT52 (D-AMOT-1 = a) — phrases « Nos hypothèses » du builder et de
#: ``pricing`` → clés du catalogue. Le français de chaque clé EST la phrase
#: servie, ``{…}`` marquant une valeur (nombre, distributeur, sous-phrase).
_CLES_HYPOTHESES = (
    "res_hyp_tarif_estime", "res_hyp_tarif_retenu", "res_hyp_tarif_saisi",
    "res_hyp_bareme", "res_hyp_revente_bt", "res_hyp_production",
    "res_hyp_production_calepinage", "res_hyp_autoconso", "res_hyp_degradation", "res_hyp_tarif_constant",
    "res_hyp_tarif_hausse", "res_hyp_stockage_publie", "res_hyp_stockage_ref",
    "res_hyp_batt_omis", "res_hyp_provision", "res_hyp_sans_provision",
    "res_hyp_estimations_nc", "rpdf_hyp_provision_options", "rpdf_hyp_bareme_national")


def _motif_hypothese(cle):
    """Expression qui reconnaît la phrase française de ``cle`` (valeurs
    capturées par nom)."""
    from .. import i18n_labels
    fr = re.escape(i18n_labels.libelle(cle, "fr"))
    return re.compile(re.sub(r"\\\{(\w+)\\\}", r"(?P<\1>.*?)", fr), re.S)


def hypothese_traduite(langue, phrase):
    """AMOT52 — une phrase du bloc « Nos hypothèses » dans ``langue``.

    Français (ou langue inconnue) : la phrase telle quelle, octet pour octet.
    En / ar : la clé dont le gabarit français reconnaît la phrase, ses valeurs
    reportées (une valeur qui est elle-même une phrase du catalogue — le
    tarif supposé, la note batterie — est traduite à son tour) ; une phrase
    hors catalogue reste telle quelle. Aucun chiffre n'est reformaté."""
    from .. import i18n_labels
    if i18n_labels.normaliser(langue) == "fr" or not phrase:
        return phrase
    for cle in _CLES_HYPOTHESES:
        trouve = _motif_hypothese(cle).fullmatch(phrase)
        if trouve:
            # ERR-AMOT21-BATDIFF-ETUDE-AVEC-BATTERIE — ``{option}`` est un NOM
            # d'option (« avec batterie » / « hybride, batterie plus tard ») :
            # traduit par ``nom_option``, la fonction des cartes et en-têtes.
            valeurs = {nom: (i18n_labels.nom_option(val[:1].upper() + val[1:], langue, minuscule=True)
                             if nom == "option" else hypothese_traduite(langue, val))
                       for nom, val in trouve.groupdict().items()}
            return i18n_labels.libelle(cle, langue).format(**valeurs)
    return phrase


def build(ctx) -> str:
    from . import theme
    # APDF8 — libellés FIXES de la page de confiance (fr : littéral d'origine,
    # octet pour octet ; en/ar : ``i18n_labels``), la fonction de la couverture.
    from .cover import (fragment_ice_client, libelle_cat as LC,
                        libelle_fixe as LF, nom_option)

    d = ctx["d"]
    C = ctx["C"]
    # QX4 — identité société (multi-tenant) : marque, bande légale et bloc
    # signature dérivent de l'identité résolue ; repli sur les littéraux
    # Taqinor historiques (byte-identique sans profil enrichi).
    ident = ctx.get("ident") or theme.company_identity(d)
    brand = ident.get("brand_name") or "TAQINOR"

    client_full = (theme.titlecase_name(
        d.get("client_full") or d.get("client_name"))
        or LC(d, "res_le_client"))
    # 24/11/2026 — ICE d'une entreprise cliente EN LIGNE après son nom au bloc
    # de signature (plus petit, poids normal) : aucune ligne ajoutée tant que
    # la colonne a la place ; vide sans ICE (octet pour octet).
    sig_ice_html = fragment_ice_client(d)
    if sig_ice_html:
        sig_ice_html = (f' <span style="font-size:7.6pt;font-weight:400;'
                        f'color:{C["muted"]};">&middot; {sig_ice_html}</span>')
    # M7 — la validité vient du DEVIS (date_validite, sinon création + réglage
    # société), servie par le builder ; plus de « 30 jours » par défaut.
    validity_days = d.get("validity_days")
    # Q5 — délais commerciaux INDICATIFS, réglages société ; vides ⇒ omis.
    _delais = d.get("delais") or {}
    _delai_visite = theme.delai_doc(d, (_delais.get("visite_technique") or "").strip())
    _delai_install = theme.delai_doc(d, (_delais.get("installation") or "").strip())
    site_url = d.get("site_url", "taqinor.ma")
    links = d.get("links", {}) or {}
    # AMOT18 — société identifiée sans site : ``site_url`` vide ⇒ aucun lien
    # dérivé (``_lien_site`` rend '').

    def _lien_site(chemin):
        return f"{site_url}{chemin}" if site_url else ""
    pay = d.get("payment_terms", {}) or {}
    acompte = pay.get("acompte", 30)
    # AMOT19 — le builder sert les pourcentages des CASES de la branche
    # imprimée ; un créneau absent vaut 0 et n'est pas imprimé.
    # APDF13 — l'échéancier et la note de TVA ne sont plus composés ici : ce
    # sont des puces des conditions générales (``cgv_imprimees``, plus bas).

    l_real = links.get("realisations", _lien_site("/realisations"))
    l_gar = links.get("garanties", _lien_site("/garanties"))
    l_sign = links.get("signer", _lien_site("/signer"))

    # QRES57 — la rangée de puces PAR DÉFAUT disparaît (elle répétait mot pour
    # mot le ruban de crédibilité de la page 1) au profit de la bande fine des
    # garanties (source unique theme.WARRANTIES — les cartes badges de la
    # page 2 sont retirées, l'espace revient à la courbe de rentabilité). Une
    # société qui a personnalisé doc_texts.trust_values garde SA rangée.
    values_html = ""
    _doc_texts = d.get("doc_texts") or {}
    _tv = _doc_texts.get("trust_values")
    if isinstance(_tv, (list, tuple)) and any(str(x).strip() for x in _tv):
        values = [str(x).strip() for x in _tv if str(x).strip()]
        values_html = (
            '<div class="p3-values">'
            + "".join(
                f'<div class="p3-val"><span class="p3-dot"></span>'
                f'<span class="p3-val-t">{v}</span></div>'
                for v in values)
            + '</div>')
    # (fondateur 2026-08-17) — RÉASSURANCE : une garantie fabricant porte sur le
    # MATÉRIEL, pas sur le poseur. La phrase tient sur une ligne fine SOUS la
    # bande (mêmes mots que la proposition en ligne, bloc « Pourquoi nous faire
    # confiance ») ; les joints élastiques QRES62 de la page absorbent sa
    # hauteur, la pagination reste à 3 pages.
    # GAMMES (fondateur 2026-08-18) — la bande DÉRIVE de la composition réelle
    # du devis rendu (durées catalogue par produit), avec repli sur la
    # constante theme.WARRANTIES et OMISSION du composant absent : deux gammes
    # aux marques différentes affichent chacune SES vraies garanties.
    gar_html = (
        '<div class="p3-gar"><span class="p3-gar-t">'
        + LF(d, "res_nos_garanties", "Nos garanties") + '</span>'
        + " &middot; ".join(
            f'<span class="p3-gar-i"><b>{n} {u}</b> — {label}'
            f'{(" (" + sub + ")") if w[2] == "Performance" else ""}</span>'
            for w in theme.warranties_for(d)
            for n, u, label, sub in (theme.garantie_doc(d, w),))
        + '<div class="p3-gar-n">'
        + LF(d, "res_garanties_note",
             "Les garanties fabricant sont attachées au "
             "matériel : elles suivent votre installation, restent "
             "transférables avec le bien et demeurent valables quel que soit "
             "l'installateur.")
        + '</div>'
        + '</div>')

    # ── Trust strip — LINK out, don't dump ──────────────────────────────────
    # QK5 — le libellé « avis clients » renvoie désormais vers /realisations
    # (page réelle des réalisations clients) : on ne fabrique jamais d'avis, on
    # renvoie vers des projets vérifiables. Libellé aligné sur la destination.
    # QRES5 — les badges de garantie vivent en page 2 (à côté de l'équipement) ;
    # QRES8 — trois liens DISTINCTS (les deux premiers pointaient tous deux sur
    # /realisations : une carte dupliquée sur un PDF client).
    l_prod = links.get("produits", _lien_site("/produits"))
    trust_items = [(titre, url) for titre, url in (
        (LF(d, "res_realisations_avis", "Réalisations et avis clients"),
         l_real),
        (LF(d, "res_fiches_produits", "Fiches techniques produits"), l_prod),
        (LF(d, "res_garanties_certifs", "Garanties et certifications"),
         l_gar),
    ) if url]
    trust_html = "".join(
        f'<a class="p3-trust-item" href="{_link(url)}">'
        f'<span class="p3-trust-t">{title}</span>'
        f'<span class="p3-trust-u">{_disp(url)} &rsaquo;</span></a>'
        for title, url in trust_items
    )

    # ── Conditions (compact) ────────────────────────────────────────────────
    # QRES31 — échéance absolue partout où la validité s'affiche.
    # M7 — la date imprimée est celle du devis. `valid_until` est déjà posée
    # par le builder ; l'arithmétique de repli ne sert qu'aux appels sans elle.
    _valid_until = (d.get("valid_until") or "").strip() or (
        theme.valid_until(d.get("date"), validity_days)
        if validity_days else "")
    cta_deadline = (LF(d, "res_cta_offre",
                       f" Offre valable jusqu'au {_valid_until}.",
                       date=_valid_until)
                    if _valid_until else "")
    # Q5 — le DÉLAI D'INSTALLATION QUITTE LA BOÎTE « CONDITIONS » : entre la
    # validité de l'offre, l'échéancier de paiement et la TVA, il se lisait
    # comme un engagement contractuel. Il rejoint les « prochaines étapes »,
    # avec la mention « (indicatif) ». Une échéance indéterminable retire aussi
    # la ligne de validité — jamais « None jours ».
    # APDF13 (C-APDF-005) — la boîte « Conditions » imprime LES conditions
    # générales de ``cgv_imprimees`` (APDF12) : puces de la société, gelées à
    # l'envoi ou vives, sinon le défaut du moteur (validité, échéancier, TVA,
    # tarifs) — celles que la page publique de signature fait accepter. Plus
    # aucune ligne composée en dur : validité et TVA ne sont plus doublées.
    from ..clauses_cgv import cgv_imprimees
    # L'échéance est celle déjà résolue ici (repli M7 compris).
    _cgv = cgv_imprimees(dict(d, valid_until=_valid_until))
    conditions = []
    if _cgv["puces"]:
        # APDF13 (fix) — bornées : la boîte ne dépasse jamais la colonne
        # « Prochaines étapes » (voir ``CGV_MAX_CARACTERES``).
        conditions.append((
            _cgv["titre"],
            '<span style="display:block;font-size:7.6pt;line-height:1.35;">'
            + " &middot; ".join(puces_cgv_bornees(d, _cgv["puces"]))
            + '</span>'))
    # QF3 / QRES65 (fondateur, 2026-08-18) — « Comment nous calculons vos
    # économies » QUITTE la colonne Conditions. Le texte reste celui du builder
    # (une seule source, aucun chiffre nouveau) mais il est rendu À PLAT sous la
    # rangée : texte discret pleine largeur, sans boîte ni carte. En ligne de
    # conditions, il servait surtout de BOURRAGE vertical à la colonne de gauche
    # — la rangée alignait ses boîtes par chance de contenu, plus par structure.
    sm = d.get("savings_method") or {}
    sm_line, sm_ex = _methode_traduite(d, sm)
    sm_approx = LC(d, "res_approximatif") if sm.get("approximatif") else ""
    method_html = ""
    if sm_line:
        _v = _valeur_methode(d, sm_line, sm_ex, sm_approx)
        method_html = (
            '<div class="p3-method">'
            '<span class="p3-method-k">' + LC(d, "res_methode_titre")
            + '</span>'
            f'<span class="p3-method-v">{_v}</span></div>')
    # QRES61 (fondateur, 2026-07-18) — les hypothèses de calcul quittent le
    # PDF : elles vivent sur la proposition EN LIGNE (page /proposition —
    # disclosure « Nos hypothèses » WJ32 + page méthodologie W359, données
    # déjà servies par proposal-data/QK4). Le papier garde UNE clause
    # non-contractuelle dans la bande légale, rien d'autre.
    # QRES66 (fondateur, 18/08/2026) — le bloc « Financement possible » est
    # SUPPRIMÉ de la page : ni bande de pied, ni carte, ni mensualité. La
    # rangée ne porte que les deux boîtes « Conditions » / « Prochaines
    # étapes », égales en hauteur par construction (cellules d'une même
    # ligne de tableau). Ne pas réintroduire sous une autre forme.
    # QG7 — contact du conseiller (créateur du devis) : nom + tél, ajouté comme
    # ligne de conditions (données seulement). Repli société géré côté builder.
    seller = d.get("seller") or {}
    _s_nom = (seller.get("nom") or "").strip()
    if _s_nom:
        _s_tel = (seller.get("telephone") or "").strip()
        _s_v = _s_nom + (f" &middot; {_s_tel}" if _s_tel else "")
        conditions.append((LC(d, "res_votre_conseiller"), _s_v))
    cond_html = "".join(
        f'<div class="p3-cond-row"><span class="p3-cond-k">{k}</span>'
        f'<span class="p3-cond-v">{v}</span></div>'
        for k, v in conditions
    )

    # QJR627 (D-QJR5-6) — le texte CLIENT du champ « Notes » (déjà échappé
    # par ``builder.echapper_textes_client``), à plat sous la rangée ; vide →
    # aucun bloc.
    _note_client = (d.get("note_client") or "").strip()
    note_html = (
        '<div class="p3-method p3-note-client">'
        '<span class="p3-method-k">' + LC(d, "res_note") + '</span>'
        f'<span class="p3-method-v">{_note_client}</span></div>'
        if _note_client else "")
    # QJR668 — clauses/CGV de l'affaire gelées (déjà échappées) ; aucune → "".
    from ..clauses_cgv import bloc_clauses_html
    clauses_html = bloc_clauses_html(
        d.get("clauses_cgv"), couleur_titre=C.get("navy", "#0f2a44"),
        couleur_texte=C.get("ink", "#1F2937"), langue=theme.langue_doc(d))

    # ── Next steps ──────────────────────────────────────────────────────────
    # Q5 — les délais sont des réglages société et portent « (indicatif) » ;
    # un réglage vidé laisse l'étape sans sous-titre plutôt qu'avec un délai
    # inventé.
    # Fondateur 03/12/2026 — nouveaux rendus (drapeau
    # ``visite_avant_signature``) : la visite, gratuite et sans engagement,
    # AVANT la signature (+ acompte, inchangé) ; sans drapeau, les étapes 1
    # et 2 d'hier, octet pour octet (``etapes.ordre_etapes``).
    steps = [
        *((numero, *etape) for numero, etape in zip("12", ordre_etapes(
            d.get("visite_avant_signature"),
            (LF(d, "res_signature_devis", "Signature du devis"),
             LF(d, "res_plus_acompte", f"+ acompte {acompte}%", pct=acompte)),
            (LF(d, "res_visite_technique", "Visite technique"),
             LC(d, "res_delai_sous", delai=_delai_visite) if _delai_visite
             else ""),
            LC(d, "res_visite_gratuite"), bloc=True))),
        ("3", LF(d, "res_installation", "Installation"),
         LC(d, "res_delai_indicatif", delai=_delai_install)
         if _delai_install else ""),
        ("4", LF(d, "res_mise_en_service", "Mise en service"),
         LF(d, "res_tests_formation", "tests + formation")),
    ]
    steps_html = "".join(
        f'<div class="p3-step"><div class="p3-step-n">{n}</div>'
        f'<div class="p3-step-t">{t}</div>'
        f'<div class="p3-step-s">{s}</div></div>'
        for n, t, s in steps
    )

    # QRES64/65 — la rangée ne porte plus que DEUX boîtes : « Conditions » et
    # « Prochaines étapes » (le financement en est la bande de pied). Ce sont
    # deux cellules d'une MÊME ligne de tableau : les cellules d'une ligne
    # s'égalisent en hauteur par construction (recette WeasyPrint maison, cf.
    # RENDERING_NOTES §1) — la plus courte est ÉTIRÉE sur la hauteur commune.
    # Les quatre coins finissent donc exactement à la même hauteur, quel que
    # soit le côté le plus haut et sans dépendre du texte qui remplit l'un
    # d'eux (l'ancien tableau à rowspan répartissait la surhauteur entre trois
    # lignes : l'alignement tenait au contenu, pas à la structure).
    _cols_head = (
        '<colgroup><col><col class="p3-cgap"><col></colgroup>'
        '<tr class="p3-crh">'
        '<td><div class="p3-h">'
        + LF(d, "res_conditions", "Conditions")
        + '</div></td><td></td><td><div class="p3-h">'
        + LF(d, "res_prochaines_etapes", "Prochaines étapes")
        + '</div></td></tr>')
    _right_html = f'<div class="p3-steps">{steps_html}</div>'
    _cols_cls = "p3-cols p3-block"
    cols_html = (
        f'<table class="{_cols_cls}" cellspacing="0">{_cols_head}'
        f'<tr><td class="p3-tdcard">{cond_html}</td><td></td>'
        f'<td class="p3-tdcard">{_right_html}</td></tr>'
        '</table>')

    # QX5 — « Option choisie » : deux cases seulement pour un vrai devis à deux
    # options ; mono-option → on nomme l'unique option (aucune case fantôme).
    _deux = bool(d.get("deux_options", True))
    _avec_ok = bool(d.get("avec_ok", True))
    # BAT-DIFF — libellé de l'option « avec » fourni par le builder.
    _libelle_avec = nom_option(d, "avec")
    if _deux:
        # QRES33/44 — le client coche une option CHIFFRÉE avant de signer
        # (l'ancienne rangée de cases sans prix laissait signer un accord
        # ambigu à 22 000 MAD d'écart). Bandeau pleine largeur sous l'en-tête,
        # pastille « recommandé » (même langage visuel que la page 1).
        _ts, _ta = d.get("total_sans"), d.get("total_avec")
        # QJR614 — prix TTC des options au centime.
        fmt_mad = ctx.get("fmt_mad") or theme.fmt
        accord_opt_html = (LF(d, "res_offre_valable",
                              "Offre valable jusqu'au " + _valid_until,
                              date=_valid_until)
                           if _valid_until else "")
        # AMOT33 — la pastille « recommandé » suit l'option RECOMMANDÉE par
        # le serveur ; aucune recommandation ⇒ aucune pastille.
        from ..figures import option_recommandee
        _reco = option_recommandee(d)
        _mini = ('<span class="p3-reco-mini">' + LC(d, "res_recommande_min")
                 + '</span>')
        # RPDF24 — chaque option (case, nom, prix, pastille) est un bloc
        # insécable ; la ligne, elle, peut passer à la ligne ENTRE les deux
        # options (devis 1315 : « recommandé » coupé au bord droit).
        accord_pick_html = (
            '<div class="p3-accord-pick">'
            + LF(d, "res_cochez_option", "Cochez votre option :")
            + ' <span class="p3-pick-opt">'
            f'<span class="p3-box"></span> {nom_option(d, "sans")} — '
            f'<b>{fmt_mad(_ts)} {LC(d, "cgv_mad_ttc")}</b>'
            + (_mini if _reco == "sans" else "")
            + '</span> <span class="p3-pick-opt">'
            f'<span class="p3-box"></span> {_libelle_avec} — '
            f'<b>{fmt_mad(_ta)} {LC(d, "cgv_mad_ttc")}</b>'
            + (_mini if _reco == "avec" else "")
            + '</span></div>')
    else:
        accord_opt_html = (_libelle_avec if _avec_ok
                           else nom_option(d, "sans"))
        accord_pick_html = ""

    # Scan-to-sign QR (degrades to the text link if qrcode is unavailable).
    qr_uri = _qr_data_uri(l_sign, C["navy"], theme.logo_qr(d))
    qr_html = (
        f'<div class="p3-cta-qr">'
        f'<img src="{qr_uri}" alt="QR — signer en ligne">'
        '<span class="p3-cta-qr-t">'
        + LF(d, "res_scannez_signer", "Scannez pour signer")
        + '</span></div>'
        if qr_uri else "")

    # Legal identifier band — CIQ310 : UNE fonction partagée avec les pages
    # de confiance C&I (``premium_base.bande_legale``), sortie identique.
    from ..premium_base import bande_legale
    legal = bande_legale(d, ident)

    # ── QJR666 (décision fondateur 01/10) — « Devis final » ─────────────────
    # Coché au dialogue PDF (``devis_final``), le document imprime les cases
    # Acompte / Matériel / Solde AU CENTIME et la ligne de virement. Les
    # montants viennent du builder (``montants_tranches`` =
    # ``builder.repartition_paiement`` : la même valeur que la facture
    # d'acompte, acompte personnalisé compris) ; ce gabarit n'en calcule
    # aucun. Le bloc prend la place de « La preuve, en ligne » (les liens
    # restent sur la proposition en ligne) : la page garde sa hauteur.
    paiement_html = _bloc_paiement(d, ctx, ident) if d.get("devis_final") else ""
    # Sans « Devis final », le bloc est rendu au caractère près comme avant.
    # APDF5 — société sans site : aucun lien de preuve, donc aucun bloc (pas
    # de titre « La preuve, en ligne » au-dessus d'une bande vide).
    preuve_html = "" if (paiement_html or not trust_html) else (
        '<div class="p3-block">\n'
        '    <div class="p3-h">'
        + LF(d, "res_preuve_en_ligne", "La preuve, en ligne")
        + '</div>\n'
        f'    <div class="p3-trust">{trust_html}</div>\n'
        '  </div>')

    # APDF8 — libellés fixes du gabarit ci-dessous (hors f-string).
    _t_confiance = LF(d, "res_confiance", "Confiance &amp; Engagement")
    _t_pourquoi = LF(d, "res_pourquoi_marque", f"Pourquoi {brand}",
                     marque=brand)
    _t_bpa = LF(d, "res_bon_pour_accord", "Bon pour accord")
    _t_bpa_client = LF(d, "res_bpa_client", "Bon pour accord — le client")
    _t_bpa_mention = LF(d, "res_bpa_mention",
                        "Nom, date, mention « Bon pour accord » &amp; "
                        "signature")
    _t_pour = LF(d, "res_pour_marque", f"Pour {brand}", marque=brand)
    _t_cachet = LF(d, "res_cachet_signature", "Cachet et signature")
    _t_foi = LF(d, "res_devis_fait_foi",
                "Le devis fait foi dès réception de l'acompte")
    _t_pret = LF(d, "res_pret_solaire", "Prêt à passer au solaire ?")
    _t_validez = LF(d, "res_validez_devis",
                    "Validez votre devis en quelques clics, sans vous "
                    "déplacer.")
    _t_signez = LF(d, "res_signez_en_ligne", "Signez en ligne")

    # ERR114 — la surcharge compacte est concaténée APRÈS le style de page :
    # même spécificité, la dernière règle l'emporte. Vide par défaut.
    compact_css = _compact_css() if ctx.get("compact_p3") else ""

    return f"""
<style>
/* Page-3 vertical rhythm — the wrap reserves a generous bottom band so the
   composition breathes evenly top-to-bottom and the legal fine print lands as
   an intentional margin ~8mm above the fixed 13mm footer (no awkward void). */
.p3-wrap {{ padding:11mm 14mm 0 14mm; }}
.p3-kicker {{ font-size:8.5pt; letter-spacing:.24em; text-transform:uppercase;
  color:{C['gold']}; font-weight:700; }}
.p3-title {{ font-family:{ctx['fonts']['serif']}; font-weight:700;
  font-size:23pt; color:{C['navy']}; line-height:1.04; margin:3px 0 0;
  letter-spacing:-.3px; }}

/* QRES57 — bande fine des garanties (remplace les cartes badges de la p.2) */
.p3-gar {{ margin:10px 0 11px; background:{C['wash']};
  border:1px solid {C['line_soft']}; border-left:4px solid {C['gold']};
  border-radius:10px; padding:8px 14px; font-size:8.4pt; color:{C['ink']}; }}
.p3-gar-t {{ font-size:7pt; letter-spacing:.14em; text-transform:uppercase;
  color:{C['muted_2']}; font-weight:700; margin-right:10px; }}
.p3-gar-i b {{ color:{C['navy']}; }}
/* (fondateur 2026-08-17) note de réassurance sous la bande des garanties :
   une garantie fabricant suit le MATÉRIEL, jamais l'installateur. */
.p3-gar-n {{ margin-top:4px; font-size:7.3pt; line-height:1.3;
  color:{C['muted']}; }}

/* Value points row (uniquement si doc_texts.trust_values est personnalisé) */
.p3-values {{ display:flex; gap:9px; margin:10px 0 11px; }}
.p3-val {{ flex:1; display:flex; align-items:flex-start; gap:7px;
  background:{C['wash']}; border:1px solid {C['line_soft']}; border-radius:10px;
  padding:8px 10px; }}
.p3-dot {{ width:7px; height:7px; min-width:7px; border-radius:50%;
  background:{C['gold']}; margin-top:3px; }}
.p3-val-t {{ font-size:8.5pt; color:{C['ink']}; font-weight:500; line-height:1.3; }}

/* Section heading */
.p3-h {{ font-family:{ctx['fonts']['serif']}; font-weight:700; font-size:12pt;
  color:{C['navy']}; margin:0 0 6px; }}
.p3-block {{ margin-bottom:11px; }}

/* Trust strip (navy band, links out) */
.p3-trust {{ background:{C['navy']}; border-radius:12px; padding:9px 16px;
  display:flex; gap:12px; }}
.p3-trust-item {{ flex:1; text-decoration:none; display:block;
  border-right:1px solid rgba(255,255,255,.14); padding-right:12px; }}
.p3-trust-item:last-child {{ border-right:none; padding-right:0; }}
.p3-trust-t {{ display:block; color:#fff; font-size:8.7pt; font-weight:700;
  margin-bottom:3px; }}
.p3-trust-u {{ display:block; color:{C['gold']}; font-size:7.8pt;
  font-weight:600; }}

/* Conditions + steps side by side */
/* QRES64/65 — les DEUX boîtes de la rangée sont deux cellules d'une MÊME
   ligne de tableau : leurs hauteurs s'égalisent par construction (la plus
   courte est étirée sur la hauteur commune), donc les quatre coins finissent
   exactement au même niveau — plus jamais de bas de colonnes en escalier, et
   plus aucune dépendance au texte qui remplit une colonne. */
.p3-cols {{ width:100%; border-collapse:separate; border-spacing:0;
  table-layout:fixed; }}
.p3-cgap {{ width:12px; }}
.p3-crh td {{ padding:0; }}
.p3-tdcard {{ border:1px solid {C['line']}; border-radius:11px;
  background:{C['paper']}; padding:12px 14px; vertical-align:top; }}
.p3-card {{ border:1px solid {C['line']}; border-radius:11px;
  background:{C['paper']}; padding:12px 14px; }}
/* QRES26 — profondeur matière commune aux blocs de la page 3. */
.p3-card, .p3-tdcard, .p3-accord, .p3-cta, .p3-val {{
  box-shadow:0 1px 2px rgba(26,43,74,.04),0 5px 14px rgba(26,43,74,.05); }}
.p3-cond-row {{ padding:4.6px 0; border-bottom:1px dashed {C['line_soft']}; }}
.p3-cond-row:last-child {{ border-bottom:none; padding-bottom:1px; }}
.p3-cond-row:first-child {{ padding-top:1px; }}
.p3-cond-k {{ display:block; font-size:7pt; letter-spacing:.1em;
  text-transform:uppercase; color:{C['muted_2']}; font-weight:700;
  margin-bottom:2px; }}
.p3-cond-v {{ display:block; font-size:8.4pt; color:{C['ink']};
  font-weight:500; line-height:1.3; }}

/* Steps mirror the Conditions rhythm (padded rows + dashed dividers) — les
   deux boîtes tiennent leur hauteur commune de la LIGNE de tableau (QRES65),
   le rythme des lignes ne sert qu'à les remplir joliment. */
.p3-steps {{ display:block; }}
.p3-step {{ display:flex; align-items:center; padding:10.5px 0;
  border-bottom:1px dashed {C['line_soft']}; }}
.p3-step:first-child {{ padding-top:2px; }}
.p3-step:last-child {{ border-bottom:none; padding-bottom:2px; }}
.p3-step-n {{ width:20px; min-width:20px; height:20px; border-radius:50%;
  background:{C['navy']}; color:#fff; font-size:8pt; font-weight:700;
  text-align:center; line-height:20px; margin-right:12px; }}
.p3-step-t {{ font-size:8.7pt; color:{C['ink']}; font-weight:700; }}
.p3-step-s {{ font-size:8pt; color:{C['muted']}; margin-left:auto;
  padding-left:8px; }}

/* Bon pour accord */
.p3-accord {{ border:1.5px solid {C['navy']}; border-radius:13px;
  margin-bottom:10px; overflow:hidden; }}
.p3-accord-hd {{ background:{C['navy']}; color:#fff; padding:9px 16px;
  display:flex; align-items:center; justify-content:space-between; }}
.p3-accord-ttl {{ font-family:{ctx['fonts']['serif']}; font-weight:700;
  font-size:11.5pt; letter-spacing:.02em; }}
.p3-accord-opt {{ font-size:8.2pt; color:#dbe3f0; }}
.p3-box {{ display:inline-block; width:9px; height:9px; border:1.4px solid #fff;
  border-radius:2px; margin:0 4px 0 10px; vertical-align:-1px; }}
/* QRES44 — bandeau de choix d'option CHIFFRÉ sous l'en-tête d'accord */
.p3-accord-pick {{ padding:7px 16px; background:{C['wash']};
  border-bottom:1px solid {C['line']}; font-size:8.1pt; color:{C['ink']}; }}
/* RPDF24 — une option ne se coupe jamais ; la ligne passe à la ligne entre deux. */
.p3-pick-opt {{ display:inline-block; white-space:nowrap; }}
.p3-accord-pick b {{ color:{C['navy']}; }}
.p3-accord-pick .p3-box {{ width:12px; height:12px; border:1.4px solid
  {C['navy']}; vertical-align:-2px; margin:0 5px 0 11px; }}
.p3-accord-bd {{ display:flex; }}
.p3-sig {{ flex:1; padding:10px 18px 11px; }}
.p3-sig:first-child {{ border-right:1px dashed {C['line']}; }}
.p3-sig-who {{ font-size:8.2pt; color:{C['navy']}; font-weight:700;
  text-transform:uppercase; letter-spacing:.06em; }}
.p3-sig-name {{ font-size:9.2pt; color:{C['ink']}; font-weight:700;
  margin-top:2px; }}
.p3-sig-hint {{ font-size:7.4pt; color:{C['muted']}; margin-top:5px; }}
/* QRES11 — vraie ZONE de signature (style des propositions industrielle /
   hôtelière que le fondateur valide) : un cadre pointillé généreux où signer,
   plus une simple ligne fine. */
.p3-sig-zone {{ border:1.5px dashed {C['line']}; border-radius:8px;
  height:12mm; margin-top:5px; background:{C['wash']}; }}

/* QRES34 — CTA inversé : bande NAVY, bouton OR (l'unique moment plein-or de
   la page → il devient l'endroit où l'œil atterrit pour agir). */
.p3-cta {{ background:{C['navy']}; border-radius:12px;
  padding:9px 20px; display:flex; align-items:center; gap:18px;
  justify-content:space-between; }}
.p3-cta-l {{ flex:1 1 auto; min-width:0; }}
.p3-cta-t {{ color:#fff; font-size:11.5pt; font-weight:700;
  letter-spacing:-.1px; }}
.p3-cta-s {{ color:#c9d3e4; font-size:8pt; margin-top:2px; }}
.p3-cta-btn {{ display:inline-block; margin-top:8px; background:{C['gold']};
  color:{C['navy']}; font-size:9.5pt; font-weight:700; padding:8px 17px;
  border-radius:9px; white-space:nowrap; text-decoration:none; }}
.p3-cta-btn span {{ color:{C['navy']}; }}
.p3-cta-qr {{ flex:0 0 auto; display:flex; flex-direction:column;
  align-items:center; padding-left:18px;
  border-left:1.5px solid rgba(255,255,255,.22); }}
.p3-cta-qr img {{ flex:0 0 auto; width:17mm; height:17mm; display:block;
  background:#fff; border-radius:9px; padding:4px; margin:0 0 4px 0; }}
.p3-cta-qr-t {{ flex:0 0 auto; font-size:7.8pt; font-weight:700;
  color:#fff; line-height:1.25; letter-spacing:.01em;
  text-align:center; white-space:nowrap; }}
.p3-reco-mini {{ display:inline-block; margin-left:6px; background:{C['gold']};
  color:{C['navy']}; border-radius:999px; padding:1px 7px; font-size:6.6pt;
  font-weight:700; vertical-align:1px; }}

/* QRES65 (fondateur, 2026-08-18) — « Comment nous calculons vos économies »
   À PLAT sous la rangée : une note discrète pleine largeur, sans boîte, sans
   carte, sans filet. Pleine largeur, elle tient sur 2-3 lignes là où la même
   phrase en occupait 5 dans une demi-colonne : la page 3 n'y perd pas de
   hauteur (les joints élastiques QRES62 absorbent le reste). */
.p3-method {{ margin:0 0 8px; font-size:7.1pt; line-height:1.3;
  color:{C['muted']}; }}
.p3-method-k {{ font-size:6.8pt; letter-spacing:.1em; text-transform:uppercase;
  color:{C['muted_2']}; font-weight:700; margin-right:7px; }}
.p3-method-v b {{ color:{C['navy']}; font-weight:700; }}
.p3-note-client .p3-method-v {{ white-space:pre-line; color:{C['navy']}; }}

/* Legal identifier band — refined fine print, intentional margin above footer */
.p3-legal {{ margin-top:8px; margin-bottom:3mm; padding-top:6px;
  border-top:1px solid {C['line']}; font-size:6.7pt; color:{C['muted_2']};
  text-align:center; line-height:1.55; letter-spacing:.015em; }}
.p3-legal b {{ color:{C['navy']}; font-weight:700; }}
</style>
{compact_css}
<div class="p3-wrap">
  <div class="p3-kicker">{_t_confiance}</div>
  <div class="p3-title">{_t_pourquoi}</div>

  {values_html}
  {gar_html}

  {preuve_html}{paiement_html}

  {cols_html}
  {note_html}{clauses_html}
  {method_html}

  <div class="qj" data-w="40"></div>
  <div class="p3-accord">
    <div class="p3-accord-hd">
      <div class="p3-accord-ttl">{_t_bpa}</div>
      <div class="p3-accord-opt">{accord_opt_html}</div>
    </div>
    {accord_pick_html}
    <div class="p3-accord-bd">
      <div class="p3-sig">
        <div class="p3-sig-who">{_t_bpa_client}</div>
        <div class="p3-sig-name">{client_full}{sig_ice_html}</div>
        <div class="p3-sig-zone"></div>
        <div class="p3-sig-hint">{_t_bpa_mention}</div>
      </div>
      <div class="p3-sig">
        <div class="p3-sig-who">{_t_pour}</div>
        <div class="p3-sig-name">{_t_cachet}</div>
        <div class="p3-sig-zone"></div>
        <div class="p3-sig-hint">{_t_foi}</div>
      </div>
    </div>
  </div>

  <div class="qj" data-w="35"></div>
  <div class="p3-cta">
    <div class="p3-cta-l">
      <div class="p3-cta-t">{_t_pret}</div>
      <div class="p3-cta-s">{_t_validez}{cta_deadline}</div>
      {f'<a class="p3-cta-btn" href="{_link(l_sign)}">{_t_signez} <span>&rarr;</span> {_disp_short(l_sign)}</a>' if l_sign else ''}
    </div>
    {qr_html}
  </div>

  <div class="qj" data-w="25"></div>
  <div class="p3-legal">{legal} &middot; {LC(d, 'res_estimations_nc')}</div>
</div>
"""

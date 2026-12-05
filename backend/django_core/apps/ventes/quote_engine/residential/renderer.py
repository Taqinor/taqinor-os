# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""Residential renderer selection + data augmentation for the single engine.

`generate_premium_devis_pdf` builds the quote data once, then asks this module
whether the redesigned 3-page residential layout applies. If so it renders PDF
bytes; if the devis isn't the residential two-option shape it raises
`Unsupported` and the engine falls back to the legacy renderer (which also
serves industriel / agricole / one-page / étude). One engine, one data builder.

Renders only — never changes a devis status (CLAUDE.md rule #4).
"""
from __future__ import annotations

import hashlib
import json
from collections import OrderedDict
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
import logging

logger = logging.getLogger(__name__)


class Unsupported(Exception):
    """The devis/options are outside the residential renderer's scope."""


# ── QX8 — cache LRU des octets PDF rendus, clé = empreinte du dict de données ──
# Un second rendu du MÊME devis inchangé (rafale de clients ouvrant le même
# lien) réutilise les octets déjà rendus au lieu de refaire polices/logo/4
# graphiques + WeasyPrint. Bornée (petite) pour ne pas gonfler la mémoire ;
# l'empreinte couvre tout ce qui influe sur le rendu, donc toute édition du
# devis change la clé et force un vrai re-rendu (jamais un PDF périmé). Sortie
# byte-identique au chemin sans cache. Complète (sans dupliquer) la persistance
# /proposal (ERR74) : ici on ne touche AUCUN modèle, on mémorise juste les octets.
_PDF_CACHE: "OrderedDict[str, bytes]" = OrderedDict()
_PDF_CACHE_MAX = 32


def _fingerprint(data: dict) -> str | None:
    """Empreinte stable et déterministe du dict de données de rendu.

    Le dict est JSON-sérialisable (il est aussi renvoyé par l'endpoint public
    proposal-data). Sur toute donnée non sérialisable, renvoie None → le cache
    est simplement contourné (le rendu se fait normalement)."""
    try:
        blob = json.dumps(data, sort_keys=True, default=str,
                          ensure_ascii=False)
    except (TypeError, ValueError):
        return None
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def is_residential(devis, options=None) -> bool:
    """True when the redesigned residential layout should render this quote.

    Residential market mode (or unset, the common default) and the standard
    full 3-page format — one-page and the étude page stay on the legacy engine.
    """
    mode = (getattr(devis, "mode_installation", None) or "").strip().lower()
    if mode not in ("", "residentiel", "résidentiel"):
        return False
    opts = options or {}
    if (opts.get("pdf_mode") or "full") not in ("full", "premium"):
        return False
    if opts.get("include_etude"):
        return False
    return True


# ── PVCOV (fondateur, 18/08/2026) — LA synthèse économies/couverture, extraite
# pour être servie TELLE QUELLE à la proposition en ligne (public_views) : la
# page web et la couverture du PDF lisent ainsi le MÊME calcul — le « −85 % »
# et la donut de couverture ne peuvent plus diverger entre les deux supports.
# Fonction PURE (dict → dict | None) : aucun accès BD, aucune dépendance lourde.
def ancrage_reel_absent(data: dict) -> bool:
    """Z2 (ORDRE FONDATEUR, 20/08/2026) — le devis n'a-t-il AUCUNE donnée réelle ?

    « Aucun ancrage » = le tarif employé est le REPLI (``savings_estimated`` :
    ni prix plat vendeur, ni barème distributeur, ni barème société) ET le devis
    ne porte ni 12 factures mensuelles réelles (``factures_reelles``) ni
    consommation annuelle saisie (``conso_annuelle_kwh``). Tout ce qui serait
    alors « calculé » descend d'un tarif de repli (1,20 MAD/kWh) multiplié par
    un taux d'autoconsommation forfaitaire : un chiffre d'apparence factuelle
    sans aucune saisie derrière — donc OMIS, jamais rendu.

    NE PAS confondre avec ``coverage_estimated`` : là, la consommation est
    DÉRIVÉE d'une facture réelle au tarif réel — une dérivation traçable, qui
    reste rendue avec sa mention « (estimation) ».
    """
    if not data.get("savings_estimated"):
        return False                     # tarif réel (vendeur/barème/société)
    if data.get("factures_reelles"):
        return False                     # 12 factures RÉELLES du lead
    try:
        if float(data.get("conso_annuelle_kwh") or 0) > 0:
            return False                 # consommation annuelle SAISIE
    except (TypeError, ValueError):
        pass
    return True


def _apres_annuel(data, avec, annual_before, factures_exactes, eco_m):
    """La facture annuelle « après » de la synthèse (ERR-AGNR42 + T4-U1-019).

    Somme EXACTE des mois « après », arrondie une seule fois (ERR-AGNR42).
    Au niveau 15 (``regles_pose_reelle``) ou aux nouveaux rendus du lot 8
    (``phrases_pdf_2611``, D-AMOT-9) d'un devis au niveau 14 au moins (aucun
    ``regles_sensibilites_historique`` : posé sous ``REGLES_SENSIBILITES_1911``,
    seuil FIXE, il ne suit pas le niveau courant), quand aucun mois n'est planché
    à zéro : « avant » − l'économie annuelle IMPRIMÉE de l'option
    (``eco_a_ann``/``eco_s_ann``) — une économie, un arrondi, et « avant →
    après » ne contredit plus l'économie des pages 1-2 (9 977 → 1 989 à côté
    de 7 987).
    """
    apres = [b - s for b, s in zip(factures_exactes, eco_m)]
    economie = data.get("eco_a_ann" if avec else "eco_s_ann")
    neuf = data.get("phrases_pdf_2611") and not data.get("regles_sensibilites_historique")
    if ((data.get("regles_pose_reelle") or neuf) and all(v >= 0 for v in apres)
            and isinstance(economie, (int, float)) and economie > 0):
        return max(0, annual_before - int(round(economie)))
    return int(Decimal(str(sum(max(0.0, v) for v in apres))).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP))


def synthese_economies(data: dict) -> dict | None:
    """Avant/après facture + couverture solaire, formules de la page 1 du PDF.

    Retourne None quand le devis n'a pas la forme requise (12 factures
    mensuelles, économies mensuelles, production) — l'appelant public sert
    alors des None et la page web n'affiche rien, jamais un chiffre inventé.

    Z2 — retourne aussi None quand AUCUNE donnée réelle n'ancre le calcul
    (``ancrage_reel_absent``) : le −N %, l'avant/après, la couverture et le
    graphe mensuel disparaissent ALORS ENSEMBLE, du PDF comme de la proposition
    en ligne (qui lit cette même fonction).
    """
    if ancrage_reel_absent(data):
        return None
    try:
        before = list(data.get("factures_mensuelles") or [])
        # ── Q2 (décision fondateur du 20/08/2026) — LA SÉRIE DE L'OPTION
        # RÉELLEMENT CHIFFRÉE. La page 1 lisait ``eco_a_monthly`` D'OFFICE :
        # sur un devis réseau MONO-OPTION (aucune batterie vendue, aucune carte
        # « avec batterie » sur le document), le « −N % », l'avant/après et le
        # graphe mensuel décrivaient donc l'option AVEC batterie — un second
        # jeu de chiffres qu'aucune page du document n'assumait. Le choix suit
        # exactement celui de la courbe 25 ans (options.py) : l'option 2 quand
        # le document la porte, sinon l'option 1.
        _avec = bool(data.get("deux_options", True)) or bool(
            data.get("avec_ok", True))
        # AMOT33 — deux options : les chiffres vedettes décrivent l'option
        # RECOMMANDÉE par le serveur (jamais « avec » d'office).
        if bool(data.get("deux_options", True)):
            from ..figures import option_recommandee
            _avec = option_recommandee(data) != "sans"
        eco_m = list(
            (data.get("eco_a_monthly") if _avec
             else (data.get("eco_s_monthly") or data.get("eco_a_monthly")))
            or [])
        prod_kwh = data.get("prod_kwh") or 0
        if len(before) != 12 or len(eco_m) != 12 or not prod_kwh:
            return None
        after = [max(0, round(b - s)) for b, s in zip(before, eco_m)]
        annual_before, annual_after = sum(before), sum(after)
        # ERR-AGNR42 — somme de la série EXACTE, arrondie une seule fois (la
        # série arrondie mois par mois donnait 17 016 pour 17 010,4). Absente
        # (douze factures < niveau 5, étude horaire < niveau 11) : somme arrondie historique.
        _exact = data.get("factures_mensuelles_exactes")
        if isinstance(_exact, (list, tuple)) and len(_exact) == 12:
            try:
                _ex = [float(v) for v in _exact]
                annual_before = int(Decimal(str(sum(_ex))).quantize(
                    Decimal("1"), rounding=ROUND_HALF_UP))
                annual_after = _apres_annuel(data, _avec, annual_before, _ex, eco_m)  # T4-U1-019
            except (TypeError, ValueError):
                pass
        if annual_before <= 0:
            return None
        # Même formule que la couverture (cover.py) : « facture réduite de X % ».
        pct_cut = round((1 - annual_after / max(1, annual_before)) * 100)
        # QX7a — couverture HONNÊTE : conso réelle d'abord, sinon dérivée de la
        # facture au tarif réel ; plancher 1 %, plafond 100 %, drapeau
        # « estimation » quand la conso n'est pas mesurée.
        conso_kwh = data.get("conso_annuelle_kwh")
        coverage_estimated = False
        if conso_kwh and conso_kwh > 0:
            conso = conso_kwh
        else:
            tarif = data.get("tarif_kwh") or 0
            if tarif and tarif > 0:
                conso = max(1, round(annual_before / float(tarif)))
            else:
                conso = max(1, round(annual_before))  # dernier repli (1 MAD/kWh)
            coverage_estimated = True
        # COUV-AUTO (fondateur, 17/09/2026) — la donut dit « de votre
        # consommation annuelle assurée par le solaire » : c'est la part
        # AUTOCONSOMMÉE de la conso, pas production ÷ conso. L'ancienne
        # formule imprimait « 100 % » dès que le système produisait autant
        # que le client consomme, alors que le surplus injecté n'est pas
        # valorisé (loi 82-21) et que le soir vient toujours du réseau.
        # Même définition que la « Couverture » de la proposition en ligne
        # (moteur horaire : autoconsommé ÷ conso). Le taux est celui de
        # l'option dont la synthèse lit déjà les économies (``_avec``) ;
        # sans taux publié (vieux dict), repli sur la formule historique.
        _taux = (data.get("autoconso_avec") if _avec
                 else data.get("autoconso_sans"))
        try:
            _taux = float(_taux) if _taux is not None else None
        except (TypeError, ValueError):
            _taux = None
        # COUV-HOR (fondateur, 29/09/2026) — le moteur horaire a DÉJÀ calculé
        # cette part (autoconsommé ÷ la conso qu'il a inversée des factures) :
        # elle prime sur le recalcul contre une ``conso`` d'une autre source.
        # L'étiquette « estimation » garde sa règle ci-dessus, inchangée.
        _couv = (data.get("couverture_avec") if _avec
                 else data.get("couverture_sans"))
        try:
            _couv = float(_couv) if _couv is not None else None
        except (TypeError, ValueError):
            _couv = None
        if _couv is not None and 0 < _couv <= 1:
            coverage = min(100, max(1, round(_couv * 100)))
        elif _taux is not None and 0 < _taux <= 1:
            coverage = min(100, max(1, round(prod_kwh * _taux / conso * 100)))
        else:
            coverage = min(100, max(1, round(prod_kwh / conso * 100)))
        # ── CJ2b (ORDRE FONDATEUR, 21/08/2026) — L'ÉCONOMIE DEVIENT CHIFFRÉE ──
        # « after correcting the annual saving chart (per month) bring it back
        # to the quote pdf ». Le graphe portait déjà l'économie EN CREUX (l'écart
        # entre la barre grise et la barre or) ; elle n'était nulle part écrite.
        #
        # La série rendue ici est l'écart RÉELLEMENT DESSINÉ (``before − after``),
        # pas ``eco_m`` : ``after`` est planché à 0, donc sur un mois où
        # l'économie dépasserait la facture, ``eco_m`` et l'écart des barres
        # diffèrent. En publiant l'écart, les chiffres imprimés au-dessus des
        # barres ne peuvent, par construction, jamais contredire les barres.
        eco_mensuelles = [b - a for b, a in zip(before, after)]
        return {
            "bills_before": before, "bills_after": after,
            "annual_before": annual_before, "annual_after": annual_after,
            "pct_cut": pct_cut,
            "coverage_pct": coverage, "coverage_estimated": coverage_estimated,
            "eco_mensuelles": eco_mensuelles,
            "eco_mensuelles_total": annual_before - annual_after,
            # Q2 — SUR QUELLE OPTION porte cette série. Le document ne montre
            # qu'un seul jeu de chiffres (décision fondateur du 20/08) ; il doit
            # dire lequel, sinon le client lit « l'économie » sans savoir si
            # elle suppose la batterie qu'il n'a peut-être pas commandée.
            "eco_option": "avec" if _avec else "sans",
        }
    except (TypeError, ValueError):
        return None


def _augment(data: dict) -> dict:
    """Add the redesigned layout's derived fields onto the built quote data,
    raising Unsupported if the devis isn't the residential two-option shape."""
    # M1 × Z2 — ``factures_mensuelles`` a QUITTÉ cette liste. Depuis M1 elle
    # vaut None dès que le client n'a pas donné ses 12 factures (plus aucune
    # série proxy) : l'exiger ici renvoyait tout le document vers le moteur
    # legacy, alors que Z2 a précisément construit l'omission EN PLACE — la
    # proposition résidentielle est rendue, sa couche économique retirée d'un
    # seul bloc. Le document premium reste donc servi, sans un chiffre inventé.
    need = ("sans_items", "avec_items", "totaux_sans", "totaux_avec",
            "roi_s", "roi_a", "total_sans", "total_avec",
            "eco_s_ann", "eco_a_ann", "eco_a_monthly",
            "puissance_kwc", "prod_kwh", "nb_panneaux", "watt_par_panneau",
            "ref", "date")
    for k in need:
        if data.get(k) in (None, "", [], 0):
            raise Unsupported(f"missing quote field: {k}")

    _bills = data.get("factures_mensuelles")
    if _bills is not None and len(_bills) != 12:
        raise Unsupported("need 12 monthly bills for the avant/après chart")
    # PVCOV — le calcul vit dans synthese_economies (servi tel quel à la
    # proposition en ligne) ; _augment ne fait plus que le consommer.
    # Z2 — deux raisons distinctes de n'avoir PAS de synthèse :
    #   · aucune donnée réelle d'ancrage → OMISSION VOULUE : le document est
    #     rendu normalement, mais sa couche économique (−N %, avant/après,
    #     couverture, graphe mensuel, économie annuelle, rentabilité) est
    #     entièrement retirée — jamais un bloc à moitié, jamais un « 0 » ;
    #   · devis malformé (série de factures inexploitable) → hors périmètre du
    #     rendu résidentiel, comportement historique inchangé.
    synth = synthese_economies(data)
    # M1 × Z2 — deux chemins mènent à l'omission VOULUE, et un seul au refus :
    #   · Z2 : aucune donnée réelle d'ancrage (tarif de repli, ni factures ni
    #     conso saisie) — tout ce qui serait « calculé » serait un forfait ;
    #   · M1 : pas de série de factures RÉELLES — or l'avant/après, le −N % et
    #     la couverture SONT cette série ; sans elle il n'y a rien à montrer,
    #     et il n'existe plus de proxy pour la fabriquer.
    # Reste le refus historique : un devis qui PORTE des factures réelles mais
    # dont la synthèse reste incalculable est malformé → hors périmètre.
    # QJR209 (contre-visite du 30/08/2026) — TROISIÈME chemin d'omission, celui
    # que le paquet résidentiel ne lisait pas : ``masquer_economies``.
    # ``builder`` le lève sur un dossier MOYENNE TENSION dépourvu d'économies
    # d'étude (les seules disponibles sont alors calculées au barème BASSE
    # TENSION). Les renderers industriel, commercial et legacy le lisent tous ;
    # le résidentiel ne connaissait que ``masquer_synthese``. Inerte sur un
    # devis né résidentiel — mais VIVANT dès qu'un ``tension_raccordement='mt'``
    # reste collé dans ``etude_params`` après un changement de marché
    # (l'endpoint ``etude-params`` FUSIONNE au lieu de remplacer) : le document
    # restait rendu par ce paquet et imprimait des économies BT sur un dossier
    # MT. Un seul drapeau gouverne désormais la couche économique résidentielle.
    masquer_synthese = bool(data.get("masquer_economies")) or (
        synth is None and (
            ancrage_reel_absent(data) or not data.get("factures_reelles")))
    if synth is None and not masquer_synthese:
        raise Unsupported("no bill baseline")

    d = dict(data)
    d.setdefault("client_full", d.get("client_name") or "Client")

    # QX4 — site public piloté par l'identité société (multi-tenant). Le
    # ``site_url`` du profil (parametres) prime ; repli sur le littéral
    # historique « taqinor.ma » quand aucun profil enrichi n'existe (sortie
    # byte-identique pour Taqinor). QX6 : les liens produits/réalisations/
    # garanties dérivent de ce site ; le lien de signature réel est déjà posé
    # par le builder (data['links']['signer']) — sinon repli historique.
    ent = d.get("entreprise") or {}
    ent_site = (ent.get("site_url") or "").strip().rstrip("/")
    # AMOT18 — société identifiée SANS site : aucun lien taqinor.ma ; les
    # liens réalisations/produits/garanties et le repli « signer » sont omis
    # (le lien de signature réel, posé par le builder, reste).
    from . import theme as _theme
    _identifiee = _theme.societe_identifiee(d)
    site_url = ent_site or d.get("site_url") or (
        "" if _identifiee else "taqinor.ma")
    _existing_links = dict(d.get("links") or {})
    _default_links = {} if not site_url else {
        # QK5 — « avis » pointe vers /realisations (page réelle : nos
        # réalisations clients). Le chemin /avis n'existe pas sur taqinor.ma ;
        # un lien 404 sur un PDF client est corrigé ici. On ne fabrique jamais
        # d'avis : on renvoie vers les réalisations vérifiables.
        "realisations": f"{site_url}/realisations",
        "avis": f"{site_url}/realisations",
        "produits": f"{site_url}/produits",
        "garanties": f"{site_url}/garanties",
        "signer": f"{site_url}/signer/{d.get('ref', '')}",
    }
    # Les liens explicitement posés par le builder (ex. QX6 signer tokenisé)
    # priment ; les manquants dérivent du site public de la société.
    links = {**_default_links, **{k: v for k, v in _existing_links.items() if v}}

    d.update({
        # Z2 — ``synth`` peut être None (aucun ancrage réel) : la couche
        # économique est alors omise EN BLOC, pas remplacée par des zéros.
        # QJR209 — le bloc s'omet D'UN SEUL TENANT quelle que soit la raison :
        # sur un dossier MT, ``synth`` est calculable (le devis porte bien ses
        # 12 factures) mais il descend du barème BT — ses clés ne sont donc PAS
        # publiées non plus. Chemin historique inchangé au bit près : quand
        # ``masquer_synthese`` venait de Z2/M1, ``synth`` valait déjà None.
        **({} if masquer_synthese else (synth or {})),
        # Z2 — drapeau UNIQUE lu par les trois gabarits (cover/options) et
        # par charts.build_all : la couche économique est rendue, ou omise.
        "masquer_synthese": masquer_synthese,
        # M7 (audit du 19/08/2026) — la validité vient du DEVIS
        # (``date_validite``, sinon création + réglage société
        # ``quote_validity_days``), servie par le builder. Plus de
        # « 30 jours » par défaut : le portail client affichait la vraie
        # échéance et le PDF une fausse. Indéterminable ⇒ None ⇒ les
        # gabarits OMETTENT la mention.
        "validity_days": d.get("validity_days"),
        "valid_until": d.get("valid_until"),
        "site_url": site_url,
        "links": links,
    })
    return d


def _measure_page_slack(pdf_bytes: bytes) -> dict:
    """QRES62 — vide résiduel exploitable par page (mm), MESURÉ sur le PDF
    réellement rendu (PyMuPDF). La page 1 (cover pleine page) est exclue ;
    pour chaque autre page : bas du contenu = max(y) des blocs de texte et
    tracés au-dessus de la bande de pied fixe (13 mm), vide = distance entre
    ce bas et le pied, moins une marge esthétique (6 mm) et une garde de
    sécurité (4 mm). {} si PyMuPDF est absent ou sur toute erreur — le rendu
    passe-1 reste alors servi tel quel (dégradation propre)."""
    try:
        import fitz
    except Exception:
        logger.warning("renderer._measure_page_slack : erreur ignorée (mode dégradé)", exc_info=True)
        return {}
    out = {}
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        for i in range(1, len(doc)):
            page = doc[i]
            mm = page.rect.height / 297.0            # points par millimètre
            footer_top = page.rect.height - 13.0 * mm
            bottom = 0.0
            for b in page.get_text("blocks"):
                if b[3] < footer_top - 0.5 * mm:
                    bottom = max(bottom, b[3])
            for dr in page.get_drawings():
                if dr["rect"].y1 < footer_top - 0.5 * mm:
                    bottom = max(bottom, dr["rect"].y1)
            if bottom <= 0:
                continue
            slack = (footer_top - bottom) / mm - 6.0 - 4.0
            if slack >= 4.0:
                out[i + 1] = round(min(slack, 68.0), 1)
        doc.close()
    except Exception:
        logger.warning("renderer._measure_page_slack : erreur ignorée (mode dégradé)", exc_info=True)
        return {}
    return out


def render_pdf_bytes(data: dict) -> bytes:
    """Render the redesigned residential proposal to PDF bytes, or raise
    Unsupported when the quote data isn't the residential two-option shape.

    QX8 — un second rendu du MÊME devis inchangé réutilise les octets déjà
    rendus (cache LRU par empreinte de données), sans refaire polices/logo/
    graphiques/WeasyPrint. Toute édition change l'empreinte → vrai re-rendu.

    QRES62 — distribution DYNAMIQUE de l'espace : le document est rendu une
    première fois, le vide résiduel de chaque page est mesuré sur le PDF
    réel, puis le document est re-rendu UNE fois avec ce vide réparti sur les
    joints élastiques des gabarits (avant l'accord, le CTA, la bande légale,
    les totaux, le bandeau de gain…). Si le second passage changeait le
    nombre de pages (impossible en pratique : la garde de 4 mm l'empêche),
    le passe-1 est servi — jamais de régression de pagination.
    """
    # Décision fondateur 08/10/2026 — un devis envoyé avant les
    # corrections du moteur garde ses formats d'origine (AMOT24/26/45).
    from ..montants import poser_regles_origine
    poser_regles_origine((data or {}).get("regles_calcul_origine"),
                         arrondi_historique=(data or {}).get("regles_arrondi_historique"))
    from weasyprint import HTML
    from . import render as residential_render

    # _augment peut lever Unsupported : on le laisse remonter AVANT tout cache.
    d = _augment(data)
    key = _fingerprint(d)
    if key is not None:
        hit = _PDF_CACHE.get(key)
        if hit is not None:
            _PDF_CACHE.move_to_end(key)  # LRU : marque comme récemment utilisé
            return hit

    base = str(Path(residential_render.__file__).resolve().parent)
    html = residential_render.build_html(d)
    doc1 = HTML(string=html, base_url=f"file://{base}/").render()

    # ERR114 — GARDE DE PAGINATION. Les gabarits posent un ``<div class="page">``
    # par page LOGIQUE ; si WeasyPrint en imprime davantage, une page a débordé
    # sur la feuille suivante (la page 3 débordait de ~25 mm avec les polices de
    # l'image PROD alors qu'elle tenait avec celles de la CI : le client recevait
    # un devis de 4 pages dont la dernière ne portait que le CTA de signature et
    # la bande légale). On re-rend alors UNE fois avec le rythme vertical
    # resserré de la page 3 — aucun bloc retiré — et on ne retient ce rendu que
    # s'il rétablit vraiment le compte de pages. Sinon on sert le passe-1 :
    # jamais de régression par rapport au comportement historique.
    compact_p3 = False
    compact_level = 0
    pages_logiques = html.count('<div class="page">')
    if pages_logiques and len(doc1.pages) > pages_logiques:
        html_c = residential_render.build_html(d, compact_p3=True)
        doc_c = HTML(string=html_c, base_url=f"file://{base}/").render()
        if len(doc_c.pages) <= pages_logiques:
            html, doc1, compact_p3 = html_c, doc_c, True

    # Nocturne 23/10/2026 — le resserrement de la page 3 ne suffit pas quand ce
    # sont les pages 1 et 2 qui débordent (arabe : libellés en police système à
    # l'interligne plus haut, titres et badges sur deux lignes → 5 pages au
    # lieu de 3). On tente alors les niveaux de ``theme.compact_css`` dans
    # l'ordre et on retient le PREMIER qui rétablit le compte de pages ; sinon
    # le passe-1 est servi, comme avant.
    if pages_logiques and len(doc1.pages) > pages_logiques:
        for niveau in (1, 2, 3):
            html_n = residential_render.build_html(
                d, compact_p3=True, compact_level=niveau)
            doc_n = HTML(string=html_n, base_url=f"file://{base}/").render()
            if len(doc_n.pages) <= pages_logiques:
                html, doc1 = html_n, doc_n
                compact_p3, compact_level = True, niveau
                break

    pdf_bytes = doc1.write_pdf()

    # QRES62 mesure le vide PAR FEUILLE en supposant une feuille par page
    # logique : si la pagination est encore fausse, une feuille de débordement
    # presque vide se lirait comme 68 mm de vide à injecter dans les joints de
    # la page logique suivante — ce qui aggravait le débordement (arabe).
    slack = {}
    if not pages_logiques or len(doc1.pages) == pages_logiques:
        slack = _measure_page_slack(pdf_bytes)
    if slack:
        html2 = residential_render.build_html(
            d, elastic=slack, compact_p3=compact_p3,
            compact_level=compact_level)
        doc2 = HTML(string=html2, base_url=f"file://{base}/").render()
        if len(doc2.pages) == len(doc1.pages):
            pdf_bytes = doc2.write_pdf()

    if key is not None:
        _PDF_CACHE[key] = pdf_bytes
        _PDF_CACHE.move_to_end(key)
        while len(_PDF_CACHE) > _PDF_CACHE_MAX:
            _PDF_CACHE.popitem(last=False)  # évince le plus ancien
    return pdf_bytes

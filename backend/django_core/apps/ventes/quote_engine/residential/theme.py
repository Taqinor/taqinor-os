# flake8: noqa
# D-ENF22 : exception de fichier entier signée — moteur de devis vendoré (règle #4 de CLAUDE.md), non réécrit pour le lint.
"""TAQINOR quote engine — RESIDENTIAL renderer (brand tokens + shared CSS).

The redesigned 3-page residential proposal. Part of the single quote engine
(`apps/ventes/quote_engine`); selected for `mode_installation == residentiel`
by `residential.renderer`. Reuses the engine's bundled fonts/logo.
"""
from __future__ import annotations
import base64
import functools
from html import escape
from pathlib import Path
import logging

from .. import logo as _logo

logger = logging.getLogger(__name__)

# ── SCA27 — littéraux d'identité du fondateur (repli byte-identique) ──────────
# Reproduisent EXACTEMENT la ligne de pied de page historique. Tant qu'aucune
# identité société n'est fournie dans ``data["entreprise"]`` (CompanyProfile),
# le pied de page reste strictement identique à aujourd'hui.
_FOOT_DEFAULT_NOM = "TAQINOR"
_FOOT_DEFAULT_EMAIL = "contact@taqinor.ma"
_FOOT_DEFAULT_TEL = "+212 6 61 85 04 10"

# Engine assets (fonts + logo), one level up at quote_engine/assets.
_LIVE_ASSETS = Path(__file__).resolve().parent.parent / "assets"
_FONT_DIR = _LIVE_ASSETS / "fonts"

# ── Brand palette (extracted from the live engine) ──────────────────────────
C = {
    "navy":      "#1A2B4A",
    "navy_900":  "#12203b",
    "navy_700":  "#243a5e",
    "gold":      "#F5A623",
    "gold_soft": "#E8A020",
    "green":     "#16A34A",
    "green_bg":  "#e8f5e9",
    "ink":       "#1f2937",
    "muted":     "#6b7280",
    "muted_2":   "#9BA3AE",
    "line":      "#E5E7EB",
    "line_soft": "#EFF1F4",
    "paper":     "#FFFFFF",
    "wash":      "#F7F9FC",
    "wash_navy": "#0f1d36",
    "blue":      "#2C5F8A",
}

FONT_DISPLAY = "'DM Serif Display', Georgia, serif"
FONT_SERIF = "'Playfair Display', Georgia, serif"
FONT_SANS = "'DM Sans', system-ui, sans-serif"


def _font_b64(name: str) -> str:
    p = _FONT_DIR / name
    return base64.b64encode(p.read_bytes()).decode() if p.exists() else ""


@functools.lru_cache(maxsize=1)
def logo_dark_b64() -> str:
    """Logo TAQINOR des fonds sombres — R3 (``quote_engine.logo``) : lockup
    mot-marque + tagline rogné au trait et détouré par alpha progressif,
    lettres blanches, soleil doré et éclair bleu nuit conservés (plus aucun
    seuil pixel à pixel) ; '' sans asset (l'appelant garde son repli texte).

    QX8 — pur (aucun argument, lit un asset figé), en cache une fois par
    processus : une rafale de rendus ne refait plus le traitement d'image."""
    return _logo.taqinor_b64("sombre", "lockup")


@functools.lru_cache(maxsize=1)
def logo_color_b64() -> str:
    """Logo TAQINOR couleur des fonds clairs (R3 : même lockup détouré)."""
    return _logo.taqinor_b64("clair", "lockup")


#: APDF4 — PNG 1×1 transparent : en-tête d'une société identifiée SANS logo
#: (bandeau neutre, comme ``extra_docs._logo_block`` — jamais le logo TAQINOR).
_PIXEL_TRANSPARENT_B64 = ("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4"
                          "nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==")


def logo_societe_b64(data, sombre: bool = True):
    """APDF4 (C-APDF-001) — logo d'en-tête d'une SOCIÉTÉ, en base64 PNG.

    Logo téléversé (``entreprise['logo_uri']``, lu par le builder comme la
    facture) → ce logo, R3 : rogné au trait, fond uni clair détouré par alpha
    progressif et, pour un fond ``sombre``, encre sombre passée en blanc
    (``quote_engine.logo.societe_b64``, en cache par URI) ; profil sans logo →
    pixel transparent (bandeau neutre) ; aucun profil → ``None`` (l'appelant
    garde le logo TAQINOR)."""
    from ..identite import profil_renseigne
    ent = (data or {}).get("entreprise") or {}
    uri = ent.get("logo_uri") or ""
    png = _logo.societe_b64(uri, "sombre" if sombre else "clair") if uri else ""
    if png:
        return png
    return _PIXEL_TRANSPARENT_B64 if profil_renseigne(ent) else None


def logo_imprime_b64(data, sombre: bool = True) -> str:
    """APDF4 — LE logo imprimé par les gabarits premium : celui de la société
    (``logo_societe_b64``, variante du fond), sinon l'asset TAQINOR (sombre ou
    couleur)."""
    societe = logo_societe_b64(data, sombre)
    if societe is not None:
        return societe
    return logo_dark_b64() if sombre else logo_color_b64()


def logo_qr(data):
    """APDF102 — logo central des QR « Scannez pour signer » (``qr_data_uri``) :
    celui de la société (``logo_societe_b64``, couleur : il se pose sur le
    blanc du code), sinon l'asset TAQINOR (True)."""
    societe = logo_societe_b64(data, sombre=False)
    # R3 — le carré 1024 TAQINOR téléversé par le profil (prod) = l'asset :
    # emblème, jamais le lockup entier écrasé au centre du code.
    return True if societe is None or _logo.est_taqinor(societe) else societe


# This renderer's own bundled assets (the page-1 hero photo).
_RESID_ASSETS = Path(__file__).resolve().parent / "assets"


def hero_image_b64(kwc=None, mode: str = "residentiel") -> str:
    """Base64 JPEG of the page-1 hero photo (real installation), chosen by
    NEAREST power (kWc) from the shared installation-photo library
    (quote_engine/assets/installations/) instead of a single fixed image. Falls
    back to this package's bundled hero.jpg, then "" (flat navy)."""
    try:
        from .. import installations          # Django: quote_engine.installations
    except ImportError:                        # standalone dev harness
        import installations
    b = installations.pick_b64(kwc, mode)
    if b:
        return b
    p = _RESID_ASSETS / "hero.jpg"
    return base64.b64encode(p.read_bytes()).decode() if p.exists() else ""


def normaliser_lien(url: str) -> str:
    """Normalise un lien nu (« taqinor.ma/... ») en href absolu ; '' → ''."""
    url = (url or "").strip()
    if not url:
        return ""
    if url.startswith("http://") or url.startswith("https://"):
        return url
    return "https://" + url


def lien_affiche(url: str, segments: int = 2) -> str:
    """Forme d'AFFICHAGE courte d'un lien : hôte + ``segments - 1`` segments de
    chemin, sans schéma (« taqinor.ma/proposition »). La queue tokenisée reste
    dans le href et dans le QR — l'imprimer déborderait de la vignette."""
    url = (url or "").strip()
    for pre in ("https://", "http://"):
        if url.startswith(pre):
            url = url[len(pre):]
            break
    parts = url.split("/")
    return "/".join(parts[:segments]) if len(parts) > segments else url


def _recolorer_par_table(masque, image) -> bool:
    """ERR-MOTEUR-QR-MASQUE-LENT-ACCEPTATION — applique ``masque`` (couleur
    unie) à ``image`` EXACTEMENT comme ``QRColorMask.apply_mask`` de la
    bibliothèque, mais sans sa boucle Python ``getpixel``/``putpixel`` par
    pixel (≈ 41 % du PDF signé rendu dans la requête d'acceptation).

    La cible d'un pixel ne dépend que de sa propre couleur : chaque couleur
    DISTINCTE (quelques dizaines — fond, modules, anticrénelage) est convertie
    par les fonctions mêmes de la bibliothèque (``extrap_color`` /
    ``interp_color``), puis réécrite sur une sonde 1×1 du même mode (même
    sémantique ``putpixel``, alpha compris). Le dessin des modules étant en
    niveaux de gris, la cible est une fonction du canal rouge → une table par
    canal appliquée par ``Image.point``. Renvoie False (l'appelant retombe sur
    la boucle de la bibliothèque, exacte) dès qu'une hypothèse ne tient pas."""
    from PIL import Image
    if image.mode not in ("RGB", "RGBA"):
        return False
    largeur, hauteur = image.size
    couleurs = image.getcolors(maxcolors=largeur * hauteur) or []
    fond = masque.get_bg_pixel(image, 0, 0)
    encre = masque.get_fg_pixel(image, 0, 0)
    sonde = Image.new(image.mode, (1, 1))
    par_rouge = {}
    for _, px in couleurs:
        norm = masque.extrap_color(masque.back_color, masque.paint_color, px)
        cible = (masque.interp_color(fond, encre, norm)
                 if norm is not None else fond)
        sonde.putpixel((0, 0), px)
        sonde.putpixel((0, 0), cible)
        rendu = sonde.getpixel((0, 0))
        if par_rouge.setdefault(px[0], rendu) != rendu:
            return False
    rouge = image.getchannel(0)
    tables = [[par_rouge[v][i] if v in par_rouge else 0 for v in range(256)]
              for i in range(len(image.getbands()))]
    image.paste(Image.merge(image.mode, [rouge.point(t) for t in tables]), (0, 0))
    return True


@functools.lru_cache(maxsize=64)
def qr_data_uri(url: str, *, logo=True, correction: str = "H",
                box_size: int = 16, border: int = 2,
                front=(26, 43, 74)) -> str:
    """QR scannable rendu en PNG data-URI (aucun accès réseau au rendu).

    IMPLÉMENTATION UNIQUE des QR du moteur résidentiel : ``trust`` (page
    signature, gros QR à modules arrondis + logo central) ET ``cover`` (page 1,
    vignette « proposition interactive ») passent par ici. Les défauts
    reproduisent EXACTEMENT l'appel historique de la page 3, donc son rendu ne
    bouge pas d'un octet.

    ``correction='M'`` + ``logo=False`` servent la petite vignette de la
    page 1 : sans logo central ni redondance H, le même lien tient en nettement
    moins de modules, donc reste scannable à ~20 mm.

    APDF102 — ``logo`` vaut aussi le base64 PNG de ``logo_qr`` (logo de la
    société) ; son pixel transparent ⇒ aucun logo central.

    Dépendance ``qrcode`` (BSD, pur Python, déjà épinglée dans
    ``requirements.txt``) importée DÉFENSIVEMENT : une roue manquante rend ''
    et l'appelant retombe sur son lien textuel — jamais un PDF cassé.
    """
    target = normaliser_lien(url)
    if not target:
        return ""
    try:
        import io
        import qrcode
        from qrcode.image.styledpil import StyledPilImage
        from qrcode.image.styles.moduledrawers.pil import RoundedModuleDrawer
        from qrcode.image.styles.colormasks import SolidFillColorMask

        class _MasqueUni(SolidFillColorMask):
            # Même PNG que ``SolidFillColorMask`` (pixel pour pixel), sans la
            # boucle par pixel — voir ``_recolorer_par_table``. Noir sur blanc :
            # la bibliothèque ne touche à rien, on lui laisse ce cas.
            def apply_mask(self, image):
                noir_sur_blanc = (tuple(self.back_color), tuple(self.front_color)) == (
                    (255, 255, 255), (0, 0, 0))
                if noir_sur_blanc or not _recolorer_par_table(self, image):
                    SolidFillColorMask.apply_mask(self, image)

        niveaux = {
            "L": qrcode.constants.ERROR_CORRECT_L,
            "M": qrcode.constants.ERROR_CORRECT_M,
            "Q": qrcode.constants.ERROR_CORRECT_Q,
            "H": qrcode.constants.ERROR_CORRECT_H,
        }
        qr = qrcode.QRCode(
            error_correction=niveaux.get(correction,
                                         qrcode.constants.ERROR_CORRECT_H),
            box_size=box_size, border=border)
        qr.add_data(target)
        qr.make(fit=True)
        kw = dict(
            image_factory=StyledPilImage,
            module_drawer=RoundedModuleDrawer(),
            color_mask=_MasqueUni(front_color=tuple(front),
                                  back_color=(255, 255, 255)))
        # R3 — ``qrcode`` redimensionne l'image centrale en CARRÉ et la colle
        # telle quelle : l'emblème TAQINOR (soleil, rayons, éclair) ou le logo
        # société posé dans un carré blanc (``quote_engine.logo``), jamais un
        # canevas à marges ni un logo large écrasé.
        centre = None
        if logo is True:
            centre = _logo.taqinor_image_qr()
        elif logo and logo != _PIXEL_TRANSPARENT_B64:
            centre = _logo.image_qr(logo)
        if centre is not None:
            kw["embeded_image"] = centre
        img = qr.make_image(**kw)
        buf = io.BytesIO()
        img.save(buf, "PNG")
        return "data:image/png;base64," + base64.b64encode(
            buf.getvalue()).decode()
    except Exception:
        logger.warning("theme.qr_data_uri : erreur ignorée (mode dégradé)", exc_info=True)
        return ""


@functools.lru_cache(maxsize=1)
def font_face_css() -> str:
    # QX8 — @font-face (6 woff2 encodés en b64) figé, calculé une fois par
    # processus : plus de relecture/encodage des polices à chaque rendu.
    faces = [
        ("DM Serif Display", 400, "DMSerifDisplay-400.woff2"),
        ("Playfair Display", 400, "PlayfairDisplay-400.woff2"),
        ("Playfair Display", 700, "PlayfairDisplay-700.woff2"),
        ("DM Sans", 400, "DMSans-400.woff2"),
        ("DM Sans", 500, "DMSans-500.woff2"),
        ("DM Sans", 700, "DMSans-700.woff2"),
    ]
    out = []
    for fam, wt, fn in faces:
        b64 = _font_b64(fn)
        if not b64:
            continue
        out.append(
            f"@font-face{{font-family:'{fam}';font-weight:{wt};font-style:normal;"
            f"src:url('data:font/woff2;base64,{b64}') format('woff2');}}")
    return "\n".join(out)


def fmt(n) -> str:
    """1234567 -> '1 234 567' (thin-space groups, FR style).

    AMOT26 — arrondi HALF_UP par LE formateur du moteur
    (``montants.fmt_dirhams``), jamais l'arrondi bancaire de ``round``."""
    from ..montants import fmt_dirhams
    try:
        float(n)
    except (TypeError, ValueError):
        return str(n)
    return fmt_dirhams(n)


# ── QRES5 — garanties canoniques (UNE source pour tout le document) ──────────
# Chiffres traçables aux fiches produit du catalogue (Canadian Solar TOPHiKu7 :
# 12 ans produit / 30 ans performance linéaire 87,4 % ; onduleurs 10 ans ;
# structures 20 ans). La bande de crédibilité (page 1), les badges (page 2) et
# toute mention de garantie lisent CETTE liste — plus jamais deux chiffres
# contradictoires (« 25 ans » vs « 30 ans ») dans le même PDF.
# QRES25 — libellé un mot + sous-ligne (lisibilité badge) : (n, unité, libellé,
# sous-libellé).
# QRES56 (fondateur, 2026-07-18) — la garantie « Structure 20 ans » est
# RETIRÉE sur décision fondateur : trois garanties traçables aux fiches
# produit, rien de plus.
WARRANTIES = [
    ("2", "ans", "Installation", "main-d'œuvre TAQINOR"),
    ("10", "ans", "Onduleur", "garantie fabricant"),
    ("12", "ans", "Panneaux", "garantie produit"),
    ("30", "ans", "Performance", "87,4 % garanti"),
]

# GAMMES (fondateur 2026-08-18) — les garanties du PDF se DÉRIVENT de la
# composition RÉELLE du devis rendu : deux gammes aux marques différentes
# affichent chacune SES vraies durées, sans qu'aucune marque soit codée en dur.
# Source des durées : les données STRUCTURÉES du catalogue portées par chaque
# ligne (``garantie_mois`` / ``garantie_production_mois``, injectées par
# ``builder._line_to_item``). REPLI : la constante WARRANTIES ci-dessus.
# OMISSION quand ni la donnée produit ni une constante ne correspond au
# composant (une batterie sans durée renseignée ne sort pas un chiffre inventé).
#
# M6 (audit du 19/08/2026) — un repli PRODUIT (Panneaux/Performance) n'est
# tiré de cette table que si le composant du devis EST le produit par défaut
# dont provient le chiffre (``_panneau_du_defaut`` ci-dessous, panneau
# Canadian Solar TOPHiKu7 — seule marque dont le catalogue trace « 12 ans
# produit / 30 ans, 87,4 % » sur SA fiche). Un panneau Longi est lui aussi
# garanti 30 ans, mais à 88,9 % : lui appliquer le repli Canadian Solar
# imprimerait le pourcentage d'une AUTRE marque sur le devis du client.
# L'ONDULEUR N'A PAS de repli constante : le catalogue documente « 10 ans »
# pour Huawei (réseau) ET Deye (hybride) à la fois — aucune marque unique
# n'est LE produit par défaut dont ce chiffre proviendrait, donc aucun repli
# ne peut être vérifié comme celui du panneau. Sans donnée produit
# (``garantie_mois``), l'entrée Onduleur s'OMET (même règle que Batterie,
# qui n'a jamais eu de repli).
_WARRANTY_FALLBACK = {label: (n, u, label, sub)
                      for n, u, label, sub in WARRANTIES}


def _annees(mois):
    """Mois → années entières, ou None (0/absent/invalide ⇒ pas de donnée)."""
    try:
        m = int(mois)
    except (TypeError, ValueError):
        return None
    return m // 12 if m >= 12 else None


def _composition_rows(d):
    """Toutes les lignes du devis rendu (les DEUX scénarios batterie).

    L'axe « avec / sans batterie » vit dans le MÊME document : la batterie
    n'existe que dans ``avec_items``, on lit donc l'union."""
    rows = []
    for cle in ("sans_items", "avec_items", "items"):
        for it in (d.get(cle) or []):
            if isinstance(it, dict):
                rows.append(it)
    return rows


def _first_warranty(rows, predicat, champ):
    """(présent, années) pour le premier composant reconnu portant la donnée.

    ``présent`` dit si le composant EXISTE dans la composition (sinon la
    garantie est omise) ; ``années`` vaut None quand aucun produit ne porte la
    durée structurée (on retombe alors sur la constante)."""
    present, annees = False, None
    for it in rows:
        if not predicat(it):
            continue
        present = True
        if annees is None:
            annees = _annees(it.get(champ))
    return present, annees


#: Marque du panneau PAR DÉFAUT dont proviennent les chiffres de la constante
#: ``WARRANTIES`` (Canadian Solar TOPHiKu7). Le catalogue écrit « Canadien
#: Solar » et les fiches produit « Canadian Solar » : les deux graphies.
_PANNEAU_DEFAUT_MARQUEURS = ("canadian", "canadien")


def _panneau_du_defaut(rows, est_panneau) -> bool:
    """Un panneau de la composition est-il le produit PAR DÉFAUT ?

    Sert au sous-libellé chiffré de la garantie de performance : un chiffre de
    dégradation (« 87,4 % ») n'appartient qu'à SA fiche produit."""
    for it in rows:
        if not est_panneau(it):
            continue
        blob = _normaliser_libelle("%s %s %s" % (
            it.get("designation", "") or "",
            it.get("_produit_nom", "") or "",
            it.get("marque", "") or ""))
        if any(_cite_marque(blob, m) for m in _PANNEAU_DEFAUT_MARQUEURS):
            return True
    return False


def _annees_onduleur(lignes, est_onduleur):
    """CE2E4 — la garantie (années) des onduleurs de ``lignes`` :
    ``garantie_mois``, sinon la SEULE durée écrite sur la fiche (« Garantie
    constructeur 10 ans ») ; deux onduleurs en désaccord ou un inconnu ⇒
    None (omission), jamais la durée d'un autre produit."""
    import re
    valeurs = set()
    for it in lignes:
        if isinstance(it, dict) and est_onduleur(it):
            texte = set(re.findall(r"(\d{1,2})\s*ans\b", str(it.get("garantie") or "")))
            valeurs.add(_annees(it.get("garantie_mois"))
                        or (int(texte.pop()) if len(texte) == 1 else None))
    return valeurs.pop() if len(valeurs) == 1 else None


def _lignes_option_rendue(d):
    """Lot 22 (défaut établi le 06/12/2026, rétrécissement QF6 du builder) —
    les lignes de la SEULE option qu'imprime un document à une option : celle
    que le builder garde servable (``avec_ok`` / ``sans_ok``), comme le jumeau
    legacy ``generate_devis_premium._lignes_option_rendue``. Les deux options
    servables (artefact « deux onduleurs », paniers identiques) ou aucune :
    ``[]``, l'appelant garde la composition entière."""
    avec, sans = bool(d.get("avec_ok")), bool(d.get("sans_ok"))
    if avec == sans:
        return []
    return [r for r in (d.get("avec_items" if avec else "sans_items") or []) if isinstance(r, dict)]


#: Lot 22 — drapeau de RENDU du cas OUVERT (:func:`drapeau_garanties_option_rendue`).
CLE_OPTION_RENDUE = "garanties_option_rendue"


def _lignes_garanties(d, rows):
    """Lot 22 — les lignes que lit la bande « Nos garanties » : document à une
    option portant :data:`CLE_OPTION_RENDUE`, celles de l'option RENDUE
    (:func:`_lignes_option_rendue`) ; sinon ``rows`` (l'union, rendu inchangé)."""
    if d.get("deux_options", True) or not d.get(CLE_OPTION_RENDUE):
        return rows
    return _lignes_option_rendue(d) or rows


def drapeau_garanties_option_rendue(d, signe_avant) -> dict:
    """Lot 22 (défaut établi le 06/12/2026) — drapeau de RENDU du cas OUVERT,
    même mécanisme que ``regles_calcul.drapeaux_pdf_2511`` : ``{CLE: True}``
    quand la bande de ce document à une option CHANGE en lisant l'option
    rendue, ``{}`` sinon (deux options, option rendue indéterminable, bande
    identique, ou ``signe_avant`` : signé électroniquement avant le retrait, il
    garde l'union qu'il a signée, D-ACAL-194). L'empreinte des données
    (``builder.empreinte_donnees_pdf``) bouge exactement pour les PDF qui changent."""
    if signe_avant or not isinstance(d, dict):
        return {}
    ouvert = dict(d, **{CLE_OPTION_RENDUE: True})
    if _lignes_garanties(ouvert, None) is None or warranties_for(ouvert) == warranties_for(d):
        return {}
    return {CLE_OPTION_RENDUE: True}


def _lignes_onduleur(d, rows, est_onduleur):
    """CE2E4 — la garantie onduleur de CHAQUE option (une ligne par option
    quand elles diffèrent, l'option inconnue omise) ; document à une option :
    les lignes de :func:`_lignes_garanties` (lot 22 : l'option RENDUE au
    drapeau ouvert, jamais l'onduleur de l'option que le document n'imprime
    pas ; sans lui, la composition de la bande ``_composition_rows``)."""
    if d.get("deux_options", True):
        options = [d.get(c) or [] for c in ("sans_items", "avec_items")]
        if all(any(isinstance(r, dict) and est_onduleur(r) for r in o) for o in options):
            ans = [_annees_onduleur(o, est_onduleur) for o in options]
            if ans[0] is not None and ans[0] == ans[1]:
                return [(str(ans[0]), "ans", "Onduleur", "garantie fabricant")]
            return [(str(n), "ans", "Onduleur (option %d)" % (i + 1), "garantie fabricant")
                    for i, n in enumerate(ans) if n is not None]
    n = _annees_onduleur(_lignes_garanties(d, rows), est_onduleur)
    return [] if n is None else [(str(n), "ans", "Onduleur", "garantie fabricant")]


def lignes_garantie_onduleur(d):
    """T4-X1-002 — la garantie onduleur de CHAQUE option (``_lignes_onduleur``)
    avec le MÊME classement que :func:`warranties_for` : lue par la page
    « Confiance, garanties » du format avec étude (moteur legacy), pour qu'il
    n'existe qu'une lecture. Rend ``[(n, "ans", libellé, sous-libellé)]``."""
    from .. import lignes_classement
    from apps.ventes.utils.options import texte_classement

    def _est_onduleur(it):
        return lignes_classement._is_inverter(
            texte_classement(it.get('designation', ''), it.get('_produit_nom', '')))
    return _lignes_onduleur(d, _composition_rows(d), _est_onduleur)


def warranties_for(d):
    """Bande « Nos garanties » dérivée de la composition réelle du devis.

    Renvoie la même forme que ``WARRANTIES`` — (nombre, unité, libellé,
    sous-libellé) — pour que tous les consommateurs restent inchangés. Un devis
    sans donnée produit rend EXACTEMENT la constante d'aujourd'hui."""
    try:
        # SPL162 — les prédicats de classement vivent dans ``lignes_classement``.
        from .. import lignes_classement
        # QJR424 — SEULE définition du texte de classement (QJR301,
        # ``apps.ventes.utils.options.texte_classement``), importée au lieu
        # d'être recopiée ici.
        from apps.ventes.utils.options import texte_classement
    except Exception:  # noqa: BLE001 — jamais casser le rendu d'un PDF (D-ENF22-BLE001)
        logger.warning("theme.warranties_for : erreur ignorée (mode dégradé)", exc_info=True)
        return list(WARRANTIES)
    rows = _composition_rows(d)
    if not rows:
        return list(WARRANTIES)
    # Lot 22 (critique 0612, n. 3) — document à une option au drapeau OUVERT :
    # onduleur, panneaux, performance ET batterie de l'option RENDUE, jamais
    # d'un panier que le document n'imprime pas (jumeau C&I :
    # ``ci.blocs.garanties_servies``). Sans drapeau : l'union, rendu inchangé.
    rows = _lignes_garanties(d, rows)

    def _nom(it):
        return texte_classement(it.get('designation', ''), it.get('_produit_nom', ''))

    def _est_panneau(it):
        return lignes_classement._is_panel(
            it.get("designation", "") or "", it.get("_produit_nom", "") or "")

    def _est_onduleur(it):
        return lignes_classement._is_inverter(_nom(it))

    def _est_batterie(it):
        return lignes_classement._is_battery(_nom(it))

    out = [_WARRANTY_FALLBACK["Installation"]]  # pose : constante 2 ans

    # M6 — aucun repli constante pour l'onduleur (voir commentaire de
    # ``_WARRANTY_FALLBACK`` : « 10 ans » n'est LE produit par défaut d'aucune
    # marque unique du catalogue). Sans ``garantie_mois`` saisie : OMISSION.
    ond_present, ond_ans = _first_warranty(rows, _est_onduleur, "garantie_mois")
    # RPDF — deux options aux onduleurs de garanties différentes (Huawei
    # 10 ans / Deye 5 ans) : une ligne par option, jamais la seule première.
    _ond_opt = [_first_warranty([r for r in (d.get(c) or []) if isinstance(r, dict)],
                                _est_onduleur, "garantie_mois")[1]
                for c in ("sans_items", "avec_items")]
    if not (d.get("regles_avant_2710") or d.get("regles_calcul_origine")):
        out += _lignes_onduleur(d, rows, _est_onduleur)  # CE2E4 (niveau 3)
    elif d.get("deux_options", True) and None not in _ond_opt and _ond_opt[0] != _ond_opt[1]:
        out += [(str(_ond_opt[0]), "ans", "Onduleur (option 1)", "garantie fabricant"),
                (str(_ond_opt[1]), "ans", "Onduleur (option 2)", "garantie fabricant")]
    elif ond_present and ond_ans is not None:
        out.append((str(ond_ans), "ans", "Onduleur", "garantie fabricant"))

    pan_present, pan_ans = _first_warranty(rows, _est_panneau, "garantie_mois")
    if pan_present:
        # Le repli constante (Panneaux 12 ans / Performance 87,4 %) n'est une
        # spec VÉRIFIÉE que pour le panneau par défaut (Canadian Solar
        # TOPHiKu7) : un panneau d'une autre marque, sans donnée saisie, n'a
        # pas de garantie connue — jamais le chiffre d'un AUTRE produit.
        est_pan_defaut = _panneau_du_defaut(rows, _est_panneau)
        if pan_ans is not None:
            out.append((str(pan_ans), "ans", "Panneaux", "garantie produit"))
        elif est_pan_defaut and "Panneaux" in _WARRANTY_FALLBACK:
            out.append(_WARRANTY_FALLBACK["Panneaux"])
        _, perf_ans = _first_warranty(rows, _est_panneau,
                                      "garantie_production_mois")
        defaut_perf = _WARRANTY_FALLBACK.get("Performance")
        if perf_ans is not None:
            # Le sous-libellé chiffré (« 87,4 % garanti ») est une SPEC
            # Canadian Solar (TOPHiKu7) : il n'appartient qu'au produit par
            # défaut. L'égalité des ANNÉES ne suffisait pas — un panneau Longi
            # est lui aussi garanti 30 ans, mais à 88,9 % : le PDF affichait
            # alors le pourcentage d'une AUTRE marque sur un document client.
            # On exige donc que le panneau du devis SOIT le produit par défaut
            # (désignation/marque citant canadian|canadien) ; sinon la durée
            # part seule, sous une formulation sans nombre.
            sub = (defaut_perf[3]
                   if (defaut_perf and str(perf_ans) == defaut_perf[0]
                       and est_pan_defaut)
                   else "performance linéaire")
            out.append((str(perf_ans), "ans", "Performance", sub))
        elif defaut_perf is not None and est_pan_defaut:
            out.append(defaut_perf)

    bat_present, bat_ans = _first_warranty(rows, _est_batterie, "garantie_mois")
    if bat_present and bat_ans is not None:
        # Aucune constante batterie n'existe : sans donnée produit, OMISSION.
        out.append((str(bat_ans), "ans", "Batterie", "garantie fabricant"))
    return out


#: ERR-APDF-LIBELLES-FR-RESTANTS-EN-AR — libellés de ``warranties_for`` →
#: clés du catalogue (les mêmes que la bande de garanties C&I).
_CLES_GARANTIE = {"Installation": "ci_garantie_installation",
                  "Onduleur": "ci_garantie_onduleur",
                  "Panneaux": "ci_garantie_panneaux",
                  "Performance": "ci_garantie_performance",
                  "Batterie": "ci_garantie_batterie",
                  "Onduleur (option 1)": "rpdf_gar_onduleur_opt1",
                  "Onduleur (option 2)": "rpdf_gar_onduleur_opt2"}


def garantie_doc(data, garantie):
    """Une garantie ``(n, unité, libellé, sous-libellé)`` dans la langue du
    document ; français : le tuple tel quel. Le nombre et le pourcentage ne
    sont jamais reformatés (« 87,4 % » reste celui de la fiche produit)."""
    n, u, label, sub = garantie
    if langue_doc(data) == "fr":
        return garantie
    if sub.endswith(" garanti"):
        sub = libelle_doc(data, "res_gar_pct_garanti", sub).format(
            pct=sub[:-len(" garanti")])
    elif sub == "performance linéaire":
        sub = libelle_doc(data, "res_gar_lineaire", sub)
    if u == "ans":
        from ..i18n_labels_residentiel import accord_annees_ar
        u = libelle_doc(data, "ci_ans", u)
        if langue_doc(data) == "ar":
            # RPDF — « 12 سنوات » est fautif : « سنة » hors 3..10 ans entiers.
            u = accord_annees_ar(u, str(n).replace(",", "."))
    return (n, u,
            libelle_doc(data, _CLES_GARANTIE[label], label)
            if label in _CLES_GARANTIE else label, sub)


def performance_warranty_years(d):
    """Durée de garantie de PERFORMANCE du devis rendu, ou None si aucune.

    Sert aux mentions rédigées de la page 1 (« performance garantie N ans ») —
    même source que la bande, donc jamais deux chiffres contradictoires."""
    for n, _u, label, _sub in warranties_for(d):
        if label == "Performance":
            return n
    return None

# French name particles that stay lowercase inside a name.
_NAME_PARTICLES = {"de", "du", "des", "la", "le", "les", "van", "von",
                   "el", "al", "ben", "bin", "ould", "aït", "ait"}


def titlecase_name(name) -> str:
    """Display-case a person's name: 'meryem hida' -> 'Meryem Hida'.

    Leaves already-mixed-case tokens (e.g. 'McAdam', 'TAQINOR') untouched, keeps
    French/Arabic particles lowercase mid-name, and splits on spaces/hyphens so
    'jean-pierre' -> 'Jean-Pierre'. Never raises on odd input.
    """
    s = str(name or "").strip()
    if not s:
        return ""

    def cap_token(tok, first):
        if not tok:
            return tok
        # Respect intentional internal capitals (McAdam, TAQINOR, d'Or).
        if tok[1:] != tok[1:].lower():
            return tok
        low = tok.lower()
        if not first and low in _NAME_PARTICLES:
            return low
        return low[:1].upper() + low[1:]

    out = []
    for i, word in enumerate(s.split(" ")):
        parts = word.split("-")
        out.append("-".join(
            cap_token(p, first=(i == 0 and j == 0))
            for j, p in enumerate(parts)))
    return " ".join(out)


def valid_until(date_str, days) -> str:
    """QRES31 — échéance ABSOLUE : « 17/07/2026 » + 30 j → « 16/08/2026 ».

    Une date butoir concrète ferme mieux qu'une durée relative (« 30 jours »
    n'engage personne). Dérivée de la date du devis — jamais de l'horloge.
    Renvoie '' si la date est illisible (le rendu retombe sur la durée)."""
    try:
        import datetime as _dt
        d0 = _dt.datetime.strptime(str(date_str).strip(), "%d/%m/%Y")
        return (d0 + _dt.timedelta(days=int(days))).strftime("%d/%m/%Y")
    except Exception:
        logger.warning("theme.valid_until : erreur ignorée (mode dégradé)", exc_info=True)
        return ""


def marques_correction(d) -> list:
    """QJR628 — les lignes de marquage d'en-tête, dans l'ordre, sinon [].

    « Document mis à jour le JJ/MM/AAAA » (correction après envoi, D-QJR5-1)
    puis « Remplace le devis <réf> » (révision). Le builder décide
    (``mis_a_jour_le`` / ``remplace_reference``), les couvertures impriment.
    APOD32 — « Modifié le … après acceptation » remplace la première ligne
    quand ``modifie_apres_acceptation_le`` est posé."""
    out = []
    if d.get("modifie_apres_acceptation_le"):
        out.append(f"Modifié le {d['modifie_apres_acceptation_le']} après acceptation")
    elif d.get("mis_a_jour_le"):
        out.append(f"Document mis à jour le {d['mis_a_jour_le']}")
    if d.get("remplace_reference"):
        out.append(f"Remplace le devis {d['remplace_reference']}")
    return out


def join_meta(*parts, sep=" · ") -> str:
    """Join non-empty, stripped meta fragments with `sep` (no dangling commas/dots
    when a field like the address or city is missing).

    QRES2 — dédoublonne les morceaux répétés : l'adresse saisie contient
    souvent déjà la ville (« casablanca, casablanca · casablanca »), le PDF ne
    doit jamais imprimer deux fois le même morceau. Un fragment n'est gardé que
    s'il apporte au moins un morceau (séparé par des virgules) encore inédit."""
    seen_bits: set = set()
    out = []
    for p in parts:
        if not p or not str(p).strip():
            continue
        kept = []
        for b in (x.strip() for x in str(p).split(",")):
            if b and b.lower() not in seen_bits:
                kept.append(b)
                seen_bits.add(b.lower())
        frag = ", ".join(kept)
        if frag:
            out.append(frag)
    return sep.join(out)


#: Organes d'appareillage — communs aux deux côtés (continu et alternatif).
_ORGANES_PROTECTION = (
    "tableau", "coffret", "parafoudre", "sectionneur", "disjoncteur",
    "différentiel", "differentiel", "ddr", "interrupteur", "protection",
    "fusible",
)

#: Marqueurs du CÔTÉ CONTINU. Testés en premier : un coffret combiné
#: « AC/DC » est majoritairement le poste photovoltaïque, et c'est aussi la
#: cible de l'alias de l'ancien slug `tableau-protection-ac-dc`.
_MARQUEURS_DC = ("dc", "continu", "gpv", "string", "chaîne", "chaine")

# ── « JAMAIS LA MAUVAISE MARQUE » — la moitié DJANGO du garde-fou ────────────
#
# Le contrat partagé ``contract_samples/ligne_fiche_mapping.json`` (bloc
# ``sans_lien``) l'exige des DEUX côtés ; seul le web l'implémentait. Résultat
# mesuré sur le catalogue RÉEL : « Onduleur hybride Growatt 10 kW » recevait un
# lien PDF vers la fiche DEYE, « Coffret AC Legrand » vers la fiche Schneider,
# et « Batterie Gel 2.2 kWh » (BAT-GEL-22, plomb-gel 12 V) vers la fiche d'une
# batterie LFP Dyness — pendant que la page web, elle, ne liait rien. Un client
# lisait donc, sous une ligne de SON devis, les caractéristiques d'un AUTRE
# matériel.
#
# MIROIR EXACT de ``MARQUES_CONNUES`` / de la table ``marques`` des règles de
# ``apps/web/src/lib/ficheMatcher.ts`` : mêmes jetons, même sémantique — une
# marque de cette liste, absente des marques acceptées par la fiche retenue,
# ANNULE le lien ; une marque inconnue de la liste ne déclenche rien (le
# garde-fou ne ment jamais dans l'autre sens).
_MARQUES_CONNUES = (
    "canadian", "canadien", "jinko", "huawei", "deye", "dyness", "deyness",
    "growatt", "sma", "fronius", "solis", "sungrow", "goodwe", "chint",
    "longi", "trina", "ja solar", "risen", "astronergy",
    "pylontech", "byd", "victron", "felicity",
    "hoymiles", "enphase", "solaredge", "tigo", "veichi",
    # Appareillage & câble : depuis que les fiches `protection-ac` et `cablage`
    # NOMMENT une marque (Schneider, Nexans — confirmées fondateur), elles
    # cessent d'être neutres. `protection-dc` reste SANS marque.
    "schneider", "legrand", "hager", "abb", "siemens", "citel", "dehn",
    "nexans", "prysmian", "lapp", "staubli",
)

#: Marques ACCEPTÉES par chaque fiche MARQUÉE. Un slug absent de cette table
#: est une fiche GÉNÉRIQUE (protection-dc, accessoires-pose,
#: structure-fixation, socles-lestage) : aucun garde-fou de marque ne s'y
#: applique.
_FICHE_MARQUES = {
    "protection-ac": ("schneider",),
    "cablage": ("nexans",),
    "batterie-dyness": ("dyness", "deyness"),
    "onduleur-deye-hybride": ("deye",),
    "onduleur-huawei-reseau": ("huawei",),
    "canadian-solar-710": ("canadian", "canadien"),
    "jinko-710": ("jinko",),
    "smart-meter-huawei": ("huawei",),
    "wifi-dongle-huawei": ("huawei",),
}


def _normaliser_libelle(valeur) -> str:
    """Minuscules, accents retirés, ponctuation → espace (miroir du
    ``normaliser`` de ficheMatcher.ts). « Câble 6 mm² » → « cable 6 mm2 »."""
    import re
    import unicodedata

    brut = unicodedata.normalize("NFD", str(valeur or ""))
    sans_accents = "".join(c for c in brut
                           if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", sans_accents.lower()).strip()


def _cite_marque(libelle_normalise, jeton) -> bool:
    """Le libellé cite-t-il CE jeton de marque, sur des FRONTIÈRES DE MOT ?

    Les frontières ne sont pas un détail : « sma » ne doit jamais matcher
    « smart meter », et « abb » jamais « abbaye »."""
    import re
    return bool(re.search(r"\b%s\b" % re.escape(jeton), libelle_normalise))


def _marque_intruse(slug, libelle_normalise) -> bool:
    """Le libellé cite-t-il une marque CONCURRENTE de la fiche ``slug`` ?"""
    acceptees = _FICHE_MARQUES.get(slug)
    if not acceptees:
        return False
    return any(jeton not in acceptees
               and _cite_marque(libelle_normalise, jeton)
               for jeton in _MARQUES_CONNUES)


def fiche_slug(designation, marque="") -> str:
    """Map an equipment line to its fiche-technique page slug on taqinor.ma.

    CONTRAT UNIQUE (fondateur 2026-08-18). Cette fonction et son jumeau web
    ``apps/web/src/lib/ficheMatcher.ts::ficheSlugPourLigne`` doivent rendre LE
    MÊME slug pour la même désignation — sinon le PDF et la page proposition
    envoient le client sur deux fiches différentes. Le porteur partagé de cette
    obligation est ``apps/ventes/contract_samples/ligne_fiche_mapping.json``,
    que les DEUX tests de conformité lisent (ici
    ``tests/test_quote_engine.py::test_fiche_slug_mapping``).

    Keyword-classified on the designation + brand. L'ORDRE est celui du jumeau
    web : la PROTECTION passe avant la production, parce qu'un « coffret DC pour
    onduleur » contient aussi un mot de production et que le poste le plus précis
    doit gagner. Returns '' when no datasheet is known (pose, mise en service,
    étude, transport, services).
    """
    blob = f"{designation} {marque}".lower()
    # Libellé NORMALISÉ (accents/ponctuation) : c'est lui, et lui seul, que le
    # garde-fou de marque interroge — sur des FRONTIÈRES DE MOT.
    norme = _normaliser_libelle(f"{designation} {marque}")

    def _lie(slug):
        """Le slug… sauf si la ligne cite une marque CONCURRENTE : alors RIEN.

        On s'arrête net plutôt que de glisser vers une règle voisine — une
        ligne ambiguë ne mérite aucun lien (règle du jumeau web)."""
        return "" if _marque_intruse(slug, norme) else slug

    # ── Protection : le côté continu d'abord (il porte un marqueur explicite) ──
    if any(o in blob for o in _ORGANES_PROTECTION):
        if any(m in blob for m in _MARQUEURS_DC):
            # Fiche SANS marque : aucun garde-fou (un coffret DC de n'importe
            # quelle marque mérite l'explication du coffret).
            return "protection-dc"
        return _lie("protection-ac")

    if "batterie" in blob or "battery" in blob:
        # QUALIFICATIF DE MARQUE EXIGÉ (miroir web) : la fiche décrit une
        # batterie LFP Dyness précise. « Batterie Gel 2.2 kWh » et « Batterie
        # Lithium 5 kWh » — deux références RÉELLES du catalogue seedé — ne
        # sont pas cette batterie-là : aucun lien, plutôt que celui d'une autre.
        if _cite_marque(norme, "dyness") or _cite_marque(norme, "deyness"):
            return _lie("batterie-dyness")
        return ""
    if "onduleur" in blob or "inverter" in blob:
        if "hybride" in blob or "hybrid" in blob:
            return _lie("onduleur-deye-hybride")
        if "réseau" in blob or "reseau" in blob or "injection" in blob:
            return _lie("onduleur-huawei-reseau")
        return _lie("onduleur-huawei-reseau")
    if "panneau" in blob or "panel" in blob:
        # Même exigence : la puissance seule ne fait pas la marque. Le catalogue
        # écrit « Canadien Solar » (seed_catalogue.py:45/354) là où les fiches
        # écrivent « Canadian Solar » — les DEUX graphies mènent à la fiche.
        if _cite_marque(norme, "jinko"):
            return _lie("jinko-710")
        if _cite_marque(norme, "canadian") or _cite_marque(norme, "canadien"):
            return _lie("canadian-solar-710")
        return ""
    # QF9 — le Smart Meter et la Clé Wifi (dongle) sont des accessoires Huawei :
    # le builder retire déjà ces lignes d'un devis non-Huawei. Garde-fou : ne
    # renvoyer leur fiche Huawei que si la ligne est bien Huawei, pour qu'une
    # ligne obsolète glissée jusqu'ici ne pointe pas vers une fiche Huawei.
    if "smart meter" in blob or "compteur" in blob:
        return _lie("smart-meter-huawei") if "huawei" in blob else ""
    if "dongle" in blob or "wifi" in blob:
        return _lie("wifi-dongle-huawei") if "huawei" in blob else ""
    # ── Postes de pose : accessoires AVANT câblage (la ligne catalogue
    # générique « Accessoires » désigne les fournitures de pose, pas le câble) ──
    if any(mot in blob for mot in (
            "accessoire", "goulotte", "presse-étoupe", "presse etoupe",
            "étoupe", "etoupe", "chemin de câble", "chemin de cable",
            "gaine", "visserie", "mise à la terre", "mise a la terre")):
        return "accessoires-pose"
    if any(mot in blob for mot in (
            "câblage", "cablage", "câble", "cable", "connecteur", "mc4",
            "h1z2z2")):
        # La fiche `cablage` nomme Nexans : un « Câble solaire Prysmian 6 mm² »
        # ne s'y rattache pas.
        return _lie("cablage")
    # ── Structure : DEUX fiches depuis le 18/08/2026 (ordre fondateur « a page
    # for each ») — le CHÂSSIS d'un côté, les SOCLES béton qui le lestent de
    # l'autre. Les socles sont testés EN PREMIER (même logique que « accessoires
    # avant câblage ») : un libellé qui nomme le socle parle du socle, même s'il
    # cite aussi la structure qu'il porte. Le jumeau web applique le même ordre
    # (apps/web/src/lib/ficheMatcher.ts).
    if any(mot in blob for mot in ("socle", "plot", "lest")):
        return "socles-lestage"
    if any(mot in blob for mot in (
            "structure", "rail", "fixation", "châssis", "chassis")):
        return "structure-fixation"
    return ""


# SCA27 — les fiches-techniques (/produits/<slug>) sont des pages RÉELLES de
# taqinor.ma (le fondateur) ; leurs slugs (jinko-710, batterie-dyness…) n'existent
# que là. On ne les lie donc QUE lorsque la base pointe sur taqinor.ma : le PDF
# d'un autre locataire n'affiche plus un lien produit vers le site du fondateur
# (la fiche est alors omise → texte simple). Rendu du fondateur inchangé.
_FICHE_HOST = "taqinor.ma"


def fiche_href(designation, marque="", produits_base="taqinor.ma/produits") -> str:
    """Full https URL of a line's fiche-technique page, or '' if none.

    SCA27 — omise si ``produits_base`` ne pointe pas sur ``taqinor.ma`` (seul
    hôte des fiches) : liens produits = site du fondateur uniquement, sinon
    omis. Base par défaut = taqinor.ma → comportement fondateur byte-identique.
    """
    slug = fiche_slug(designation, marque)
    if not slug:
        return ""
    # AMOT18 — base VIDE explicite (société identifiée sans site) : aucun
    # lien de fiche ; ``None`` garde la base fondateur historique.
    if produits_base is not None and not str(produits_base).strip():
        return ""
    base = (produits_base or "taqinor.ma/produits").strip().rstrip("/")
    if _FICHE_HOST not in base.lower():
        return ""
    if not base.startswith("http"):
        base = "https://" + base
    return f"{base}/{slug}"


def base_css() -> str:
    """Page frame + design tokens shared by all three pages."""
    return f"""
{font_face_css()}
* {{ margin:0; padding:0; box-sizing:border-box; }}
@page {{ size: A4; margin: 0; }}
html, body {{ font-family:{FONT_SANS}; color:{C['ink']}; -weasy-hyphens:none; }}
.page {{
  position:relative; width:210mm; height:297mm; overflow:hidden;
  /* QRES26 — fond de page très légèrement cassé : les cartes blanches se
     détachent en douceur (profondeur « matière » sans lourdeur). */
  background:#FBFBF9; page-break-after:always;
}}
.page:last-child {{ page-break-after:auto; }}
.pad {{ padding:14mm 14mm 0 14mm; }}
.row {{ display:flex; }}
.gold {{ color:{C['gold']}; }}
.muted {{ color:{C['muted']}; }}
.serif {{ font-family:{FONT_SERIF}; }}
.display {{ font-family:{FONT_DISPLAY}; }}
.kicker {{ font-size:8.5pt; letter-spacing:.22em; text-transform:uppercase;
  color:{C['muted_2']}; font-weight:700; }}
.h-sec {{ font-family:{FONT_SERIF}; font-weight:700; font-size:15pt;
  color:{C['navy']}; }}

/* Shared footer (FIXED — no overlapping chips like the live page-1 bug) */
.foot {{
  position:absolute; left:0; right:0; bottom:0; height:13mm;
  background:{C['navy']}; color:#cdd5e2; display:flex; align-items:center;
  justify-content:space-between; padding:0 14mm; font-size:7.6pt;
}}
.foot b {{ color:#fff; font-weight:700; letter-spacing:.04em; }}
.foot a {{ color:{C['gold']}; text-decoration:none; }}

/* QRES62 — joints élastiques : inertes (hauteur 0) au 1ᵉʳ rendu ; le
   renderer les remplace par des espaceurs dimensionnés après MESURE du vide
   réel de chaque page (distribution dynamique de l'espace). */
.qj {{ height:0; margin:0; padding:0; }}

/* Reusable card */
.card {{ border:1px solid {C['line']}; border-radius:12px; background:{C['paper']}; }}
.pill {{ display:inline-block; padding:3px 10px; border-radius:999px;
  font-size:7.6pt; font-weight:700; letter-spacing:.04em; }}
"""


# ── Identité société — littéraux d'identité HISTORIQUES (Taqinor), défauts ──
# de repli. Toute valeur d'identité société vide retombe sur ces littéraux, de
# sorte qu'un devis sans profil enrichi reste rendu strictement à l'identique et
# qu'aucune identité d'un autre tenant ne fuit dans le rendu résidentiel.
_DEFAULT_BRAND = "TAQINOR"
_DEFAULT_EMAIL = "contact@taqinor.ma"
_DEFAULT_PHONE = "+212 6 61 85 04 10"
_DEFAULT_SITE = "taqinor.ma"


def _esc(v) -> str:
    """Échappe une valeur d'identité insérée dans le HTML — GUILLEMETS COMPRIS.

    QJR145 (f) — l'échappement s'arrêtait à ``&``/``<``/``>`` alors que la même
    valeur est insérée dans des ATTRIBUTS (``alt="{brand}"`` des couvertures
    industrielle et commerciale) : une raison sociale portant un guillemet
    droit cassait le balisage. ``html.escape(quote=True)`` couvre les deux
    usages (texte ET attribut) et laisse le rendu inchangé sur toute valeur
    sans guillemet.
    """
    return escape(str(v or ""), quote=True)


# ── QJR666 (décision fondateur 01/10) — LANGUE DU DOCUMENT ───────────────────
# Le dialogue PDF peut demander une langue autre que le français
# (``langue_sortie`` + la table ``libelles_document`` routée par le builder,
# NTI18N5) ; ce gabarit l'ignorait. Seuls les libellés STRUCTURELS du
# catalogue ``quote_engine.i18n_labels`` changent (en-têtes du tableau, chaîne
# des totaux, échéancier, « Réf. ») — jamais une donnée ni un chiffre. Un
# document français (langue absente, ``None`` ou ``'fr'``) garde les
# littéraux de CE gabarit, octet pour octet.
def langue_doc(data) -> str:
    """Langue normalisée du document ('fr' par défaut)."""
    from .. import i18n_labels
    return i18n_labels.normaliser((data or {}).get("langue_sortie"))


def libelle_doc(data, cle: str, fr: str) -> str:
    """Libellé structurel ``cle`` dans la langue du document ; ``fr`` (le
    littéral historique du gabarit) pour un document français. L'arabe est
    isolé dans un ``<span dir="rtl">`` à police arabe (voir ``css_langue``)."""
    from .. import i18n_labels
    langue = langue_doc(data)
    if langue == "fr":
        return fr
    table = (data or {}).get("libelles_document") or {}
    valeur = table.get(cle) or i18n_labels.libelle(cle, langue)
    if i18n_labels.est_rtl(langue):
        return f'<span class="i18n-rtl" dir="rtl">{valeur}</span>'
    return valeur


def delai_doc(data, texte):
    """RPDF — délai commercial société (« 7-14 jours ouvrés », « 48-72 h »)
    dans la langue du document. Seul le gabarit PAR DÉFAUT « N-M jours
    ouvrés » / « N-M h » est traduit ; un texte personnalisé par la société
    (autre forme) est une donnée et reste tel quel. Français : inchangé."""
    import re
    if langue_doc(data) == "fr" or not texte:
        return texte
    m = re.fullmatch(r"\s*(\d+(?:\s*-\s*\d+)?)\s*(jours ouvrés|h)\s*", texte)
    if not m:
        return texte
    cle = "rpdf_jours_ouvres" if m.group(2) != "h" else "rpdf_heures_abr"
    return f"{m.group(1)} {libelle_doc(data, cle, m.group(2))}"


def css_langue(data) -> str:
    """CSS propre à la langue : vide pour fr/en ; pour l'arabe, LA CSS
    arabe partagée (APDF6, ``premium_base.css_arabe``) : la police SYSTÈME
    « Noto Sans Arabic » appliquée aux seuls libellés traduits (les chiffres
    et le reste du gabarit gardent leurs polices), aucun espacement de
    lettres, aucun @font-face vendorisé homonyme."""
    from .. import i18n_labels
    if not i18n_labels.est_rtl(langue_doc(data)):
        return ""
    from ..premium_base import css_arabe
    return css_arabe(libelles=True)


def compact_css(level: int = 0) -> str:
    """Nocturne 23/10/2026 — surcharge COMPACTE progressive du document, servie
    UNIQUEMENT par le renderer quand il a mesuré un débordement de pagination
    que ``compact_p3`` (ERR114) ne résorbe pas. Cas réel : l'arabe (libellés
    en « Noto Sans Arabic », police système à l'interligne plus haut, titres et
    badges repliés sur deux lignes) imprimait 5 pages au lieu de 3 — les pages
    1 et 2 débordaient chacune d'une feuille.

    Niveau 0 → chaîne vide (document inchangé au bit près). 1..3 resserrent
    d'abord les métriques des libellés traduits (interligne, corps), puis le
    rythme vertical des pages 1 et 2. AUCUN bloc retiré. Le bloc est inséré en
    FIN de corps (après les styles propres à chaque page, qui gagneraient sinon
    à égalité de spécificité)."""
    niveaux = {
        1: ".i18n-rtl{line-height:1.2;font-size:96%;}",
        2: (".i18n-rtl{line-height:1.12;font-size:92%;}"
            ".c1-bigcut{margin-top:5px;}.c1-bill{margin-top:8px;}"
            ".c1-kpis{margin-top:7px;}.c1-impact{margin-top:6px;}"
            ".c1-opts{margin-top:6px;}"
            ".p2-band,.p2-totals{margin-top:1.2mm;}"
            ".p2-deltas,.p2-fin{margin-top:1mm;}.p2-fin-wide{margin-top:2.5mm;}"
            ".p2-finstats{margin-top:3mm;}.p2-fin-xl{margin-top:3.5mm;}"),
        3: (".i18n-rtl{line-height:1.05;font-size:88%;}"
            ".c1-sub{margin-top:4px;}.c1-bigcut{margin-top:3px;}"
            ".c1-bill{margin-top:6px;}.c1-kpis{margin-top:5px;}"
            ".c1-impact{margin-top:4px;}.c1-opts{margin-top:4px;}"
            ".p2-band,.p2-totals{margin-top:0.8mm;}"
            ".p2-deltas,.p2-fin{margin-top:0.6mm;}.p2-fin-wide{margin-top:1.5mm;}"
            ".p2-finstats{margin-top:2mm;}.p2-fin-xl{margin-top:2mm;}"
            ".p2-tva-note{margin-top:0.8mm;}"),
    }
    regles = niveaux.get(int(level or 0))
    if not regles:
        return ""
    return ("<style>/* compaction niveau %d (débordement mesuré) */%s</style>"
            % (int(level), regles))


def company_identity(data: dict) -> dict:
    """Résout l'identité société AFFICHÉE (marque/contact/site) depuis
    ``data['entreprise']`` — QX7 (chips/marque) + SCA27 (tenant-safe).

    ``data['entreprise']`` est le dict renvoyé par
    ``parametres.selectors.company_identity`` (threadé par le builder). Sémantique
    SCA27/DC1 par champ : le NOM ne remplace le littéral fondateur que s'il est
    fourni ; email/téléphone/site ne remplacent le littéral fondateur que
    lorsqu'ils sont renseignés. Donc :
      • une société AVEC profil enrichi voit SON identité partout (plus de fuite
        multi-tenant) ;
      • une société SANS profil (ou Taqinor) garde une sortie byte-identique.
    La bande légale complète (capital/RC/ICE/gérant) N'est PAS construite ici —
    elle est composée par ``trust.py`` (SCA27) directement depuis
    ``data['entreprise']`` avec le littéral fondateur en repli. Toutes les valeurs
    renvoyées sont des chaînes déjà échappées, prêtes à insérer.
    """
    ent = data.get("entreprise") or {}
    nom = (ent.get("nom") or "").strip()
    email = (ent.get("email") or "").strip()
    tel = (ent.get("telephone") or "").strip()
    adresse = (ent.get("adresse") or "").strip()
    # AMOT18 (C-AMOT-016) — MÊME règle que ``bande_legale`` et le legacy
    # (AMOT17) : dès qu'une société est IDENTIFIÉE, un champ vide est OMIS,
    # jamais remplacé par le littéral TAQINOR. Repli fondateur seulement
    # sans AUCUNE identité (byte-identique DC1).
    identifiee = societe_identifiee(data)
    # Site : le builder a déjà résolu ``data['site_url']`` depuis le champ
    # CANONIQUE ``site_web`` (SCA27, normalisé) ; repli Taqinor si vide.
    site = (data.get("site_url") or "").strip().rstrip("/") or (
        "" if identifiee else _DEFAULT_SITE)

    return {
        # Marque courte (footer, « Pourquoi … », signature TAQINOR).
        "brand": _esc(nom.upper()) if nom else _DEFAULT_BRAND,
        "brand_name": _esc(nom) if nom else _DEFAULT_BRAND,
        "email": _esc(email) if email else (
            "" if identifiee else _DEFAULT_EMAIL),
        "phone": _esc(tel) if tel else (
            "" if identifiee else _DEFAULT_PHONE),
        "site": _esc(site),
        "adresse": _esc(adresse),
        # A-t-on une vraie identité société (au moins un champ renseigné) ?
        "has_profile": bool(nom or email or tel or adresse
                            or (data.get("site_url") or "").strip()),
    }


def societe_identifiee(data) -> bool:
    """AMOT18 — la société du document porte-t-elle UN champ d'identité ?
    (même liste que ``quote_engine.identite.CHAMPS_IDENTITE`` + le site)."""
    from ..identite import CHAMPS_IDENTITE
    ent = (data or {}).get("entreprise") or {}
    return bool(any((ent.get(k) or "").strip() for k in CHAMPS_IDENTITE)
                or (ent.get("site_web") or "").strip())


def page_footer(data: dict, ident: dict | None = None, total_pages: int = 3,
                traduire: bool = False) -> str:
    # QX6 — le pied lit le NOMBRE RÉEL de pages rendues (jamais « / 3 » codé).
    ident = ident or company_identity(data)
    # AMOT18 — société identifiée : un champ vide est omis (jamais TAQINOR).
    site = ident.get("site") if "site" in ident else _DEFAULT_SITE
    # L-NIV (24/08/2026) — filigrane PDF DISCRET niveau standard (nom + tél.
    # du prospect). Posé par le générateur (jamais côté client — voir
    # generate_devis_premium.apply_quote_data / builder.generate_premium_devis_pdf)
    # comme un SUFFIXE de la ligne « Page N / Total » existante plutôt qu'une
    # nouvelle rangée : ZÉRO changement de hauteur de pied de page, donc zéro
    # changement de pagination. Absent (niveau confiance / PDF interne) →
    # ligne byte-identique à avant L-NIV.
    filigrane = _esc(data.get('_watermark_standard') or '')
    suffixe = f" &nbsp;·&nbsp; {filigrane}" if filigrane else ""
    # QJR666 — le gabarit résidentiel (``traduire=True``) suit la langue du
    # document ; le harnais industriel/commercial reste tel quel.
    _ref_lbl = libelle_doc(data, 'reference', 'Réf.') if traduire else 'Réf.'
    _page_lbl = libelle_doc(data, 'res_page', 'Page') if traduire else 'Page'
    return f"""
<div class="foot">
  <div>{" &nbsp;·&nbsp; ".join(x for x in (f"<b>{ident['brand_name']}</b>", ident.get('email') or "", ident.get('phone') or "") if x)}</div>
  <div>{_page_lbl} {{page}} / {total_pages} &nbsp;·&nbsp; {_ref_lbl} {data['ref']}{f" &nbsp;·&nbsp; <a>{site}</a>" if site else ""}{suffixe}</div>
</div>
"""


def bande_legale(d: dict, ident: dict) -> str:
    """CIQ310 — la bande légale du VENDEUR (RC, ICE, capital…) : UNE
    composition, servie par ``premium_base.bande_legale`` au résidentiel et
    aux pages de confiance commerciale et industrielle.

    APDF3 (D-APDF-1) — tout profil société, QUEL QUE SOIT SON NOM, imprime
    SES mentions (``identite.mentions_legales``, la fonction de la ligne
    légale du legacy) puis son contact et son site, champs vides omis ; le
    repli historique ne sert que sans aucun profil."""
    from html import escape as _esc
    from ..identite import LEGALE_TAQINOR_PREMIUM, mentions_legales
    ent = d.get("entreprise") or {}
    parts = mentions_legales(ent)
    if parts is None:
        # QRES10 — contact lu depuis l'identité RÉSOLUE : la bande légale
        # affiche LE MÊME email/téléphone que le pied de page.
        return (LEGALE_TAQINOR_PREMIUM
                + f' &middot; {ident.get("email") or "contact@taqinor.ma"}'
                f' &middot; {ident.get("phone") or "+212 6 61 85 04 10"}'
                ' &middot; taqinor.ma')
    for cle in ("email", "telephone"):
        if (ent.get(cle) or "").strip():
            parts.append(_esc(ent[cle].strip()))
    # Le site imprimé est celui DU PROFIL (``site_url`` normalisé par le
    # builder) : le repli « taqinor.ma » des renderers C&I n'est jamais repris.
    _site = (d.get("site_url") or "").strip()
    if _site and (ent.get("site_web") or "").strip():
        parts.append(_esc(_site))
    return " &middot; ".join(parts)

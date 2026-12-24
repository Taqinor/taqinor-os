"""R104-14 — la page « Confiance, garanties & Bon pour accord » du moteur legacy
tient dans sa feuille : « Prochaines étapes » n'est plus rognée.

Le contenu de cette page (``page3``) vit dans un cadre rogné qui prend la place
laissée par le « Bon pour accord » (RPDF22). Sa hauteur dépend des TEXTES du
devis (durées de garantie, hypothèses, méthode, note, clauses), jamais du nombre
de lignes : devis 767, quatre badges et huit hypothèses, il manquait 70 px et les
quatre étapes sortaient coupées.

Ici, et sans moteur de rendu, on ESTIME la hauteur de chaque bloc du HTML de la
page (largeurs des caractères de « DM Sans »). Le contenu tient : la page revient
octet pour octet. Il ne tient pas : ses corps de texte, ses interlignes de blocs
et ses pastilles sont réduits ensemble, du plus petit pas suffisant. Mise en page
seulement : aucun texte, aucun chiffre, aucun compte de pages ne change (règle #4).
"""
import re
from html.parser import HTMLParser

#: Feuille A4 à 96 px par pouce.
LARGEUR_PAGE, HAUTEUR_PAGE = 793.7, 1122.5
#: Le cadre du contenu : son ouverture et sa fermeture dans ``page3``.
CADRE = '<div style="overflow:hidden;max-height:820px;flex:1;min-height:0;">'
FIN_CADRE = "</div><!-- end content wrapper -->"
HAUTEUR_MAX_CADRE = 820.0
#: Marge gardée sous le contenu : l'estimation n'est pas le rendu.
RESERVE = 6.0
#: Marge gardée entre la dernière ligne de texte et le haut RÉEL du « Bon pour accord ».
RESERVE_TEXTE = 2.0
PAS, ECHELLE_MIN = 0.02, 0.6
#: Un petit texte ne descend pas sous ce corps (px) : 6,2 pt.
CORPS_MIN = 6.2 * 4 / 3

_VIDES = {"img", "br", "hr", "input", "meta", "link"}
_EN_LIGNE = {"b", "strong", "span", "i", "em", "a", "br", "small", "sup", "sub"}
_INTERLIGNE = {False: 1.302, True: 1.371}  # DM Sans, DM Serif Display
#: Largeur des caractères (em) de « DM Sans » 400, par groupe.
_CHASSES = {c: chasse for groupe, chasse in (
    ("ijlIíì.,;:!'’·| \u00a0\u202f", 0.24), ("frt()/-1", 0.37), ("aceksvxyzéèêàçâîôû", 0.56),
    ("bdghnopquLT", 0.61), ("mwMW%—≈→", 0.86)) for c in groupe}


class _Noeud:
    def __init__(self, tag, attrs, parent=None):
        self.tag, self.parent, self.enfants = tag, parent, []
        self.attrs = dict(attrs)
        self.style = {}
        for regle in (self.attrs.get("style") or "").split(";"):
            cle, _, valeur = regle.partition(":")
            if valeur:
                self.style[cle.strip()] = valeur.strip()


class _Arbre(HTMLParser):
    """L'arbre du HTML de la page : le gabarit est le nôtre, ses balises sont
    équilibrées ; le contenu des ``svg`` est sauté (taille en attributs)."""

    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.racine = self.courant = _Noeud("div", ())
        self._svg = False
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if self._svg:
            return
        noeud = _Noeud(tag, attrs, self.courant)
        self.courant.enfants.append(noeud)
        if tag == "svg":
            self._svg = True
        elif tag not in _VIDES:
            self.courant = noeud

    def handle_startendtag(self, tag, attrs):
        if not self._svg:
            self.courant.enfants.append(_Noeud(tag, attrs, self.courant))

    def handle_endtag(self, tag):
        if tag == "svg":
            self._svg = False
        elif not self._svg and tag not in _VIDES and self.courant.parent is not None:
            self.courant = self.courant.parent

    def handle_data(self, data):
        if not self._svg:
            self.courant.enfants.append(data)


def _px(valeur, defaut=0.0):
    m = re.match(r"(-?[\d.]+)(px|pt)?", str(valeur or ""))
    if not m:
        return defaut
    return float(m.group(1)) * (4 / 3 if m.group(2) == "pt" else 1)


def _cotes(style, cle):
    """(haut, droite, bas, gauche) de ``padding`` ou ``margin``."""
    v = [_px(x) for x in (style.get(cle) or "0").split()]
    haut, droite, bas, gauche = {1: v * 4, 2: v * 2, 3: v + v[1:2], 4: v}[len(v)]
    return [_px(style.get(f"{cle}-{cote}"), defaut) for cote, defaut in
            (("top", haut), ("right", droite), ("bottom", bas), ("left", gauche))]


def _bordures(style):
    """(verticale, horizontale) : la somme des deux bords de chaque axe."""
    tous = _px((style.get("border") or "0").split()[0])
    b = {cote: _px((style.get(f"border-{cote}") or f"{tous}").split()[0])
         for cote in ("top", "right", "bottom", "left")}
    return b["top"] + b["bottom"], b["left"] + b["right"]


def _largeur_texte(texte, police):
    corps, gras, capitales, approche = police["corps"], police["gras"], police["cap"], police["approche"]
    if capitales:
        texte = texte.upper()
    em = sum(_CHASSES.get(c, 0.66 if c.isupper() else 0.6) for c in texte)
    return em * corps * (1.06 if gras else 1.0) + approche * len(texte)


def _lignes(texte, largeur, police):
    """Nombre de lignes d'un texte coupé aux espaces ordinaires."""
    total = 0
    for paragraphe in texte.split("\n") if police["sauts"] else [texte]:
        mots = [m for m in re.split(r"[ \n\t\r]+", paragraphe) if m]
        x, n = 0.0, 1
        for mot in mots:
            w = _largeur_texte(mot, police)
            espace = _largeur_texte(" ", police) if x else 0.0
            if x and x + espace + w > largeur:
                n, x, espace = n + 1, 0.0, 0.0
            x += espace + w
        total += n if mots or police["sauts"] else 0
    return total


def _police(noeud, heritee):
    s, p = noeud.style, dict(heritee)
    if "font-size" in s:
        p["corps"] = _px(s["font-size"])
    if "font-weight" in s:
        p["gras"] = s["font-weight"] in ("bold", "600", "700", "800", "900")
    if noeud.tag in ("b", "strong", "th"):
        p["gras"] = True
    if "text-transform" in s:
        p["cap"] = s["text-transform"] == "uppercase"
    if "letter-spacing" in s:
        p["approche"] = _px(s["letter-spacing"])
    if "white-space" in s:
        p["sauts"] = s["white-space"].startswith("pre")
    if "line-height" in s:
        p["interligne"] = _px(s["line-height"], None)
    if "serif" in (noeud.attrs.get("class") or "").split():
        p["serif"] = True
    return p


_POLICE_CORPS = {"corps": 12.0, "gras": False, "cap": False, "approche": 0.0,
                 "sauts": False, "interligne": None, "serif": False, "mini_flex": False}


def _texte(noeud):
    if isinstance(noeud, str):
        return noeud
    return "\n" if noeud.tag == "br" else "".join(_texte(e) for e in noeud.enfants)


def _hors_flux(noeud):
    return not isinstance(noeud, str) and noeud.style.get("position") == "absolute"


def _en_ligne(e):
    return isinstance(e, str) or e.tag in _EN_LIGNE and "block" not in e.style.get("display", "")


def _hauteur_blocs(enfants, largeur, police):
    """Blocs empilés ; les suites de texte et de balises en ligne font des lignes."""
    h, suite = 0.0, []

    def vider():
        texte = "".join(_texte(e) for e in suite)
        suite.clear()
        if not texte.strip():
            return 0.0
        unite = police["interligne"] or _INTERLIGNE[police["serif"]]
        return _lignes(texte, largeur, police) * unite * police["corps"]

    for e in enfants:
        if _en_ligne(e):
            suite.append(e)
        else:
            h += vider() + hauteur(e, largeur, police)
    return h + vider()


def _largeur_naturelle(noeud, police):
    """Largeur (px) d'un bloc sans retour à la ligne. Comme WeasyPrint, les
    gouttières d'une rangée n'y sont PAS comptées."""
    s, police = noeud.style, _police(noeud, police)
    if noeud.tag in ("svg", "img"):
        return _px(s.get("width") or noeud.attrs.get("width"))
    (_, md, _, mg), (_, pd, _, pg) = _cotes(s, "margin"), _cotes(s, "padding")
    if "px" in s.get("width", ""):
        return md + mg + _px(s["width"])
    blocs = [_largeur_naturelle(e, police) for e in noeud.enfants
             if not isinstance(e, str) and not _hors_flux(e) and not _en_ligne(e)]
    texte = "".join(_texte(e) for e in noeud.enfants if _en_ligne(e))
    lignes = [_largeur_texte(" ".join(re.split(r"[ \n\t\r]+", li)).strip(" "), police)
              for li in (texte.split("\n") if police["sauts"] else [texte])]
    rangee = s.get("display") == "flex" and s.get("flex-direction") != "column"
    dedans = sum(blocs) if rangee else max(blocs, default=0.0)
    return md + mg + pd + pg + _bordures(s)[1] + max(dedans, *lignes)


def _hauteur_element_flex(noeud, largeur, police):
    """Hauteur d'un élément de conteneur ``flex``. WeasyPrint lui garde AU MOINS
    (``min-height:auto``) la hauteur qu'il prend à sa largeur naturelle ; les
    gouttières y manquant, un libellé presque aussi long que le plus long y passe
    à la ligne : « Without battery » compte deux lignes, « Sans batterie » une."""
    h = hauteur(noeud, largeur, police)
    if "min-height" in noeud.style or "px" in noeud.style.get("height", ""):
        return h
    return max(h, hauteur(noeud, _largeur_naturelle(noeud, police) + 0.01, police))


def _hauteur_rangees(rangees, gouttiere_x, gouttiere_y, largeur, police, mesure=None):
    """Rangées de cellules : la plus haute de chaque rangée. Une cellule de
    largeur fixe la garde ; les autres se partagent le reste."""
    mesure = mesure or hauteur
    h = gouttiere_y * max(0, len(rangees) - 1)
    for cellules, colonnes in rangees:
        fixes = [_px(c.style.get("width")) if "px" in c.style.get("width", "")
                 else _px(c.attrs.get("width")) if c.tag == "svg" else 0.0 for c in cellules]
        libres = max(1, colonnes - sum(1 for f in fixes if f))
        part = (largeur - sum(fixes) - gouttiere_x * (colonnes - 1)) / libres
        h += max((mesure(c, f or part, police) for c, f in zip(cellules, fixes)), default=0.0)
    return h


def hauteur(noeud, largeur, police=None):
    """Hauteur (px) d'un bloc, marges comprises, dans ``largeur`` px."""
    if _hors_flux(noeud):
        return 0.0
    s, police = noeud.style, _police(noeud, police or _POLICE_CORPS)
    if noeud.tag in ("svg", "img"):
        return _px(s.get("height") or noeud.attrs.get("height"))
    (mh, md, mb, mg), (ph, pd, pb, pg) = _cotes(s, "margin"), _cotes(s, "padding")
    bv, bh = _bordures(s)
    interieur = largeur - md - mg - pd - pg - bh
    blocs = [e for e in noeud.enfants if not isinstance(e, str) and not _hors_flux(e)]
    if s.get("display") == "grid":
        n = max(1, s.get("grid-template-columns", "").count("fr"))
        gouttieres = [_px(x) for x in s.get("gap", "0").split()]
        h = _hauteur_rangees([(blocs[i:i + n], n) for i in range(0, len(blocs), n)],
                             gouttieres[-1], gouttieres[0], interieur, police)
    elif s.get("display") == "flex" and s.get("flex-direction") != "column" and blocs:
        h = _hauteur_rangees([(blocs, len(blocs))], _px(s.get("gap")), 0, interieur, police,
                             _hauteur_element_flex if police["mini_flex"] else None)
    elif noeud.tag == "tr":
        h = _hauteur_rangees([(blocs, max(1, len(blocs)))], 0, 0, interieur, police)
    else:
        h = _hauteur_blocs(noeud.enfants, interieur, police)
    impose = s.get("height") if "px" in s.get("height", "") else None
    boite = _px(impose) if impose else max(h + ph + pb + bv, _px(s.get("min-height")))
    return mh + boite + mb


def _hauteur_html(html, largeur=LARGEUR_PAGE):
    return hauteur(_Arbre(html).racine, largeur)


def _blanc_sous(noeud):
    """Blanc (px) sous la dernière ligne de texte : les marges, bordures et
    retraits bas du dernier bloc, emboîtés."""
    blocs = [e for e in noeud.enfants if not _en_ligne(e) and not _hors_flux(e)]
    s = noeud.style
    bord = _px((s.get("border-bottom") or s.get("border") or "0").split()[0])
    return (_cotes(s, "margin")[2] + _cotes(s, "padding")[2] + bord
            + (_blanc_sous(blocs[-1]) if blocs else 0.0))


def _hauteur_accord(apres):
    """Hauteur (px) que le « Bon pour accord » prend VRAIMENT dans la colonne
    flex de la page, donc la place qu'il retire au cadre du contenu."""
    racine = _Arbre(apres.rpartition("</div>")[0]).racine
    return sum(_hauteur_element_flex(e, LARGEUR_PAGE, {**_POLICE_CORPS, "mini_flex": True})
               for e in racine.enfants if not isinstance(e, str))


_STYLE_RE = re.compile(r'style="([^"]*)"')
_REGLE_RE = re.compile(
    r"(?<![-\w])(font-size|padding(?:-top|-bottom)?|margin(?:-top|-bottom)?|gap|height|width|min-height)"
    r":((?:-?[\d.]+(?:px|pt)?)(?: -?[\d.]+(?:px|pt)?)*)(?=;|$)")


def _reduire(html, k):
    """``html``, ses corps de texte et ses hauteurs multipliés par ``k``. Les
    marges de côté restent : les blocs gardent l'alignement de la page."""
    def mesure(texte, plancher=0.0):
        nombre, unite = re.match(r"(-?[\d.]+)(px|pt)?", texte).groups()
        v = float(nombre)
        plancher = plancher * 0.75 if unite == "pt" else plancher
        return f"{max(v * k, min(v, plancher)):.2f}".rstrip("0").rstrip(".") + (unite or "")

    def regle(m):
        cle, valeurs = m.group(1), m.group(2).split()
        if cle == "font-size":
            valeurs = [mesure(valeurs[0], CORPS_MIN)]
        elif cle in ("padding", "margin") and len(valeurs) > 1:
            valeurs = [mesure(v) if i % 2 == 0 else v for i, v in enumerate(valeurs)]
        else:
            valeurs = [mesure(v) for v in valeurs]
        return f"{cle}:{' '.join(valeurs)}"

    return _STYLE_RE.sub(lambda m: f'style="{_REGLE_RE.sub(regle, m.group(1))}"', html)


def a_l_echelle(page):
    """Le HTML de ``page3``, son contenu réduit du plus petit pas qui le fait
    tenir au-dessus du « Bon pour accord » ; inchangé quand il tient déjà."""
    avant, ouvre, reste = page.partition(CADRE)
    contenu, ferme, apres = reste.rpartition(FIN_CADRE)
    if not ouvre or not ferme:
        return page
    # ``avant`` et ``apres`` : les deux moitiés du ``<div class="page">``.
    reste = HAUTEUR_PAGE - _hauteur_html(avant + "</div>")
    place = min(HAUTEUR_MAX_CADRE, reste - _hauteur_html(apres.rpartition("</div>")[0])) - RESERVE
    texte_max = min(HAUTEUR_MAX_CADRE, reste - _hauteur_accord(apres)) - RESERVE_TEXTE

    def deborde(html):
        # Le cadre peut rogner le blanc du dernier bloc, jamais son texte.
        arbre = _Arbre(html).racine
        h = hauteur(arbre, LARGEUR_PAGE)
        return h > place or h - _blanc_sous(arbre) > texte_max

    k, reduit = 1.0, contenu
    while deborde(reduit) and k - PAS >= ECHELLE_MIN - 1e-9:
        k -= PAS
        reduit = _reduire(contenu, k)
    return avant + ouvre + reduit + ferme + apres

"""Le HTML d'un modèle de document, sans rien à aller chercher.

Un modèle est écrit par un utilisateur, et le moteur de PDF ouvre ce que le HTML
désigne. Le HTML est donc relu puis RÉÉCRIT balise par balise (jamais corrigé sur
place) : restent la mise en forme, les liens cliquables et les images incluses
(``data:``) ; tout ce qui ferait ouvrir un fichier ou une adresse disparaît."""
import base64
import binascii
import re
from html import escape
from html.entities import html5
from html.parser import HTMLParser
from io import BytesIO

#: Balises qui chargent ou exécutent ; le contenu de ``_MUETTES`` part avec elles.
_RETIREES = frozenset({
    'applet', 'base', 'embed', 'frame', 'frameset', 'iframe', 'link', 'meta', 'noembed', 'noframes',
    'noscript', 'object', 'param', 'plaintext', 'script', 'source', 'track', 'xmp'})
_MUETTES = ('script',)
#: Attributs qui portent une adresse (``rel`` : une pièce jointe au PDF).
_ADRESSES = frozenset({'src', 'href', 'xlink:href'})
_ATTRIBUTS_RETIRES = frozenset({
    'action', 'background', 'cite', 'data', 'formaction', 'longdesc', 'poster', 'rel', 'srcset', 'xml:base'})
_NOM = re.compile(r'[a-z_][a-z0-9_:.-]*')
_IMAGE_INCLUSE = re.compile(r'data:image/(?:png|jpe?g|gif|webp);base64,([a-z0-9+/=\s]*)', re.I)
#: Les seuls formats d'image gardés, reconnus à leurs octets et non à leur nom.
_FORMATS = {'PNG': 'png', 'JPEG': 'jpeg', 'MPO': 'jpeg', 'GIF': 'gif', 'WEBP': 'webp'}
#: Une image incluse de quelques octets peut en annoncer une géante.
_PIXELS_MAX = 50_000_000
_LIEN = re.compile(r'(?:https?:|mailto:|tel:|#)', re.I)

_ECHAPPEMENT = re.compile(r'\\(?:([0-9a-f]{1,6})\s?|([^0-9a-f\n]))', re.I)
#: Ce qui charge, dans une feuille de style : ``url(…)`` en entier, et l'ouverture des autres
#: fonctions. Aucune suite de blancs n'est lue deux fois : le temps reste proportionnel au texte.
_CSS_CHARGE = re.compile(
    r'url\((?P<dans>(?:\s*"[^"]*"\s*|\s*\'[^\']*\'\s*|[^"\'()]*)\))?'
    r'|@import|image-set\s*\(|\b(?:src|image|local)\s*\(|attr\s*\((?!\s*[\w-]+\s*\))', re.I)
_REPERE = re.compile(r'#[\w:.-]*')
#: Attributs que personne n'imprime comme un style : leur texte reste tel qu'il est écrit.
_TEXTES = frozenset({'abbr', 'alt', 'aria-label', 'summary', 'title'})

#: « & » qui n'ouvre pas une référence (« R&D ») : gardé à part le temps de la lecture, qui la
#: prendrait pour une. Les noms anciens (« &nbsp ») se lisent aussi sans point-virgule.
_ESPERLUETTE = '\ufdd0'
_SEULE = re.compile(r'&(?!(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);)([a-z][a-z0-9]*)?', re.I)
#: Sections « <![…]> » : sans effet en HTML, et la lecture échoue sur certaines.
_SECTION = re.compile(r'<!\[[^>]*>?')


def _esperluette(trouve):
    nom = trouve[1] or ''
    return f'&{nom};' if nom in html5 else _ESPERLUETTE + nom


def _image_incluse(adresse):
    """L'adresse ``data:`` réécrite depuis ses octets, ou ``''`` si ce ne sont pas ceux d'une image."""
    from PIL import Image
    lue = _IMAGE_INCLUSE.fullmatch(adresse.strip())
    if not lue:
        return ''
    try:
        octets = base64.b64decode(re.sub(r'\s+', '', lue[1]), validate=True)
        with Image.open(BytesIO(octets), formats=('PNG', 'JPEG', 'GIF', 'WEBP')) as image:
            genre, (largeur, hauteur) = _FORMATS[image.format], image.size
    except (binascii.Error, ValueError, KeyError, OSError, SyntaxError, Image.DecompressionBombError):
        return ''
    if largeur * hauteur > _PIXELS_MAX:
        return ''
    return f'data:image/{genre};base64,{base64.b64encode(octets).decode()}'


def _sans_charge(trouve):
    if trouve['dans'] is None:
        return 'none('
    adresse = trouve['dans'][:-1].strip().strip('"\'').strip()
    garde = adresse if _REPERE.fullmatch(adresse) else _image_incluse(adresse)
    return f'url({garde})' if garde else 'none()'


def _clair(trouve):
    """Le caractère caché par un échappement CSS, s'il est ASCII lisible."""
    if trouve[2]:
        return trouve[2] if trouve[2].isalnum() else trouve[0]
    code = int(trouve[1], 16)
    return chr(code) if 0x20 < code < 0x7f and code not in (0x22, 0x27, 0x5c) else trouve[0]


def css_sans_ressource(css):
    """``css`` sans rien qui charge. Les échappements sont levés d'abord : ils
    cacheraient le nom d'une fonction."""
    if '(' not in css and '\\' not in css and '@' not in css:
        return css
    css = re.sub(r'/\*.*?(?:\*/|$)', ' ', css.replace('\x00', ''), flags=re.S)
    avant = None
    while avant != css:
        avant, css = css, _CSS_CHARGE.sub(_sans_charge, _ECHAPPEMENT.sub(_clair, css))
    return css


class _Reecriture(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.sortie, self.dans, self.style = [], '', []

    def _attributs(self, balise, attributs):
        for nom, valeur in attributs:
            valeur = (valeur or '').replace(_ESPERLUETTE, '&')
            if not _NOM.fullmatch(nom) or nom in _ATTRIBUTS_RETIRES:
                continue
            if nom in _ADRESSES:
                propre = valeur.strip()
                interne = _LIEN.match(propre) if balise == 'a' else _REPERE.fullmatch(propre)
                valeur = propre if interne else balise != 'a' and _image_incluse(propre)
                if not valeur:
                    continue
            elif nom not in _TEXTES:
                valeur = css_sans_ressource(valeur)
            yield f' {nom}="{escape(valeur)}"'

    def handle_starttag(self, balise, attributs, fin=''):
        if balise in _MUETTES or (balise == 'style' and not fin):
            self.dans = balise
        if balise not in _RETIREES and _NOM.fullmatch(balise) and not (balise == 'style' and fin):
            self.sortie.append(f'<{balise}{"".join(self._attributs(balise, attributs))}{fin}>')

    def handle_startendtag(self, balise, attributs):
        if balise not in _MUETTES:
            self.handle_starttag(balise, attributs, fin='/')

    def handle_endtag(self, balise):
        if balise == self.dans:
            self.fin_du_style()
            self.dans = ''
        if balise not in _RETIREES and _NOM.fullmatch(balise):
            self.sortie.append(f'</{balise}>')

    def handle_data(self, texte):
        texte = texte.replace(_ESPERLUETTE, '&')
        if self.dans == 'style':
            self.style.append(texte)
        elif self.dans not in _MUETTES:
            self.sortie.append(escape(texte, quote=False))

    def fin_du_style(self):
        """La feuille se relit en entier. « & » et « < » s'y écrivent ensuite en échappement CSS :
        dans un dessin SVG, ils cacheraient du HTML."""
        css = css_sans_ressource(''.join(self.style))
        self.sortie.append(css.replace('&', '\\26 ').replace('<', '\\3c '))
        self.style = []

    def _reference(self, texte):
        if self.dans == 'style':
            self.style.append(texte)
        elif not self.dans:
            self.sortie.append(texte)

    def handle_entityref(self, nom):
        self._reference(f'&{nom};')

    def handle_charref(self, nom):
        self._reference(f'&#{nom};')

    def handle_decl(self, declaration):
        if declaration.lower() == 'doctype html':
            self.sortie.append('<!DOCTYPE html>')


def html_sans_ressource(html):
    lecture = _Reecriture()
    html = _SECTION.sub('', html.replace(_ESPERLUETTE, ''))
    lecture.feed(_SEULE.sub(_esperluette, html))
    lecture.close()
    lecture.fin_du_style()
    return ''.join(lecture.sortie)

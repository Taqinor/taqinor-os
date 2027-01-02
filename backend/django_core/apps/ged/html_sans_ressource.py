"""Le HTML d'un modèle de document, sans rien à aller chercher.

Un modèle est écrit par un utilisateur, et le moteur de PDF ouvre ce que le HTML
désigne. Le HTML est donc relu puis RÉÉCRIT balise par balise (jamais corrigé sur
place) : restent la mise en forme, les liens cliquables et les images incluses
(``data:``) ; tout ce qui ferait ouvrir un fichier ou une adresse disparaît."""
import base64
import binascii
import re
from html import escape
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
#: ``url(…)`` en entier quand c'est une image incluse ; sinon son ouverture, hors repère
#: interne ; et les autres fonctions qui chargent.
_CSS_CHARGE = re.compile(
    r'url\s*\(\s*(?P<g>["\']?)\s*(?P<image>data:[a-z0-9+/=:;,\s]*)(?P=g)\s*\)'
    r'|url\s*\((?!\s*["\']?\s*#)'
    r'|@import|image-set\s*\(|\bsrc\s*\(|\bimage\s*\(|attr\s*\((?!\s*[\w-]+\s*\))', re.I)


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
    image = trouve['image'] and _image_incluse(trouve['image'])
    return f'url({image})' if image else 'none(' + (')' if trouve['image'] is not None else '')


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
        self.sortie, self.dans = [], ''

    def _attributs(self, balise, attributs):
        for nom, valeur in attributs:
            valeur = valeur or ''
            if not _NOM.fullmatch(nom) or nom in _ATTRIBUTS_RETIRES:
                continue
            if nom in _ADRESSES:
                propre = valeur.strip()
                interne = _LIEN.match(propre) if balise == 'a' else propre.startswith('#')
                valeur = valeur if interne else balise != 'a' and _image_incluse(propre)
                if not valeur:
                    continue
            else:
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
            self.dans = ''
        if balise not in _RETIREES and _NOM.fullmatch(balise):
            self.sortie.append(f'</{balise}>')

    def handle_data(self, texte):
        if self.dans == 'style':
            # « & » et « < » n'ont pas de sens en CSS ; ils y cacheraient du HTML.
            self.sortie.append(css_sans_ressource(re.sub('[&<]', '', texte)))
        elif self.dans not in _MUETTES:
            self.sortie.append(escape(texte, quote=False))

    def _reference(self, texte):
        if not self.dans:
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
    lecture.feed(html)
    lecture.close()
    return ''.join(lecture.sortie)

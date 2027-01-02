"""Numéros et RIB lisibles de gauche à droite dans un message en arabe.

En écriture arabe, « +212 661 23 45 67 » s'affiche « 67 45 23 661 212+ » :
l'espace entre deux groupes de chiffres suit le sens de l'arabe. Une marque
invisible (U+200E) posée devant le numéro rétablit l'ordre. Elle n'est
ajoutée qu'au texte qui PART ; le texte enregistré par la société ne change
jamais. Les adresses, liens, ICE et dates n'en ont pas besoin.
"""
import re

MARQUE = '\u200e'
_ARABE = re.compile('[\u0600-\u06ff]')
# « +212… », des chiffres séparés par des espaces (téléphone, RIB, milliers)
# ou au moins trois groupes à tirets. Une plage « 30-60 » n'est pas touchée.
_NUMERO = re.compile(
    '(?<![A-Za-z0-9_/=+%.\\-\u200e])'
    r'(\+\d[\d \-]*\d|\d+(?: \d+)+|\d+(?:-\d+){2,})')


def garder_le_sens(texte):
    """``texte`` avec la marque devant chaque numéro, s'il est en arabe."""
    if not texte or not _ARABE.search(texte):
        return texte
    return _NUMERO.sub(lambda m: MARQUE + m.group(1), texte)

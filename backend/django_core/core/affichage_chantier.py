"""Affichage des documents de chantier : nombres.

Python pur (aucune app importée). Le formateur français reste
``core.formats_fr`` ; on n'ajoute ici que la coupe des zéros inutiles.
"""
from decimal import Decimal, InvalidOperation

from core.formats_fr import formater_nombre


def nombre_compact(valeur):
    """« 8.10 » → « 8,1 », « 14.00 » → « 14 » ; vide pour ``None``.

    Puissances et quantités seulement, jamais un montant. Un texte qui n'est
    pas un nombre est rendu tel quel.
    """
    if valeur is None or valeur == '':
        return ''
    try:
        nombre = Decimal(str(valeur))
    except InvalidOperation:
        return str(valeur)
    if not nombre.is_finite():
        return str(valeur)
    texte = formater_nombre(nombre, decimales=3, grouper=False)
    return texte.rstrip('0').rstrip(',')

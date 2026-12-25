"""Affichage des documents de chantier : nombres et adresses.

Python pur (aucune app importée). Le formateur français reste
``core.formats_fr`` ; on n'ajoute ici que la coupe des zéros inutiles et la
règle « adresse et ville sans doublon ».
"""
import re
import unicodedata
from decimal import Decimal, InvalidOperation

from core.formats_fr import formater_montant, formater_nombre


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


def montant_dh(valeur):
    """« 294000.00 » → « 294 000,00 DH », le format des actes remis au client."""
    return formater_montant(valeur, 'DH')


def _comparable(texte):
    """Sans casse, sans accents, sans code postal ni ponctuation de bord."""
    sans_accents = ''.join(
        c for c in unicodedata.normalize('NFKD', texte)
        if not unicodedata.combining(c))
    sans_code = re.sub(r'\b\d{5}\b', ' ', sans_accents.casefold())
    return ' '.join(sans_code.split()).strip(' .;-')


def ville_manquante(ville, adresse):
    """La ville à écrire après ``adresse`` ; '' si l'adresse finit déjà par
    elle. Seul le DERNIER segment compte (un « Maroc » final est ignoré) : un
    quartier ou une rue homonyme n'efface pas la ville."""
    ville = (ville or '').strip()
    if not ville:
        return ''
    segments = [s for s in map(_comparable, (adresse or '').split(',')) if s]
    if segments and segments[-1] == 'maroc':
        segments.pop()
    if segments and segments[-1] == _comparable(ville):
        return ''
    return ville


def adresse_et_ville(adresse, ville):
    """« adresse, ville » sans répéter la ville."""
    adresse = (adresse or '').strip()
    return ', '.join(
        p for p in (adresse, ville_manquante(ville, adresse)) if p)

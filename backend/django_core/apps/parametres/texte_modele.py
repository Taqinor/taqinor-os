"""Règles communes aux textes à trous (modèles d'e-mail, automatisations)."""
import re
import string


def refuser_mise_en_forme(texte):
    """Lève ``ValueError`` si un mot entre accolades porte une mise en forme
    (``{nom:>300000000}``, ``{nom!r}``) : la largeur demandée remplissait la
    mémoire du serveur."""
    for _texte, _mot, forme, conversion in string.Formatter().parse(texte or ''):
        if forme or conversion:
            raise ValueError('mise en forme interdite')


def sur_une_ligne(sujet):
    """Un sujet d'e-mail tient sur une ligne : avec un retour, l'envoi est
    refusé et le message se perdait sans prévenir."""
    return re.sub(r'\s*[\r\n]+\s*', ' ', sujet or '').strip()

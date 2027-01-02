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


#: « {{mot}} » (l'accolade doublée partirait telle quelle), « {mot » ou « mot} ».
#: Chaque motif ne part que du début d'un mot : sans cela, un long texte sans
#: accolade fermante occupait le serveur plusieurs secondes.
_DOUBLEES = re.compile(r'(?<!\{)\{{2,}[^{}]*\}+|\{[^{}]*\}{2,}')
_SEULE = re.compile(
    r'\{[^\s{}\0.,;:!?]*|(?<![^\s{}\0.,;:!?])[^\s{}\0.,;:!?]*\}')


def accolade_fautive(texte):
    """Le morceau de ``texte`` dont l'accolade est seule ou doublée, ``None``
    si toutes forment des ``{mot}``."""
    doublee = _DOUBLEES.search(texte or '')
    if doublee:
        return doublee.group()
    reste = re.sub(r'\{[^{}]*\}', '\0', texte or '')
    seule = _SEULE.search(reste)
    return seule.group() if seule else None


#: Lettres, chiffres, « _ » et « . » : le seul « mot » qu'on propose d'écrire.
_MOT = re.compile(r'[\w.]+')
_USAGE = ("Un mot remplacé s'écrit entre deux accolades, par exemple "
          "{reference}. Les accolades ne servent qu'à cela.")


def _conseil(mot):
    mot = mot.strip()
    if _MOT.fullmatch(mot) and mot.strip('.'):
        return f'Écrivez {{{mot}}}.'
    return _USAGE


def refus_accolade(texte):
    """La phrase qui nomme le mot fautif et dit comment l'écrire, ou ``None``."""
    fautif = accolade_fautive(texte)
    if fautif is None:
        mot = re.search(r'\{([^{}:!]*)[:!][^{}]*\}', texte or '')
        return mot and (f'Mise en forme interdite : « {mot.group()} ». '
                        + _conseil(mot.group(1)))
    return (f'Accolade seule ou mal fermée : « {fautif} ». '
            + _conseil(fautif.strip('{}')))


def sur_une_ligne(sujet):
    """Un sujet d'e-mail tient sur une ligne : avec un retour, l'envoi est
    refusé et le message se perdait sans prévenir."""
    return ' '.join(filter(None, map(
        str.strip, re.split(r'[\r\n]+', sujet or ''))))

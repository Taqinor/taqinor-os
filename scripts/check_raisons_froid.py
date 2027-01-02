"""L5F-301 — les libellés des raisons de mise au Froid : serveur = écran.

Deux listes tenues à la main : ``Lead.ParcRaison``
(``backend/django_core/apps/crm/models.py``) et ``RAISONS_FROID``
(``frontend/src/features/crm/raisonsFroid.js``). La garde rougit au premier
écart : libellé différent, ou code présent d'un seul côté, sauf ceux nommés dans
``SERVEUR_SEUL`` et ``INTERNES``.

Stdlib pure, sans Django : le modèle est lu par ``ast``, l'écran comme un
texte. Une entrée que la lecture ne sait pas lire est un échec, jamais sautée.

Usage : ``python scripts/check_raisons_froid.py``
"""
from __future__ import annotations

import ast
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELE = 'backend/django_core/apps/crm/models.py'
ECRAN = 'frontend/src/features/crm/raisonsFroid.js'

#: Codes que l'écran ne propose pas, à dessein : ``plus_tard_date`` exige une
#: date et ne range pas la fiche au Froid.
SERVEUR_SEUL = ('plus_tard_date',)

#: Motifs internes (archivage Odoo, liste froide, essais) : le moteur les pose,
#: l'écran peut ne pas les proposer. S'il les porte, le libellé reste le même.
INTERNES = ('archive_odoo', 'liste_froide_sans_reponse', 'test')

_TEXTE = r"""(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")"""
_PAIRE = re.compile(rf'\[\s*({_TEXTE})\s*,\s*({_TEXTE})\s*,?\s*\]\s*(?:,|$)')
_COMMENTAIRE_OU_TEXTE = re.compile(rf'({_TEXTE})|//[^\n]*|/\*.*?\*/', re.S)


class Illisible(Exception):
    """La liste n'a pas pu être lue en entier."""


def raisons_serveur(source):
    """``{code: libellé}`` de ``class Lead: class ParcRaison``."""
    classes = [n for n in ast.parse(source).body
               if isinstance(n, ast.ClassDef) and n.name == 'Lead']
    raisons = [n for c in classes for n in c.body
               if isinstance(n, ast.ClassDef) and n.name == 'ParcRaison']
    if len(raisons) != 1:
        raise Illisible(f'{MODELE} : classe Lead.ParcRaison introuvable.')
    lues = {}
    for noeud in raisons[0].body:
        if not isinstance(noeud, ast.Assign):
            continue
        try:
            code, libelle = ast.literal_eval(noeud.value)
        except (TypeError, ValueError):
            raise Illisible(
                f'{MODELE}:{noeud.lineno} : entrée qui n’est pas un couple '
                '(code, libellé) de textes.') from None
        lues[code] = libelle
    if not lues:
        raise Illisible(f'{MODELE} : Lead.ParcRaison est vide.')
    return lues


def raisons_ecran(source):
    """``{code: libellé}`` du tableau ``export const RAISONS_FROID``."""
    propre = _COMMENTAIRE_OU_TEXTE.sub(lambda m: m.group(1) or ' ', source)
    bloc = re.search(
        r'export\s+const\s+RAISONS_FROID\s*=\s*\[(.*?\])\s*,?\s*\]',
        propre, re.S)
    if not bloc:
        raise Illisible(f'{ECRAN} : tableau RAISONS_FROID introuvable.')
    reste = bloc.group(1).strip()
    lues = {}
    while reste:
        paire = _PAIRE.match(reste)
        if not paire:
            raise Illisible(
                f'{ECRAN} : entrée illisible dans RAISONS_FROID : '
                f'{reste[:60]!r}')
        code, libelle = (ast.literal_eval(g) for g in paire.groups())
        if code in lues:
            raise Illisible(f'{ECRAN} : code « {code} » écrit deux fois.')
        lues[code] = libelle
        reste = reste[paire.end():].strip()
    return lues


def ecarts(serveur, ecran):
    """Les écarts, un message par code (liste vide = d'accord)."""
    messages = []
    for code in sorted(set(serveur) | set(ecran)):
        if code not in ecran:
            if code not in SERVEUR_SEUL + INTERNES:
                messages.append(f'« {code} » : côté serveur seulement.')
        elif code not in serveur:
            messages.append(f'« {code} » : côté écran seulement.')
        elif serveur[code] != ecran[code]:
            messages.append(
                f'« {code} » : serveur « {serveur[code]} » ≠ écran '
                f'« {ecran[code]} ».')
    return messages


def main(racine=ROOT):
    try:
        messages = ecarts(
            raisons_serveur((racine / MODELE).read_text(encoding='utf-8')),
            raisons_ecran((racine / ECRAN).read_text(encoding='utf-8')))
    except (Illisible, OSError, SyntaxError) as exc:
        messages = [str(exc)]
    if messages:
        print(f'check_raisons_froid : {len(messages)} écart(s) entre '
              f'{MODELE} et {ECRAN} :')
        for message in messages:
            print(f'  {message}')
        return 1
    print('check_raisons_froid : OK — mêmes codes et mêmes libellés.')
    return 0


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(main())

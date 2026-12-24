#!/usr/bin/env python3
"""Registre des verdicts de tri : une tache n'est pas rejugee tant que son code n'a pas bouge.

Mesure (audit du cout de la campagne L5 calepinage, 23/12/2026) : 169 taches jugees au moins
deux fois, le jugement = 21 % de la depense, ~11 $ par tache cochee sur deux sessions.

Le registre est un fichier JSON-lignes (une ligne par verdict, ajout seul) :
    {"id": "ACAL1204", "sha": "<commit juge>", "verdict": "D", "fichiers": [...],
     "preuve": "<chemin ou test>", "date": "2026-12-24"}

Commandes :
    registre_verdicts.py <registre> noter <ID> <verdict> --fichiers f1 f2 [--preuve P] [--sha S]
    registre_verdicts.py <registre> a-juger <ID> [<ID> ...]

`a-juger` n'imprime QUE les ids a (re)juger, un par ligne, avec la raison. Garde-fous :
  * seul un verdict NEGATIF est reutilise (tout sauf A : « deja prouve »). Un verdict A ne
    dispense jamais de la preuve stricte qui coche la tache : il est toujours a rejuger ;
  * `fichiers` doit contenir les appelants et les jumeaux du code de la tache (sortie de
    `scripts/audit_tache.py`), pas seulement les fichiers nommes par la ligne du plan ;
  * un verdict sans fichier, ou dont le commit est inconnu de git, est toujours a rejuger.
Le rejeu en deux passes et la contre-verification (`vérifie <G>`) ne passent pas par ici.
"""
import argparse
import datetime
import json
import subprocess
import sys

VERDICTS = ('A', 'B', 'C', 'D', 'E', 'F')
REUTILISABLES = ('B', 'C', 'D', 'E', 'F')


def lire(chemin):
    """Dernier verdict par id (les lignes illisibles sont ignorees)."""
    derniers = {}
    try:
        with open(chemin, encoding='utf-8') as flux:
            for ligne in flux:
                try:
                    entree = json.loads(ligne)
                    derniers[entree['id']] = entree
                except (ValueError, KeyError, TypeError):
                    continue
    except FileNotFoundError:
        pass
    return derniers


def _git(*args):
    return subprocess.run(('git',) + args, capture_output=True, text=True, check=False)


def fichiers_changes(sha, fichiers):
    """Fichiers de la liste modifies depuis `sha`, ou None si git ne connait pas `sha`."""
    resultat = _git('diff', '--name-only', f'{sha}..HEAD', '--', *fichiers)
    if resultat.returncode != 0:
        return None
    return [nom for nom in resultat.stdout.splitlines() if nom]


def raison_a_juger(entree, changes=fichiers_changes):
    """Pourquoi la tache doit etre (re)jugee, ou None si son verdict tient encore."""
    if entree is None:
        return 'jamais jugée'
    if entree.get('verdict') not in REUTILISABLES:
        return 'verdict A : la preuve stricte reste à faire'
    fichiers = entree.get('fichiers') or []
    if not fichiers:
        return 'verdict sans fichier'
    modifies = changes(entree.get('sha', ''), fichiers)
    if modifies is None:
        return 'commit du verdict inconnu'
    if modifies:
        return 'code changé : ' + ', '.join(modifies[:3])
    return None


def noter(chemin, ident, verdict, fichiers, preuve, sha):
    if not sha:
        sha = _git('rev-parse', 'HEAD').stdout.strip()
    entree = {'id': ident, 'sha': sha, 'verdict': verdict, 'fichiers': sorted(fichiers),
              'preuve': preuve, 'date': datetime.date.today().isoformat()}
    with open(chemin, 'a', encoding='utf-8') as flux:
        flux.write(json.dumps(entree, ensure_ascii=False) + '\n')
    return entree


def main(argv=None):
    analyseur = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    analyseur.add_argument('registre')
    sous = analyseur.add_subparsers(dest='commande', required=True)
    p_noter = sous.add_parser('noter')
    p_noter.add_argument('id')
    p_noter.add_argument('verdict', choices=VERDICTS)
    p_noter.add_argument('--fichiers', nargs='+', required=True)
    p_noter.add_argument('--preuve', default='')
    p_noter.add_argument('--sha', default='')
    p_juger = sous.add_parser('a-juger')
    p_juger.add_argument('ids', nargs='+')
    args = analyseur.parse_args(argv)
    if args.commande == 'noter':
        noter(args.registre, args.id, args.verdict, args.fichiers, args.preuve, args.sha)
        return 0
    derniers = lire(args.registre)
    for ident in args.ids:
        raison = raison_a_juger(derniers.get(ident))
        if raison:
            print(f'{ident}\t{raison}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

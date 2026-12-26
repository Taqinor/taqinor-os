#!/usr/bin/env python3
"""Assemble des branches une par une, s'arrête au premier conflit. Sans modèle.

Usage :
    python scripts/assembler_branches.py --cible <branche locale> [--depart origin/main] <branche> [...]
Options : --sans-fetch, --resultats ; --controle (contrôle local ensuite), avec ses options : --base,
--jobs, --complet, --minutes, --avec-django, --sans-django.
Codes : 0 assemblé (et vert avec --controle), 1 conflit ou contrôle rouge, 2 non jugé.

LA CI D'ABORD : une fois assemblée, la cible est poussée et sa PR ouverte sans attendre de contrôle local.

La cible est une branche LOCALE, avancée à chaque fusion réussie ; rien n'est jamais poussé. Après un
conflit réglé (une lane corrige sa branche et repousse), relancer LA MÊME commande : la cible existe,
on repart d'elle et les branches qu'elle contient déjà sont passées. Une cible ouverte dans un dossier
de travail est refusée : ce dossier ne correspondrait plus à sa branche.

Seul conflit réglé d'office : les empreintes calculées de CODEMAP, refaites à la fin sur l'arbre assemblé.

L'assemblage n'ouvre aucun dossier de travail (`git merge-tree`, git 2.38 ou plus) : quelques secondes par
branche. Le contrôle, s'il est demandé, prend sa place dans la file de `controle_branche.py`.
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from scripts import controle_branche as cb  # noqa: E402

CARTE = 'docs/CODEMAP.md'
# Un bloc de conflit dont les deux côtés ne sont QUE des lignes d'empreinte calculée ; \1 = notre côté.
CONFLIT_EMPREINTE = re.compile(
    r'^<{7} [^\n]*\n((?:(?:Structure|Plan) fingerprint: \w+\n)+)={7}\n'
    r'(?:(?:Structure|Plan) fingerprint: \w+\n)+>{7} [^\n]*\n', re.M)


def commit_de(reference):
    """Le commit d'une référence, ou None si elle n'existe pas ici."""
    try:
        return cb.git(cb.RACINE, 'rev-parse', '--verify', '--quiet', f'{reference}^{{commit}}')
    except cb.NonJuge:
        return None


def recuperer(branche, sans_fetch):
    """Le commit de la branche, lu sur origin sauf --sans-fetch."""
    if not sans_fetch:
        nom = branche.removeprefix('origin/')
        branche = f'refs/remotes/origin/{nom}'
        cb.git(cb.RACINE, 'fetch', '--quiet', '--no-tags', 'origin', f'+refs/heads/{nom}:{branche}')
    sha = commit_de(branche)
    if not sha:
        raise cb.NonJuge(f'{branche} : introuvable ici')
    return sha


def arbre_sans_conflit_d_empreinte(arbre):
    """L'arbre où CODEMAP garde notre empreinte, ou None si le conflit touche autre chose que les empreintes."""
    texte = cb.git(cb.RACINE, 'show', f'{arbre}:{CARTE}') + '\n'
    regle = CONFLIT_EMPREINTE.sub(r'\1', texte)
    if re.search(r'^(<{7}|>{7}) ', regle, re.M):
        return None
    blob = subprocess.run(['git', 'hash-object', '-w', '--stdin'], cwd=cb.RACINE, input=regle.encode('utf-8'),
                          capture_output=True, check=True).stdout.decode().strip()
    with tempfile.TemporaryDirectory() as dossier:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(dossier) / 'index'))

        def index(*arguments):
            return subprocess.run(['git', *arguments], cwd=cb.RACINE, env=env, capture_output=True,
                                  check=True).stdout.decode().strip()
        index('read-tree', arbre)
        index('update-index', '--cacheinfo', f'100644,{blob},{CARTE}')
        return index('write-tree')


def refaire_l_empreinte(copie, cible):
    """Recalcule l'empreinte de CODEMAP sur l'arbre assemblé et la commite si elle a changé."""
    tete = commit_de(f'refs/heads/{cible}')
    cb.placer(copie, tete)
    journal = copie.parent / 'empreinte.log'
    if cb.lancer([sys.executable, 'scripts/codemap_fingerprint.py', '--write'], copie, journal, cb.DELAI_GARDE):
        raise cb.NonJuge(f'empreinte de {CARTE} non recalculée (voir {journal})')
    if cb.git(copie, 'status', '--short', '--', CARTE):
        cb.git(copie, 'commit', '-m', 'docs : empreinte du CODEMAP après assemblage', '--', CARTE)
        cb.git(cb.RACINE, 'update-ref', f'refs/heads/{cible}', cb.git(copie, 'rev-parse', 'HEAD'), tete)


def fusionner(tete, branche, sha):
    """(commit de fusion, fichiers en conflit), calculé sans dossier de travail. Un seul des deux est rempli."""
    fini = subprocess.run(['git', '-c', 'core.quotePath=false', 'merge-tree', '--write-tree', '--name-only',
                           '--no-messages', tete, sha], cwd=cb.RACINE, capture_output=True, check=False)
    lignes = fini.stdout.decode('utf-8', 'replace').split('\n')
    conflits = [ligne for ligne in lignes[1:] if ligne]
    arbre = lignes[0]
    if fini.returncode == 1 and conflits == [CARTE]:
        arbre = arbre_sans_conflit_d_empreinte(arbre)
        fini.returncode = 0 if arbre else 1
    if fini.returncode == 1:
        return None, conflits
    if fini.returncode:
        raise cb.NonJuge(f"git merge-tree : {fini.stderr.decode('utf-8', 'replace').strip()[-160:]}")
    return cb.git(cb.RACINE, 'commit-tree', arbre, '-p', tete, '-p', sha, '-m', f'Fusion de {branche}'), []


def assembler(cible, depart, branches, sans_fetch=False):
    """Avance `cible` branche par branche. Rend (réussi, lignes du résumé)."""
    reference = f'refs/heads/{cible}'
    if f'branch {reference}' in cb.git(cb.RACINE, 'worktree', 'list', '--porcelain').splitlines():
        raise cb.NonJuge(f'{cible} est ouverte dans un dossier de travail : choisir une autre cible')
    commits = [(branche, recuperer(branche, sans_fetch)) for branche in branches]
    tete = commit_de(reference)
    lignes = [f'Reprise de {cible} @ {tete[:9]}.'] if tete else []
    if not tete:
        tete = recuperer(depart, sans_fetch)
        cb.git(cb.RACINE, 'update-ref', reference, tete, '')  # '' : refuse si la branche vient d'apparaître
    faites, deja = [], []
    for rang, (branche, sha) in enumerate(commits):
        if cb.git(cb.RACINE, 'merge-base', tete, sha) == sha:
            deja.append(branche)
            continue
        nouvelle, conflits = fusionner(tete, branche, sha)
        if conflits:
            lignes.append(f'Fusionnées : {len(faites)} ; déjà dedans : {len(deja)}.')
            lignes.append(f'CONFLIT avec {branche} @ {sha[:9]} — {len(conflits)} fichier(s) : '
                          + cb.abreger(conflits, 12))
            reste = [b for b, _ in commits[rang + 1:]]
            lignes.append(f'Pas encore essayées : {cb.abreger(reste, 12) or "aucune"}')
            return False, lignes
        cb.git(cb.RACINE, 'update-ref', reference, nouvelle, tete)  # échoue si un autre l'a bougée
        tete = nouvelle
        faites.append(branche)
    lignes.append(f'Fusionnées : {len(faites)} ; déjà dedans : {len(deja)}. {cible} @ {tete[:9]}, non poussée.')
    return True, lignes


def main(argv=None):
    analyseur = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    analyseur.add_argument('branches', nargs='+')
    analyseur.add_argument('--cible', required=True, help='branche locale à créer ou à reprendre')
    analyseur.add_argument('--depart', default='origin/main', help='point de départ si la cible est à créer')
    analyseur.add_argument('--controle', action='store_true', help='contrôle local après l’assemblage')
    analyseur.add_argument('--sans-controle', action='store_true', help='déjà le défaut')
    cb.options_communes(analyseur)
    options = analyseur.parse_args(argv)
    cb.sortie_utf8()
    principal, outils = cb.emplacements()

    options.resultats.mkdir(parents=True, exist_ok=True)
    try:
        reussi, lignes = assembler(options.cible, options.depart, options.branches, options.sans_fetch)
        code = 0 if reussi else 1
    except cb.NonJuge as erreur:
        code, lignes = 2, [f'Assemblage impossible : {erreur}']
    titre = {0: 'ASSEMBLÉ', 1: 'CONFLIT', 2: 'NON JUGÉ'}[code]
    texte = '\n'.join([f'{titre} — {options.cible}', *lignes])
    print(texte + '\n', flush=True)
    (options.resultats / f"assemblage-{cb.marque(options.cible)}.md").write_text(texte + '\n', encoding='utf-8')
    if code:
        return code
    options.sans_fetch = True  # la cible est locale
    place = cb.Place(outils / 'file', options.cible)
    if not options.controle and cb.places(outils / 'file')[0][0] != place.chemin:
        place.rendre()  # un contrôle local ne retarde jamais un assemblage à pousser
        print(f'Poste occupé : empreinte de {CARTE} non recalculée. Si sa garde rougit en CI : '
              'python scripts/codemap_fingerprint.py --write')
        return 0
    place.attendre()
    try:
        refaire_l_empreinte(outils / 'copie', options.cible)
        if not options.controle:
            return 0
        etat, texte = cb.traiter(options.cible, options, outils, options.resultats.resolve(), principal)
    except cb.NonJuge as erreur:
        print(f'NON JUGÉ — {erreur}')
        return 2
    finally:
        place.rendre()
    print(texte, flush=True)
    return cb.CODES[etat]


if __name__ == '__main__':
    raise SystemExit(main())

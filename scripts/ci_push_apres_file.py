#!/usr/bin/env python3
"""Après la file de fusion, le run `push` de `main` ne rejoue pas le gate (fondateur, 04/12/2026).

POURQUOI. Chaque fusion déclenchait DEUX runs complets de `ci.yml` sur le MÊME
commit : celui de la file (`merge_group`, le seul gate — il décide de la fusion)
puis celui du `push` sur `main`, que personne ne lit. Mesuré sur les 40 derniers
runs `push` de `main` (04/12/2026) : 40 sur 40 portaient un commit que la file
venait de passer au vert, 7 ont pourtant fini rouges (bruit), et ce second run
pesait 17 % des minutes de CI.

LA PREUVE (tout ou rien — le moindre doute rejoue tout, comme avant) : un run
`ci.yml` déclenché par `merge_group` existe sur CE commit (`head_sha` = le sha
poussé : la file avance `main` sur le commit même qu'elle a testé) et il a
conclu `success`. Un push direct sur `main` n'a pas ce run : il rejoue tout.

Le run de la file finit parfois quelques secondes APRÈS le `push` (1 cas sur 40 :
la file fusionne dès que les checks requis sont verts). S'il existe mais tourne
encore, on l'attend un peu (`--attente`, 120 s par défaut) ; passé ce délai,
pas de preuve = run complet.

Sortie : l'identifiant du run de la file sur stdout, ou rien. Les raisons vont
sur stderr. Le script ne fait JAMAIS échouer le job : toute erreur (API, réseau)
= pas de preuve = run complet.

Ce que le run `push` garde à faire est décidé dans `ci.yml` (job `changes`) :
le dump de base de test de `main` (`backend-testdb`, seul écrivain durable du
cache) quand les migrations ont bougé ; et rien n'est sauté quand un manifeste
de dépendances a changé (les caches npm/pip de `main` s'écrivent ce jour-là).

Stdlib pure + la CLI `gh` (GH_TOKEN fourni par le job `changes`, `actions: read`).
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import time


def _gh(*args: str) -> str:
    return subprocess.run(["gh", "api", *args], check=True, capture_output=True,
                          text=True, encoding="utf-8", errors="replace").stdout


def runs_de_la_file(repo: str, sha: str) -> list[tuple[str, str, str]]:
    """[(id, status, conclusion)] des runs `merge_group` de ci.yml sur ce commit."""
    sortie = _gh(f"repos/{repo}/actions/workflows/ci.yml/runs?head_sha={sha}"
                 "&event=merge_group&per_page=10",
                 "--jq", '.workflow_runs[] | "\\(.id) \\(.status) \\(.conclusion)"')
    runs = []
    for ligne in sortie.splitlines():
        morceaux = ligne.split()
        if len(morceaux) == 3:
            runs.append((morceaux[0], morceaux[1], morceaux[2]))
    return runs


def chercher(repo: str, sha: str, attente: float = 120.0, pause: float = 15.0,
             dormir=time.sleep) -> str | None:
    """Identifiant du run vert de la file sur `sha`, ou None."""
    restant = attente
    while True:
        runs = runs_de_la_file(repo, sha)
        for run, status, conclusion in runs:
            if status == "completed" and conclusion == "success":
                print(f"Push sur main : commit {sha[:12]} déjà validé par la file "
                      f"(run {run}).", file=sys.stderr)
                return run
        en_cours = [r for r, status, _ in runs if status != "completed"]
        if not en_cours:
            print(f"Push sur main : aucun run vert de la file sur {sha[:12]} — "
                  "run complet.", file=sys.stderr)
            return None
        if restant <= 0:
            print(f"Push sur main : run {en_cours[0]} de la file encore en cours "
                  f"après {attente:.0f} s — run complet.", file=sys.stderr)
            return None
        dormir(min(pause, restant))
        restant -= pause


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--repo", required=True)
    p.add_argument("--sha", required=True)
    p.add_argument("--attente", type=float, default=120.0,
                   help="secondes d'attente d'un run de la file encore en cours")
    a = p.parse_args(argv)
    try:
        run = chercher(a.repo, a.sha.strip(), attente=a.attente)
    except Exception as exc:  # noqa: BLE001 — tout doute = run complet
        print(f"Push sur main : pas de preuve — erreur {exc!r}.", file=sys.stderr)
        run = None
    if run:
        print(run)
    return 0


if __name__ == "__main__":
    sys.exit(main())

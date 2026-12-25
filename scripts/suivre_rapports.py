#!/usr/bin/env python3
"""Lit les rapports que les sessions cloud laissent dans leurs branches et ne dit que ce qui a changé. Sans modèle.

Usage :
    python scripts/suivre_rapports.py [<motif de branche> ...]      défaut : lot69/cloud*
    python scripts/suivre_rapports.py --attendre 120                (minutes : rend la main au premier « PRÊT »)
    python scripts/suivre_rapports.py --tout                        (l'état de toutes les branches)
Options : --sans-fetch, --chemin MOTIF (défaut `docs/audits/**/*RAPPORT.md`), --memoire FICHIER.
Codes : 0 du nouveau est affiché, 3 rien de neuf, 2 git en erreur.

Une session dit où elle en est par la PREMIÈRE LIGNE de son rapport : « PRÊT À JUGER : … » ou
« PAS PRÊT : … ». Une branche est affichée quand cette phrase apparaît ou change, ou quand la branche est
fusionnée ou supprimée ; des commits de plus ne réveillent personne (`--tout` montre l'état complet). Ce
qui a été dit une fois ne l'est plus. Lecture seule : ni fusion, ni poussée, ni message aux sessions.
"""
from __future__ import annotations

import argparse
import fnmatch
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from scripts import controle_branche as cb  # noqa: E402

LARGEUR = 260


def fichiers_de(sha, chemin):
    """{fichier: identifiant de contenu} des rapports présents à ce commit."""
    racine = chemin.split('*')[0].rstrip('/')
    trouves = {}
    for ligne in cb.git(cb.RACINE, '-c', 'core.quotePath=false', 'ls-tree', '-r', sha, '--', racine).splitlines():
        infos, fichier = ligne.split('\t', 1)
        if fnmatch.fnmatch(fichier, chemin.replace('**/', '*')):
            trouves[fichier] = infos.split()[2]
    return trouves


def rapports(motifs, chemin, connus, base='origin/main'):
    """{branche: {sha, phrases: {fichier: ligne d'état}}} ; une branche qui n'a pas bougé n'est pas relue."""
    refs = cb.git(cb.RACINE, 'for-each-ref', f'--no-merged={base}', '--format=%(refname) %(objectname)',
                  *[f'refs/remotes/origin/{m}' for m in motifs])
    etat, sur_la_base = {}, None
    for ligne in refs.splitlines():
        reference, sha = ligne.split()
        branche = reference.removeprefix('refs/remotes/origin/')
        if connus.get(branche, {}).get('sha') == sha:
            etat[branche] = connus[branche]
            continue
        if sur_la_base is None:
            sur_la_base = fichiers_de(base, chemin)
        # Seuls les rapports écrits PAR la branche : ceux qui viennent de main ne la concernent pas.
        etat[branche] = {'sha': sha, 'phrases': {
            fichier: premiere_phrase(cb.git(cb.RACINE, 'cat-file', 'blob', blob))
            for fichier, blob in fichiers_de(sha, chemin).items() if sur_la_base.get(fichier) != blob}}
    return etat


def premiere_phrase(texte):
    """La ligne d'état si le rapport en a une dans ses dix premières lignes, sinon sa première ligne."""
    lignes = [re.sub(r'^[#>\s]+', '', ligne).replace('**', '').strip()
              for ligne in texte.splitlines()[:10] if ligne.strip()]
    return next((ligne for ligne in lignes if est_pret(ligne) is not None), lignes[0] if lignes else '(rapport vide)')


def est_pret(phrase):
    """True « prêt », False « pas prêt », None si la phrase ne le dit pas."""
    trouve = re.match(r'(PAS\s+)?PR[ÊE]T\b', phrase, re.I)
    return None if not trouve else not trouve.group(1)


def nouveautes(avant, apres, tout=False):
    """[(prêt ?, ligne à afficher)] : ce qui n'a pas encore été dit."""
    lignes = []
    for branche, vu in sorted(apres.items()):
        ancien = avant.get(branche, {})
        phrases = {f: p for f, p in vu['phrases'].items() if tout or ancien.get('phrases', {}).get(f) != p}
        for fichier, phrase in phrases.items():
            lignes.append((bool(est_pret(phrase)), f"{branche} @ {vu['sha'][:9]} — {phrase[:LARGEUR]}  [{fichier}]"))
        if not vu['phrases'] and (tout or ancien.get('phrases')):
            lignes.append((False, f"{branche} @ {vu['sha'][:9]} — aucun rapport"))
    lignes += [(False, f'{branche} — fusionnée ou supprimée') for branche in sorted(set(avant) - set(apres))]
    return lignes


def main(argv=None):
    analyseur = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    analyseur.add_argument('motifs', nargs='*', default=['lot69/cloud*'])
    analyseur.add_argument('--chemin', default='docs/audits/**/*RAPPORT.md')
    analyseur.add_argument('--attendre', type=float, default=0, metavar='MINUTES',
                           help='ne rend la main qu’à la première branche devenue prête, ou au bout du délai')
    analyseur.add_argument('--pause', type=float, default=5, metavar='MINUTES', help='entre deux lectures')
    analyseur.add_argument('--tout', action='store_true')
    analyseur.add_argument('--sans-fetch', action='store_true')
    analyseur.add_argument('--memoire', type=Path)
    options = analyseur.parse_args(argv)
    cb.sortie_utf8()
    fin = time.monotonic() + options.attendre * 60
    try:
        memoire = options.memoire or cb.emplacements()[1] / 'rapports-vus.json'
        toutes = json.loads(cb.lire(memoire)) if memoire.exists() else {}
        cle = ' '.join(sorted(options.motifs)) + ' | ' + options.chemin
        connus = toutes.get(cle, {})
        while True:
            if not options.sans_fetch:
                cb.git(cb.RACINE, 'fetch', '--quiet', '--no-tags', '--prune', 'origin',
                       *[f'+refs/heads/{m}:refs/remotes/origin/{m}' for m in options.motifs])
            apres = rapports(options.motifs, options.chemin, connus)
            lignes = nouveautes(connus, apres, options.tout)
            if any(pret for pret, _ in lignes) or time.monotonic() >= fin:
                break
            time.sleep(min(options.pause * 60, max(0, fin - time.monotonic())))
    except cb.NonJuge as erreur:
        print(erreur)
        return 2
    toutes[cle] = apres
    memoire.parent.mkdir(parents=True, exist_ok=True)
    memoire.write_text(json.dumps(toutes, ensure_ascii=False, indent=1), encoding='utf-8')
    # Les branches prêtes d'abord : ce sont les seules qui demandent un geste.
    print('\n'.join(ligne for _, ligne in sorted(lignes, key=lambda x: not x[0])) or 'Rien de neuf.')
    return 0 if lignes else 3


if __name__ == '__main__':
    raise SystemExit(main())

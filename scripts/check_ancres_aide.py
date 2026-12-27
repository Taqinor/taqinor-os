#!/usr/bin/env python3
"""PEM8 — les ancres de la « Prise en main » existent à l'écran (contrat K9).

Chaque geste (``prise_en_main.py`` d'une app) nomme une ``ancre`` et un
``chemin``. Trois défauts font échouer : une ancre déclarée sans ``data-aide``
dans ``frontend/src`` (hors tests), un ``data-aide="geste-…"`` qu'aucun geste
ne déclare, un chemin qu'aucun ``module.config.jsx`` ne route.

Analyse statique, sans Django ni Docker : les déclarations sont lues par leur
arbre syntaxique, jamais importées.
"""
import ast
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_ecrans_atteignables as cea  # noqa: E402 — après sys.path

ROOT = Path(__file__).resolve().parent.parent
ATTRIBUT = re.compile(r"""data-aide\s*=\s*(?:(["'])(.*?)\1|\{([^{}]*)\})""")
CHEMIN = re.compile(r"""\bpath\s*:\s*(["'])([^"'\n]+)\1""")


def _valeur(noeud, env):
    """Évalue une expression d'une déclaration (textes, f-strings, ``**``)."""
    return eval(compile(ast.Expression(noeud), '<geste>', 'eval'),
                {'__builtins__': {}}, env)


def _arguments(appel, env):
    """Arguments nommés lisibles ; les fonctions (``lire=…``) sont ignorées."""
    champs = {}
    for mot in appel.keywords:
        try:
            valeur = _valeur(mot.value, env)
        except Exception:
            continue
        champs.update(valeur if mot.arg is None else {mot.arg: valeur})
    return champs


def _nom(noeud):
    return getattr(getattr(noeud, 'func', None), 'id', None)


def _champs(appel, fonctions, env):
    """Champs d'un geste : déclaré en direct ou par une fonction du fichier."""
    if _nom(appel) == 'GestePriseEnMain':
        return _arguments(appel, env)
    fonction = fonctions[_nom(appel)]
    signature = fonction.args
    positions = signature.args
    valeurs = dict(zip(
        [a.arg for a in positions[len(positions) - len(signature.defaults):]],
        [_valeur(d, env) for d in signature.defaults]))
    for parametre, argument in zip(positions, appel.args):
        try:
            valeurs[parametre.arg] = _valeur(argument, env)
        except Exception:
            continue
    nommes = _arguments(appel, env)
    valeurs.update(nommes)
    if signature.kwarg:
        valeurs[signature.kwarg.arg] = nommes
    interne = next(n for n in ast.walk(fonction)
                   if _nom(n) == 'GestePriseEnMain')
    return _arguments(interne, {**env, **valeurs})


def gestes_declares(fichier):
    """``[{cle, ancre, chemin}]`` de TOUS les gestes d'un fichier."""
    arbre = ast.parse(fichier.read_text(encoding='utf-8'))
    fonctions = {n.name: n for n in arbre.body
                 if isinstance(n, ast.FunctionDef)}
    env = {}
    for noeud in arbre.body:
        if isinstance(noeud, ast.Assign):
            try:
                env[noeud.targets[0].id] = _valeur(noeud.value, env)
            except Exception:
                continue
    [declarer] = [n for n in ast.walk(arbre) if _nom(n) == 'declarer']
    gestes = [_champs(a, fonctions, env) for a in declarer.args]
    return [{c: g[c] for c in ('cle', 'ancre', 'chemin')} for g in gestes]


def ancres_du_front(src):
    """``{ancre: fichier}`` des ``data-aide="geste-…"`` hors tests."""
    ancres = {}
    for fichier in sorted(src.rglob('*.[jt]s*')):
        if cea.est_test(fichier) or 'data-aide' not in fichier.read_text(
                encoding='utf-8', errors='replace'):
            continue
        code = cea.lire(fichier)[0]
        for attribut in ATTRIBUT.finditer(code):
            expression = attribut.group(3)
            if expression is None:
                noms = [attribut.group(2)]
            else:
                noms = re.findall(r"""["'`](geste-[\w-]+)["'`]""", expression)
                if '`geste-${' in code:  # ancre('noter-appel')
                    noms += [f'geste-{cle}' for cle in re.findall(
                        r"""\bancre\(\s*["']([\w-]+)["']""", expression)]
            for nom in noms:
                if nom.startswith('geste-'):
                    ancres.setdefault(nom, fichier)
    return ancres


def verifier(racine=ROOT):
    """``(nombre de gestes lus, messages d'échec)``."""
    src, erreurs, gestes = racine / 'frontend' / 'src', [], []
    for fichier in sorted(
            racine.glob('backend/django_core/**/prise_en_main.py')):
        ou = fichier.relative_to(racine).as_posix()
        try:
            gestes += [(ou, g) for g in gestes_declares(fichier)]
        except Exception as exc:
            erreurs.append(
                f'{ou} : déclaration illisible ({exc!r}). Écrivez '
                '`GESTES = declarer(…)` avec cle, ancre et chemin en texte.')
    chemins = {
        trouve.group(2)
        for config in src.glob('features/*/module.config.jsx')
        for trouve in CHEMIN.finditer(cea.lire(config)[0])}
    ancres = ancres_du_front(src)
    for ou, geste in gestes:
        if geste['ancre'] not in ancres:
            erreurs.append(
                f"{ou} : ancre absente « {geste['ancre']} » (geste "
                f"{geste['cle']}). Posez data-aide=\"{geste['ancre']}\" sur "
                "l'élément à toucher, ou corrigez `ancre`.")
        if geste['chemin'] not in chemins:
            erreurs.append(
                f"{ou} : chemin inconnu « {geste['chemin']} » (geste "
                f"{geste['cle']}). Aucun module.config.jsx ne le route.")
    declarees = {geste['ancre'] for _, geste in gestes}
    for ancre in sorted(set(ancres) - declarees):
        erreurs.append(
            f'{ancres[ancre].relative_to(racine).as_posix()} : ancre jamais '
            f'déclarée « {ancre} ». Ajoutez un geste dans '
            '`apps/<app>/prise_en_main.py`, ou retirez le data-aide.')
    if not gestes:
        erreurs.append('Aucun geste lu : la garde ne vérifie rien.')
    return len(gestes), erreurs


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    nombre, erreurs = verifier()
    for erreur in erreurs:
        print(f'  - {erreur}')
    print(f'check_ancres_aide : {nombre} geste(s), {len(erreurs)} défaut(s).')
    return 1 if erreurs else 0


if __name__ == '__main__':
    sys.exit(main())

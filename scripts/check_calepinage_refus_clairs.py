#!/usr/bin/env python3
"""GARDE CI (stage-names) — ACAL2062 : un refus du calepinage se dit en clair.

Règle du fondateur (D-ACAL-228, 06/12/2026) : quand l'ERP refuse une saisie dans
le calepinage, l'écran dit en français ce qui ne va pas et dans quel champ,
JAMAIS un numéro d'erreur ni un nom technique.

La garde lit, par l'arbre syntaxique, les littéraux de MESSAGE de chaque classe
de refus d'`apps/calepinage` (hors tests et migrations) :

  modele       `ValidationError(...)` de `models*.py`
  serialiseur  `ValidationError(...)` de `serializers*.py`
  vue          `ValidationError(...)` et `Response(..., status=400/409)` de `views*`
  service      toute exception levée avec un texte (`raise X("...")`) ailleurs

et échoue, en nommant fichier et message, dès qu'un message porte :
  - un numéro d'erreur (« erreur 409 », « (400) ») ;
  - un code en majuscules (« E_PLAGE ») ;
  - un identifiant en snake_case (« plafond_kw », « soc_arret_pct »).

Ne sont pas des messages : les clés d'un dictionnaire (noms de champ lus par le
code), les valeurs des clés machine (`code`, `champ`, `champs`, `field`,
`type`), l'argument nommé `code=` / `champ=`.

Passif gelé : `scripts/refus_calepinage_allow.txt` (clés
`fichier::classe::message`, espaces en `_`), ne peut que RÉTRÉCIR (`--write-baseline` refuse
d'ajouter) ; une clé morte fait échouer la garde.

Usage :
    python scripts/check_calepinage_refus_clairs.py [--write-baseline]
"""
from __future__ import annotations

import argparse
import ast
import re
import sys
from pathlib import Path
TYPE_DE_CLE = "par_symbole"  # AMET100 — cle de contenu `fichier::classe::message` (jamais un numero de ligne)

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _cliquet  # noqa: E402 — après sys.path/setup() (D-ENF22)

ROOT = Path(__file__).resolve().parent.parent
APP = Path("backend") / "django_core" / "apps" / "calepinage"
BASELINE = ROOT / "scripts" / "refus_calepinage_allow.txt"
ENTETE = (
    "# Base de reference de check_calepinage_refus_clairs.py (ACAL2062).\n"
    "# `fichier::classe::message` = message de refus du calepinage qui porte un\n"
    "# numero d'erreur, un code en majuscules ou un identifiant technique.\n"
    "# DETTE : ne peut que RETRECIR (--write-baseline refuse d'ajouter).\n"
)
CLES_MACHINE = {"code", "champ", "champs", "field", "fields", "type", "cle"}
STATUTS_REFUS = {"400", "409", "HTTP_400_BAD_REQUEST", "HTTP_409_CONFLICT"}
MOTIFS = (
    # « erreur 409 », « (400) », « HTTP 409 » — jamais un nombre de métier (« 400 m de long »).
    ("numéro d'erreur", re.compile(
        r"(?i)\b(?:erreur|code|http|statut|status)\b[^.]{0,20}?\b(?:400|409)\b|\((?:400|409)\)")),
    ("code en majuscules", re.compile(r"\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b")),
    ("identifiant technique", re.compile(r"\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b")),
)


#: clé de dette -> message lu (une clé ne porte ni espace ni « # » : `_cliquet` coupe au premier espace).
MESSAGES: dict = {}


def _est_test(p: Path) -> bool:
    return ("tests" in p.parts or "migrations" in p.parts
            or p.name.startswith(("test_", "tests_")) or p.name == "tests.py")


def classe_du_fichier(rel: Path) -> str:
    """La classe de refus d'un fichier, d'après sa place dans l'application."""
    morceaux = rel.parts
    if "views" in morceaux or rel.name.startswith("views"):
        return "vue"
    if rel.name.startswith("serializers"):
        return "serialiseur"
    if rel.name.startswith("models") or "models" in morceaux:
        return "modele"
    return "service"


def _textes(noeud) -> list:
    """Les littéraux de texte d'une expression de message (gabarits compris)."""
    if isinstance(noeud, ast.Constant):
        return [noeud.value] if isinstance(noeud.value, str) else []
    if isinstance(noeud, ast.JoinedStr):
        return ["".join(v.value for v in noeud.values
                        if isinstance(v, ast.Constant) and isinstance(v.value, str))]
    if isinstance(noeud, ast.BinOp):
        if isinstance(noeud.op, ast.Mod):  # "texte %s" % valeurs : le gabarit seul
            return _textes(noeud.left)
        gauche, droite = _textes(noeud.left), _textes(noeud.right)
        return ["".join(gauche + droite)] if gauche or droite else []
    if isinstance(noeud, ast.Call):  # _("texte"), "texte {}".format(...)
        if isinstance(noeud.func, ast.Attribute) and noeud.func.attr == "format":
            return _textes(noeud.func.value)
        if isinstance(noeud.func, ast.Name) and noeud.func.id in ("_", "gettext", "gettext_lazy", "str"):
            return [t for a in noeud.args for t in _textes(a)]
        return []
    if isinstance(noeud, ast.Dict):
        trouves = []
        for cle, valeur in zip(noeud.keys, noeud.values):
            if isinstance(cle, ast.Constant) and cle.value in CLES_MACHINE:
                continue
            trouves += _textes(valeur)
        return trouves
    if isinstance(noeud, (ast.List, ast.Tuple)):
        return [t for e in noeud.elts for t in _textes(e)]
    return []


def _nom(fonction) -> str:
    return getattr(fonction, "id", None) or getattr(fonction, "attr", "") or ""


def _statut_de_refus(appel: ast.Call) -> bool:
    for kw in appel.keywords:
        if kw.arg == "status":
            v = kw.value
            return str(getattr(v, "attr", None) or getattr(v, "id", None) or getattr(v, "value", "")) in STATUTS_REFUS
    return False


def _textes_de_variable(fonction, nom: str) -> list:
    """Les textes rangés dans la variable `nom` d'une fonction avant d'être levée ou rendue :
    `nom = {...}`, `nom['champ'] = "..."`, `nom.append("...")`, `nom.update({...})`."""
    trouves = []
    for n in ast.walk(fonction):
        if isinstance(n, ast.Assign):
            for cible in n.targets:
                racine = cible.value if isinstance(cible, ast.Subscript) else cible
                if isinstance(racine, ast.Name) and racine.id == nom:
                    trouves += _textes(n.value)
        elif (isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in ("append", "update")
              and nom in {m.id for m in ast.walk(n.func.value) if isinstance(m, ast.Name)}):
            trouves += [t for a in n.args for t in _textes(a)]
    return trouves


def noms_d_exceptions(sources) -> set:
    """Les exceptions nommées de l'app : toute classe levée (`raise X(...)`) et toute classe qui hérite d'une
    exception, même construite sans `raise` (`refus.append(StrategieInvalide(...))`, levée ailleurs)."""
    noms, classes = set(), {}
    for source in sources:
        for n in ast.walk(ast.parse(source)):
            if isinstance(n, ast.Raise) and isinstance(n.exc, ast.Call):
                noms.add(_nom(n.exc.func))
            elif isinstance(n, ast.ClassDef):
                classes[n.name] = {_nom(b) for b in n.bases}
    noms.discard("")
    change = True
    while change:
        change = False
        for nom, bases in classes.items():
            if nom not in noms and any(b in noms or b.endswith(("Error", "Exception")) for b in bases):
                noms.add(nom)
                change = True
    return noms


def messages_du_fichier(source: str, classe: str, exceptions=frozenset()) -> list:
    """Les messages de refus d'un fichier : `ValidationError(...)`, `Response(...,
    status=400/409)` (vues) et, dans un service, toute exception levée avec un texte ou toute
    exception nommée de l'app construite (rangée dans une liste avant d'être levée) ;
    un argument qui est une variable de la fonction est suivi jusqu'à ses textes."""
    trouves = []
    arbre = ast.parse(source)
    leves = {id(n.exc) for n in ast.walk(arbre) if isinstance(n, ast.Raise) and isinstance(n.exc, ast.Call)}
    portees = [f for f in ast.walk(arbre) if isinstance(f, (ast.FunctionDef, ast.AsyncFunctionDef))] or [arbre]
    vus = set()
    for portee in portees:
        for noeud in ast.walk(portee):
            if not isinstance(noeud, ast.Call) or id(noeud) in vus:
                continue
            nom = _nom(noeud.func)
            if not (nom == "ValidationError" or (nom == "Response" and _statut_de_refus(noeud))
                    or id(noeud) in leves or (classe == "service" and nom in exceptions)):
                continue
            vus.add(id(noeud))
            nommes = [kw.value for kw in noeud.keywords if kw.arg in ("detail", "message", "data")]
            for arg in list(noeud.args) + nommes:
                trouves += (_textes_de_variable(portee, arg.id) if isinstance(arg, ast.Name) else _textes(arg))
    # Un texte d'un seul mot (« nombre_modules », « saisies.raccordement ») est le NOM du champ passé à
    # l'exception, lu par le code : pas un message.
    return [" ".join(t.split()) for t in trouves if len(t.split()) > 1]


def faute(message: str):
    """Le premier motif technique d'un message (`(nom, extrait)`), ou `None`."""
    for nom, motif in MOTIFS:
        trouve = motif.search(message)
        if trouve:
            return nom, trouve.group(0)
    return None


def analyser(root: Path = ROOT) -> tuple:
    """(ensemble de dettes `fichier::classe::message`, nombre de sources lues,
    nombre de messages lus par classe)."""
    dettes, n, lus = set(), 0, {}
    base = root / APP
    sources = {}
    for p in sorted(base.rglob("*.py")) if base.is_dir() else ():
        rel = p.relative_to(base)
        if _est_test(rel):
            continue
        try:
            sources[rel] = p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
    exceptions = noms_d_exceptions(sources.values())
    for rel, source in sources.items():
        n += 1
        classe = classe_du_fichier(rel)
        for message in messages_du_fichier(source, classe, exceptions):
            lus[classe] = lus.get(classe, 0) + 1
            if faute(message):
                cle = f"{rel.as_posix()}::{classe}::" + "_".join(message[:160].replace("#", "").split())
                MESSAGES[cle] = message
                dettes.add(cle)
    return dettes, n, lus


def decrire(cle: str) -> str:
    fichier, classe, message = cle.split("::", 2)
    message = MESSAGES.get(cle, message)
    nom, extrait = faute(message) or ("nom technique", "")
    return (f"{fichier} ({classe}) — le refus « {message} » porte un {nom} (« {extrait} ») : "
            "dites en français ce qui ne va pas et dans quel champ, en mots de métier.")


def verifier(dettes: set, base: set) -> list:
    return _cliquet.comparer(dettes, base, nom_fichier="refus_calepinage_allow.txt", decrire=decrire)


def main(argv=None) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--write-baseline", action="store_true")
    ap.add_argument("--autoriser-croissance", action="store_true")
    args = ap.parse_args(argv)
    dettes, n, lus = analyser()
    compte = ", ".join(f"{c} {lus[c]}" for c in sorted(lus)) or "aucun"
    if args.write_baseline:
        try:
            _cliquet.ecrire(BASELINE, dettes, ENTETE, "ACAL2062 dette du jour",
                            autoriser_croissance=args.autoriser_croissance)
        except ValueError as exc:
            print("REFUS : " + str(exc))
            return 1
        print(f"Base réécrite ({len(dettes)} entrée(s)).")
        return 0
    erreurs = verifier(dettes, _cliquet.charger(BASELINE))
    if erreurs:
        print(f"check_calepinage_refus_clairs: ÉCHEC ({n} source(s) lue(s) ; messages lus : {compte})")
        for e in erreurs:
            print("  - " + e)
        return 1
    print(f"check_calepinage_refus_clairs: OK — {n} source(s) lue(s), messages lus : {compte} ; "
          f"{len(dettes)} dette(s) gelée(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())

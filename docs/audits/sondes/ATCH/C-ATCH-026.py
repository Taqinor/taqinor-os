# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-026 — plafond « 10 nouveaux projets par envoi » (regles.md §1.7, 400 `{"texte":["10 nouveaux projets au plus
par envoi."]}`) jamais appliqué. Exécute les VRAIES `erreurs_limites` et `decouper_collage`
(apps/taches/saisie/collage.py), module pur importé tel quel, sur 15 lignes « Tâche i #ProjetI » ; puis parcourt par
`ast` TOUT le code non-test de apps/taches pour lister les lectures de `MAX_NOUVEAUX_PROJETS` / `MESSAGE_TROP_DE_PROJETS`
(hors leur définition). Le POST réel (`serializers/saisie.py::valider_lignes`, `services/creation.py::_nouveau_projet`)
n'est pas rejoué (Django requis) : sa preuve est cette absence de lecture. Mutant : `erreurs_limites` qui compte les
`projets_nouveaux` de l'aperçu et rend le message au-delà de 10 → repro False."""
SONDE = {"constat": "C-ATCH-026", "sha": "2c98fd0df",
         "attendu": "15 nouveaux projets dans un envoi : erreurs_limites {} et projets_nouveaux 15 ; aucune lecture de "
                    "MAX_NOUVEAUX_PROJETS ni de MESSAGE_TROP_DE_PROJETS hors collage.py l. 20/30"}
import ast, json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.collage import decouper_collage, erreurs_limites, MAX_NOUVEAUX_PROJETS

NOMS = {"MAX_NOUVEAUX_PROJETS", "MESSAGE_TROP_DE_PROJETS"}


def lectures():
    trouve = []
    for f in APP.rglob("*.py"):
        if "tests" in f.parts or "migrations" in f.parts:
            continue
        for n in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
            nom = n.id if isinstance(n, ast.Name) else n.attr if isinstance(n, ast.Attribute) else (
                n.name if isinstance(n, ast.alias) else None)
            if nom in NOMS and not (isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)):
                trouve.append(f"{f.relative_to(RACINE).as_posix()}:{getattr(n, 'lineno', '?')}:{nom}")
    return trouve


def sonde():
    texte = "\n".join(f"Tâche {i} #Projet{i}" for i in range(15))
    apercu = decouper_collage(texte, date(2026, 12, 5), time(10, 0))
    lim = erreurs_limites(texte)
    lus = lectures()
    repro = lim == {} and len(apercu["projets_nouveaux"]) > MAX_NOUVEAUX_PROJETS and not lus
    return {"repro": repro, "observe": {"methode": "rejeu+ast", "plafond": MAX_NOUVEAUX_PROJETS,
            "erreurs_limites": lim, "projets_nouveaux": len(apercu["projets_nouveaux"]),
            "lectures_du_plafond_hors_definition": lus}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

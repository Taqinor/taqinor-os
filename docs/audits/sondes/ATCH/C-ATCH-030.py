# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-030 — « Planifier le projet », mode `plan` : une liste à tirets sous une étape s'imbrique sous sa 1re ligne
(« - » sous une tâche = sous-tâche, regles.md §1.10 lu à la lettre). Exécute la VRAIE `decouper_plan`
(apps/taches/saisie/plan.py, `_ajouter_ligne`), module pur importé tel quel. Témoin : mode `etapes`. Mutant :
`_ajouter_ligne` qui ne fait une sous-tâche d'un « - » que si la tâche précédente n'avait pas elle-même de tiret →
2 tâches, repro False."""
SONDE = {"constat": "C-ATCH-030", "sha": "2c98fd0df",
         "attendu": "decouper_plan('Achats:\n- Panneaux\n- Onduleur', mode='plan') → 1 tâche « Panneaux » avec sous-tâche « Onduleur » (attendu 2 tâches)"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.plan import decouper_plan


def sonde():
    plan = decouper_plan("Achats:\n- Panneaux\n- Onduleur", mode="plan")
    etapes = decouper_plan("Achats\n- Panneaux\n- Onduleur", mode="etapes")
    taches = plan["sections"][0]["taches"] if "sections" in plan else plan
    repro = isinstance(taches, list) and len(taches) == 1 and taches[0]["sous_taches"] == ["Onduleur"]
    return {"repro": repro, "observe": {"methode": "rejeu", "mode_plan": plan, "temoin_mode_etapes": etapes}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

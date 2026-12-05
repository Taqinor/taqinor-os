# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-029 — « première ligne = projet » (regles.md §1.10.5, A14-M9) : la 1re ligne d'une liste simple sans jeton est
proposée comme projet commun, cochée, et n'est plus une tâche. Exécute la VRAIE `decouper_collage`
(apps/taches/saisie/collage.py, `projet_premiere_ligne`), module pur importé tel quel. Mutant : exiger un signe de titre
(« : », majuscules, ligne vide après) → 3 tâches, repro False."""
SONDE = {"constat": "C-ATCH-029", "sha": "2c98fd0df",
         "attendu": "« Appeler Ali / Envoyer devis Benali / Payer CNSS » → 2 tâches + « Nouveau projet : Appeler Ali »"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.collage import decouper_collage
J = date(2026, 12, 5)


def sonde():
    res = decouper_collage("Appeler Ali\nEnvoyer devis Benali\nPayer CNSS", J, time(10, 0))
    titres = [l["titre"] for l in res["lignes"]]
    communs = [{"nom": c["nom"], "source": c.get("source"), "nouveau": c["nouveau"]} for c in res["projets_communs"]]
    repro = "Appeler Ali" not in titres and any(c["nom"] == "Appeler Ali" for c in communs)
    return {"repro": repro, "observe": {"methode": "rejeu", "taches": titres, "projets_communs": communs}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

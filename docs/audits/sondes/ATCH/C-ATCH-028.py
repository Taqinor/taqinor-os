# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-028 — doublons du collage : même titre = doublon, quels que soient le projet et la date (regles.md §1.10.8,
clé `cle_nom(titre)` seule). Exécute la VRAIE `decouper_collage` (apps/taches/saisie/collage.py, `marquer_doublons`),
module pur importé tel quel. J = sam. 05/12/2026. Mutant : clé de doublon = (cle_nom(titre), projet, jour_prevu) →
lignes de « Chantier Sami » cochées, repro False."""
SONDE = {"constat": "C-ATCH-028", "sha": "2c98fd0df",
         "attendu": "les 2 lignes du groupe « Chantier Sami » (autre projet, autre jour) décochées comme doublons de « Chantier Benali » ; une tâche ouverte d'un autre projet décoche aussi « Commander panneaux #Sami »"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.collage import decouper_collage
J = date(2026, 12, 5)


def sonde():
    txt = "Chantier Benali:\n- Commander panneaux\n- Appeler Ali lundi\nChantier Sami:\n- Commander panneaux\n- Appeler Ali jeudi"
    lignes = [{"titre": l["titre"], "projet": (l["champs"].get("nouveau_projet") or {}).get("nom"),
               "jour": str(l["champs"].get("jour_prevu")), "cochee": l["cochee"], "doublon_de_ligne": l["doublon_de_ligne"]}
              for l in decouper_collage(txt, J, time(10, 0))["lignes"]]
    ouv = decouper_collage("Commander panneaux #Sami", J, time(10, 0), taches_ouvertes=[(7, "Commander panneaux")])["lignes"][0]
    sami = [l for l in lignes if l["projet"] == "Chantier Sami"]
    repro = len(sami) == 2 and not any(l["cochee"] for l in sami) and ouv["doublon_de"] == 7
    return {"repro": repro, "observe": {"methode": "rejeu", "lignes": lignes,
            "tache_ouverte_autre_projet": {"doublon_de": ouv["doublon_de"], "cochee": ouv["cochee"]}}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

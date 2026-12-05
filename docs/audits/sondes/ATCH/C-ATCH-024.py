# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-024 — « à 8h du soir » : « soir » précédé de « du » n'est pas lu (règle §1.4 « Réunion du matin »), « 8h »
est lu seul → 08:00 du matin, le lendemain (heure passée) ; « du soir » reste dans le titre. Porte capture (Siri).
Exécute la VRAIE `analyser` (apps/taches/saisie/analyseur.py, grammaire `_AVANT_MOMENT_NON_LU`/`_moment_nu_lu`),
module pur importé tel quel. Repère J = sam. 05/12/2026 10:00. Témoin : « ce soir à 8h » → 20:00. Mutant :
`_AVANT_MOMENT_NON_LU` sans « du » quand une heure précède immédiatement → 20:00 / 21:00, repro False."""
SONDE = {"constat": "C-ATCH-024", "sha": "2c98fd0df",
         "attendu": "« Rappeler Karim à 8h du soir » (capture) → heure 08:00, moment matin, jour_prevu 06/12 ; "
                    "« Dîner 9h du soir » → 09:00 ; attendu 20:00 / 21:00"}
import json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie import analyseur

J, H = date(2026, 12, 5), time(10, 0)
CAS = [("Rappeler Karim à 8h du soir", "20:00"), ("Dîner 9h du soir", "21:00"), ("Call Karim at 8 in the evening", "20:00")]
TEMOIN = ("Rappeler Karim ce soir à 8h", "20:00")


def lire(texte):
    r = analyseur.analyser(texte, J, H, porte="capture")
    return {"titre": r.titre, "heure": str(r.champs.get("heure_debut"))[:5], "moment": r.champs.get("moment"),
            "jour_prevu": str(r.champs.get("jour_prevu")), "alertes": list(r.alertes)}


def sonde():
    obs = [dict(texte=t, attendu=a, **lire(t)) for t, a in CAS]
    temoin = lire(TEMOIN[0])
    repro = all(o["heure"] != o["attendu"] for o in obs[:2]) and temoin["heure"] == TEMOIN[1]
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "cas": obs, "temoin_ce_soir": temoin}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

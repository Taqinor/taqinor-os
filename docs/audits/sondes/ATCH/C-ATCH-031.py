# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-031 — la nuit : « ce soir à 1h » = 13:00 (soir ajoute 12 h à 1-11, regles.md §1.4), « ce soir à 0h30 » =
aujourd'hui 00:30 déjà passé, « minuit » non lu. Exécute la VRAIE `analyser` (apps/taches/saisie/analyseur.py,
`_heure_avec_moment`, `_jour_de_l_heure`), module pur importé tel quel. J = sam. 05/12/2026 10:00. Témoin : « ce soir
à 9h » → 21:00. Mutant : « soir » + heure 0-4 → lendemain à cette heure → 01:00 / 00:30 le 06/12, repro False."""
SONDE = {"constat": "C-ATCH-031", "sha": "2c98fd0df",
         "attendu": "« Sauvegarde ce soir à 1h » → 13:00 le 05/12 ; « … ce soir à 0h30 » → 00:30 le 05/12 + heure_passee ; « Envoyer à minuit » : rien lu"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.analyseur import analyser
J = date(2026, 12, 5)


def lire(t):
    r = analyser(t, J, time(10, 0))
    return {"titre": r.titre, "heure": str(r.champs.get("heure_debut"))[:5], "jour_prevu": str(r.champs.get("jour_prevu")),
            "moment": r.champs.get("moment"), "alertes": list(r.alertes)}


def sonde():
    un, demi, minuit, temoin = (lire("Sauvegarde ce soir à 1h"), lire("Sauvegarde ce soir à 0h30"),
                                lire("Envoyer à minuit"), lire("Sauvegarde ce soir à 9h"))
    repro = un["heure"] == "13:00" and demi["jour_prevu"] == str(J) and "heure_passee" in demi["alertes"] \
        and minuit["heure"] == "None" and temoin["heure"] == "21:00"
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "ce_soir_1h": un, "ce_soir_0h30": demi,
            "minuit": minuit, "temoin_ce_soir_9h": temoin, "attendu": {"1h": "01:00 le 06/12", "0h30": "00:30 le 06/12"}}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

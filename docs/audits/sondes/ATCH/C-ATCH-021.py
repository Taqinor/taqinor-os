# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-021 — « le 1er de chaque mois » : récurrence mensuelle posée au quantième du jour de saisie, sans alerte.
Exécute la VRAIE `analyser` (apps/taches/saisie/analyseur.py : motif `rec_mensuel`, `_jour_du_mois_ecrit`) et la VRAIE
`prochaine_occurrence` (apps/taches/moteur/recurrence.py), modules purs importés tels quels. Repère J = sam.
05/12/2026 10:00. Témoin : « chaque mois le 1er » (forme de la grammaire) rend bien jour_du_mois 1. Mutant :
`_jour_du_mois_ecrit` qui lit aussi un quantième écrit AVANT « de chaque mois » → 1 / 10, repro False."""
SONDE = {"constat": "C-ATCH-021", "sha": "2c98fd0df",
         "attendu": "« Payer loyer le 1er de chaque mois » → mensuel jour_du_mois 5 (jour de saisie), 1re occurrence "
                    "05/12, suivante 05/01 ; titre « Payer loyer le 1er de », aucune alerte ; idem « le 10 de chaque "
                    "mois » et « on the 1st of every month »"}
import json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie import analyseur
from apps.taches.moteur import recurrence

J, H = date(2026, 12, 5), time(10, 0)
CAS = [("Payer loyer le 1er de chaque mois", 1), ("Payer CNSS le 10 de chaque mois", 10),
       ("Pay rent on the 1st of every month", 1)]
TEMOIN = ("Payer loyer chaque mois le 1er", 1)


def lire(texte):
    r = analyseur.analyser(texte, J, H)
    regle = r.champs.get("recurrence") or {}
    out = {"titre": r.titre, "jour_prevu": str(r.champs.get("jour_prevu")), "alertes": list(r.alertes),
           "jour_du_mois": regle.get("jour_du_mois"), "frequence": regle.get("frequence")}
    if regle.get("frequence") == "mensuel":
        pure = recurrence.RegleRecurrencePure("mensuel", J, jour_du_mois=regle.get("jour_du_mois"))
        prem = recurrence.premiere_occurrence(pure)
        out["suivante"] = str(recurrence.prochaine_occurrence(pure, prem, prem))
    return out


def sonde():
    obs = [dict(texte=t, attendu=a, **lire(t)) for t, a in CAS]
    temoin = lire(TEMOIN[0])
    repro = (all(o["jour_du_mois"] == J.day and o["jour_du_mois"] != o["attendu"] and not o["alertes"] for o in obs)
             and temoin["jour_du_mois"] == TEMOIN[1])
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "cas": obs, "temoin_grammaire": temoin}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

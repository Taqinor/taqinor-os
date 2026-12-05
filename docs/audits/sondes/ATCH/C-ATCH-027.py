# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-027 — récurrence avec date de départ dite (« chaque année le 15 mars », « chaque lundi à partir du 4 janvier ») :
la date est jetée (regles.md §1.6.1 : la récurrence prime, le jeton jour reste texte + `deux_jour`), départ = J.
Exécute la VRAIE `analyser` (apps/taches/saisie/analyseur.py, `_ecarter_jours_si_recurrence`), module pur importé tel
quel. J = sam. 05/12/2026. Mutant : `_ecarter_jours_si_recurrence` qui reprend la date écartée comme `date_debut` →
annuel départ 15/03/2027, repro False."""
SONDE = {"constat": "C-ATCH-027", "sha": "2c98fd0df",
         "attendu": "annuel « le 15 mars » → date_debut et jour_prevu 05/12/2026, titre « Anniversaire Karim le 15 mars », deux_jour ; hebdo « à partir du 4 janvier » → départ 07/12"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.analyseur import analyser
J = date(2026, 12, 5)


def lire(t):
    r = analyser(t, J, time(10, 0))
    rec = r.champs.get("recurrence") or {}
    return {"titre": r.titre, "frequence": rec.get("frequence"), "date_debut": str(rec.get("date_debut")),
            "jour_prevu": str(r.champs.get("jour_prevu")), "alertes": list(r.alertes)}


def sonde():
    an = lire("Anniversaire Karim chaque année le 15 mars")
    heb = lire("Rapport chaque lundi à partir du 4 janvier")
    repro = an["frequence"] == "annuel" and an["jour_prevu"] == str(J) and "deux_jour" in an["alertes"] \
        and heb["jour_prevu"] == "2026-12-07"
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "annuel": an, "hebdo": heb,
            "attendu": {"annuel": "2027-03-15", "hebdo": "2027-01-04"}}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

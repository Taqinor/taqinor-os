# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-032 — décaler un projet en arrière : la rectification vers un jour ouvré va toujours VERS L'AVANT
(`_decale` = prochain_ouvre(d + Δ)), deux tâches successives finissent le même jour. Exécute la VRAIE `decaler`
(apps/taches/moteur/decalage.py), module pur importé tel quel, objets bouchonnés. J = sam. 05/12/2026, Δ = −1.
Mutant : Δ < 0 → précédent jour ouvré → lun. 07/12 → ven. 04/12 (refusé, avant J) et mar. 08/12 → lun. 07/12 : ordre
gardé, repro False."""
SONDE = {"constat": "C-ATCH-032", "sha": "2c98fd0df",
         "attendu": "Δ=−1 : lun. 07/12 → dim. 06/12 → rectifié lun. 07/12 (inchangé) ; mar. 08/12 → lun. 07/12 : les deux tâches le même jour"}
import json, pathlib, sys
from datetime import date, time, timedelta
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from types import SimpleNamespace as NS
from apps.taches.moteur.decalage import decaler


def prochain(d):
    while d.weekday() >= 5:
        d += timedelta(days=1)
    return d


def sonde():
    proj = NS(id=1, date_debut=None, echeance=date(2026, 12, 11))
    t1 = NS(id=11, statut="a_faire", jour_prevu=date(2026, 12, 7), echeance=None)
    t2 = NS(id=12, statut="a_faire", jour_prevu=date(2026, 12, 8), echeance=None)
    r = decaler(-1, date(2026, 12, 5), proj, [], [t1, t2], prochain)
    apres = {c["id"]: c["apres"] for c in r.changements if c["objet"] == "tache" and c["champ"] == "jour_prevu"}
    j1 = apres.get(11, "2026-12-07")
    j2 = apres.get(12, "2026-12-08")
    repro = j1 == j2 == "2026-12-07"
    return {"repro": repro, "observe": {"methode": "rejeu", "changements": r.changements, "refus": r.refus,
            "t1_lun_07": j1, "t2_mar_08": j2}}

if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-022 — « tous les 2 jours ouvrés » (mode calendrier) : l'intervalle est stocké et affiché mais ignoré.
Exécute les VRAIES `analyser` (apps/taches/saisie/analyseur.py, motif `rec_jours_ouvres`), `premiere_occurrence`,
`prochaine_occurrence` et `libelle_regle` (apps/taches/moteur/recurrence.py, `_jours_ouvres`), modules purs importés
tels quels. Témoin : le même N en mode `apres_fait` est respecté (cas B17 de regles.md §2). Mutant : `_jours_ouvres`
qui saute N-1 jours ouvrés depuis `date_debut` → suivante mer. 25/11, repro False."""
SONDE = {"constat": "C-ATCH-022", "sha": "2c98fd0df",
         "attendu": "saisie acceptée avec intervalle 2 ; libellé « tous les 2 jours travaillés » ; occurrence lun. "
                    "23/11 faite le 23/11 → suivante mar. 24/11 (chaque jour ouvré) au lieu de mer. 25/11"}
import json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie import analyseur
from apps.taches.moteur import recurrence as R

LUN = date(2026, 11, 23)


def sonde():
    lu = analyseur.analyser("Arroser tous les 2 jours ouvrés", LUN, time(8, 0))
    regle_lue = lu.champs.get("recurrence") or {}
    regle = R.RegleRecurrencePure("jours_ouvres", LUN, intervalle=2)
    serie, occ = [], LUN
    for _ in range(4):
        serie.append(str(occ))
        occ = R.prochaine_occurrence(regle, occ, occ)
    apres_fait = R.prochaine_occurrence(
        R.RegleRecurrencePure("jours_ouvres", date(2026, 11, 17), intervalle=2, mode="apres_fait"),
        None, date(2026, 11, 17), fait_le=date(2026, 11, 17))
    repro = (regle_lue.get("intervalle") == 2 and serie[1] == "2026-11-24"
             and "2" in R.libelle_regle(regle) and str(apres_fait) == "2026-11-19")
    return {"repro": repro, "observe": {"methode": "rejeu", "saisie": {"titre": lu.titre, "regle": regle_lue},
            "libelle": R.libelle_regle(regle), "serie_calendrier_depuis_lun_23_11": serie,
            "attendu_serie": ["2026-11-23", "2026-11-25", "2026-11-27", "2026-12-01"],
            "temoin_apres_fait_17_11": str(apres_fait)}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-020 — « mardi 15 décembre » : le jour de semaine gagne sur la date qui le suit (porte capture = Siri).
Exécute la VRAIE `analyser` (apps/taches/saisie/analyseur.py → grammaire.choisir) et la VRAIE `format_jour`
(apps/taches/moteur/gabarits.py, phrase lue par Siri), modules purs importés tels quels depuis le source (bibliothèque
standard seulement). Repère J = sam. 05/12/2026 10:00. Mutant : `grammaire.choisir` qui, quand un jeton `jour` de
semaine est suivi d'une date (espaces seulement entre eux), garde la date → jour_prevu 15/12, repro False."""
SONDE = {"constat": "C-ATCH-020", "sha": "2c98fd0df",
         "attendu": "analyser('Réunion avec Karim mardi 15 décembre à 10h', porte='capture') rend jour_prevu "
                    "2026-12-08 (mardi suivant) au lieu de 2026-12-15, la date restant dans le titre ; Siri lit "
                    "« mar. 8 » ; idem « le mardi 15/12 » et « Monday, Dec 14 »"}
import json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie import analyseur, grammaire
from apps.taches.moteur.gabarits import format_jour

J, H = date(2026, 12, 5), time(10, 0)
CAS = [("Réunion avec Karim mardi 15 décembre à 10h", "2026-12-15"),
       ("Rendez-vous le mardi 15/12", "2026-12-15"),
       ("Call Monday, Dec 14", "2026-12-14")]


def lire(texte):
    r = analyseur.analyser(texte, J, H, porte="capture")
    return {"titre": r.titre, "jour_prevu": str(r.champs.get("jour_prevu")), "heure": str(r.champs.get("heure_debut")),
            "alertes": list(r.alertes)}


def sonde():
    obs = [dict(texte=t, attendu=a, **lire(t)) for t, a in CAS]
    siri = format_jour(date.fromisoformat(obs[0]["jour_prevu"]), J, phrase=True)
    vrai_choisir = grammaire.choisir

    def choisir_mutant(cands):
        jours = sorted([c for c in cands if c.type == "jour"], key=lambda c: c.debut)
        ecartes = {id(a) for a, b in zip(jours, jours[1:]) if a.fin <= b.debut}
        return vrai_choisir([c for c in cands if id(c) not in ecartes])
    grammaire.choisir = choisir_mutant
    analyseur.choisir = choisir_mutant  # analyseur importe `choisir` par nom (l. 24)
    try:
        mutant = lire(CAS[0][0])
    finally:
        grammaire.choisir = analyseur.choisir = vrai_choisir
    repro = all(o["jour_prevu"] != o["attendu"] for o in obs) and mutant["jour_prevu"] == CAS[0][1]
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "cas": obs,
                                       "siri_jour_lu": siri, "mutant_date_gagne": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

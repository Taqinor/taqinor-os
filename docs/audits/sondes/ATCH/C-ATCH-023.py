# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-023 — collage d'un export de discussion WhatsApp : l'horodatage du message devient la date et l'heure de la
tâche, le jour écrit dans le message (« demain », « lundi ») est écarté, le titre garde « [, ] Reda: ».
Exécute la VRAIE `decouper_collage` (apps/taches/saisie/collage.py : `nettoyer_ligne`/`_retirer_prefixes` puis
`analyser`), module pur importé tel quel. Repère J = sam. 05/12/2026 10:00. Témoin : la même ligne sans préfixe.
Mutant : `_retirer_prefixes` qui ôte aussi « [jj/mm/aaaa, hh:mm] Nom: » et « jj/mm/aaaa hh:mm - Nom: » → jour_prevu
06/12 et 07/12, repro False."""
SONDE = {"constat": "C-ATCH-023", "sha": "2c98fd0df",
         "attendu": "« [05/12/2026, 09:14] Reda: appeler Karim demain » → jour_prevu 05/12, heure 09:14, alertes "
                    "deux_jour + heure_passee, titre « [, ] Reda: appeler Karim demain » ; format Android idem"}
import json, pathlib, sys
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.collage import decouper_collage

J, H = date(2026, 12, 5), time(10, 0)
EXPORT = ("[05/12/2026, 09:14] Reda: appeler Karim demain\n"
          "[05/12/2026, 09:15] Reda: envoyer devis lundi\n"
          "05/12/2026 09:16 - Reda: relancer banque demain")
TEMOIN = "appeler Karim demain\nenvoyer devis lundi\nrelancer banque demain"
ATTENDU = ["2026-12-06", "2026-12-07", "2026-12-06"]


def lignes(texte):
    res = decouper_collage(texte, J, H)
    return [{"titre": l["titre"], "jour_prevu": str(l["champs"].get("jour_prevu")),
             "heure": str(l["champs"].get("heure_debut")), "alertes": list(l["alertes"]), "cochee": l["cochee"]}
            for l in res["lignes"]], res["projets_communs"]


def sonde():
    obs, communs = lignes(EXPORT)
    temoin, communs_t = lignes(TEMOIN)
    jours = [o["jour_prevu"] for o in obs]
    repro = (all(j == str(J) for j in jours) and all("Reda:" in o["titre"] for o in obs)
             and [t["jour_prevu"] for t in temoin] == ATTENDU)
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "export": obs, "projets_communs": communs,
            "attendu_jours": ATTENDU, "temoin_sans_prefixe": temoin, "temoin_projets_communs": communs_t}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans Django, sans base)
"""C-ATCH-025 — texte en Unicode décomposé (NFD, copié de macOS/PDF) : dates, récurrences et doublons mal lus.
Exécute les VRAIES `analyser`, `normaliser`, `cle_nom` et `decouper_collage` (apps/taches/saisie/*.py), modules purs
importés tels quels. Repère J = sam. 05/12/2026 10:00. Témoin : les mêmes phrases en NFC. Mutant : `normaliser`
précédé de `unicodedata.normalize('NFC', texte)` (ou NFC à l'entrée des sérialiseurs) → NFD = NFC, repro False."""
SONDE = {"constat": "C-ATCH-025", "sha": "2c98fd0df",
         "attendu": "NFD « Relancer après-demain » → J+1 (06/12) au lieu de J+2 ; « Payer le 3 décembre » et "
                    "« Rapport chaque année » non lus ; cle_nom(NFC) != cle_nom(NFD) → doublon d'une tâche ouverte "
                    "non détecté"}
import json, pathlib, sys, unicodedata
from datetime import date, time
RACINE = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(RACINE / "backend/django_core"))
sys.dont_write_bytecode = True
from apps.taches.saisie.analyseur import analyser
from apps.taches.saisie.normalisation import cle_nom
from apps.taches.saisie.collage import decouper_collage

J, H = date(2026, 12, 5), time(10, 0)
PHRASES = ["Relancer après-demain", "Payer le 3 décembre", "Rapport chaque année", "Point chaque jour ouvré"]


def lire(texte):
    r = analyser(texte, J, H)
    rec = r.champs.get("recurrence") or {}
    return {"titre": r.titre, "jour_prevu": str(r.champs.get("jour_prevu")), "recurrence": rec.get("frequence")}


def sonde():
    cas = []
    for p in PHRASES:
        nfc, nfd = lire(p), lire(unicodedata.normalize("NFD", p))
        cas.append({"phrase": p, "nfc": nfc, "nfd": nfd, "differe": nfc != nfd})
    cle_egale = cle_nom("Réunions") == cle_nom(unicodedata.normalize("NFD", "Réunions"))
    dbl = decouper_collage(unicodedata.normalize("NFD", "Préparer réunion"), J, H,
                           taches_ouvertes=[(9, "Préparer réunion")])["lignes"][0]
    repro = all(c["differe"] for c in cas[:3]) and not cle_egale and dbl["doublon_de"] is None
    return {"repro": repro, "observe": {"methode": "rejeu", "J": str(J), "cas": cas, "cle_nom_nfc_egale_nfd": cle_egale,
            "doublon_nfd_vs_ouverte_nfc": {"doublon_de": dbl["doublon_de"], "cochee": dbl["cochee"]}}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=True, default=str))

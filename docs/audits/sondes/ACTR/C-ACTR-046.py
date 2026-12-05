# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-046 — le cadre de la société imprime « Émis électroniquement le <date_document> » ; `date_document` est
une section modifiable (validée seulement au format AAAA-MM-JJ) et la vraie date d'émission (`acte.emis_le`) n'est
imprimée nulle part : un acte émis le 5 décembre peut se dire « émis » le 1er janvier 2030 ou le 1er janvier 2020.
Exécute les VRAIS `gabarits._date_texte` (validation), `contenu._appliquer_communes` (application de la surcharge)
et `rendu.composants._boite_societe` (cadre imprimé). Mutant : `_boite_societe` qui imprime `emis_le` (date posée
par `services.emettre`) au lieu de `date_document` → repro False."""
SONDE = {"constat": "C-ACTR-046", "sha": "ce5238539",
         "attendu": "2030-01-01 et 2020-01-01 acceptées ; cadre « Émis électroniquement le 1er janvier 2030 » ; "
                    "le source de composants.py ne lit jamais `emis_le`"}
import importlib.util, json, pathlib, re, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
CTR = RACINE / "backend/django_core/apps/documents/contrats"


def _charger_contrats():
    sys.dont_write_bytecode = True
    du = types.ModuleType("django.utils")
    du.timezone = types.SimpleNamespace(localtime=lambda d: d, now=lambda: None)
    sys.modules.setdefault("django", types.ModuleType("django")); sys.modules["django.utils"] = du
    for nom, chemin in (("ctr", CTR), ("ctr.rendu", CTR / "rendu")):
        p = types.ModuleType(nom); p.__path__ = [str(chemin)]; sys.modules[nom] = p
    mods = {}
    for nom, f in (("ctr.types", "types.py"), ("ctr.gabarits", "gabarits.py"), ("ctr.rendu.style", "rendu/style.py"),
                   ("ctr.rendu.libelles", "rendu/libelles.py"), ("ctr.rendu.composants", "rendu/composants.py"),
                   ("ctr.textes", "textes.py"), ("ctr.contenu", "contenu.py")):
        spec = importlib.util.spec_from_file_location(nom, CTR / f)
        m = importlib.util.module_from_spec(spec); sys.modules[nom] = m; spec.loader.exec_module(m); mods[nom] = m
    return mods


def sonde(ctx=None):
    sauve = {k: v for k, v in sys.modules.items() if k == "django" or k.startswith(("django.", "ctr"))}
    try:
        m = _charger_contrats()
        K, G, C = m["ctr.contenu"], m["ctr.gabarits"], m["ctr.rendu.composants"]
        acceptees, cadres = {}, {}
        for d in ("2030-01-01", "2020-01-01"):
            acceptees[d] = G._date_texte(d, "date_document")
            contenu = {"date_document": "2026-12-05", "societe": {"nom": "TAQINOR"}, "options": {}, "langue": "fr"}
            K._appliquer_communes(contenu, {"date_document": d})
            cadres[d] = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", C._boite_societe(contenu, "fr"))).strip()
        lit_emis_le = "emis_le" in (CTR / "rendu/composants.py").read_text(encoding="utf-8").replace("'emis_le'", "")
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": all(acceptees.values()) and "janvier 2030" in cadres["2030-01-01"] and not lit_emis_le,
            "observe": {"methode": "rejeu", "validation": acceptees, "cadre_societe": cadres,
                        "composants_lit_emis_le": lit_emis_le}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

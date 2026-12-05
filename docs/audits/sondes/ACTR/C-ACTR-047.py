# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-047 — une ligne de garantie dont la durée vient d'un libellé produit non lisible en mois (`duree_libelle`,
ex. « 10 ans + 5 ans d'extension ») : l'éditeur propose « Durée en mois » vide, la durée tapée (ici 60) est enregistrée,
mais le PDF imprime toujours le libellé ; la date « jusqu'au » est, elle, calculée sur les mois tapés.
Exécute les VRAIS `contenu._garanties_vente` (ligne d'origine), `gabarits._v_garanties` (validation de ce que
`sections.js::garanties.ecrire` renvoie : la ligne étalée `...g` + duree_mois tapée), `contenu._dater_garanties`
et `rendu.composants.tableau_garanties`. Mutant : `ecrire` qui vide `duree_libelle` quand `duree_mois` est tapée
(ou un rendu qui préfère `duree_mois`) → repro False."""
SONDE = {"constat": "C-ACTR-047", "sha": "ce5238539",
         "attendu": "ligne validée {duree_mois: 60, duree_libelle: '10 ans + 5 ans d'extension'} ; tableau imprime "
                    "le libellé, pas « 5 ans » ; fin = départ + 60 mois"}
import importlib.util, json, pathlib, re, sys, types
from datetime import date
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


class _Lecture:
    def garanties_vente(self, langue):
        return [{"designation": "Onduleur", "duree": "10 ans + 5 ans d'extension", "detail": ""}]


def sonde(ctx=None):
    sauve = {k: v for k, v in sys.modules.items() if k == "django" or k.startswith(("django.", "ctr"))}
    try:
        m = _charger_contrats()
        K, G, C = m["ctr.contenu"], m["ctr.gabarits"], m["ctr.rendu.composants"]
        origine = K._garanties_vente(_Lecture(), "fr")[0]
        ecrite = {**origine, "duree_mois": 60}  # sections.js : { ...g, duree_mois: nombreTape(g.duree_mois) }
        validee = G._v_garanties([ecrite], "fr")[0]
        datees = K._dater_garanties([dict(validee)], date(2026, 12, 5))
        table = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", C.tableau_garanties(datees, avec_dates=True))).strip()
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": validee["duree_mois"] == 60 and "10 ans + 5 ans" in table and "5 ans " not in table.replace("+ 5 ans", ""),
            "observe": {"methode": "rejeu", "ligne_origine": origine, "ligne_enregistree": validee,
                        "fin_calculee": datees[0]["fin"], "tableau_imprime": table}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-044 — le pourcentage de la garantie de performance des panneaux (« 80 % garanti ») est imprimé en français
et disparaît de l'acte arabe, alors que le lecteur de la vente le fournit traduit.
Exécute la VRAIE `contenu._garanties_vente` (modules contrats réels) ; la lecture de la vente est bouchonnée avec la
forme que rend `ventes/utils/garanties.py` (détail « Performance » traduit par `res_gar_*`). Mutant : en arabe,
`detail = f"{_DETAILS_AR[cle]} ({autre['detail']})"` quand le détail traduit existe → repro False."""
SONDE = {"constat": "C-ACTR-044", "sha": "ce5238539",
         "attendu": "fr : « … selon la courbe du fabricant (80 % garanti). » ; ar : texte fixe _DETAILS_AR sans « 80 »"}
import importlib.util, json, pathlib, sys, types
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
        if langue == "fr":
            return [{"designation": "Performance", "duree": "25 ans", "detail": "80 % garanti"}]
        return [{"designation": "الأداء", "duree": "25 سنة", "detail": "80 % مضمونة"}]


def sonde(ctx=None):
    sauve = {k: v for k, v in sys.modules.items() if k == "django" or k.startswith(("django.", "ctr"))}
    try:
        K = _charger_contrats()["ctr.contenu"]
        fr = K._garanties_vente(_Lecture(), "fr")[0]["detail"]
        ar = K._garanties_vente(_Lecture(), "ar")[0]["detail"]
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": "80" in fr and "80" not in ar,
            "observe": {"methode": "rejeu", "detail_fr": fr, "detail_ar": ar,
                        "detail_ar_fourni_par_la_vente": "80 % مضمونة"}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

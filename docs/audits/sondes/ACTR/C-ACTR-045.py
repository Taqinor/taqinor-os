# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-045 — réception d'un chantier déjà soldé : le PV imprime « Le Client reconnaît devoir à TAQINOR la somme de
0,00 DH (), … payable à la signature » et garde l'article « Retard de paiement ».
Exécute les VRAIS `contenu._contexte` et `textes.articles_par_defaut` (modules contrats réels, `core/nombre_lettres.py`
réel). Vente 110 400 DH entièrement payée. Mutant : `_contexte` qui, à exigible nul, remplace l'article « Solde du
prix » par « Le prix est réglé en totalité » (et retire « Retard de paiement ») → repro False."""
SONDE = {"constat": "C-ACTR-045", "sha": "ce5238539",
         "attendu": "exigible_lettres = '' ; phrase « la somme de 0,00 DH () » ; article retard présent"}
import importlib.util, json, pathlib, sys, types
from decimal import Decimal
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
    cles = ("django", "ctr", "core")
    sauve = {k: v for k, v in sys.modules.items() if k.startswith(cles)}
    try:
        m = _charger_contrats()
        sys.modules["core"] = types.ModuleType("core"); sys.modules["core"].__path__ = []
        spec = importlib.util.spec_from_file_location("core.nombre_lettres",
                                                      RACINE / "backend/django_core/core/nombre_lettres.py")
        nl = importlib.util.module_from_spec(spec); sys.modules["core.nombre_lettres"] = nl; spec.loader.exec_module(nl)
        K, T, X = m["ctr.contenu"], m["ctr.types"], m["ctr.textes"]
        refs = {t: K.reference_acte(t, "CHT-2026-11-0007", 7) for t in T.TYPES}
        vente = {"tranches": [], "paye": Decimal("110400"), "reste": Decimal("0"), "prix_ttc": Decimal("110400")}
        contenu = {"type": T.RECEPTION, "societe": {"nom_court": "TAQINOR"}, "client": {"nom_complet": "M. Client"},
                   "chantier": {"devis_reference": "DEV-1"}, "prix": {}, "garanties": [], "options": {},
                   "paiement": {"total_regle": Decimal("110400"), "pourcentage_regle": Decimal("100"),
                                "reste_a_regler": Decimal("0"), "restera_ensuite": Decimal("0"),
                                "exigible_maintenant": Decimal("0")}}
        c = K._contexte(contenu, vente, "fr", refs, types.SimpleNamespace(date_du_contrat=lambda: None))
        arts = X.articles_par_defaut(T.RECEPTION, ctx=c, options={})
        solde = [p for a in arts if a["cle"] == "solde" for p in a["paragraphes"]][:1]
        retard = [a["titre"] for a in arts if a["cle"] == "retard"]
    finally:
        for k in [k for k in sys.modules if k.startswith(cles)]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": bool(solde) and "0,00" in solde[0] and "()" in solde[0] and bool(retard),
            "observe": {"methode": "rejeu", "exigible_maintenant": c.get("exigible_maintenant"),
                        "exigible_lettres": c.get("exigible_lettres"), "article_solde": solde,
                        "article_retard": retard}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

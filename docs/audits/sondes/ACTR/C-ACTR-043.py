# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-043 — le PV de réception (« travaux achevés, installation conforme et en service », « les garanties
commencent ce jour ») s'émet et se signe — à distance compris — sur un chantier qui vient d'être signé, avant toute
pose ; le quitus prend alors le jour de cette signature comme départ des garanties.
Exécute la VRAIE `services.motif_refus_emission` (ast) et la VRAIE `contenu._bloc_paiement`, plus `types`
réels. Scénario : chantier statut « signe » (rien posé, date_reception vide), vente soldée d'avance, PV de réception
signé le 2026-12-05. Mutant : `motif_refus_emission` qui refuse le PV tant que le chantier n'est pas au moins
« installe » (et le quitus tant qu'il n'est pas « receptionne ») → repro False."""
SONDE = {"constat": "C-ACTR-043", "sha": "ce5238539",
         "attendu": "motif_refus_emission(PV réception, chantier « signe ») = None ; motif(quitus) = None ; "
                    "pv_reception dans TYPES_SIGNABLES_A_DISTANCE ; départ des garanties du quitus = jour de signature "
                    "du PV, même avant la pose"}
import ast, importlib.util, json, pathlib, sys, types
from datetime import date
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
    sauve = {k: v for k, v in sys.modules.items() if k == "django" or k.startswith(("django.", "ctr"))}
    try:
        m = _charger_contrats()
        K, T = m["ctr.contenu"], m["ctr.types"]
        src = (CTR / "services.py").read_text(encoding="utf-8")
        fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "motif_refus_emission"]
        ns = {"K": K, "T": T, "jumelle_emise": lambda a: False, "__package__": "ctr", "__name__": "ctr.services"}
        exec(compile(ast.Module(fn, []), "services.py", "exec"), ns)
        chantier = types.SimpleNamespace(statut="signe", date_reception=None)
        vente = {"tranches": [], "paye": Decimal("110400"), "reste": Decimal("0")}
        lecture = types.SimpleNamespace(vente=lambda: vente)
        motifs = {}
        for t in (T.RECEPTION, T.CLOTURE):
            a = types.SimpleNamespace(type=t, variante="", surcharges={}, surcharges_ar={}, chantier=chantier)
            motifs[t] = ns["motif_refus_emission"](a, lecture, jumelle=False)
        lit_chantier = any(x in ast.unparse(fn[0]) for x in ("statut", "date_reception", "acte.chantier"))
        contenu = {"type": T.CLOTURE, "societe": {}}
        K._bloc_paiement(contenu, {}, None, "fr", chantier, date_reception=date(2026, 12, 5))
        depart = contenu["reception"]["date"]
        distance = T.RECEPTION in T.TYPES_SIGNABLES_A_DISTANCE
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": motifs[T.RECEPTION] is None and motifs[T.CLOTURE] is None and not lit_chantier and distance
            and depart == "2026-12-05",
            "observe": {"methode": "rejeu", "chantier": vars(chantier), "motif_refus": motifs,
                        "motif_refus_lit_le_chantier": lit_chantier, "pv_reception_signable_a_distance": distance,
                        "quitus_depart_garanties": depart}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

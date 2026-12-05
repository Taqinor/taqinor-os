# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-040 — PV de réception (et livraison, quitus) citent « le contrat CTR-… » alors qu'aucun contrat n'est émis.
Charge les VRAIS modules apps/documents/contrats/{types,gabarits,rendu/*,textes,contenu}.py (django.utils.timezone
bouchonné) et la VRAIE `motif_refus_emission` (services.py, par `ast`). Scénario : chantier CHT-2026-11-0007, contrat
d'installation resté BROUILLON (`Lecture.date_du_contrat()` → None), vente présente, PV de réception à émettre.
On construit le contexte réel (`contenu._contexte`) puis les articles par défaut du PV (`textes.articles_par_defaut`).
Mutant : `_contexte` qui ne pose `contrat_reference` que si `date_du_contrat()` rend une date (sinon None → « à
préciser ») ET `motif_refus_emission` qui refuse le PV tant que le contrat n'est pas émis → repro False."""
SONDE = {"constat": "C-ACTR-040", "sha": "ce5238539",
         "attendu": "contrat_du vide (contrat non émis) mais contrat_reference = CTR-2026-11-0007 ; le PV imprime "
                    "« travaux prévus au contrat CTR-2026-11-0007 » et « reste du prix du contrat CTR-… » ; "
                    "motif_refus_emission(PV) = None (émission permise sans contrat émis)"}
import ast, importlib.util, json, pathlib, sys, types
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
        K, T, X = m["ctr.contenu"], m["ctr.types"], m["ctr.textes"]
        refs = {t: K.reference_acte(t, "CHT-2026-11-0007", 7) for t in T.TYPES}
        contenu = {"societe": {"nom_court": "TAQINOR"}, "client": {"nom_complet": "M. Client", "type": "particulier"},
                   "chantier": {"devis_reference": "DEV-2026-10-0042"}, "prix": {}, "garanties": [], "options": {}, "type": "pv_reception"}
        lecture = types.SimpleNamespace(date_du_contrat=lambda: None)  # contrat d'installation non émis
        c = K._contexte(contenu, None, "fr", refs, lecture)
        c.update(exigible_maintenant="11 040,00 DH", exigible_lettres="onze mille quarante dirhams")
        arts = X.articles_par_defaut(T.RECEPTION, ctx=c, options={})
        phrases = [p for a in arts for p in a["paragraphes"] if "contrat CTR" in p]
        # motif_refus_emission réelle
        src = (CTR / "services.py").read_text(encoding="utf-8")
        fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "motif_refus_emission"]
        ns = {"K": K, "T": T, "jumelle_emise": lambda a: False, "__package__": "ctr", "__name__": "ctr.services"}
        exec(compile(ast.Module(fn, []), "services.py", "exec"), ns)
        vente = {"tranches": [], "paye": Decimal("99360"), "reste": Decimal("11040")}
        pv = types.SimpleNamespace(type=T.RECEPTION, variante="", surcharges={}, surcharges_ar={})
        motif = ns["motif_refus_emission"](pv, types.SimpleNamespace(vente=lambda: vente), jumelle=False)
        lit_statut_contrat = "date_du_contrat" in ast.unparse(fn[0]) or "statut_du_contrat" in ast.unparse(fn[0])
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    return {"repro": bool(phrases) and c["contrat_du"] == "" and motif is None and not lit_statut_contrat,
            "observe": {"methode": "rejeu", "contrat_reference": c["contrat_reference"], "contrat_du": c["contrat_du"],
                        "phrases_pv_citant_le_contrat": phrases, "motif_refus_emission_pv": motif,
                        "motif_refus_lit_l_etat_du_contrat": lit_statut_contrat}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

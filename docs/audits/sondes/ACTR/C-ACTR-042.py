# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-042 — les avertissements de dépôt (PDF non produit / non rangé en GED / non partagé au portail du client)
rendus par emettre, regenerer, signer, marquer-signe et la modification Directeur ne sont jamais affichés : l'écran
jette la réponse et affiche un toast vert ; au rechargement, `contenu.avertissements` rend [] hors brouillon.
Exécute la VRAIE `services.deposer_pdfs` (par `ast`, `pdf_de` bouchonné en échec de rendu) et la VRAIE
`contenu.avertissements` sur un acte ÉMIS ; lit le source des quatre écrans (ContratsChantier.executer, useSoumission,
SignatureActeDialog, SignaturePapierDialog, ActeEditeur.enregistrer). Mutant : `executer`/`soumettre` qui lisent
`res.data.avertissements` et les affichent (toast d'alerte) → repro False."""
SONDE = {"constat": "C-ACTR-042", "sha": "ce5238539",
         "attendu": "deposer_pdfs rend 2 avertissements (fr + ar) ; avertissements(acte émis) = [] ; aucun des écrans "
                    "ne lit `avertissements` de la réponse d'un geste ; toast.success inconditionnel"}
import ast, importlib.util, json, pathlib, re, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
CTR = RACINE / "backend/django_core/apps/documents/contrats"
FRONT = RACINE / "frontend/src/pages/installations/contrats"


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
        fn = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "deposer_pdfs"]
        def pdf_de(contenu):
            raise RuntimeError("moteur PDF indisponible")
        sys.modules["ctr.rendu"].pdf_de = pdf_de
        ns = {"logger": types.SimpleNamespace(exception=lambda *a, **k: None), "__package__": "ctr",
              "__name__": "ctr.services"}
        exec(compile(ast.Module(fn, []), "services.py", "exec"), ns)
        acte = types.SimpleNamespace(pk=1, statut=T.EMIS, type=T.CONTRAT, contenu={"x": 1}, contenu_ar={"x": 1},
                                     surcharges={}, chantier=types.SimpleNamespace(client_id=3))
        rendus = ns["deposer_pdfs"](acte)
        au_rechargement = K.avertissements(acte, lecture=types.SimpleNamespace())
    finally:
        for k in [k for k in sys.modules if k == "django" or k.startswith(("django.", "ctr"))]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    front = {}
    for f in ("ContratsChantier.jsx", "useSoumission.js", "SignatureActeDialog.jsx", "SignaturePapierDialog.jsx",
              "ActeEditeur.jsx"):
        s = (FRONT / f).read_text(encoding="utf-8")
        front[f] = {"lit_avertissements_de_la_reponse": bool(re.search(r"(res|data|reponse)\??\.(data\??\.)?avertissements", s)),
                    "await_appel_resultat_jete": bool(re.search(r"^\s*await appel\(\)\s*$", s, re.M)),
                    "toasts_succes": re.findall(r"toast\.success\(([^)]{0,60})", s)}
    repro = (len(rendus) == 2 and au_rechargement == []
             and not any(v["lit_avertissements_de_la_reponse"] for v in front.values())
             and front["ContratsChantier.jsx"]["await_appel_resultat_jete"] and front["useSoumission.js"]["await_appel_resultat_jete"])
    return {"repro": repro, "observe": {"methode": "rejeu + lecture du source front",
            "deposer_pdfs_rend": rendus, "avertissements_au_rechargement_acte_emis": au_rechargement, "front": front}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

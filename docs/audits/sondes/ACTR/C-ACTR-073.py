# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-073 — quitus émis (« prix réglé en totalité ») puis chèque du solde rejeté : le quitus reste émis, partagé et
remis par WhatsApp ; rien ne le rouvre ni ne prévient.
Exécute les VRAIS `motif_refus_emission` et `jumelle_emise` (apps/documents/contrats/services.py, chargés par `ast`),
`contenu.reste_du`, `contenu.paiement_suppose`, `contenu.avertissements`, `liens.envoyable` (modules réels), et lit par
`ast` les signaux auxquels `apps/documents/receivers.py` s'abonne. `contenu.montants_figes` bouchonné à `[]` (aucun
texte tapé à la main). Scénario : vente 110 400 DH, payée en entier → quitus émis ; chèque du solde 11 040 DH rejeté
(`Paiement.STATUTS_NON_COMPTES`, facturation/models.py) → la vente dit 11 040 restant.
Mutant : un abonné `paiement_rejete` qui rouvre le quitus émis quand `motif_refus_emission` le refuserait aujourd'hui."""
SONDE = {"constat": "C-ACTR-073", "sha": "ce5238539",
         "attendu": "émission acceptée à reste 0 ; après rejet, motif rejoué = solde_non_regle, mais quitus toujours "
                    "émis, envoyable, avertissements [] ; receivers.py n'écoute ni paiement_rejete ni facture_annulee"}
import ast, importlib.util, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
CTR = DJ / "apps/documents/contrats"


def _module(nom, fichier):
    spec = importlib.util.spec_from_file_location(nom, fichier)
    m = importlib.util.module_from_spec(spec); sys.modules[nom] = m; spec.loader.exec_module(m); return m


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    cles = ("ctr", "django.utils")
    sauve = {k: v for k, v in sys.modules.items() if k.startswith(cles)}
    try:
        import django.core.signing  # réel (liens.py)
        du = types.ModuleType("django.utils"); du.timezone = types.SimpleNamespace(localtime=lambda d: d, now=lambda: None)
        sys.modules["django.utils"] = du
        for nom, ch in (("ctr", CTR), ("ctr.rendu", CTR / "rendu")):
            p = types.ModuleType(nom); p.__path__ = [str(ch)]; sys.modules[nom] = p
        for nom, f in (("ctr.types", "types.py"), ("ctr.gabarits", "gabarits.py"), ("ctr.rendu.style", "rendu/style.py"),
                       ("ctr.rendu.libelles", "rendu/libelles.py"), ("ctr.rendu.composants", "rendu/composants.py"),
                       ("ctr.textes", "textes.py"), ("ctr.contenu", "contenu.py"), ("ctr.liens", "liens.py")):
            _module(nom, CTR / f)
        K, T, L = sys.modules["ctr.contenu"], sys.modules["ctr.types"], sys.modules["ctr.liens"]
        arbre = ast.parse((CTR / "services.py").read_text(encoding="utf-8"))
        ns = {"T": T, "K": types.SimpleNamespace(reste_du=K.reste_du, paiement_suppose=K.paiement_suppose,
                                                 montants_figes=lambda a, l: [], message_montants_figes=K.message_montants_figes),
              "_modele_acte": lambda: None}
        exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef)
                                 and n.name in ("motif_refus_emission", "jumelle_emise")], []), "services.py", "exec"), ns)
        sys.modules.setdefault("ctr.rendu", types.ModuleType("ctr.rendu"))
        ns["__package__"] = "ctr"; ns["__name__"] = "ctr.services"
        quitus = types.SimpleNamespace(type=T.CLOTURE, variante="", statut=T.BROUILLON,
                                       chantier=types.SimpleNamespace(annule=False))
        def lecture(paye):
            v = {"prix_ttc": Decimal("110400"), "paye": paye, "reste": Decimal("110400") - paye, "tranches": []}
            return types.SimpleNamespace(vente=lambda: v)
        motif_avant = ns["motif_refus_emission"](quitus, lecture(Decimal("110400")))
        quitus.statut = T.EMIS  # émis : contenu figé « réglé en totalité »
        motif_apres = ns["motif_refus_emission"](quitus, lecture(Decimal("99360")))
        rec = ast.parse((DJ / "apps/documents/receivers.py").read_text(encoding="utf-8"))
        signaux = sorted({ast.unparse(d.args[0]) for n in ast.walk(rec) if isinstance(n, ast.FunctionDef)
                          for d in n.decorator_list if isinstance(d, ast.Call) and ast.unparse(d.func) == "receiver"})
        avert = K.avertissements(quitus)
        obs = {"methode": "rejeu", "motif_emission_a_reste_0": motif_avant,
               "motif_rejoue_apres_rejet": motif_apres and motif_apres[0], "statut_quitus": quitus.statut,
               "envoyable": L.envoyable(quitus), "avertissements": avert, "signaux_ecoutes_par_documents": signaux,
               "mutant": "rouvert" if motif_apres else "inchangé"}
    finally:
        for k in [k for k in sys.modules if k.startswith(cles)]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    repro = (motif_avant is None and obs["motif_rejoue_apres_rejet"] == "solde_non_regle" and obs["envoyable"]
             and avert == [] and "paiement_rejete" not in signaux and obs["mutant"] == "rouvert")
    return {"repro": repro, "observe": obs}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

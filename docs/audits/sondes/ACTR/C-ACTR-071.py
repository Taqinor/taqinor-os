# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-071 — troisième chemin de K01 : l'échéancier d'un devis ACCEPTÉ se réécrit (VNT25, D-VNT-3) après l'émission du
contrat, sans révision ni dés-acceptation ; le contrat émis garde l'ancien échéancier, aucun avertissement, signable.
Exécute les VRAIS `ventes/domain/modifiabilite.py::controler_echeancier_vente` (+ `verdict`, `exiger_modifiable`,
`regle_somme_vente`, `_exiger_couvertes_inchangees`), `ventes/utils/echeancier.py::valider_echeancier` / `cles_tranches`
(modules réels chargés par chemin, `apps.ventes.models.Facture` bouchonné), et les vrais `contrats.contenu.avertissements`
+ `contrats.liens.signable_a_distance`. `plan_facturation` bouchonné : rien facturé (contrat émis avant l'acompte).
Scénario : devis accepté 100 000 DH, échéancier 30/60/10 figé dans le contrat émis ; l'équipe réécrit 50/40/10.
Mutant : `avertissements` qui, hors brouillon, compare les tranches figées du contrat à celles de la vente → message."""
SONDE = {"constat": "C-ACTR-071", "sha": "ce5238539",
         "attendu": "controler_echeancier_vente accepte 50/40/10 sur un devis 'accepte' (aucune lecture du dossier "
                    "contractuel) ; contrat émis : avertissements [] ; signable à distance ; tranches figées 30/60/10"}
import ast, importlib.util, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
CTR = DJ / "apps/documents/contrats"


def _module(nom, fichier):
    spec = importlib.util.spec_from_file_location(nom, fichier)
    m = importlib.util.module_from_spec(spec); sys.modules[nom] = m; spec.loader.exec_module(m); return m


def _paquet(nom, chemin=None):
    p = types.ModuleType(nom); p.__path__ = [str(chemin)] if chemin else []; sys.modules[nom] = p; return p


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    cles = ("ctr", "apps", "django.utils")
    sauve = {k: v for k, v in sys.modules.items() if k.startswith(cles)}
    try:
        import django.core.signing  # réel (liens.py l'importe)
        du = types.ModuleType("django.utils"); du.timezone = types.SimpleNamespace(localtime=lambda d: d, now=lambda: None)
        sys.modules["django.utils"] = du
        for p in ("apps", "apps.ventes"):
            _paquet(p)
        _paquet("apps.ventes.utils", DJ / "apps/ventes/utils"); _paquet("apps.ventes.domain", DJ / "apps/ventes/domain")
        TF = types.SimpleNamespace(ACOMPTE="acompte", INTERMEDIAIRE="intermediaire", SOLDE="solde")
        sys.modules["apps.ventes.models"] = types.SimpleNamespace(Facture=type("Facture", (), {"TypeFacture": TF}))
        E = _module("apps.ventes.utils.echeancier", DJ / "apps/ventes/utils/echeancier.py")
        plan = {"prix_convenu_ttc": Decimal("100000"), "tranches": [
            {"cle": c, "statut": "a_facturer", "unite": "pct", "libelle": l, "valeur": v}
            for c, l, v in (("acompte", "Acompte", 30), ("materiel", "Matériel", 60), ("solde", "Solde", 10))]}
        sys.modules["apps.ventes.vente_facturation"] = types.SimpleNamespace(plan_facturation=lambda d: plan)
        MOD = _module("apps.ventes.domain.modifiabilite", DJ / "apps/ventes/domain/modifiabilite.py")
        devis = types.SimpleNamespace(statut="accepte", is_active=True, pk=1)
        neuf = [{"libelle": "Acompte", "pct_or_montant": 50, "unite": "pct"},
                {"libelle": "Matériel", "pct_or_montant": 40, "unite": "pct"},
                {"libelle": "Solde", "pct_or_montant": 10, "unite": "pct"}]
        try:
            ecrit = MOD.controler_echeancier_vente(devis, neuf); refus = None
        except Exception as exc:  # noqa: BLE001
            ecrit, refus = None, f"{type(exc).__name__}: {exc}"
        # Le contrôle ne lit rien du dossier contractuel (AST des appels de la fonction).
        arbre = ast.parse((DJ / "apps/ventes/domain/modifiabilite.py").read_text(encoding="utf-8"))
        f = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "controler_echeancier_vente")
        cite_documents = any("documents" in ast.unparse(n) or "acte" in ast.unparse(n).lower()
                             for n in ast.walk(f) if isinstance(n, (ast.ImportFrom, ast.Call)))
        _paquet("ctr", CTR); _paquet("ctr.rendu", CTR / "rendu")
        for nom, fi in (("ctr.types", "types.py"), ("ctr.gabarits", "gabarits.py"), ("ctr.rendu.style", "rendu/style.py"),
                        ("ctr.rendu.libelles", "rendu/libelles.py"), ("ctr.rendu.composants", "rendu/composants.py"),
                        ("ctr.textes", "textes.py"), ("ctr.contenu", "contenu.py"), ("ctr.liens", "liens.py")):
            _module(nom, CTR / fi)
        K, L, T = sys.modules["ctr.contenu"], sys.modules["ctr.liens"], sys.modules["ctr.types"]
        contrat = types.SimpleNamespace(statut=T.EMIS, type=T.CONTRAT, variante="",
                                        chantier=types.SimpleNamespace(annule=False),
                                        contenu={"echeancier": [{"cle": "acompte", "pct": "30"}, {"cle": "materiel", "pct": "60"},
                                                                {"cle": "solde", "pct": "10"}]})
        avert = K.avertissements(contrat)
        fige = [t["pct"] for t in contrat.contenu["echeancier"]]
        vente = [str(e["pct_or_montant"]) for e in (ecrit or [])]
        mutant = ["Le contrat émis cite l'échéancier " + "/".join(fige) + " ; la vente dit " + "/".join(vente)] \
            if fige != vente else []
        obs = {"methode": "rejeu", "verdict_echeancier_accepte": MOD.verdict(devis, MOD.ECHEANCIER),
               "controle_refus": refus, "echeancier_ecrit": vente, "controle_lit_le_dossier": cite_documents,
               "contrat_tranches_figees": fige, "avertissements_contrat_emis": avert,
               "signable_a_distance": L.signable_a_distance(contrat), "mutant_avertissement": mutant}
    finally:
        for k in [k for k in sys.modules if k.startswith(cles)]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    repro = (refus is None and vente == ["50", "40", "10"] and not cite_documents and avert == []
             and obs["signable_a_distance"] and bool(mutant))
    return {"repro": repro, "observe": obs}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

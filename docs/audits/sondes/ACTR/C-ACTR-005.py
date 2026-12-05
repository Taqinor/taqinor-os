# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-005 — le PV de réception fait reconnaître « payable à la signature » des jalons C&I que le contrat dit dus plus tard.
Exécute les VRAIS `contenu.tranches_convenues`, `contenu.situation`, `contenu._MOMENT` (ce que le contrat imprime) et
`textes.articles_par_defaut(pv_reception)` (article « Solde du prix »). Scénario 1 : échéancier industriel PAR DÉFAUT
(`quote_engine/conditions_commerciales.py`, D-CIQ-13 : commande 30, livraison_materiel 40, mise_en_service 20,
reception_definitive 10), 1 000 000 DH, 900 000 payés. Scénario 2 : 30/40/20/5/5 avec `liberation_retenue`.
Mutant : `_horizon` de la réception borné à la dernière tranche dont le jalon n'est ni `reception_definitive` ni
`liberation_retenue` → exigible 0, repro False."""
SONDE = {"constat": "C-ACTR-005", "sha": "ce5238539",
         "attendu": "scénario 1 : contrat « à la réception définitive des travaux » pour 100 000 DH, PV de réception "
                    "« reconnaît devoir 100 000,00 DH … payable à la signature du présent procès-verbal » ; scénario 2 : "
                    "50 000 DH exigibles dont 25 000 de retenue de garantie"}
import ast, contextlib, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
if DJ.is_dir() and str(DJ) not in sys.path:
    sys.path.insert(0, str(DJ))


def _source(rel):
    for base in (DJ, pathlib.Path("/app")):
        f = base / "apps/documents" / rel
        if f.is_file():
            return f
    raise FileNotFoundError(rel)


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    fonctions = [n for n in arbre.body if isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms]
    manquants = set(noms) - {f.name for f in fonctions}
    assert not manquants, manquants
    exec(compile(ast.Module(fonctions, []), str(fichier), "exec"), ns)
    return ns



def sonde(ctx=None):
    sys.dont_write_bytecode = True
    from apps.documents.contrats import types as T, contenu as K, textes
    sauve = {k: sys.modules.get(k) for k in ("apps.ventes.utils.echeancier",)}
    sys.modules["apps.ventes.utils.echeancier"] = types.SimpleNamespace(UNITE_MONTANT="montant")
    try:
        def cas(jalons, prix, paye):
            plan = [{"cle": k, "key": k, "libelle": k, "unite": "pourcentage", "valeur": Decimal(v)} for k, v in jalons]
            tr = K.tranches_convenues(plan, prix)
            vente = {"tranches": tr, "prix_ttc": prix, "paye": paye, "reste": prix - paye,
                     "paiements": [{"date": "2026-11-01", "montant": str(paye)}]}
            etats, p = K.situation(T.RECEPTION, "", vente)
            return tr, etats, p

        def article_solde(exigible):
            arts = textes.articles_par_defaut(T.RECEPTION, "", {"societe": "TAQINOR", "exigible_maintenant": exigible,
                                                                "exigible_lettres": "…", "contrat_reference": "CTR-2026-11-0007"})
            return next(a for a in arts if a["cle"] == "solde")["paragraphes"][0]

        tardifs = ("reception_definitive", "liberation_retenue")
        s1 = cas((("commande", "30"), ("livraison_materiel", "40"), ("mise_en_service", "20"),
                  ("reception_definitive", "10")), Decimal("1000000.00"), Decimal("900000.00"))
        s2 = cas((("commande", "30"), ("livraison_materiel", "40"), ("mise_en_service", "20"),
                  ("reception_definitive", "5"), ("liberation_retenue", "5")), Decimal("500000.00"), Decimal("450000.00"))

        def tardif_exige(s):
            tr, etats, p = s
            return sum((t["montant"] for t, e in zip(tr, etats) if t["key"] in tardifs and e["statut"] != "regle"),
                       Decimal("0"))

        # Mutant : horizon de la réception = dernière tranche non tardive.
        def exigible_mutant(s, paye):
            tr = s[0]
            h = max(i for i, t in enumerate(tr) if t["key"] not in tardifs)
            return max(Decimal("0"), tr[h]["cible"] - paye)
        m1, m2 = exigible_mutant(s1, Decimal("900000.00")), exigible_mutant(s2, Decimal("450000.00"))
        obs = {}
        for nom, s in (("scenario_1_defaut_industriel", s1), ("scenario_2_retenue", s2)):
            tr, etats, p = s
            obs[nom] = {"contrat_imprime": {t["key"]: K._MOMENT["fr"][t["key"]] for t in tr if t["key"] in tardifs},
                        "frise_pv": [(t["key"], str(t["montant"]), e["statut"]) for t, e in zip(tr, etats)],
                        "exigible_maintenant": p["exigible_maintenant"], "dont_jalons_tardifs": str(tardif_exige(s)),
                        "article_solde_pv": article_solde(p["exigible_maintenant"] + " DH")}
        obs["mutant_exigible"] = {"scenario_1": str(m1), "scenario_2": str(m2)}
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (Decimal(s1[2]["exigible_maintenant"]) == Decimal("100000.00") and tardif_exige(s1) == Decimal("100000.00")
             and Decimal(s2[2]["exigible_maintenant"]) == Decimal("50000.00")
             and "payable à la signature du présent procès-verbal" in obs["scenario_1_defaut_industriel"]["article_solde_pv"]
             and m1 == 0 and m2 == 0)
    return {"repro": repro, "observe": dict(methode="rejeu (modules purs réels)", **obs)}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

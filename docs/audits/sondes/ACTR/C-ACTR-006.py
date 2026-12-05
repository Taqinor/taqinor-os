# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-006 — la frise des actes (Réglé / À régler / À venir) contredit l'encadré « à régler » du même acte.
Exécute les VRAIS `contenu.tranches_convenues` et `contenu.situation` (état de chaque tranche + montant exigible) et le
vrai mot imprimé `rendu.composants.ETATS_TRANCHE`. Scénario 1 : 110 400 DH, 30/60/10, PV de livraison « reste à
régler », rien payé. Scénario 2 : PV de réception ; acompte FACTURÉ 33 024 DH (montant tapé, fait foi au plan de
facturation, D-VNT-3 `ventes/vente_facturation.py::_tranche_du_plan`) puis matériel 66 240 payés. Mutant : chaque
tranche non réglée jusqu'à l'horizon de l'acte marquée « exigible » (sans `exigible_pose`) → aucune tranche « À venir »
dans la somme exigible, repro False."""
SONDE = {"constat": "C-ACTR-006", "sha": "ce5238539",
         "attendu": "scénario 1 : matériel « À venir » alors que l'encadré réclame 99 360 (acompte + matériel) ; scénario 2 : "
                    "matériel « À régler », solde « À venir », encadré 11 136 à régler à la signature"}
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
    from apps.documents.contrats import types as T, contenu as K
    from apps.documents.contrats.rendu import composants as C
    sauve = {k: sys.modules.get(k) for k in ("apps.ventes.utils.echeancier",)}
    sys.modules["apps.ventes.utils.echeancier"] = types.SimpleNamespace(UNITE_MONTANT="montant")
    try:
        plan = [{"cle": c, "key": c, "libelle": l, "unite": "pourcentage", "valeur": Decimal(v)}
                for c, l, v in (("acompte", "Acompte", "30"), ("materiel", "Livraison du matériel", "60"),
                                ("solde", "Solde", "10"))]
        prix = Decimal("110400.00")
        tr = K.tranches_convenues(plan, prix)

        def lire(type_acte, variante, paiements):
            paye = sum((Decimal(p["montant"]) for p in paiements), Decimal("0"))
            vente = {"tranches": tr, "prix_ttc": prix, "paye": paye, "reste": prix - paye, "paiements": paiements}
            etats, p = K.situation(type_acte, variante, vente)
            frise = [(t["libelle"], str(t["montant"]), C.ETATS_TRANCHE[e["statut"]]) for t, e in zip(tr, etats)]
            # Mutant : toute tranche non réglée jusqu'à l'horizon est « À régler ».
            h = K._horizon(type_acte, tr)
            mutant = [("À venir" if i > h else "À régler") if e["statut"] != "regle" else "Réglé"
                      for i, e in enumerate(etats)]
            a_venir_dans_exigible = [t["libelle"] for i, (t, e) in enumerate(zip(tr, etats))
                                     if e["statut"] == "a_venir" and i <= h]
            mutant_a_venir = [tr[i]["libelle"] for i, m in enumerate(mutant) if m == "À venir" and i <= h]
            return {"frise": frise, "encadre_exigible": p["exigible_maintenant"],
                    "a_venir_compris_dans_l_exigible": a_venir_dans_exigible, "mutant_frise": mutant,
                    "mutant_a_venir_dans_exigible": mutant_a_venir}
        s1 = lire(T.LIVRAISON, T.RESTE_A_REGLER, [])
        s2 = lire(T.RECEPTION, "", [{"date": "2026-11-20", "montant": "33024.00"},
                                    {"date": "2026-11-28", "montant": "66240.00"}])
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (s1["encadre_exigible"] == "99360.00" and "Livraison du matériel" in s1["a_venir_compris_dans_l_exigible"]
             and s2["encadre_exigible"] == "11136.00" and "Solde" in s2["a_venir_compris_dans_l_exigible"]
             and s2["frise"][1][2] == "À régler"
             and not s1["mutant_a_venir_dans_exigible"] and not s2["mutant_a_venir_dans_exigible"])
    return {"repro": repro, "observe": {"methode": "rejeu (modules purs réels)",
                                        "scenario_1_livraison_rien_paye": s1, "scenario_2_reception_acompte_tape": s2}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-002 — option « avec batterie » HAUTE tension : boîtier/rack absents du catalogue ⇒ aucune ligne, alerte interne
non bloquante, option chiffrée sans eux (décision 24/11 : « jamais sous-chiffré »).
Exécute les VRAIES `ACCESSOIRES_GRAPPE`, `grappes_de`, `lignes_accessoires`, `accessoires_absents` (moteur_ci/batterie_ht.py),
`_alerte` (domain/etude_ci_batterie.py) et le filtre « bloquant » de `refus_devis_auto_ci` relu (domain/etude_ci.py l. 1697),
chargés par `ast`. Banque : 12 modules BOS-B en 2 grappes de 6. Cas A : catalogue SANS article de rôle boitier/rack ;
cas B : avec les deux articles. Mutant : `_alerte(..., niveau='bloquant')` pour un accessoire absent (refus nommé comme
« prix à renseigner ») → l'option n'est plus chiffrée, repro False."""
SONDE = {"constat": "C-ADNV-002", "sha": "5fa95dbf6",
         "attendu": "cas A : 0 ligne d'accessoire, 2 absents, alertes niveau 'alerte' interne=True (aucune bloquante) ⇒ option "
                    "chiffrée sans 2 × (14 560 + 7 800) DH HT ; cas B : 2 lignes (quantité 2)"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
V = RACINE / "backend/django_core/apps/ventes"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


def sonde():
    sys.dont_write_bytecode = True
    def ligne_accessoire_grappe(role, article, designation, quantite):
        return {"role": role, "produit": article["id"], "designation": designation, "quantite": quantite,
                "prix_unitaire_ht": article["prix"]}
    mods = {"apps.ventes.moteur_ci.composition": types.SimpleNamespace(ligne_accessoire_grappe=ligne_accessoire_grappe)}
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        bht = _charger(V / "moteur_ci/batterie_ht.py",
                       {"ACCESSOIRES_GRAPPE", "grappes_de", "lignes_accessoires", "accessoires_absents"}, {})
        ecb = _charger(V / "domain/etude_ci_batterie.py", {"_alerte"}, {})
        banque_a = {"quantite": 12, "grappes_par_taille": {12: 2}, "accessoires": {}}
        banque_b = dict(banque_a, accessoires={"boitier_batterie_ht": {"id": 230, "prix": 14560},
                                               "rack_batterie_ht": {"id": 231, "prix": 7800}})
        k = bht["grappes_de"](banque_a)
        lignes_a = bht["lignes_accessoires"](banque_a)
        absents_a = bht["accessoires_absents"](banque_a)
        # boucle d'etude_ci_batterie_ht.essayer_haute_tension l. 261-267 (même appel de _alerte)
        alertes_a = [ecb["_alerte"](code, "%d × %s non composé(s)" % (k, d.lower())) for _r, d, code in absents_a]
        bloquants = [a for a in alertes_a if a.get("niveau") == "bloquant"]  # etude_ci.refus_devis_auto_ci l. 1697
        lignes_b = bht["lignes_accessoires"](banque_b)
        manque_ht = sum(l["prix_unitaire_ht"] * l["quantite"] for l in lignes_b)
        mutant = [ecb["_alerte"](code, "x", niveau="bloquant") for _r, _d, code in absents_a]
    finally:
        for k2, v in sauve.items(): sys.modules.pop(k2, None) if v is None else sys.modules.__setitem__(k2, v)
    repro = (not lignes_a and len(absents_a) == 2 and not bloquants and all(a["interne"] for a in alertes_a)
             and len(lignes_b) == 2 and any(a["niveau"] == "bloquant" for a in mutant))
    return {"repro": repro, "observe": {
        "methode": "rejeu", "grappes": k, "cas_A_lignes": lignes_a, "cas_A_absents": [c for *_x, c in absents_a],
        "cas_A_alertes": [(a["code"], a["niveau"], a["interne"]) for a in alertes_a], "cas_A_bloquants": len(bloquants),
        "cas_B_lignes": [(l["designation"], l["quantite"], l["prix_unitaire_ht"]) for l in lignes_b],
        "sous_chiffrage_HT_cas_A": manque_ht, "mutant_niveaux": [a["niveau"] for a in mutant]}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

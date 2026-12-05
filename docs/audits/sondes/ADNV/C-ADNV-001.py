# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-001 — « Batteries au départ » (D-HYB-4) réécrit TOUTES les lignes du brouillon au prix catalogue.
Exécute les VRAIES `_ecrire` (domain/recomposition_batteries_ci.py), `lignes_du_scenario` + `_fusion_variantee`
(domain/etude_ci_batterie.py), `lignes_du_devis_ci` + `_num` (domain/etude_ci.py), `nom_client` (moteur_ci/composition.py),
`LigneKit` + `fusionner_kits` + `_memes_lignes_kit` + `_cle_produit` (domain/composition.py), `ecrire_lignes`
(domain/pipeline.py, l'étape unique de MODE_ECRIRE) et `remplacer_lignes` (domain/lignes.py), chargées par `ast` ; ORM,
transaction, échéancier et helpers de contrôle bouchonnés en mémoire. Scénario : brouillon industriel « Les deux », le vendeur
a baissé le P.U. du panneau de l'option « sans » (1 000 → 950 HT) et ajouté une ligne « Transport » (3 000 HT, sans article) ;
il choisit 2 batteries. Mutant : `_ecrire` qui ne remplace que les lignes de variante « avec » (garde « sans », communes et
lignes sans article) → P.U. 950 et Transport gardés, repro False."""
SONDE = {"constat": "C-ADNV-001", "sha": "5fa95dbf6",
         "attendu": "après recomposition : P.U. du panneau « sans » remis à 1000 (au lieu de 950 négocié) et ligne « Transport » "
                    "supprimée, alors que l'écran annonce « les lignes de l'option batterie » et que le docstring dit "
                    "« l'option « sans » ressort inchangée »"}
import ast, contextlib, json, pathlib, sys, types
from collections import namedtuple
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
V = RACINE / "backend/django_core/apps/ventes"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]
    manquants = set(noms) - {getattr(n, "name", None) or n.targets[0].id for n in corps}
    assert not manquants, manquants
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


def sonde():
    sys.dont_write_bytecode = True
    import re, logging
    # --- modules réels (fonctions pures) ---
    compo = _charger(V / "domain/composition.py",
                     {"LigneKit", "VARIANTE_COMMUNE", "VARIANTE_SANS", "VARIANTE_AVEC", "fusionner_kits",
                      "_memes_lignes_kit", "_cle_produit"},
                     {"namedtuple": namedtuple, "Decimal": Decimal})
    mci = _charger(V / "moteur_ci/composition.py", {"nom_client"}, {"re": re})
    eci = _charger(V / "domain/etude_ci.py", {"lignes_du_devis_ci", "_num"},
                   {"Decimal": Decimal, "__name__": "apps.ventes.domain.etude_ci", "__package__": "apps.ventes.domain"})
    ecb = _charger(V / "domain/etude_ci_batterie.py",
                   {"CLE", "CLE_BANQUE_RECOMMANDEE", "lignes_du_scenario", "_fusion_variantee"},
                   {"__name__": "apps.ventes.domain.etude_ci_batterie", "__package__": "apps.ventes.domain"})
    # --- base en mémoire : les lignes du devis ---
    store = []

    class _Lignes:
        def all(self):
            return types.SimpleNamespace(delete=lambda: store.clear())
    devis = types.SimpleNamespace(pk=1, id=1, company="societe", lead=object(), mode_installation="Industriel",
                                  statut="brouillon", etude_params={"scenario": "Les deux (Sans + Avec)", "options": {}},
                                  lignes=_Lignes(), lots=types.SimpleNamespace(all=lambda: []))
    def creer_ligne(d, **ch): store.append(dict(ch))
    # état AVANT : lignes composées puis retouchées par le vendeur
    for li in [dict(produit_id=10, designation="Panneau 600 W", quantite=Decimal(40), prix_unitaire=Decimal(950), variante="sans"),
               dict(produit_id=10, designation="Panneau 600 W", quantite=Decimal(36), prix_unitaire=Decimal(1000), variante="avec"),
               dict(produit_id=20, designation="Onduleur réseau 25 kW", quantite=Decimal(1), prix_unitaire=Decimal(30000), variante="sans"),
               dict(produit_id=21, designation="Onduleur hybride 25 kW", quantite=Decimal(1), prix_unitaire=Decimal(45000), variante="avec"),
               dict(produit_id=30, designation="Batterie 16 kWh", quantite=Decimal(3), prix_unitaire=Decimal(40000), variante="avec"),
               dict(produit_id=None, designation="Transport", quantite=Decimal(1), prix_unitaire=Decimal(3000), variante="")]:
        store.append(li)
    avant = [dict(x) for x in store]
    lig = _charger(V / "domain/lignes.py", {"remplacer_lignes", "MSG_REMPLACEMENT_VIDE"}, {
        "exiger_base_legale_tva": lambda l: None, "_classe_completable": lambda li: None,
        "comptes_panneaux_du_devis": lambda d: {}, "noter_kit_retire": lambda *a, **k: None,
        "retarifer_forfaits_par_panneau": lambda d, **k: [], "creer_ligne": creer_ligne,
        "_champs_des_lignes": lambda lignes_in, company, lot: (
            {k: li.get(k) for k in ("produit_id", "designation", "quantite", "prix_unitaire", "variante")}
            | {"produit_id": li.get("produit"), "quantite": Decimal(str(li["quantite"])),
               "prix_unitaire": Decimal(str(li["prix_unitaire"])), "variante": li.get("variante", "")}
            for li in lignes_in),
        "__name__": "apps.ventes.domain.lignes", "__package__": "apps.ventes.domain"})
    pip = _charger(V / "domain/pipeline.py", {"ecrire_lignes", "MODE_ECRIRE", "ORIGINE_AUTO"}, {
        "specs_de_composition": lambda c: list(c), "_soeurs_suivent_panneaux_retouches": lambda *a: None,
        "_appliquer_preseance_quantite": lambda *a, **k: None, "remplacer_lignes": lig["remplacer_lignes"]})
    def appliquer(d, intention):  # ETAPES_PAR_MODE[MODE_ECRIRE] == ('ecrire_lignes',) (pipeline.py l. 134, 1316)
        if intention.mode == pip["MODE_ECRIRE"]:
            pip["ecrire_lignes"](d, intention.composition, company=intention.company)
    Ligne = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda **k: types.SimpleNamespace(select_related=lambda *a: [])))
    mods = {
        "apps": types.ModuleType("apps"), "apps.ventes": types.ModuleType("apps.ventes"),
        "apps.ventes.domain": types.ModuleType("apps.ventes.domain"),
        "apps.ventes.models": types.SimpleNamespace(LigneDevis=Ligne),
        "django.db": types.SimpleNamespace(transaction=types.SimpleNamespace(atomic=contextlib.nullcontext)),
        "apps.ventes.utils.echeancier": types.SimpleNamespace(EcheancierIncoherent=type("E", (Exception,), {})),
        "apps.ventes.domain.etude_ci_batterie": types.SimpleNamespace(**{k: ecb[k] for k in ("CLE_BANQUE_RECOMMANDEE",)}),
        "apps.ventes.domain.etude_schema": types.SimpleNamespace(ECRAN="ecran", MOTEUR_CI="moteur_ci", ecrire=lambda *a, **k: None),
        "apps.ventes.domain.modifiabilite": types.SimpleNamespace(rebaser_echeancier=lambda *a, **k: None, ttc_du_devis=lambda d: 0),
        "apps.ventes.domain.pipeline": types.SimpleNamespace(MODE_ECRIRE=pip["MODE_ECRIRE"], ORIGINE_AUTO=pip["ORIGINE_AUTO"],
                                                             appliquer=appliquer, IntentionDevis=types.SimpleNamespace),
        "apps.ventes.domain.etude_ci": types.SimpleNamespace(lignes_du_devis_ci=eci["lignes_du_devis_ci"]),
        "apps.ventes.domain.composition": types.SimpleNamespace(**{k: compo[k] for k in ("LigneKit", "fusionner_kits")}),
        "apps.ventes.domain.scenario": types.SimpleNamespace(SCENARIO_AVEC_BATTERIE="Avec batterie"),
        "apps.ventes.moteur_ci.composition": types.SimpleNamespace(nom_client=mci["nom_client"]),
    }
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        rec = _charger(V / "domain/recomposition_batteries_ci.py", {"_ecrire"},
                       {"__name__": "apps.ventes.domain.recomposition_batteries_ci", "__package__": "apps.ventes.domain"})
        # étude recalculée pour N = 2 (catalogue : panneau 1000 HT, onduleur réseau 30 000, hybride 45 000, batterie 40 000)
        def l(p, d, q, pu): return {"produit": p, "designation": d, "quantite": q, "prix_unitaire_ht": pu, "prix_connu": True}
        etude = {"composition": {"lignes": [l(10, "Panneau 600 W", 40, 1000), l(20, "Onduleur réseau 25 kW", 1, 30000)]},
                 "option_avec": {"composition": {"lignes": [l(10, "Panneau 600 W", 30, 1000), l(21, "Onduleur hybride 25 kW", 1, 45000),
                                                            l(30, "Batterie 16 kWh", 2, 40000)]},
                                 "batterie": {"produit": 30, "nom": "Batterie 16 kWh", "quantite_recommandee": 3}}}
        lignes = ecb["lignes_du_scenario"](etude, devis.etude_params["scenario"])
        rec["_ecrire"](devis, etude["option_avec"], 2, 3, lignes, None)
        apres = [dict(x) for x in store]
        # mutant : ne remplacer que l'option « avec »
        store.clear(); store.extend(dict(x) for x in avant)
        gardees = [x for x in avant if x["variante"] != "avec"]
        neuves = [x for x in lignes if x.get("variante") == "avec"]
        store.clear(); store.extend(gardees + [dict(x, produit_id=x["produit_id"]) for x in neuves])
        mutant = [dict(x) for x in store]
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)

    def pu_sans(ls): return next((str(int(Decimal(str(x["prix_unitaire"])))) for x in ls if x["produit_id"] == 10 and x["variante"] == "sans"), None)
    def transport(ls): return any(x["designation"] == "Transport" for x in ls)
    repro = pu_sans(avant) == "950" and pu_sans(apres) == "1000" and not transport(apres) \
        and pu_sans(mutant) == "950" and transport(mutant)
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "recomposition_batteries_ci._ecrire -> pipeline.ecrire_lignes -> lignes.remplacer_lignes",
        "pu_panneau_sans_avant": pu_sans(avant), "pu_panneau_sans_apres": pu_sans(apres),
        "transport_avant": transport(avant), "transport_apres": transport(apres),
        "lignes_apres": [(x["designation"], x["variante"], str(x["quantite"]), str(x["prix_unitaire"])) for x in apres],
        "mutant_pu_sans": pu_sans(mutant), "mutant_transport": transport(mutant)}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

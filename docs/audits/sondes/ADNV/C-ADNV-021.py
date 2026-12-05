# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans base)
"""C-ADNV-021 — l'assistant accepte un devis (et le convertit en bon de commande) SANS carte, alors que l'acceptation
crée dans la même transaction le brouillon de facture d'acompte et le chantier qui réserve le stock ; la règle écrite de
D-COP-5 dit « l'y ajouter seulement si elle ne touche ni argent, ni client, ni suppression, ni stock ».
Exécute le VRAI catalogue (`apps.agent.registry` + `apps.ventes.agent_actions`, importés : champ dérivé `directe`) et la
VRAIE `action_directe` du relais (backend/fastapi_ia/app/services/action_tools.py, chargée par `ast` avec
`DIRECTES_SENSIBLES`), puis lit par `ast` les abonnés réels de `devis_accepted` (facturation → `acompte_a_l_acceptation`,
installations → `create_installation_from_devis` → `seed_reservations` hors mode 'manuelle'). Mutant : retirer
'ventes.devis.accepter' de ACTIONS_DIRECTES → directe False → repro False."""
SONDE = {"constat": "C-ADNV-021", "sha": "5fa95dbf6",
         "attendu": "accepter et convertir_bc : risk=outward, directe=True ; action_directe(tour sans lecture) = True ; "
                    "ventes.vente.facturer (brouillon de facture) garde sa carte ; abonnés de devis_accepted = acompte "
                    "+ chantier/réservation ; D-COP-5 absente de docs/audits/decisions.yml"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
RELAIS = RACINE / "backend/fastapi_ia/app/services/action_tools.py"


def _appels(fichier, fonction):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    for n in ast.walk(arbre):
        if isinstance(n, ast.FunctionDef) and n.name == fonction:
            return sorted({(c.func.attr if isinstance(c.func, ast.Attribute) else getattr(c.func, "id", "?"))
                           for c in ast.walk(n) if isinstance(c, ast.Call)})
    return None


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    if str(DJ) not in sys.path:
        sys.path.insert(0, str(DJ))
    from apps.agent import registry as R
    from apps.ventes import agent_actions as A
    cat = {a.key: a.as_dict() for a in A.VENTES_ACTIONS + A.VENTES_ACTIONS_COPILOTE}
    vues = {k: {"risk": cat[k]["risk"], "directe": cat[k]["directe"]}
            for k in ("ventes.devis.accepter", "ventes.devis.convertir_bc", "ventes.vente.facturer")}
    arbre = ast.parse(RELAIS.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name == "action_directe")
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in ("DIRECTES_SENSIBLES", "RISK_OUTWARD", "RISK_INTERNAL")
                                                     for t in n.targets))]
    ns = {"Optional": lambda *a: None, "Any": object, "ActionContext": object}
    ns["Optional"] = type("O", (), {"__class_getitem__": classmethod(lambda c, x: x)})
    exec(compile(ast.Module(garde, []), str(RELAIS), "exec"), ns)
    tour_sans_lecture = types.SimpleNamespace(message_colle=False, donnees_lues=False)
    tour_apres_lecture = types.SimpleNamespace(message_colle=False, donnees_lues=True)
    relais = {k: {"sans_lecture": ns["action_directe"](tour_sans_lecture, dict(cat[k], key=k)),
                  "apres_lecture": ns["action_directe"](tour_apres_lecture, dict(cat[k], key=k))} for k in vues}
    abonnes = {"facturation._acompte_provisoire_on_devis_accepted":
               _appels(DJ / "apps/facturation/receivers.py", "_acompte_provisoire_on_devis_accepted"),
               "installations.create_installation_from_devis (appelle)":
               [c for c in (_appels(DJ / "apps/installations/services.py", "create_installation_from_devis") or [])
                if c in ("seed_reservations", "methode_reservation_stock")]}
    decisions = (RACINE / "docs/audits/decisions.yml").read_text(encoding="utf-8")
    memoire = (RACINE / "docs/claude-memory/copilote-commercial.md").read_text(encoding="utf-8")
    regle = next((l.strip() for l in memoire.splitlines() if "ni argent, ni client" in l), None)
    mutant = "ventes.devis.accepter" in (R.ACTIONS_DIRECTES - {"ventes.devis.accepter"})
    repro = (vues["ventes.devis.accepter"]["directe"] and vues["ventes.devis.convertir_bc"]["directe"]
             and not vues["ventes.vente.facturer"]["directe"] and relais["ventes.devis.accepter"]["sans_lecture"]
             and "acompte_a_l_acceptation" in (abonnes["facturation._acompte_provisoire_on_devis_accepted"] or [])
             and not mutant)
    return {"repro": bool(repro), "observe": {
        "methode": "rejeu + lecture", "catalogue": vues, "relais_action_directe": relais,
        "DIRECTES_SENSIBLES": sorted(ns["DIRECTES_SENSIBLES"]), "abonnes_devis_accepted": abonnes,
        "D-COP-5_dans_decisions_yml": "D-COP-5" in decisions, "regle_memoire": regle,
        "mutant_directe": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

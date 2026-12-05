# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-013 — une facture émise (SORTIE de stock posée), remise en brouillon puis supprimée ou annulée, ne rend PAS le stock.
Exécute les VRAIES `stock_a_rendre_de_la_vente` / `_retourner_stock_de_la_vente` (apps/ventes/domain/annulation_facture.py)
et les VRAIES `net_marqueurs_vente` / `rouvrir_reservations_vente` (apps/installations/services_solde_vente.py), ast,
ORM bouchonné, sur deux chemins : A = la facture émise supprimée/annulée telle quelle (statut_avant « émise ») ;
B = la même remise en brouillon d'abord (statut_avant « brouillon », ce que relisent `perform_destroy` et
`annuler_facture`). Vérifie par lecture que `remettre_brouillon` ne rend rien au stock et que les deux gestes relisent
le statut courant."""
SONDE = {"constat": "C-APOD-013", "sha": "1a7cf659e",
         "attendu": "A : 10 rendus, réservation rouverte de 10 ; B : 0 rendu (stock reste sorti sans facture vivante), "
                    "réservation NON rouverte (la formule de rouvrir lit le net sorti) — le résultat dépend du chemin"}
import ast, pathlib, re, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
ANNUL = DJ / "apps/ventes/domain/annulation_facture.py"
SOLDE = DJ / "apps/installations/services_solde_vente.py"
CYCLE = DJ / "apps/facturation/views/facture_cycle.py"
VUE = DJ / "apps/facturation/views/facture.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []),
                 str(fichier), "exec"), ns)
    return ns


def _source_methode(fichier, nom):
    texte = fichier.read_text(encoding="utf-8")
    for n in ast.walk(ast.parse(texte)):
        if isinstance(n, ast.FunctionDef) and n.name == nom:
            return ast.get_source_segment(texte, n)
    return ""


def monde():
    journal, marqueurs = [], [{"new_value": "1:10", "old_value": "DEV-1"}]  # solde de la réservation à l'émission
    produit = types.SimpleNamespace(pk=1, id=1, quantite_stock=50)
    resa = types.SimpleNamespace(quantite=0, consomme=True, date_consommation="x", save=lambda **k: None)

    class Mouvements(list):
        def order_by(self, *a): return self
        def filter(self, **k): return Mouvements(m for m in self if m["type_mouvement"] in k.get("type_mouvement__in", [m["type_mouvement"]]))
        def values(self, *c):
            agg = {}
            for m in self:
                agg[(m["produit_id"], m["type_mouvement"])] = agg.get((m["produit_id"], m["type_mouvement"]), 0) + m["quantite"]
            return types.SimpleNamespace(annotate=lambda **k: [{"produit_id": p, "type_mouvement": t, "t": q} for (p, t), q in agg.items()])

    def mouvement(*, produit, type_mouvement, quantite, reference, **kw):
        journal.append({"produit_id": produit.pk, "type_mouvement": type_mouvement, "quantite": quantite, "reference": reference})
        produit.quantite_stock += quantite if type_mouvement == "entree" else -quantite

    class _Act(list):
        def filter(self, **k):
            r = _Act(self)
            if "new_value__startswith" in k: r = _Act(m for m in r if m["new_value"].startswith(k["new_value__startswith"]))
            if "old_value" in k: r = _Act(m for m in r if m["old_value"] == k["old_value"])
            return r
        def values_list(self, champ, flat=True): return [m[champ] for m in self]
    InstallationActivity = types.SimpleNamespace(
        objects=types.SimpleNamespace(filter=lambda **k: _Act(marqueurs).filter(**k),
                                      create=lambda **k: marqueurs.append({"new_value": k["new_value"], "old_value": k["old_value"]})),
        Kind=types.SimpleNamespace(NOTE="note"))
    StockReservation = types.SimpleNamespace(objects=types.SimpleNamespace(select_for_update=lambda: types.SimpleNamespace(
        filter=lambda **k: types.SimpleNamespace(order_by=lambda *a: types.SimpleNamespace(first=lambda: resa)))))
    Installation = types.SimpleNamespace(canonical_statut=lambda s: s, Statut=types.SimpleNamespace(CLOTURE="cloture"))
    Facture = types.SimpleNamespace(Statut=types.SimpleNamespace(BROUILLON="brouillon", ANNULEE="annulee"), objects=types.SimpleNamespace(
        filter=lambda **k: types.SimpleNamespace(exclude=lambda **k: types.SimpleNamespace(exclude=lambda **k: types.SimpleNamespace(exists=lambda: False)))))
    mods = {
        "django.db.models": types.SimpleNamespace(Sum=lambda *a: None),
        "apps.stock.selectors": types.SimpleNamespace(mouvements_par_reference=lambda c, r: Mouvements(m for m in journal if m["reference"] == r)),
        "apps.stock.services": types.SimpleNamespace(mouvement_type_entree=lambda: "entree", mouvement_type_sortie=lambda: "sortie",
                                                    record_stock_movement=mouvement, verrouiller_produit=lambda pid: produit),
        "apps.ventes.models": types.SimpleNamespace(Facture=Facture),
        "apps.installations.models": types.SimpleNamespace(Installation=Installation, InstallationActivity=InstallationActivity,
                                                           StockReservation=StockReservation),
        "apps.installations.services": types.SimpleNamespace(_MARQUEUR_SOLDE_VENTE="solde_vente"),
    }
    return journal, marqueurs, produit, resa, mouvement, mods


def _chemin(statut_avant):
    journal, marqueurs, produit, resa, mouvement, mods = monde()
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        a = _charger(ANNUL, {"stock_a_rendre_de_la_vente", "_retourner_stock_de_la_vente"}, {"__package__": "apps.ventes.domain"})
        s = _charger(SOLDE, {"net_marqueurs_vente", "rouvrir_reservations_vente"}, {"__package__": "apps.installations", "Decimal": Decimal})
        mouvement(produit=produit, type_mouvement="sortie", quantite=10, reference="DEV-1")  # émission
        facture = types.SimpleNamespace(pk=3, company="societe", devis=types.SimpleNamespace(reference="DEV-1"), reference="FAC-202612-0001")
        rendu = a["_retourner_stock_de_la_vente"](facture, statut_avant, None, geste="suppression")
        installation = types.SimpleNamespace(annule=False, statut="en_cours", company="societe")
        rouvertes = s["rouvrir_reservations_vente"](installation, "DEV-1")  # abonné de facture_annulee
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    return {"statut_avant": statut_avant, "rendu": rendu, "stock_final": produit.quantite_stock,
            "reservations_rouvertes": rouvertes, "quantite_resa": resa.quantite}


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    a, b = _chemin("emise"), _chemin("brouillon")
    remettre = _source_methode(CYCLE, "remettre_brouillon")
    lecture = {
        "remettre_brouillon_touche_le_stock": bool(re.search(r"stock", remettre, re.I)),
        "perform_destroy_relit_statut_courant": "statut_avant = instance.statut" in _source_methode(VUE, "perform_destroy"),
        "annuler_facture_relit_statut_courant": "statut_avant = locked.statut" in _source_methode(ANNUL, "annuler_facture"),
        # garde déclarée de l'action : palier responsable + `encaisser` (pas de passe-outre pour une émise sans argent)
        "garde_remettre_brouillon": (re.search(r"url_path='remettre-brouillon',\s*permission_classes=\[([^\]]*)\]",
                                               CYCLE.read_text(encoding="utf-8")) or [None, None])[1],
    }
    return {"repro": a["stock_final"] == 50 and b["stock_final"] == 40 and not lecture["remettre_brouillon_touche_le_stock"], "observe": {
        "methode": "rejeu + lecture", "A_emise_supprimee": a, "B_remise_en_brouillon_puis_supprimee_ou_annulee": b,
        "lecture": lecture,
        "reservation_rouverte_sans_stock_rendu (claim lane C)": b["reservations_rouvertes"] > 0}}

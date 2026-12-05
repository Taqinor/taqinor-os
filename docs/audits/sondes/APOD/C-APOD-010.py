# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-010 — supprimer (passe-outre) une facture dont un avoir de retour a été remis en stock rend le stock deux fois.
Exécute les VRAIES `inventaire`, `blocage`, `supprimer`, `blocage_avoir` (apps/facturation/suppression.py) et les VRAIES
`stock_a_rendre_de_la_vente`, `_retourner_stock_de_la_vente` (apps/ventes/domain/annulation_facture.py), chargées par `ast`,
ORM et services de stock bouchonnés en mémoire. Scénario : stock 50, émission = SORTIE 10 sous DEV-1, avoir de retour
restocké = ENTRÉE 4 sous AVO-1, puis suppression de la facture par le Directeur. Mutant : `blocage` complété du test de
`blocage_avoir` (mouvements sous le numéro de l'avoir) → la suppression est refusée, repro False."""
SONDE = {"constat": "C-APOD-010", "sha": "1a7cf659e",
         "attendu": "blocage ne refuse pas ; supprimer rend 10 sous DEV-1 en plus des 4 déjà rentrés sous AVO-1 : "
                    "stock final 54 au lieu de 50 au plus (4 unités fantômes), mouvements AVO-1 orphelins ; "
                    "blocage_avoir refuserait l'avoir seul"}
import ast, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
SUPPR = RACINE / "backend/django_core/apps/facturation/suppression.py"
ANNUL = RACINE / "backend/django_core/apps/ventes/domain/annulation_facture.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    fonctions = [n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms]
    exec(compile(ast.Module(fonctions, []), str(fichier), "exec"), ns)
    return ns


class _QS(list):
    def all(self): return self
    def exists(self): return bool(self)
    def first(self): return self[0] if self else None
    def select_related(self, *a): return self
    def order_by(self, *a): return self
    def delete(self): self.supprime = True; self.clear()


def monde():
    journal = []  # mouvements de stock : dict(produit_id, type_mouvement, quantite, reference)
    produits = {1: types.SimpleNamespace(pk=1, id=1, quantite_stock=50)}

    class Mouvements(list):
        def order_by(self, *a): return self
        def exists(self): return bool(self)
        def values(self, *champs):
            agg = {}
            for m in self:
                cle = (m["produit_id"], m["type_mouvement"]); agg[cle] = agg.get(cle, 0) + m["quantite"]
            return types.SimpleNamespace(annotate=lambda **k: [
                {"produit_id": p, "type_mouvement": t, "t": q} for (p, t), q in agg.items()])

    def mouvements_par_reference(company, reference):
        return Mouvements(m for m in journal if m["reference"] == reference)

    def record_stock_movement(*, company, produit, type_mouvement, quantite, reference, **kw):
        journal.append({"produit_id": produit.pk, "type_mouvement": type_mouvement, "quantite": quantite, "reference": reference})
        produit.quantite_stock += quantite if type_mouvement == "entree" else -quantite

    St = types.SimpleNamespace(BROUILLON="brouillon", EMISE="emise", EN_RETARD="en_retard", PAYEE="payee", ANNULEE="annulee")
    class Facture:
        Statut = St
        objects = types.SimpleNamespace(filter=lambda **k: types.SimpleNamespace(
            exclude=lambda **k: types.SimpleNamespace(exclude=lambda **k: _QS())))
    devis = types.SimpleNamespace(reference="DEV-1")
    avoir = types.SimpleNamespace(pk=7, reference="AVO-1", company="societe", company_id=1, statut="emis",
                                  Statut=types.SimpleNamespace(ANNULEE="annule"))
    facture = types.SimpleNamespace(
        pk=3, company="societe", company_id=1, devis=devis, reference="FAC-202612-0001", statut=St.EMISE,
        paiements=_QS(), avoirs=_QS([avoir]), notes_debit=_QS(), liaisons_penalite_source=_QS(),
        liaisons_penalite=_QS(), affectations_paiement=_QS(), paiements_portail=_QS())
    facture.delete = lambda: setattr(facture, "supprimee", True)
    avoir.facture = facture
    Paiement = types.SimpleNamespace(STATUTS_NON_COMPTES=("rejete",), objects=types.SimpleNamespace(filter=lambda **k: _QS()))
    stock_services = types.SimpleNamespace(
        mouvement_type_entree=lambda: "entree", mouvement_type_sortie=lambda: "sortie",
        record_stock_movement=record_stock_movement, verrouiller_produit=lambda pid: produits[pid])
    mods = {
        "django.db.models": types.SimpleNamespace(Sum=lambda *a: None, ProtectedError=type("ProtectedError", (Exception,), {})),
        "apps.stock.selectors": types.SimpleNamespace(mouvements_par_reference=mouvements_par_reference),
        "apps.stock.services": stock_services,
        "apps.ventes.models": types.SimpleNamespace(Facture=Facture),
        "apps.facturation.models": types.SimpleNamespace(Paiement=Paiement),
    }
    return journal, produits, facture, avoir, mods, record_stock_movement


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    journal, produits, facture, avoir, mods, mouvement = monde()
    sauve = {k: sys.modules.get(k) for k in list(mods) + ["apps.ventes.domain.annulation_facture"]}
    sys.modules.update(mods)
    try:
        annul = _charger(ANNUL, {"stock_a_rendre_de_la_vente", "_retourner_stock_de_la_vente"},
                         {"__name__": "apps.ventes.domain.annulation_facture", "__package__": "apps.ventes.domain"})
        module_annul = types.SimpleNamespace(_reclasser_avance=lambda p: None, **{
            k: annul[k] for k in ("stock_a_rendre_de_la_vente", "_retourner_stock_de_la_vente")})
        sys.modules["apps.ventes.domain.annulation_facture"] = module_annul
        sup = _charger(SUPPR, {"inventaire", "blocage", "supprimer", "blocage_avoir", "_mad"},
                       {"Decimal": Decimal, "ProtectedError": mods["django.db.models"].ProtectedError,
                        "ConflitEtat": type("ConflitEtat", (Exception,), {})})
        # 1. émission : SORTIE 10 sous DEV-1 ; 2. avoir de retour restocké : ENTRÉE 4 sous AVO-1
        mouvement(company="societe", produit=produits[1], type_mouvement="sortie", quantite=10, reference="DEV-1")
        mouvement(company="societe", produit=produits[1], type_mouvement="entree", quantite=4, reference="AVO-1")
        stock_avant = produits[1].quantite_stock
        refus_avoir_seul = sup["blocage_avoir"](avoir, [], None)
        inv = sup["inventaire"](facture)
        refus = sup["blocage"](facture, inv)
        # Mutant (correctif simulé) : blocage complété du test de blocage_avoir.
        def blocage_corrige(f, i):
            for a in i["avoirs"]:
                if sys.modules["apps.stock.selectors"].mouvements_par_reference(a.company, a.reference).exists():
                    return {"detail": "avoir restocké"}
            return sup["blocage"](f, i)
        refus_mutant = blocage_corrige(facture, inv)
        if refus is None:
            sup["supprimer"](facture, inv, user=None, statut_avant="emise")
        stock_final = produits[1].quantite_stock
        orphelins = [m for m in journal if m["reference"] == "AVO-1"]
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    attendu_max = 50  # la sortie de l'émission rendue UNE fois : 4 (avoir) + 6
    return {"repro": refus is None and stock_final > attendu_max and refus_mutant is not None, "observe": {
        "methode": "rejeu", "fonctions": "suppression.inventaire/blocage/supprimer + annulation_facture.stock_a_rendre_de_la_vente/_retourner_stock_de_la_vente",
        "stock_initial": 50, "stock_apres_emission_et_retour": stock_avant,
        "inv_stock_annonce": inv["stock"], "blocage_facture": refus, "blocage_avoir_seul": refus_avoir_seul,
        "facture_supprimee": getattr(facture, "supprimee", False), "stock_final": stock_final,
        "stock_attendu_au_plus": attendu_max, "unites_fantomes": stock_final - attendu_max,
        "mouvements_orphelins_sous_AVO-1": orphelins, "journal": journal,
        "mutant_blocage_avec_test_avoir": refus_mutant}}

# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-031 — la suppression (ou l'annulation) d'une facture rend au stock la sortie posée sous `devis.reference`
sans retirer ce qu'un retour de matériel VALIDÉ du chantier a déjà rendu : le même matériel rentre deux fois.
Exécute les VRAIES `stock_a_rendre_de_la_vente` + `_retourner_stock_de_la_vente` (ventes/domain/annulation_facture.py),
`sorties_de_la_vente` (ventes/selectors_sorties_vente.py), `quantite_retournable` + `_quantite_sortie_chantier` +
`_sorties_vente_du_chantier` + `_quantite_deja_retournee` (installations/services.py) et `retours_valides_de_la_vente`
(installations/selectors_annulation.py), ast, ORM bouchonné sur un journal de mouvements en mémoire.
1) un retour validé PEUT porter sur la sortie de la facture (le retournable du chantier né du devis = sorties de la vente,
   référence du devis comprise) ; 2) la suppression rend ensuite la sortie entière."""
SONDE = {"constat": "C-APOD-031", "sha": "1a7cf659e",
         "attendu": "stock 50, facture directe SORTIE 10 sous DEV-1 (40), retour chantier validé +3 sous RETOUR-CHT-1 (43) : "
                    "retournable avant retour = 10 ; suppression rend 10 sous DEV-1 → 53 au lieu de 50 (3 unités fantômes)"}
import ast, itertools, pathlib, sys, types
from collections import defaultdict
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
ANNUL = DJ / "apps/ventes/domain/annulation_facture.py"
SORTIES = DJ / "apps/ventes/selectors_sorties_vente.py"
INST = DJ / "apps/installations/services.py"
INST_SEL = DJ / "apps/installations/selectors_annulation.py"
BC = DJ / "apps/ventes/views/bon_commande.py"
SUPPR = DJ / "apps/facturation/suppression.py"


def _charger(fichier, noms, ns):
    texte = fichier.read_text(encoding="utf-8")
    fn = [n for n in ast.parse(texte).body if isinstance(n, ast.FunctionDef) and n.name in noms]
    for n in fn:
        n.decorator_list = []
    exec(compile(ast.Module(fn, []), str(fichier), "exec"), ns)
    return {n.name: ast.get_source_segment(texte, n) for n in fn}


class Sum:
    def __init__(s, champ): s.champ = champ


def monde():
    ids = itertools.count(1)
    journal = []          # mouvements de stock
    retours = []          # lignes de retour de matériel
    produit = types.SimpleNamespace(id=7, pk=7, nom="Panneau", quantite_stock=50)

    class MQS(list):
        def filter(self, **kw):
            r = self
            for k, v in kw.items():
                if k == "type_mouvement__in": r = [m for m in r if m["type_mouvement"] in v]
                else: r = [m for m in r if m[k] == v]
            return MQS(r)
        def order_by(self, *a): return self
        def exists(self): return bool(self)
        def values_list(self, *champs): return [tuple(m[c] if c != "id" else m["id"] for c in champs) for m in self]
        def values(self, *champs):
            base = self
            class V:
                def annotate(_s, **ag):
                    (nom, s_), = ag.items(); g = defaultdict(int)
                    for m in base: g[tuple(m[c] for c in champs)] += m[s_.champ]
                    return [dict(zip(champs, k), **{nom: t}) for k, t in g.items()]
            return V()
    def mouvements_par_reference(company, ref): return MQS([m for m in journal if m["reference"] == ref])
    def record_stock_movement(*, company, produit, type_mouvement, quantite, quantite_avant, quantite_apres, reference, note, created_by=None):
        journal.append({"id": next(ids), "produit_id": produit.id, "type_mouvement": type_mouvement, "quantite": quantite,
                        "reference": reference, "note": note}); produit.quantite_stock = quantite_apres

    class RLQS(list):
        def filter(self, **kw): return self
        def order_by(self): return self
        def aggregate(self, total): return {"total": sum((l.quantite for l in self), Decimal(0)) or None}
        def values_list(self, champ):
            base = self
            return types.SimpleNamespace(annotate=lambda total: [(pid, sum((l.quantite for l in base if l.produit_id == pid), Decimal(0)))
                                                                 for pid in sorted({l.produit_id for l in base})])
    St = types.SimpleNamespace(VALIDE="valide")
    RetourMaterielLigne = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda **kw: RLQS([l for l in retours if l.statut == "valide" and l.produit_id == kw.get("produit_id", l.produit_id)])))
    stock_mods = {
        "apps.stock.selectors": types.SimpleNamespace(mouvements_par_reference=mouvements_par_reference),
        "apps.stock.services": types.SimpleNamespace(mouvement_type_sortie=lambda: "SORTIE", mouvement_type_entree=lambda: "ENTREE",
                                                     record_stock_movement=record_stock_movement, verrouiller_produit=lambda pid: produit),
        "apps.installations.models_retour_materiel": types.SimpleNamespace(RetourMateriel=types.SimpleNamespace(Statut=St),
                                                                            RetourMaterielLigne=RetourMaterielLigne),
        "apps.installations.models": types.SimpleNamespace(ConsommationLigne=None),
    }
    return journal, retours, produit, stock_mods, record_stock_movement


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    journal, retours, produit, stock_mods, record = monde()
    company = object()
    devis = types.SimpleNamespace(id=1, pk=1, reference="DEV-1")
    chantier = types.SimpleNamespace(devis_id=1, company=company, reference="CHT-1")
    FSt = types.SimpleNamespace(BROUILLON="brouillon", ANNULEE="annulee", EMISE="emise")
    Facture = types.SimpleNamespace(Statut=FSt, objects=types.SimpleNamespace(filter=lambda **kw: types.SimpleNamespace(
        exclude=lambda **k: types.SimpleNamespace(exclude=lambda **k2: types.SimpleNamespace(exists=lambda: False)))))
    vide = types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda **kw: types.SimpleNamespace(values_list=lambda *a, **k: [])))
    ns_v = {"__package__": "apps.ventes", "__name__": "apps.ventes.selectors_sorties_vente"}
    ns_i = {"__package__": "apps.installations", "__name__": "apps.installations.services", "Decimal": Decimal,
            "_quantite_soldee_par_vente": lambda inst, pid: 10}      # marqueur posé par solder_reservations_chantier_vente
    ns_s = {"__package__": "apps.installations", "__name__": "apps.installations.selectors_annulation"}
    ns_a = {"__package__": "apps.ventes.domain", "__name__": "apps.ventes.domain.annulation_facture"}
    mods = dict(stock_mods)
    mods.update({
        "django": types.ModuleType("django"), "django.db": types.ModuleType("django.db"),
        "django.db.models": types.SimpleNamespace(Sum=Sum),
        "apps": types.ModuleType("apps"), "apps.ventes": types.ModuleType("apps.ventes"),
        "apps.ventes.domain": types.ModuleType("apps.ventes.domain"), "apps.installations": types.ModuleType("apps.installations"),
        "apps.stock": types.ModuleType("apps.stock"),
        "apps.ventes.models": types.SimpleNamespace(Facture=Facture, BonCommande=vide, Devis=vide),
        "apps.installations.selectors": types.SimpleNamespace(installation_for_devis=lambda d, company=None: chantier),
    })
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        src_v = _charger(SORTIES, ("sorties_de_la_vente",), ns_v)
        mods_sel = types.SimpleNamespace(sorties_de_la_vente=ns_v["sorties_de_la_vente"], devis_de_la_societe=lambda i, c: devis,
                                         devis_predecesseurs_revision_ids=lambda d: [])
        sys.modules["apps.ventes.selectors"] = mods_sel; sauve.setdefault("apps.ventes.selectors", None)
        _charger(INST, ("quantite_retournable", "_quantite_sortie_chantier", "_sorties_vente_du_chantier", "_quantite_deja_retournee",
                        "valider_retour_materiel"), ns_i)
        src_s = _charger(INST_SEL, ("retours_valides_de_la_vente",), ns_s)
        src_a = _charger(ANNUL, ("stock_a_rendre_de_la_vente", "_retourner_stock_de_la_vente"), ns_a)
        # 1. émission de la facture directe : SORTIE 10 sous DEV-1 (reserver_stock_devis_facture → decompter_stock_lignes)
        record(company=company, produit=produit, type_mouvement="SORTIE", quantite=10, quantite_avant=50, quantite_apres=40,
               reference="DEV-1", note="Facturation directe — devis DEV-1")
        retournable_avant = ns_i["quantite_retournable"](chantier, 7)
        # 2. retour de matériel de 3 validé sur le chantier : la VRAIE valider_retour_materiel (verrou retiré)
        ligne = types.SimpleNamespace(produit_id=7, quantite=Decimal(3), statut="brouillon", stock_applique=False, designation="Panneau",
                                      save=lambda **k: None)
        retour = types.SimpleNamespace(statut="brouillon", installation=chantier, save=lambda **k: None,
                                       lignes=types.SimpleNamespace(select_related=lambda *a: types.SimpleNamespace(all=lambda: [ligne])))
        stock_mods["apps.stock.selectors"].lock_produit = lambda pid: produit
        sys.modules["django.utils"] = types.SimpleNamespace(timezone=types.SimpleNamespace(now=lambda: "maintenant"))
        sauve.setdefault("django.utils", None)
        retours.append(ligne)
        appliquees = ns_i["valider_retour_materiel"](retour, None)
        ligne.statut = retour.statut
        stock_apres_retour = produit.quantite_stock
        revenus = ns_s["retours_valides_de_la_vente"](1, company)
        dehors = ns_v["sorties_de_la_vente"](1, company)
        # 3. suppression de la facture par le Directeur (suppression.py::supprimer → _retourner_stock_de_la_vente)
        facture = types.SimpleNamespace(pk=99, devis=devis, company=company, reference="FAC-202612-0005")
        annonce = ns_a["stock_a_rendre_de_la_vente"](facture, "emise")
        rendu = ns_a["_retourner_stock_de_la_vente"](facture, "emise", None, geste="suppression")
        stock_final = produit.quantite_stock
        # mutant : la règle du jumeau bon_commande.py::_stock_sorti_pour_bc (plafond = dehors − revenus)
        corrige = {pid: min(q, max(0, int(dehors.get(pid, 0) - revenus.get(pid, 0)))) for pid, q in annonce.items()}
    finally:
        for k, v in sauve.items():
            if v is None: sys.modules.pop(k, None)
            else: sys.modules[k] = v
    texte_bc = BC.read_text(encoding="utf-8")
    texte_suppr = SUPPR.read_text(encoding="utf-8")
    lecture = {
        "jumeau_bc_deduit_retours": "retours_valides_de_la_vente" in texte_bc,
        "annulation_facture_deduit_retours": "retours_valides_de_la_vente" in "".join(src_a.values()),
        "retour_reference": "reference=f'RETOUR-{installation.reference}'" in INST.read_text(encoding="utf-8"),
        "sorties_de_la_vente_inclut_reference_devis": "refs = {devis.reference" in src_v["sorties_de_la_vente"],
        "suppression_appelle_retourner_stock": "_retourner_stock_de_la_vente(facture, statut_avant, user, geste='suppression')" in texte_suppr,
        "annuler_facture_appelle_retourner_stock": "_retourner_stock_de_la_vente(locked, statut_avant, user)" in ANNUL.read_text(encoding="utf-8"),
    }
    stock_mutant = 50 - 10 + 3 + sum(corrige.values())
    return {"repro": retournable_avant >= 3 and appliquees == 1 and stock_final == 53 and not lecture["annulation_facture_deduit_retours"],
            "observe": {"methode": "rejeu + lecture", "retournable_du_chantier_avant_retour": str(retournable_avant),
                        "retour_valide_lignes_appliquees": appliquees, "stock_apres_retour": stock_apres_retour,
                        "retours_valides_de_la_vente": {k: str(v) for k, v in revenus.items()},
                        "annonce_au_directeur": annonce, "rendu_sous_DEV-1": rendu, "stock_final": stock_final,
                        "stock_attendu": 50, "unites_fantomes": stock_final - 50,
                        "mutant_regle_du_jumeau": {"rendu": corrige, "stock_final": stock_mutant},
                        "journal": [(m["type_mouvement"], m["quantite"], m["reference"]) for m in journal], "lecture": lecture}}

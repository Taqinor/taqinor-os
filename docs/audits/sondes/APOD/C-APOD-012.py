# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-012 — une facture payée remise en brouillon (passe-outre) puis baissée sous le payé perd le trop-perçu.
Exécute les VRAIES `Facture.montant_du` + `decomposition_du` (apps/facturation/models.py), `recalculer_statut_paiement`
(apps/ventes/domain/encaissements.py), `rederiver_statut_a_la_reemission` (apps/facturation/reemission.py),
`LigneFactureViewSet._check_immuable` (apps/facturation/views/ligne_facture.py) et `_effet_remise_brouillon`
(apps/facturation/views/facture_cycle.py), chargées par `ast`, ORM bouchonné. Scénario : TTC 10 000 payée 10 000,
remise en brouillon par le Directeur, TTC passé à 6 000 par l'équipe, réémise. Lit aussi la garde de `perform_update`,
les appelants de `crediter_trop_percu_en_avance` et le calcul du relevé client."""
SONDE = {"constat": "C-APOD-012", "sha": "1a7cf659e",
         "attendu": "édition du brouillon acceptée (montant + lignes) ; réémise : statut payée, reste dû 0, payé 10 000 > "
                    "facturé 6 000, aucune avance créée ; relevé client lit montant_du (borné à 0) : les 4 000 disparaissent"}
import ast, pathlib, re, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODELS = DJ / "apps/facturation/models.py"
ENC = DJ / "apps/ventes/domain/encaissements.py"
REEM = DJ / "apps/facturation/reemission.py"
LIGNE = DJ / "apps/facturation/views/ligne_facture.py"
CYCLE = DJ / "apps/facturation/views/facture_cycle.py"
VUE = DJ / "apps/facturation/views/facture.py"
RELEVE = DJ / "apps/ventes/selectors_facturation.py"
OPS = DJ / "apps/ventes/domain/facturation_ops.py"


def _fonctions(fichier, noms, dans_classe=None):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = arbre.body
    if dans_classe:
        corps = next(n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == dans_classe).body
    trouve = []
    for n in corps:
        if isinstance(n, ast.FunctionDef) and n.name in noms:
            n.decorator_list = []
            trouve.append(n)
    return compile(ast.Module(trouve, []), str(fichier), "exec")


def _appelants(fichier, cible):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    out = []
    for n in ast.walk(arbre):
        if isinstance(n, ast.FunctionDef):
            if any(isinstance(c, ast.Call) and getattr(c.func, "id", getattr(c.func, "attr", "")) == cible for c in ast.walk(n)):
                out.append(n.name)
    return out


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    St = types.SimpleNamespace(BROUILLON="brouillon", EMISE="emise", EN_RETARD="en_retard", PAYEE="payee", ANNULEE="annulee")
    ns_m = {}
    exec(_fonctions(MODELS, {"decomposition_du"}), ns_m)
    exec(_fonctions(MODELS, {"montant_du"}, dans_classe="Facture"), ns_m)
    avances_creees = []

    class Facture:
        Statut = St
        def __init__(s):
            s.total_ttc = Decimal("10000"); s.notes_debit_total = Decimal("0"); s.montant_paye = Decimal("10000")
            s.retenues_subies_total = Decimal("0"); s.avoirs_total = Decimal("0"); s.abandon_montant = None
            s.statut = St.PAYEE; s.reference = "FAC-202612-0001"
        montant_du = property(lambda s: ns_m["montant_du"](s))
        refresh_from_db = lambda s: None
        abandons_creance = types.SimpleNamespace(exists=lambda: False)

    def marquer_facture_soldee(f, **k):
        f.statut = St.PAYEE; return True

    sauve = {k: sys.modules.get(k) for k in ("apps.ventes.models", "django.utils", "apps.ventes.domain.encaissements",
                                             "core.conflit_etat")}
    sys.modules["apps.ventes.models"] = types.SimpleNamespace(Facture=Facture)
    sys.modules["django.utils"] = types.SimpleNamespace(timezone=None)
    sys.modules["core.conflit_etat"] = types.SimpleNamespace(ConflitEtat=type("ConflitEtat", (Exception,), {}))
    try:
        ns_e = {"marquer_facture_soldee": marquer_facture_soldee, "Decimal": Decimal}
        exec(_fonctions(ENC, {"recalculer_statut_paiement"}), ns_e)
        sys.modules["apps.ventes.domain.encaissements"] = types.SimpleNamespace(
            argent_rattache=lambda f: {"paiements": ["P-10000"]}, recalculer_statut_paiement=ns_e["recalculer_statut_paiement"])
        ns_r = {}; exec(_fonctions(REEM, {"rederiver_statut_a_la_reemission"}), ns_r)
        ns_l = {}; exec(_fonctions(LIGNE, {"_check_immuable"}, dans_classe="LigneFactureViewSet"), ns_l)
        ns_c = {"Facture": Facture}; exec(_fonctions(CYCLE, {"_effet_remise_brouillon"}), ns_c)

        f = Facture()
        effet_annonce = ns_c["_effet_remise_brouillon"](f, "1 paiement (10 000,00 MAD)", False)
        f.statut = St.BROUILLON                                   # remettre_brouillon (passe-outre)
        try:
            ns_l["_check_immuable"](None, f); lignes_modifiables = True
        except Exception:
            lignes_modifiables = False
        f.total_ttc = Decimal("6000")                             # PATCH / lignes par l'équipe
        f.statut = St.EMISE                                       # emettre_facture (référence gardée)
        ns_r["rederiver_statut_a_la_reemission"](f, user=None)
        d = ns_m["decomposition_du"](f)
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    garde_maj = re.search(r"if facture\.statut != Facture\.Statut\.BROUILLON and argent_touche:", VUE.read_text(encoding="utf-8"))
    releve = re.search(r"def releve_client_portail.*?du = facture\.montant_du", RELEVE.read_text(encoding="utf-8"), re.S)
    appelants = {p.name: _appelants(p, "crediter_trop_percu_en_avance") for p in (OPS, ENC, REEM)}
    trop_percu = d["paye"] - d["facture"]
    return {"repro": f.statut == St.PAYEE and f.montant_du == 0 and trop_percu > 0 and lignes_modifiables
                     and bool(garde_maj) and not appelants["reemission.py"], "observe": {
        "methode": "rejeu + lecture",
        "effet_annonce_au_directeur": effet_annonce,
        "perform_update_gele_l_argent_seulement_hors_brouillon": bool(garde_maj),
        "lignes_modifiables_en_brouillon": lignes_modifiables,
        "apres_reemission": {"statut": f.statut, "montant_du": str(f.montant_du), "decomposition": {k: str(v) for k, v in d.items()},
                             "trop_percu_non_credite": str(trop_percu)},
        "appelants_crediter_trop_percu_en_avance": appelants,
        "releve_client_lit_montant_du_borne": bool(releve)}}

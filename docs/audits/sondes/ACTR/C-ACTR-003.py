# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-003 — l'état des paiements d'un acte est vérifié à l'ÉMISSION seulement : signé ensuite contre un ERP qui a changé.
Exécute les VRAIS `motif_refus_emission`, `_garde_signature`, `_garde_distance`, `empreinte` (contrats/services.py),
chargés par `ast`, et les vrais modules purs `contrats.contenu` (`tranches_convenues`, `situation`, `paiement_suppose`,
`avertissements`) et `contrats.liens`. Scénario A : 110 400 DH, 30/60/10 ; livraison « tranche réglée » émise quand
99 360 DH sont enregistrés (le texte vaut reçu de 90 %) ; le chèque du matériel (66 240) est REJETÉ (payé compté 33 120) ;
le client signe sur place ou à distance. Scénario B : PV de réception émis quand 99 360 sont payés (« reconnaît devoir
11 040 ») ; le solde est encaissé avant la signature à distance. Mutant : une garde de signature qui rejoue
`paiement_suppose` / l'exigible sur la vente du jour → refus, repro False."""
SONDE = {"constat": "C-ACTR-003", "sha": "ce5238539",
         "attendu": "A : motif_refus_emission None à l'émission, rejoué après le rejet il refuse (paiement_non_enregistre) "
                    "mais _garde_signature et _garde_distance laissent signer « 90 % réglés » ; B : le PV figé dit 11040.00 "
                    "exigible, la vente du jour 0.00, signature à distance acceptée"}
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
    from apps.documents.contrats import types as T, contenu as K, liens as L
    plan = [{"cle": c, "key": c, "libelle": c, "unite": "pourcentage", "valeur": Decimal(v)}
            for c, v in (("acompte", "30"), ("materiel", "60"), ("solde", "10"))]
    sauve = {k: sys.modules.get(k) for k in ("apps.ventes.utils.echeancier",)}
    sys.modules["apps.ventes.utils.echeancier"] = types.SimpleNamespace(UNITE_MONTANT="montant")
    try:
        prix = Decimal("110400.00")
        tr = K.tranches_convenues(plan, prix)

        def vente(paye, paiements):
            return {"tranches": tr, "prix_ttc": prix, "paye": paye, "reste": prix - paye, "paiements": paiements}

        Erreur = type("ErreurActe", (Exception,), {"__init__": lambda self, code, detail="", status=409: Exception.__init__(self, code)})
        ns = {"T": T, "K": K, "json": json, "hashlib": __import__("hashlib"), "ErreurActe": Erreur,
              "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"}
        _charger(_source("contrats/services.py"), {"motif_refus_emission", "_garde_chantier", "_garde_signature",
                                                    "_garde_distance", "empreinte", "_json_canonique",
                                                    "LienPublicMort", "jumelle_emise"}, ns)
        chantier = types.SimpleNamespace(pk=7, annule=False, company_id=1)

        def acte(type_acte, variante, contenu):
            return types.SimpleNamespace(pk=20, type=type_acte, variante=variante, statut=T.BROUILLON, chantier=chantier,
                                         surcharges={}, surcharges_ar={}, contenu=contenu, contenu_ar=None)

        def essais(a, lien):
            sortie = {}
            try:
                ns["_garde_signature"](a); sortie["sur_place_ou_papier"] = "acceptée"
            except Erreur as e:
                sortie["sur_place_ou_papier"] = f"refusée {e}"
            try:
                ns["_garde_distance"](a, "fr", lien); sortie["a_distance"] = "acceptée"
            except Exception as e:  # noqa: BLE001
                sortie["a_distance"] = f"refusée {type(e).__name__} {e}"
            return sortie

        # ── A : livraison « tranche réglée »
        paiements_ok = [{"date": "2026-11-20", "montant": "33120.00"}, {"date": "2026-11-28", "montant": "66240.00"}]
        v_emission = vente(Decimal("99360.00"), paiements_ok)
        liv = acte(T.LIVRAISON, T.TRANCHE_REGLEE, None)
        refus_emission = ns["motif_refus_emission"](liv, types.SimpleNamespace(vente=lambda: v_emission), jumelle=False)
        _etats, p = K.situation(T.LIVRAISON, T.TRANCHE_REGLEE, v_emission)
        liv.contenu = {"paiement": {"total_regle": p["total_regle"], "pourcentage_regle": p["pourcentage_regle"]}}
        liv.statut = T.EMIS
        v_rejet = vente(Decimal("33120.00"), paiements_ok[:1])  # chèque du matériel rejeté : non compté
        manque = K.paiement_suppose(liv, v_rejet)
        refus_si_rejoue = ns["motif_refus_emission"](
            types.SimpleNamespace(**dict(vars(liv), statut=T.BROUILLON)), types.SimpleNamespace(vente=lambda: v_rejet),
            jumelle=False)
        a = essais(liv, ns["empreinte"](liv.contenu))
        avert_liv = K.avertissements(liv)

        # ── B : PV de réception, solde encaissé entre l'émission et la signature
        rec = acte(T.RECEPTION, "", None)
        _e, p_rec = K.situation(T.RECEPTION, "", v_emission)
        rec.contenu = {"paiement": {"exigible_maintenant": p_rec["exigible_maintenant"]}}
        rec.statut = T.EMIS
        v_solde = vente(prix, paiements_ok + [{"date": "2026-12-02", "montant": "11040.00"}])
        _e2, p_jour = K.situation(T.RECEPTION, "", v_solde)
        b = essais(rec, ns["empreinte"](rec.contenu))

        # Mutant : la garde de signature rejoue la vente du jour.
        def garde_mutante(a_, v):
            if K.paiement_suppose(a_, v):
                return "refus paiement_non_enregistre"
            if a_.type == T.RECEPTION:
                _x, pj = K.situation(T.RECEPTION, "", v)
                if pj["exigible_maintenant"] != a_.contenu["paiement"]["exigible_maintenant"]:
                    return "refus document_modifie (exigible changé)"
            return None
        mutant = {"A": garde_mutante(liv, v_rejet), "B": garde_mutante(rec, v_solde)}
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (refus_emission is None and manque is not None and refus_si_rejoue is not None
             and a["sur_place_ou_papier"] == "acceptée" and a["a_distance"] == "acceptée" and avert_liv == []
             and rec.contenu["paiement"]["exigible_maintenant"] != p_jour["exigible_maintenant"]
             and b["a_distance"] == "acceptée" and all(mutant.values()))
    return {"repro": repro, "observe": {
        "methode": "rejeu (ast + modules purs réels)",
        "A_livraison": {"refus_a_l_emission": refus_emission, "contenu_fige": liv.contenu["paiement"],
                        "paye_apres_rejet": "33120.00", "paiement_suppose_du_jour": manque,
                        "motif_refus_emission_rejoue": refus_si_rejoue and refus_si_rejoue[0],
                        "signature": a, "avertissements": avert_liv},
        "B_reception": {"exigible_fige": rec.contenu["paiement"]["exigible_maintenant"],
                        "exigible_du_jour": p_jour["exigible_maintenant"], "signature": b},
        "mutant_garde_rejouant_la_vente": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

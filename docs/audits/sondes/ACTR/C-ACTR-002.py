# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-002 — dés-acceptation puis ré-acceptation : le contrat ÉMIS revient « émis » tel quel, sans relire la vente corrigée.
Exécute les VRAIS `annuler_dossier`, `preparer_dossier`, `_garde_distance`, `empreinte` (contrats/services.py) et
`_preparer_dossier_on_devis_accepted` / `preparer_dossier_du_devis` (receivers.py), chargés par `ast`, plus les vrais
modules purs `contrats.contenu` et `contrats.liens` ; ORM, transaction, portail bouchonnés. Scénario : contrat émis à
100 000 DH (contenu figé) ; lead sorti de « Signé » → `annuler_dossier` ; le devis redevenu « envoyé » est corrigé SUR
PLACE à 90 000 DH (QJR5, même référence) ; ré-acceptation → chantier réactivé puis `devis_accepted`. Mutant :
`preparer_dossier` qui rétablit un acte émis en BROUILLON (à ré-émettre sur la vente du jour) → lien mort, repro False."""
SONDE = {"constat": "C-ACTR-002", "sha": "ce5238539",
         "attendu": "après ré-acceptation : contrat de nouveau « emis » à 100000.00 alors que la vente dit 90000.00, "
                    "remis au portail, avertissements [], ancien lien envoyable et signable avec son empreinte"}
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
    transaction = types.SimpleNamespace(atomic=contextlib.nullcontext, on_commit=lambda f: f())
    devis = types.SimpleNamespace(pk=1, reference="DEV-202611-0001", company="societe")
    chantier = types.SimpleNamespace(pk=7, company="societe", company_id=1, annule=False, reference="CHT-2026-11-0007",
                                     devis=devis, client_id=3)
    actes = {}
    for i, (ty, var, _r) in enumerate(T.LIGNES_DOSSIER):
        actes[(ty, var)] = types.SimpleNamespace(
            pk=10 + i, type=ty, variante=var, statut=T.BROUILLON, statut_avant_annulation="", motif_annulation="",
            reference=K.reference_acte(ty, chantier.reference, chantier.pk), chantier=chantier, company_id=1,
            contenu=None, contenu_ar=None, save=lambda **k: None)
    contrat = actes[(T.CONTRAT, "")]
    contrat.statut = T.EMIS
    contrat.contenu = {"prix": {"total_ttc": "100000.00"}, "chantier": {"devis_reference": devis.reference}}
    empreinte_du_lien = None

    class _QS(list):
        def filter(self, **k): return self
        def exclude(self, statut__in=(), **k): return _QS(a for a in self if a.statut not in statut__in)
        def order_by(self, *a): return sorted(self, key=lambda a: a.pk)

    class _Objets:
        def get_or_create(self, *, type, variante, defaults=None, **k):
            return actes[(type, variante)], False
        def filter(self, **k): return _QS(actes.values())
        def select_for_update(self, **k): return self
    modele = types.SimpleNamespace(objects=_Objets())
    portail = {"retire": [], "remis": []}
    ns_srv = {"T": T, "K": K, "transaction": transaction, "json": json, "hashlib": __import__("hashlib"),
              "ErreurActe": type("ErreurActe", (Exception,), {}), "_modele_acte": lambda: modele,
              "retirer_du_portail": lambda a: portail["retire"].append(a.pk),
              "remettre_au_portail": lambda a: portail["remis"].append(a.pk),
              "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"}
    sauve = {k: sys.modules.get(k) for k in ("apps.documents.models", "apps.documents.contrats.services",
                                            "apps.installations.selectors")}
    sys.modules["apps.documents.models"] = types.SimpleNamespace(ActeContractuel=modele)
    sys.modules["apps.installations.selectors"] = types.SimpleNamespace(
        installation_for_devis=lambda d, company: chantier)
    try:
        _charger(_source("contrats/services.py"), {"preparer_dossier", "annuler_dossier", "_garde_distance",
                                                    "empreinte", "_json_canonique", "LienPublicMort"}, ns_srv)
        sys.modules["apps.documents.contrats.services"] = types.SimpleNamespace(preparer_dossier=ns_srv["preparer_dossier"])
        ns_rec = _charger(_source("receivers.py"), {"_chantier_du_devis", "preparer_dossier_du_devis"},
                          {"transaction": transaction, "logger": types.SimpleNamespace(exception=print),
                           "__name__": "apps.documents.receivers", "__package__": "apps.documents"})
        arbre = ast.parse(_source("receivers.py").read_text(encoding="utf-8"))
        rec = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_preparer_dossier_on_devis_accepted")
        rec.decorator_list = []
        exec(compile(ast.Module([rec], []), "receivers.py", "exec"), ns_rec)

        empreinte_du_lien = ns_srv["empreinte"](contrat.contenu)  # la page du lien WhatsApp envoyé
        # 1. Dés-acceptation : chantier annulé (installations) + annuler_dossier (receveur documents).
        chantier.annule = True
        nb_annules = ns_srv["annuler_dossier"](chantier, "Acceptation du devis annulée")
        etat_apres_annulation = (contrat.statut, contrat.statut_avant_annulation)
        # 2. Devis « envoyé » corrigé sur place (QJR5) : la vente du jour vaut 90 000.
        vente_du_jour = Decimal("90000.00")
        # 3. Ré-acceptation : chantier réactivé, puis devis_accepted.
        chantier.annule = False
        ns_rec["_preparer_dossier_on_devis_accepted"](None, devis=devis, user=None)
        avert = K.avertissements(contrat)
        try:
            ns_srv["_garde_distance"](contrat, "fr", empreinte_du_lien)
            garde = "acceptée (ancien lien signable)"
        except Exception as e:  # noqa: BLE001
            garde = f"refusée : {type(e).__name__} {e}"
        # Mutant : un acte ÉMIS rétabli revient BROUILLON (re-figé sur la vente du jour à la ré-émission).
        mutant_acte = types.SimpleNamespace(statut=T.ANNULE, statut_avant_annulation=T.EMIS, chantier=chantier)
        mutant_acte.statut = T.BROUILLON if mutant_acte.statut_avant_annulation == T.EMIS else mutant_acte.statut_avant_annulation
        mutant_envoyable = L.envoyable(mutant_acte)
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (etat_apres_annulation == (T.ANNULE, T.EMIS) and contrat.statut == T.EMIS
             and contrat.contenu["prix"]["total_ttc"] == "100000.00" and vente_du_jour != Decimal("100000.00")
             and avert == [] and L.envoyable(contrat) and garde.startswith("acceptée")
             and contrat.pk in portail["remis"] and mutant_envoyable is False)
    return {"repro": repro, "observe": {
        "methode": "rejeu (ast + modules purs réels, ORM bouchonné)",
        "actes_annules": nb_annules, "contrat_apres_desacceptation": etat_apres_annulation,
        "vente_corrigee_ttc": str(vente_du_jour), "contrat_apres_reacceptation": contrat.statut,
        "contrat_prix_fige": contrat.contenu["prix"]["total_ttc"], "avertissements": avert,
        "portail": portail, "envoyable": L.envoyable(contrat),
        "garde_distance_empreinte_ancien_lien": garde, "mutant_rouvert_en_brouillon_envoyable": mutant_envoyable}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

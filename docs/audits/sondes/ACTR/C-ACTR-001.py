# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-001 — une révision V2 acceptée (avenant) laisse le contrat ÉMIS au prix de V1, sans avertissement, signable.
Exécute les VRAIS `_preparer_dossier_on_devis_accepted` / `preparer_dossier_du_devis` (apps/documents/receivers.py),
`preparer_dossier`, `_garde_distance`, `empreinte` (contrats/services.py) et `_prochaine_action` (contrats/selectors.py),
chargés par `ast`, plus les vrais modules purs `contrats.contenu.avertissements` et `contrats.liens` ; ORM, transaction
et sélecteur du chantier bouchonnés en mémoire. Scénario : V1 accepté 100 000 DH, contrat émis (contenu figé
100 000, devis V1) ; V2 à 90 000 DH acceptée → le chantier passe sur V2 (effet de
`installations/services.py::_rattacher_chantier_de_revision`) puis `devis_accepted(devis=V2, avenant_de=V1)`.
Mutant : `avertissements` qui, hors brouillon, compare le prix figé au prix de la vente du jour → un avertissement
« contrat à refaire » apparaît, repro False."""
SONDE = {"constat": "C-ACTR-001", "sha": "ce5238539",
         "attendu": "après l'acceptation de V2 : contrat toujours « emis », contenu prix 100000.00 / devis V1, "
                    "avertissements [] , envoyable et signable à distance avec l'empreinte du lien, prochaine action "
                    "« Faire signer le contrat » ; la vente du chantier dit 90000.00"}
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
    v1 = types.SimpleNamespace(pk=1, reference="DEV-202611-0001", company="societe")
    v2 = types.SimpleNamespace(pk=2, reference="DEV-202611-0001-V2", company="societe")
    chantier = types.SimpleNamespace(pk=7, company="societe", company_id=1, annule=False, reference="CHT-2026-11-0007",
                                     devis=v1, client_id=3)
    actes = {}
    for i, (ty, var, _r) in enumerate(T.LIGNES_DOSSIER):
        actes[(ty, var)] = types.SimpleNamespace(
            pk=10 + i, type=ty, variante=var, statut=T.BROUILLON, statut_avant_annulation="", motif_annulation="",
            reference=K.reference_acte(ty, chantier.reference, chantier.pk), chantier=chantier, company_id=1,
            contenu=None, contenu_ar=None, save=lambda **k: None)
    contrat = actes[(T.CONTRAT, "")]
    contrat.statut = T.EMIS  # émis sur V1 : contenu figé
    contrat.contenu = {"prix": {"total_ttc": "100000.00"}, "chantier": {"devis_reference": v1.reference}}
    contrat.contenu_ar = {"prix": {"total_ttc": "100000.00"}}

    class _Objets:
        def get_or_create(self, *, type, variante, defaults=None, **k):
            return actes[(type, variante)], False
        def filter(self, **k):
            return types.SimpleNamespace(order_by=lambda *a: sorted(actes.values(), key=lambda a: a.pk))
    modeles = types.SimpleNamespace(ActeContractuel=types.SimpleNamespace(objects=_Objets()))
    portail = []
    ns_srv = {"T": T, "K": K, "transaction": transaction, "remettre_au_portail": lambda a: portail.append(a.pk),
              "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"}
    sauve = {k: sys.modules.get(k) for k in ("apps.documents.models", "apps.documents.contrats.services",
                                            "apps.installations.selectors")}
    sys.modules["apps.documents.models"] = modeles
    sys.modules["apps.installations.selectors"] = types.SimpleNamespace(
        installation_for_devis=lambda devis, company: chantier if chantier.devis is devis else None)
    try:
        ns_srv.update(json=json, hashlib=__import__("hashlib"), ErreurActe=type("ErreurActe", (Exception,), {}))
        _charger(_source("contrats/services.py"), {"preparer_dossier", "_garde_distance", "empreinte",
                                                    "_json_canonique", "LienPublicMort"}, ns_srv)
        srv = types.SimpleNamespace(**{k: ns_srv[k] for k in ("preparer_dossier",)})
        sys.modules["apps.documents.contrats.services"] = srv
        ns_rec = _charger(_source("receivers.py"), {"_chantier_du_devis", "preparer_dossier_du_devis"},
                          {"transaction": transaction, "logger": types.SimpleNamespace(exception=print),
                           "__name__": "apps.documents.receivers", "__package__": "apps.documents"})
        # la fonction décorée : on prend le corps réel sans le décorateur @receiver
        arbre = ast.parse(_source("receivers.py").read_text(encoding="utf-8"))
        rec = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_preparer_dossier_on_devis_accepted")
        rec.decorator_list = []
        exec(compile(ast.Module([rec], []), "receivers.py", "exec"), ns_rec)
        ns_sel = _charger(_source("contrats/selectors.py"), {"_prochaine_action"}, {"T": T, "K": K})

        # 1. Acceptation de V2 : le chantier passe sur V2, puis l'événement (avenant_de = V1).
        chantier.devis = v2
        ns_rec["_preparer_dossier_on_devis_accepted"](None, devis=v2, user=None, avenant_de=v1.pk)
        vente_v2 = {"prix_ttc": Decimal("90000.00"), "reste": Decimal("90000.00")}
        avert = K.avertissements(contrat)
        empreinte_lien = ns_srv["empreinte"](contrat.contenu)
        try:
            ns_srv["_garde_distance"](contrat, "fr", empreinte_lien)
            garde = "acceptée (signature à distance possible)"
        except Exception as e:  # noqa: BLE001
            garde = f"refusée : {type(e).__name__} {e}"
        action = ns_sel["_prochaine_action"](chantier, sorted(actes.values(), key=lambda a: a.pk), vente_v2)

        # Mutant : avertissements hors brouillon comparant le prix figé à la vente du jour.
        def avert_mutant(acte, vente):
            fige = Decimal(((acte.contenu or {}).get("prix") or {}).get("total_ttc") or "0")
            return [] if fige == vente["prix_ttc"] else [f"Contrat émis à {fige} : la vente dit {vente['prix_ttc']}, avenant à faire signer."]
        mutant = avert_mutant(contrat, vente_v2)
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (contrat.statut == T.EMIS and contrat.contenu["prix"]["total_ttc"] == "100000.00" and avert == []
             and L.envoyable(contrat) and L.signable_a_distance(contrat) and garde.startswith("acceptée")
             and action and action["libelle"] == "Faire signer le contrat" and bool(mutant))
    return {"repro": repro, "observe": {
        "methode": "rejeu (ast + modules purs réels, ORM bouchonné)",
        "chantier_devis_apres": chantier.devis.reference, "prix_vente_du_jour": "90000.00",
        "contrat_statut": contrat.statut, "contrat_prix_fige": contrat.contenu["prix"]["total_ttc"],
        "contrat_devis_fige": contrat.contenu["chantier"]["devis_reference"],
        "avertissements": avert, "envoyable": L.envoyable(contrat), "signable_a_distance": L.signable_a_distance(contrat),
        "garde_distance_avec_empreinte_du_lien": garde, "prochaine_action": action,
        "portail_reremis": portail, "mutant_avertissement": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

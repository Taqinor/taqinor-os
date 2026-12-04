# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — sans Django, sans base)
"""C-APOD-016 — supprimer une facture émise AVEC ses paiements (passe-outre) n'exige pas le droit `encaisser`, alors que
supprimer un paiement seul ou un avoir seul l'exige pour le Directeur (ADRG79).

Exécute les VRAIES fonctions (ast, imports bouchonnés) :
  * `apps/facturation/views/facture.py::FactureViewSet.get_permissions` pour l'action `destroy` ;
  * `apps/facturation/views/facture_gardes.py::_SeulLeDirecteurAgit.has_permission` (garde des suppressions de paiement
    et d'avoir), avec `core/passe_outre.py::est_directeur` réel ;
et lit `apps/facturation/suppression.py::supprimer` (les paiements partent avec la facture).
Compte : rôle « Comptable » portant `journal_activite_voir` + `ventes_supprimer` mais PAS `encaisser`.
Mutant : `PeutEncaisser()` ajouté aux gardes de `destroy` → la garde d'argent apparaît (repro False)."""
SONDE = {"constat": "C-APOD-016", "sha": "1a7cf659e",
         "attendu": "gardes de destroy facture = PEUT_ANNULER + DroitDeLaGrille('ventes_supprimer'), sans encaisser ; "
                    "même compte refusé (motif encaisser) sur la suppression d'un paiement seul"}
import ast, pathlib, sys, types

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
FACTURE = DJ / "apps/facturation/views/facture.py"
GARDES = DJ / "apps/facturation/views/facture_gardes.py"
SUPPR = DJ / "apps/facturation/suppression.py"
PASSE = DJ / "core/passe_outre.py"


def _garde(nom, code=None):
    return type(nom, (), {"nom": nom if code is None else "%s(%s)" % (nom, code), "code": code})


def _fonction_de_classe(fichier, classe, nom, source=None):
    arbre = ast.parse(source if source is not None else fichier.read_text(encoding="utf-8"))
    c = next(n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == classe)
    return next(n for n in c.body if isinstance(n, ast.FunctionDef) and n.name == nom)


def _exec(noeuds, ns, fichier):
    exec(compile(ast.fix_missing_locations(ast.Module(list(noeuds), [])), str(fichier), "exec"), ns)
    return ns


def _gardes_destroy(source=None):
    ns = {"declared_action_permissions": lambda v: None, "READ_ACTIONS": ["list", "retrieve"],
          "WRITE_ACTIONS": ["create", "update", "partial_update"], "LectureFactures": _garde("LectureFactures"),
          "IsAnyRole": _garde("IsAnyRole"), "IsResponsableOrAdmin": _garde("IsResponsableOrAdmin"),
          "IsAdminRole": _garde("IsAdminRole"), "PeutEncaisser": _garde("PeutEncaisser", "encaisser"),
          "PEUT_ANNULER": [_garde("IsAdminOrResponsableTier"), _garde("IsResponsableOrAdmin")],
          "DroitDeLaGrille": lambda code: _garde("DroitDeLaGrille", code)}
    _exec([_fonction_de_classe(FACTURE, "FactureViewSet", "get_permissions", source)], ns, FACTURE)
    vue = types.SimpleNamespace(action="destroy", request=None)
    return [g.nom for g in ns["get_permissions"](vue)]


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    # est_directeur réel
    ns_po = {"audit_registry": types.SimpleNamespace(current_request=lambda: None), "ConflitEtat": Exception}
    _exec([n for n in ast.parse(PASSE.read_text(encoding="utf-8")).body if isinstance(n, (ast.FunctionDef, ast.Assign))],
          ns_po, PASSE)
    role = types.SimpleNamespace(permissions=["ventes_voir", "ventes_supprimer", "journal_activite_voir"])
    compte = types.SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=7, role=role, is_admin_role=False)
    requete = types.SimpleNamespace(user=compte)
    # garde réelle des suppressions paiement/avoir
    ns_g = {}
    texte_g = GARDES.read_text(encoding="utf-8")
    motif = next(n for n in ast.parse(texte_g).body if isinstance(n, ast.Assign)
                 and getattr(n.targets[0], "id", "") == "MOTIF_SANS_ENCAISSER")
    has_perm = _fonction_de_classe(GARDES, "_SeulLeDirecteurAgit", "has_permission")
    sys_sauve = sys.modules.get("core")
    sys.modules["core"] = types.SimpleNamespace(passe_outre=types.SimpleNamespace(est_directeur=ns_po["est_directeur"]))
    try:
        class PeutEncaisser:
            def has_permission(self, request, view):
                return "encaisser" in (request.user.role.permissions or [])
        _exec([motif, ast.ClassDef("_SeulLeDirecteurAgit", [], [], [has_perm], [],
                                   **({"type_params": []} if sys.version_info >= (3, 12) else {}))],
              ns_g.update({"PeutEncaisser": PeutEncaisser}) or ns_g, GARDES)
        class Base:
            def has_permission(self, request, view): return True  # la garde d'hier (lecture des factures) passe
        PeutSupprimerPaiement = type("PeutSupprimerPaiement", (ns_g["_SeulLeDirecteurAgit"], Base), {})
        g = PeutSupprimerPaiement()
        paiement_seul = g.has_permission(requete, None)
        message_paiement = getattr(g, "message", None)
    finally:
        if sys_sauve is None: sys.modules.pop("core", None)
        else: sys.modules["core"] = sys_sauve
    gardes = _gardes_destroy()
    sans_encaisser = not any("encaisser" in g or "PeutEncaisser" in g for g in gardes)
    # suppression.supprimer : les paiements partent avec la facture
    sup = next(n for n in ast.parse(SUPPR.read_text(encoding="utf-8")).body
               if isinstance(n, ast.FunctionDef) and n.name == "supprimer")
    efface_paiements = "facture.paiements.all().delete()" in ast.unparse(sup)
    # mutant : PeutEncaisser ajouté aux gardes de destroy
    src = FACTURE.read_text(encoding="utf-8").replace(
        "DroitDeLaGrille('ventes_supprimer')()]", "DroitDeLaGrille('ventes_supprimer')(), PeutEncaisser()]", 1)
    gardes_mutant = _gardes_destroy(src)
    mutant_repro = not any("encaisser" in g for g in gardes_mutant)
    return {"repro": bool(sans_encaisser and efface_paiements and ns_po["est_directeur"](compte) and not paiement_seul),
            "observe": {
                "methode": "exécution de FactureViewSet.get_permissions et _SeulLeDirecteurAgit.has_permission réels",
                "compte": "rôle sans encaisser, avec journal_activite_voir + ventes_supprimer",
                "est_directeur": ns_po["est_directeur"](compte),
                "gardes_destroy_facture": gardes,
                "destroy_facture_exige_encaisser": not sans_encaisser,
                "suppression.supprimer_efface_les_paiements": efface_paiements,
                "suppression_paiement_seul_autorisee": paiement_seul, "motif_refus_paiement_seul": message_paiement,
                "mutant_PeutEncaisser_ajoute": {"gardes": gardes_mutant, "repro": mutant_repro}}}

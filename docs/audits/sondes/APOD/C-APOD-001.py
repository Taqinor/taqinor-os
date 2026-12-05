# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — sans Django, sans base)
"""C-APOD-001 — un Administrateur (ou tout rôle qu'il configure) devient « Directeur » du passe-outre en cochant la case
de LECTURE « Voir le journal » (`journal_activite_voir`).

Exécute les VRAIES fonctions du dépôt, chargées par `ast` avec leurs imports bouchonnés :
  * `apps/roles/serializers.py::RoleSerializer.validate_permissions` + `RoleSerializer.validate` (le motif réel
    `_RE_CODE_PERMISSION`, `ELEVATED_PERMISSIONS` / `codes_non_octroyables` / `ADMIN_PERMISSIONS` du vrai registre) ;
  * `apps/roles/views.py::RoleViewSet.perform_update` (garde « propre rôle » + `exiger_role_pas_plus_large` réel) ;
  * `authentication/models.py::CustomUser.is_admin_role` (la propriété réelle) ;
  * `core/passe_outre.py::est_directeur` et `accorde`.
Deux scénarios : (A) l'Administrateur ajoute le code au rôle SYSTÈME « Administrateur » qu'il porte ; (B) il l'ajoute à un
rôle personnalisé « Comptable » (sans `roles_gerer`). Mutants : (1) code rendu non octroyable à « Administrateur » ;
(2) `est_directeur` lisant un code dédié au lieu de `journal_activite_voir`."""
SONDE = {"constat": "C-APOD-001", "sha": "1a7cf659e",
         "attendu": "Administrateur : PATCH de son rôle (+journal_activite_voir) accepté par validate_permissions/validate/"
                    "perform_update ; est_directeur passe de False à True ; idem pour un rôle Comptable configuré par lui"}
import ast, pathlib, re, runpy, sys, types

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SER = DJ / "apps/roles/serializers.py"
VUES = DJ / "apps/roles/views.py"
MODELES_AUTH = DJ / "authentication/models.py"
PASSE = DJ / "core/passe_outre.py"
CODE = "journal_activite_voir"


class ValidationError(Exception): pass
class PermissionDenied(Exception): pass
class ConflitEtat(Exception): pass


def _classe(arbre, nom):
    return next(n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == nom)


def _methodes(classe, noms):
    out = []
    for n in classe.body:
        if isinstance(n, ast.FunctionDef) and n.name in noms:
            n = ast.FunctionDef(n.name, n.args, n.body, [], n.returns, getattr(n, "type_comment", None),
                                **({"type_params": []} if sys.version_info >= (3, 12) else {}))
            out.append(n)
    return out


def _exec(noeuds, ns, fichier):
    mod = ast.fix_missing_locations(ast.Module(list(noeuds), []))
    exec(compile(mod, str(fichier), "exec"), ns)
    return ns


def charger():
    registre = runpy.run_path(str(DJ / "apps/roles/permissions_registre.py"))
    tiers = runpy.run_path(str(DJ / "authentication/role_tiers.py"))
    # serializers : motif réel + trois méthodes réelles de RoleSerializer
    a_ser = ast.parse(SER.read_text(encoding="utf-8"))
    motifs = [n for n in a_ser.body if isinstance(n, ast.Assign)
              and any(getattr(t, "id", "") in ("MOTIF_CODE_PERMISSION", "_RE_CODE_PERMISSION") for t in n.targets)]
    ns_ser = {"re": re, "ALL_PERMISSIONS": registre["ALL_PERMISSIONS"],
              "ELEVATED_PERMISSIONS": registre["ELEVATED_PERMISSIONS"],
              "codes_non_octroyables": registre["codes_non_octroyables"],
              "serializers": types.SimpleNamespace(ValidationError=ValidationError),
              "PermissionDenied": PermissionDenied, "ConflitEtat": ConflitEtat}
    _exec(motifs + _methodes(_classe(a_ser, "RoleSerializer"), ("validate_permissions", "validate", "_request_user")),
          ns_ser, SER)
    # vue : perform_update réel + _perms_diff/_cle_audit réels
    a_vue = ast.parse(VUES.read_text(encoding="utf-8"))
    fonctions = [n for n in a_vue.body if isinstance(n, ast.FunctionDef) and n.name in ("_perms_diff", "_cle_audit")]
    ns_vue = {"json": __import__("json"), "PermissionDenied": PermissionDenied,
              "exiger_role_pas_plus_large": tiers["exiger_role_pas_plus_large"]}
    _exec(fonctions + _methodes(_classe(a_vue, "RoleViewSet"), ("perform_update",)), ns_vue, VUES)
    # propriété réelle is_admin_role
    a_auth = ast.parse(MODELES_AUTH.read_text(encoding="utf-8"))
    ns_auth = _exec(_methodes(_classe(a_auth, "CustomUser"), ("is_admin_role",)), {}, MODELES_AUTH)
    # est_directeur / demande / accorde réels (imports core.* bouchonnés)
    a_po = ast.parse(PASSE.read_text(encoding="utf-8"))
    corps = [n for n in a_po.body if isinstance(n, (ast.FunctionDef, ast.Assign))]
    ns_po = {"audit_registry": types.SimpleNamespace(current_request=lambda: None), "ConflitEtat": ConflitEtat}
    _exec(corps, ns_po, PASSE)
    return registre, ns_ser, ns_vue, ns_auth, ns_po


def _utilisateur(ns_auth, role, pk=1):
    class U:
        ROLE_ADMIN = "admin"; role_legacy = "normal"; is_superuser = False; is_authenticated = True
        company = types.SimpleNamespace(id=1)
        is_admin_role = property(ns_auth["is_admin_role"])
    u = U(); u.pk = pk; u.role = role; u.role_id = role.pk
    return u


def _patch(ns_ser, ns_vue, acteur, role, nouvelles):
    """Le chemin d'un PATCH /roles/<id>/ {permissions}: validate_permissions → validate → perform_update."""
    class Ser:
        pass
    s = Ser(); s.instance = role; s.context = {"request": types.SimpleNamespace(user=acteur)}
    for nom in ("validate_permissions", "validate", "_request_user"):
        setattr(Ser, nom, ns_ser[nom])
    try:
        valeur = s.validate_permissions(list(nouvelles))
        attrs = s.validate({"permissions": valeur})
    except Exception as e:
        return "refusé (serializer) : %s %s" % (type(e).__name__, e)
    s.validated_data = attrs
    def save(company=None, **extra):
        role.permissions = list(attrs["permissions"]); return role
    s.save = save
    vue = types.SimpleNamespace(request=types.SimpleNamespace(user=acteur), _guard_perimetre=lambda *a: None,
                                _perimetre_acteur=lambda: None, _audit=lambda **k: journal.append(k))
    journal = []
    try:
        ns_vue["perform_update"](vue, s)
    except Exception as e:
        return "refusé (vue) : %s %s" % (type(e).__name__, e)
    return "accepté (journal paramètres : %s)" % [j.get("label") for j in journal]


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    registre, ns_ser, ns_vue, ns_auth, ns_po = charger()
    ADMIN = list(registre["ADMIN_PERMISSIONS"])
    req = lambda u: types.SimpleNamespace(user=u, headers={"X-Taqinor-Passe-Outre": "directeur"})
    # (A) Administrateur, rôle système « Administrateur »
    role_admin = types.SimpleNamespace(pk=10, nom="Administrateur", est_systeme=True, permissions=list(ADMIN))
    admin = _utilisateur(ns_auth, role_admin)
    avant_a = ns_po["est_directeur"](admin)
    rep_a = _patch(ns_ser, ns_vue, admin, role_admin, ADMIN + [CODE])
    apres_a, accorde_a = ns_po["est_directeur"](admin), ns_po["accorde"](req(admin))
    # (B) rôle personnalisé « Comptable » configuré par l'Administrateur
    role_compta = types.SimpleNamespace(pk=20, nom="Comptable", est_systeme=False,
                                        permissions=["ventes_voir", "ventes_supprimer"])
    comptable = _utilisateur(ns_auth, role_compta, pk=2)
    avant_b = ns_po["est_directeur"](comptable)
    rep_b = _patch(ns_ser, ns_vue, admin, role_compta, role_compta.permissions + [CODE])
    apres_b = ns_po["est_directeur"](comptable)
    # Mutant 1 : code non octroyable au rôle système « Administrateur »
    reel = registre["CODES_NON_OCTROYABLES"]
    reel[CODE] = frozenset({"Administrateur"})
    try:
        role_m = types.SimpleNamespace(pk=11, nom="Administrateur", est_systeme=True, permissions=list(ADMIN))
        rep_m1 = _patch(ns_ser, ns_vue, _utilisateur(ns_auth, role_m), role_m, ADMIN + [CODE])
        role_mb = types.SimpleNamespace(pk=21, nom="Comptable", est_systeme=False, permissions=["ventes_voir"])
        rep_m1b = _patch(ns_ser, ns_vue, admin, role_mb, ["ventes_voir", CODE])
    finally:
        reel.pop(CODE, None)
    # Mutant 2 : est_directeur lit un code dédié (simulé par remplacement du littéral)
    src = PASSE.read_text(encoding="utf-8").replace("'journal_activite_voir' in", "'passe_outre_directeur' in")
    ns_m2 = {"audit_registry": types.SimpleNamespace(current_request=lambda: None), "ConflitEtat": ConflitEtat}
    _exec([n for n in ast.parse(src).body if isinstance(n, (ast.FunctionDef, ast.Assign))], ns_m2, PASSE)
    mutant2 = {"admin": ns_m2["est_directeur"](admin), "comptable": ns_m2["est_directeur"](comptable)}
    libelle = re.search(r"code: 'journal_activite_voir', label: '([^']+)'",
                        (RACINE / "frontend/src/pages/admin/RolesManagement.jsx").read_text(encoding="utf-8"))
    repro = (rep_a.startswith("accepté") and not avant_a and apres_a and accorde_a
             and rep_b.startswith("accepté") and not avant_b and apres_b)
    return {"repro": repro, "observe": {
        "methode": "exécution des vraies fonctions (ast, imports bouchonnés)",
        "A_admin_role_systeme": {"est_directeur_avant": avant_a, "PATCH +journal_activite_voir": rep_a,
                                 "est_directeur_apres": apres_a, "accorde(en-tete)": accorde_a},
        "B_role_comptable_par_admin": {"est_directeur_avant": avant_b, "PATCH +journal_activite_voir": rep_b,
                                       "est_directeur_apres": apres_b},
        "CODES_NON_OCTROYABLES_reel": sorted(reel), "journal_activite_voir_dans_ADMIN_PERMISSIONS": CODE in ADMIN,
        "libelle_ecran_du_code": libelle.group(1) if libelle else None,
        "mutant1_non_octroyable_admin": {"role_systeme_admin": rep_m1, "role_comptable": rep_m1b},
        "mutant2_est_directeur_code_dedie": mutant2}}

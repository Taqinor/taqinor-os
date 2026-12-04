# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — sans Django, sans base)
"""C-APOD-026 — le Directeur change le client (A → B) d'un chantier CLÔTURÉ : le PV de réception signé par A et le bon
de livraison passent au portail de B, alors que le PV de réception définitive et les PDF des actes contractuels restent
partagés avec A seul. L'effet annoncé avant le oui ne dit que « client : A → B ».

Exécute les VRAIES fonctions (ast, imports bouchonnés dans sys.modules, restaurés) :
  * `apps/installations/serializers_gel_cloture.py::verifier_gel_cloture` (Directeur sans puis avec l'en-tête), avec
    `core/passe_outre.py` réel (est_directeur, demande, accorde, marquer, refus) ;
  * `apps/documents/builders.py::aligner_partage_portail_chantier` + `_partager_au_client_portail` (ce que la vue
    `InstallationViewSet.perform_update` appelle quand `client_id` change), sur une GED simulée.
Mutant : la boucle d'alignement couvrant aussi `SOURCE_PV_RECEPTION_DEFINITIVE` → le PV définitif suit (repro partiel)."""
SONDE = {"constat": "C-APOD-026", "sha": "1a7cf659e",
         "attendu": "après passe-outre : PV + BL partagés à B seul ; PV définitif et actes contractuels toujours à A ; "
                    "effet = « client : A → B » sans un mot des documents"}
import ast, logging, pathlib, sys, types

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
GEL = DJ / "apps/installations/serializers_gel_cloture.py"
BUILDERS = DJ / "apps/documents/builders.py"
PASSE = DJ / "core/passe_outre.py"
VUE = DJ / "apps/installations/views/installation.py"


class ConflitEtat(Exception):
    def __init__(self, corps, code=None): super().__init__(corps); self.corps = corps
class ValidationError(Exception): pass


def _exec(noeuds, ns, fichier):
    exec(compile(ast.fix_missing_locations(ast.Module(list(noeuds), [])), str(fichier), "exec"), ns)
    return ns


def _passe_outre():
    corps = [n for n in ast.parse(PASSE.read_text(encoding="utf-8")).body if isinstance(n, (ast.FunctionDef, ast.Assign))]
    return types.SimpleNamespace(**_exec(corps, {"audit_registry": types.SimpleNamespace(current_request=lambda: None),
                                                 "ConflitEtat": ConflitEtat}, PASSE))


def _builders(source):
    arbre = ast.parse(source)
    noms = ("_partager_au_client_portail", "aligner_partage_portail_chantier")
    noeuds = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms)
              or (isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "").startswith("SOURCE_"))]
    return noeuds


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    po = _passe_outre()
    A, B = 101, 202
    # GED simulée : document → clients du portail qui le lisent
    portail = {}
    docs = {}
    ged = types.SimpleNamespace(
        partager_document_avec_client_portail=lambda d, cid: portail.setdefault(d, set()).add(cid),
        retirer_partage_client_portail=lambda d, sauf_client_id=None: portail.__setitem__(
            d, {c for c in portail.get(d, set()) if c == sauf_client_id}) if d is not None else None)
    mods = {"apps": types.ModuleType("apps"), "apps.ged": types.ModuleType("apps.ged"), "apps.ged.services": ged,
            "core": types.SimpleNamespace(passe_outre=po)}
    mods["apps.ged"].services = ged
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        # 1) le gel : Directeur sans en-tête (effet annoncé) puis avec l'en-tête
        gel = _exec([n for n in ast.parse(GEL.read_text(encoding="utf-8")).body
                     if isinstance(n, (ast.FunctionDef, ast.Assign))],
                    {"serializers": types.SimpleNamespace(ValidationError=ValidationError)}, GEL)
        client_a = types.SimpleNamespace(pk=A, __str__=None)
        class Client:
            def __init__(s, pk, nom): s.pk = pk; s.nom = nom
            def __str__(s): return s.nom
            def __eq__(s, o): return getattr(o, "pk", None) == s.pk
            __hash__ = object.__hash__
        inst = types.SimpleNamespace(cloture_verrouillee=True, reference="CHT-X", client=Client(A, "Client A"),
                                     puissance_installee_kwc=6, bom=None, devis=None)
        directeur = types.SimpleNamespace(is_authenticated=True, is_superuser=False, role_id=1,
                                          role=types.SimpleNamespace(permissions=["journal_activite_voir"]))
        ser = types.SimpleNamespace(instance=inst, context={"request": types.SimpleNamespace(user=directeur, headers={})})
        try:
            gel["verifier_gel_cloture"](ser, {"client": Client(B, "Client B")})
            sans_entete = "passé"
        except ConflitEtat as e:
            sans_entete = e.corps
        ser.context["request"].headers = {"X-Taqinor-Passe-Outre": "directeur"}
        gel["verifier_gel_cloture"](ser, {"client": Client(B, "Client B")})
        avec_entete = getattr(ser, "passe_outre_gel_cloture", None)
        # 2) l'alignement des partages : la vue l'appelle quand client_id change
        texte_b = BUILDERS.read_text(encoding="utf-8")
        def monde(source):
            portail.clear()
            ns = _exec(_builders(source), {"logger": logging.getLogger("sonde")}, BUILDERS)
            for st in (ns["SOURCE_PV_RECEPTION"], ns["SOURCE_BON_LIVRAISON"], ns["SOURCE_PV_RECEPTION_DEFINITIVE"]):
                docs[st] = "doc:" + st
                portail[docs[st]] = {A}
            portail["doc:acte contrat (fr)"] = {A}  # déposé par contrats.services._deposer_langue au client du moment
            ns["_document_ged"] = lambda chantier, st: docs.get(st)
            chantier = types.SimpleNamespace(pk=9, annule=False, client_id=B)
            ns["aligner_partage_portail_chantier"](chantier)
            return {d: sorted(c) for d, c in portail.items()}
        apres = monde(texte_b)
        mutant = monde(texte_b.replace("for source_type in (SOURCE_PV_RECEPTION, SOURCE_BON_LIVRAISON):",
                                       "for source_type in (SOURCE_PV_RECEPTION, SOURCE_BON_LIVRAISON, "
                                       "SOURCE_PV_RECEPTION_DEFINITIVE):", 1))
    finally:
        for k, v in sauve.items():
            if v is None: sys.modules.pop(k, None)
            else: sys.modules[k] = v
    vue = VUE.read_text(encoding="utf-8")
    vue_appelle = "if inst.client_id != old.client_id:" in vue and "aligner_partage_portail_chantier(inst)" in vue
    effet = sans_entete.get("passe_outre_effet", "") if isinstance(sans_entete, dict) else ""
    pv, pvd = apres.get("doc:documents.pv_reception"), apres.get("doc:documents.pv_reception_definitive")
    repro = (pv == [B] and pvd == [A] and apres.get("doc:acte contrat (fr)") == [A]
             and "client" in effet and "PV" not in effet and "portail" not in effet and bool(avec_entete) and vue_appelle)
    return {"repro": repro, "observe": {
        "methode": "exécution de verifier_gel_cloture et aligner_partage_portail_chantier réels (GED simulée)",
        "directeur_sans_en_tete": sans_entete, "directeur_avec_en_tete_changements_traces": avec_entete,
        "vue_realigne_sur_changement_de_client": vue_appelle,
        "partages_portail_apres_changement_A_vers_B (A=101, B=202)": apres,
        "mutant_boucle_avec_PV_definitif": mutant}}

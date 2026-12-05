# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — sans Django, sans base)
"""C-APOD-029 — rouvrir un acte SIGNÉ par passe-outre retire son PDF (français et arabe) du portail du client : le
client perd la lecture de l'acte qu'il a signé. L'effet relu par le Directeur avant son oui (`EFFET_REOUVERTURE_SIGNE`)
dit seulement « la version signée et sa preuve restent conservées », sans un mot du portail.

Exécute la VRAIE `apps/documents/contrats/services.py::_remettre_en_brouillon` (+ `retirer_du_portail` réel) chargée
par `ast`, avec `_archiver_version_signee`, `document_ged`, `F` et la GED bouchonnés ; lit la constante d'effet réelle
et vérifie par `ast` que `rouvrir` (signé + passe-outre) annonce cet effet puis appelle `_remettre_en_brouillon`.
Mutant : `_remettre_en_brouillon` sans `retirer_du_portail(acte)` → le partage reste (repro False)."""
SONDE = {"constat": "C-APOD-029", "sha": "1a7cf659e",
         "attendu": "acte signé rouvert : statut brouillon, version+1, preuve archivée, partages portail fr/ar retirés ; "
                    "effet annoncé sans mention du portail"}
import ast, logging, pathlib, sys, types

RACINE = pathlib.Path(__file__).resolve().parents[4]
FICHIER = RACINE / "backend/django_core/apps/documents/contrats/services.py"


def _exec(noeuds, ns):
    exec(compile(ast.fix_missing_locations(ast.Module(list(noeuds), [])), str(FICHIER), "exec"), ns)
    return ns


def jouer(source):
    arbre = ast.parse(source)
    noeuds = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in ("_remettre_en_brouillon", "retirer_du_portail"))
              or (isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "EFFET_REOUVERTURE_SIGNE")]
    portail = {"acte-7:fr": {"client-A"}, "acte-7:ar": {"client-A"}}
    ged = types.SimpleNamespace(retirer_partage_client_portail=lambda d: portail.__setitem__(d, set()))
    mods = {"apps": types.ModuleType("apps"), "apps.ged": types.ModuleType("apps.ged"), "apps.ged.services": ged}
    mods["apps.ged"].services = ged
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        T = types.SimpleNamespace(SIGNE="signe", BROUILLON="brouillon", EMIS="emis", LANGUES=("fr", "ar"))
        class Plus:
            def __init__(s, n): s.n = n
        class Fx:
            def __init__(s, c): s.c = c
            def __add__(s, n): return Plus(n)
        ns = _exec(noeuds, {"T": T, "F": Fx, "logger": logging.getLogger("sonde"),
                            "_archiver_version_signee": lambda a, u: {"versions_signees": [{"version": a.version}]},
                            "document_ged": lambda acte, langue: "acte-%s:%s" % (acte.pk, langue)})
        class Acte:
            pk = 7; statut = "signe"; version = 2; contenu = "x"; contenu_ar = "y"; emis_le = "2026-11-01"; emis_par = None
            signe_le = "2026-11-02"; signataire_nom = "Client A"; signature_client = "data:image"; mode_signature = "distance"
            preuve = None
            def save(s, update_fields=None): s.champs = update_fields; s._plus = s.version.n if isinstance(s.version, Plus) else 0
            def refresh_from_db(s, fields=None): s.version = 2 + s._plus
        acte = Acte()
        ns["_remettre_en_brouillon"](acte, user=None)
    finally:
        for k, v in sauve.items():
            if v is None: sys.modules.pop(k, None)
            else: sys.modules[k] = v
    return acte, {k: sorted(v) for k, v in portail.items()}, ns.get("EFFET_REOUVERTURE_SIGNE", "")


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    texte = FICHIER.read_text(encoding="utf-8")
    acte, portail, effet = jouer(texte)
    rouvrir = next(n for n in ast.parse(texte).body if isinstance(n, ast.FunctionDef) and n.name == "rouvrir")
    src_rouvrir = ast.unparse(rouvrir)
    rouvrir_annonce_puis_rouvre = ("effet=EFFET_REOUVERTURE_SIGNE" in src_rouvrir
                                   and "_remettre_en_brouillon(acte, user)" in src_rouvrir)
    retire = all(v == [] for v in portail.values())
    mutant = texte.replace("    acte.refresh_from_db(fields=['version'])\n    retirer_du_portail(acte)\n",
                           "    acte.refresh_from_db(fields=['version'])\n", 1)
    _, portail_m, _ = jouer(mutant)
    repro = retire and "portail" not in effet.lower() and "conserv" in effet and rouvrir_annonce_puis_rouvre
    return {"repro": repro, "observe": {
        "methode": "exécution de _remettre_en_brouillon et retirer_du_portail réels (GED bouchonnée)",
        "statut_apres": acte.statut, "version_apres": acte.version, "preuve_archivee": acte.preuve,
        "partages_portail_apres (avant : client-A sur fr et ar)": portail,
        "effet_annonce_au_directeur": effet,
        "rouvrir_signe_annonce_cet_effet_puis_remet_en_brouillon": rouvrir_annonce_puis_rouvre,
        "mutant_sans_retirer_du_portail": {"partages": portail_m, "repro": all(v == [] for v in portail_m.values())}}}

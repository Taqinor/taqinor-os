# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-019 — une facture déjà envoyée au client, remise en brouillon par le Directeur puis corrigée, est re-rendue
sous le MÊME numéro et la MÊME clé de stockage `factures/<société>/<référence>.pdf` : ce fichier (celui que l'e-mail a
joint) est écrasé, et `EmailLog` ne garde que son nom.
Vérification 4 (critique PF13) : PLUS ÉTROIT que « l'ERP n'en garde aucune copie ». Le rendu à l'envoi
(`cle_facture_pdf_a_jour` → `generate_facture_pdf`) range le PDF en GED (routage `ventes_facture`, actif par défaut —
ged.0056 + semis ADOC75) sous une clé `attachments/<société>/<uuid>` distincte ; la réémission (le statut est dans
l'empreinte) devient la version 2 du même document, la version 1 = l'envoyée reste. La seule copie de l'envoyée est donc
celle de la GED, et elle n'existe que si le routage est actif au moment de l'envoi.
Exécute la VRAIE `cle_document_pdf` (apps/ventes/utils/pdf.py) avant et après correction, la VRAIE
`_effet_remise_brouillon` (apps/facturation/views/facture_cycle.py) et la VRAIE `router_document_module` (+ versionnage,
via le monde de C-APOD-030) sur « envoyée » puis « corrigée ». Lit : le refus « déjà envoyée » franchissable
(`not transmise_dgi`), la clé et la garde GED de `generate_facture_pdf`, `_upload_pdf` (put_object sans version),
`EmailLog.piece_jointe`, la clé de `store_attachment`, l'absence de versionnage de bucket dans le dépôt."""
SONDE = {"constat": "C-APOD-019", "sha": "1a7cf659e",
         "attendu": "même clé factures/<société>/<référence>.pdf avant/après : le fichier joint à l'e-mail est écrasé ; "
                    "EmailLog ne garde que le nom ; refus « déjà envoyée » franchissable par le Directeur ; la version "
                    "envoyée survit SEULEMENT en GED (v1, routage actif par défaut), la corrigée devient la v2"}
import ast, pathlib, re, runpy, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
PDF = DJ / "apps/ventes/utils/pdf.py"
CYCLE = DJ / "apps/facturation/views/facture_cycle.py"
MODELS = DJ / "apps/ventes/models.py"
STORAGE = DJ / "apps/records/storage.py"


def _src(fichier, nom):
    texte = fichier.read_text(encoding="utf-8")
    for n in ast.walk(ast.parse(texte)):
        if isinstance(n, ast.FunctionDef) and n.name == nom:
            return n, ast.get_source_segment(texte, n)
    return None, ""


def sonde(ctx=None):
    noeud, _ = _src(PDF, "cle_document_pdf")
    ns = {}; exec(compile(ast.Module([noeud], []), str(PDF), "exec"), ns)
    facture = types.SimpleNamespace(company_id=1, reference="FAC-202612-0007")
    cle_envoyee = ns["cle_document_pdf"]("factures", facture.company_id, facture.reference)
    cle_corrigee = ns["cle_document_pdf"]("factures", facture.company_id, facture.reference)  # numéro gardé (remettre_brouillon)
    noeud_e, _ = _src(CYCLE, "_effet_remise_brouillon")
    St = types.SimpleNamespace(PAYEE="payee")
    nse = {"Facture": types.SimpleNamespace(Statut=St)}; exec(compile(ast.Module([noeud_e], []), str(CYCLE), "exec"), nse)
    effet = nse["_effet_remise_brouillon"](types.SimpleNamespace(reference=facture.reference, statut="emise"), "", True)
    _, remettre = _src(CYCLE, "remettre_brouillon")
    _, generer = _src(PDF, "generate_facture_pdf")
    _, upload = _src(PDF, "_upload_pdf")
    modeles = MODELS.read_text(encoding="utf-8")
    emaillog = re.search(r"class EmailLog\(.*?\n    def ", modeles, re.S)
    versionnage = []
    for f in list((RACINE / "backend").rglob("*.py")) + list(RACINE.glob("docker-compose*.yml")) + list((RACINE / "scripts").rglob("*.sh")):
        s = str(f).replace("\\", "/")
        if "/tests" in s or "/migrations/" in s:
            continue
        if re.search(r"put_bucket_versioning|VersioningConfiguration|mc version enable", f.read_text(encoding="utf-8", errors="ignore")):
            versionnage.append(s)
    lecture = {
        "refus_envoyee_franchissable": "not transmise_dgi))" in remettre and "envoyee" in remettre,
        "generate_facture_pdf_cle_par_reference": "cle_document_pdf('factures', facture.company_id, facture.reference)" in generer,
        "upload_put_object_sans_version": "put_object" in upload and "Version" not in upload,
        "EmailLog_piece_jointe": (re.search(r"piece_jointe = models\.(\w+)\(", emaillog.group(0)) or [None, None])[1] if emaillog else None,
        "versionnage_bucket_dans_le_depot": versionnage,
    }
    # GED : la VRAIE router_document_module sur la version envoyée puis la corrigée (même référence)
    m30 = runpy.run_path(str(pathlib.Path(__file__).with_name("C-APOD-030.py")))
    docs, versions, stock, Document, DocumentVersion, add_version, store_attachment, Routage = m30["monde"]()
    _, fonctions = m30["_fonctions"](m30["GED"], m30["NOMS"])
    mods = {"apps": types.ModuleType("apps"), "apps.records": types.ModuleType("apps.records"),
            "apps.records.storage": types.SimpleNamespace(store_attachment=store_attachment)}
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        import hashlib, logging
        ns_g = {"hashlib": hashlib, "logger": logging.getLogger("sonde"), "Document": Document, "DocumentVersion": DocumentVersion,
                "RoutageDocumentaire": Routage, "_resoudre_dossier_cible": lambda r, c: "Ventes/Factures/2026",
                "move_document": lambda d, f: None, "add_version": add_version, "update_search_vector": lambda d: None,
                "assign_tag": lambda *a, **k: None, "apres_depot": lambda *a, **k: None,
                "_document_archive_legalement": lambda d: False, "_document_sous_legal_hold": lambda d: False,
                "assert_aucune_signature_en_attente": lambda d: None, "SignatureEnCoursError": Exception}
        exec(compile(ast.Module(fonctions, []), str(m30["GED"]), "exec"), ns_g)
        societe = object()
        for contenu in (b"%PDF envoyee", b"%PDF corrigee"):
            ns_g["router_document_module"]("ventes_facture", company=societe, filename=f"{facture.reference}.pdf",
                                           file=m30["Fichier"](f"{facture.reference}.pdf", contenu), reference=facture.reference)
    finally:
        for k, v in sauve.items():
            if v is None: sys.modules.pop(k, None)
            else: sys.modules[k] = v
    ged = [(v.version, stock[v.file_key].decode()) for v in versions]
    _, rendu = _src(PDF, "_facture_render_data")
    _, store = _src(STORAGE, "store_attachment")
    lecture.update({
        "ged_route_hors_brouillon_si_empreinte_change": "ancien.get('ged') != empreinte" in generer
                                                         and "facture.statut != Facture.Statut.BROUILLON" in generer,
        "statut_dans_empreinte_de_rendu": "'statut': facture.statut" in rendu,
        "envoi_email_rend_par_cle_a_jour": "cle_facture_pdf_a_jour(document)" in (DJ / "apps/ventes/email_service.py").read_text(encoding="utf-8"),
        "cle_ged_distincte": "attachments/{cid}/{uuid.uuid4().hex}" in store,
    })
    copie_ged = ged == [(1, "%PDF envoyee"), (2, "%PDF corrigee")]
    return {"repro": cle_envoyee == cle_corrigee and lecture["refus_envoyee_franchissable"]
                     and lecture["generate_facture_pdf_cle_par_reference"] and lecture["EmailLog_piece_jointe"] == "CharField"
                     and not versionnage and copie_ged and lecture["ged_route_hors_brouillon_si_empreinte_change"], "observe": {
        "methode": "rejeu + lecture", "cle_version_envoyee": cle_envoyee, "cle_version_corrigee": cle_corrigee,
        "effet_annonce": effet, "versions_ged_routage_actif": ged,
        "constat_initial_aucune_copie": not copie_ged, "lecture": lecture}}

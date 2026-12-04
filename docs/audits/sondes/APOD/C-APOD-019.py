# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-019 — une facture déjà envoyée au client, remise en brouillon par le Directeur puis corrigée, est re-rendue
sous le MÊME numéro et la MÊME clé de stockage : l'ERP ne garde aucune copie de la version envoyée.
Exécute la VRAIE `cle_document_pdf` (apps/ventes/utils/pdf.py) avant et après correction, et la VRAIE
`_effet_remise_brouillon` (apps/facturation/views/facture_cycle.py). Lit : le refus « déjà envoyée » franchissable
(`not transmise_dgi`) dans `remettre_brouillon`, la clé de `generate_facture_pdf`, `_upload_pdf` (put_object sans
version), le champ `EmailLog.piece_jointe` (un nom, pas le fichier), et l'absence de versionnage de bucket dans le dépôt."""
SONDE = {"constat": "C-APOD-019", "sha": "1a7cf659e",
         "attendu": "même clé factures/<société>/<référence>.pdf avant/après : le PDF envoyé est écrasé ; EmailLog ne garde "
                    "que le nom ; le refus « déjà envoyée » est franchissable par le Directeur"}
import ast, pathlib, re, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
PDF = DJ / "apps/ventes/utils/pdf.py"
CYCLE = DJ / "apps/facturation/views/facture_cycle.py"
MODELS = DJ / "apps/ventes/models.py"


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
    return {"repro": cle_envoyee == cle_corrigee and lecture["refus_envoyee_franchissable"]
                     and lecture["generate_facture_pdf_cle_par_reference"] and lecture["EmailLog_piece_jointe"] == "CharField"
                     and not versionnage, "observe": {
        "methode": "rejeu + lecture", "cle_version_envoyee": cle_envoyee, "cle_version_corrigee": cle_corrigee,
        "effet_annonce": effet, "lecture": lecture}}

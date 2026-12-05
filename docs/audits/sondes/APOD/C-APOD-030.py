# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-030 — la copie GED d'une facture supprimée par le Directeur reste en place ; quand son numéro est repris
(fin de série, prouvé par C-APOD-014), le PDF de la facture SUIVANTE (autre client) devient la version 2 du MÊME
document GED.
Exécute la VRAIE `router_document_module` + `versionner_si_modifie` + `derniere_version_identique` + `compute_checksum`
(apps/ged/services.py, ast ; ORM bouchonné) deux fois sous la même référence, puis la VRAIE `latest_version`
(apps/ged/selectors.py) : ce que « Télécharger » du portail servirait. Lit : `supprimer`/`perform_destroy` sans GED,
`generate_facture_pdf` qui route toute facture à référence légale, aucun partage client posé par le routage."""
SONDE = {"constat": "C-APOD-030", "sha": "1a7cf659e",
         "attendu": "après suppression de FAC-…-0005 (client A) et réémission du numéro pour le client B : UN document GED, "
                    "2 versions, la version en vigueur = PDF du client B ; rien dans suppression.py ne touche la GED"}
import ast, itertools, pathlib, runpy, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
GED = DJ / "apps/ged/services.py"
GED_SEL = DJ / "apps/ged/selectors.py"
SUPPR = DJ / "apps/facturation/suppression.py"
VUE = DJ / "apps/facturation/views/facture.py"
PDF = DJ / "apps/ventes/utils/pdf.py"
NOMS = ("compute_checksum", "derniere_version_identique", "versionner_si_modifie", "router_document_module")


def _fonctions(fichier, noms):
    texte = fichier.read_text(encoding="utf-8")
    return texte, [n for n in ast.parse(texte).body if isinstance(n, ast.FunctionDef) and n.name in noms]


def _src(fichier, nom, classe=None):
    texte = fichier.read_text(encoding="utf-8")
    for n in ast.walk(ast.parse(texte)):
        if isinstance(n, ast.FunctionDef) and n.name == nom:
            return ast.get_source_segment(texte, n)
    return ""


def monde():
    ids = itertools.count(1)
    docs, versions = [], []

    class QS(list):
        def order_by(self, *a): return QS(sorted(self, key=lambda v: (-v.version, -v.id)) if a and a[0] == "-version" else sorted(self, key=lambda d: d.id))
        def first(self): return self[0] if self else None

    class Document:
        def __init__(s, **kw):
            s.id = s.pk = next(ids); s.supprime_le = None; s.__dict__.update(kw)
        @property
        def versions(s):
            return types.SimpleNamespace(order_by=lambda *a: QS([v for v in versions if v.document is s]).order_by(*a))

    def doc_filter(company, supprime_le__isnull, custom_data__routage_reference):
        return QS([d for d in docs if d.company == company and (d.supprime_le is None) == supprime_le__isnull
                   and d.custom_data.get("routage_reference") == custom_data__routage_reference])
    def doc_create(**kw):
        docs.append(Document(**kw)); return docs[-1]
    Document.objects = types.SimpleNamespace(filter=doc_filter, create=doc_create)
    DocumentVersion = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda document: QS([v for v in versions if v.document is document])))

    def add_version(document, *, file_key, company, filename="", size=0, mime="", checksum="", uploaded_by=None):
        n = 1 + max([v.version for v in versions if v.document is document] or [0])
        versions.append(types.SimpleNamespace(id=next(ids), document=document, version=n, file_key=file_key,
                                              filename=filename, checksum=checksum, uploaded_by=uploaded_by))
        return versions[-1]
    stock = {}
    def store_attachment(f):
        f.seek(0); cle = f"records/{len(stock) + 1}.pdf"; stock[cle] = f.read(); return {"file_key": cle, "filename": f.name}, None
    routage = types.SimpleNamespace(tags_defaut=types.SimpleNamespace(all=lambda: []))
    RoutageDocumentaire = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda **kw: QS([routage]) if kw.get("source") == "ventes_facture" and kw.get("actif") else QS([])))
    return docs, versions, stock, Document, DocumentVersion, add_version, store_attachment, RoutageDocumentaire


class Fichier:
    def __init__(s, nom, octets): s.name, s._b, s._p = nom, octets, 0
    def seek(s, p): s._p = p
    def read(s): r = s._b[s._p:]; s._p = len(s._b); return r


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    # 1. Le numéro est-il repris ? (la VRAIE numérotation, par la sonde C-APOD-014)
    r14 = runpy.run_path(str(pathlib.Path(__file__).with_name("C-APOD-014.py")))["sonde"]()
    ref = r14["observe"]["prochaine_reference"]["1_fin_de_serie_0005_supprimee"]
    docs, versions, stock, Document, DocumentVersion, add_version, store_attachment, RoutageDocumentaire = monde()
    _, fonctions = _fonctions(GED, NOMS)
    mods = {"apps": types.ModuleType("apps"), "apps.records": types.ModuleType("apps.records"),
            "apps.records.storage": types.SimpleNamespace(store_attachment=store_attachment)}
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        import hashlib, logging
        class SignatureEnCoursError(Exception): pass
        ns = {"hashlib": hashlib, "logger": logging.getLogger("sonde"), "Document": Document, "DocumentVersion": DocumentVersion,
              "RoutageDocumentaire": RoutageDocumentaire, "_resoudre_dossier_cible": lambda r, c: "Ventes/Factures/2026",
              "move_document": lambda d, f: None, "add_version": add_version, "update_search_vector": lambda d: None,
              "assign_tag": lambda *a, **k: None, "apres_depot": lambda *a, **k: None,
              "_document_archive_legalement": lambda d: False, "_document_sous_legal_hold": lambda d: False,
              "assert_aucune_signature_en_attente": lambda d: None, "SignatureEnCoursError": SignatureEnCoursError}
        exec(compile(ast.Module(fonctions, []), str(GED), "exec"), ns)
        sel = [n for n in ast.parse(GED_SEL.read_text(encoding="utf-8")).body if isinstance(n, ast.FunctionDef) and n.name == "latest_version"]
        nss = {}; exec(compile(ast.Module(sel, []), str(GED_SEL), "exec"), nss)
        societe = object()
        pdf_a = b"%PDF facture " + ref.encode() + b" client A (supprimee)"
        pdf_b = b"%PDF facture " + ref.encode() + b" client B (suivante)"
        d1 = ns["router_document_module"]("ventes_facture", company=societe, file=Fichier(f"{ref}.pdf", pdf_a),
                                          filename=f"{ref}.pdf", reference=ref, contexte={"client": "A"})
        # suppression par le Directeur : suppression.py::supprimer ne touche pas la GED (lu ci-dessous)
        d2 = ns["router_document_module"]("ventes_facture", company=societe, file=Fichier(f"{ref}.pdf", pdf_b),
                                          filename=f"{ref}.pdf", reference=ref, contexte={"client": "B"})
        en_vigueur = nss["latest_version"](d2)
        servi = stock.get(en_vigueur.file_key)
        nb_docs = len(docs)
        observe_versions = [(v.version, stock[v.file_key].decode()) for v in versions]
        # mutant : la suppression met la copie GED à la corbeille (supprime_le posé) avant la réémission du numéro
        d1.supprime_le = "corbeille"
        d3 = ns["router_document_module"]("ventes_facture", company=societe, file=Fichier(f"{ref}.pdf", pdf_b + b" bis"),
                                          filename=f"{ref}.pdf", reference=ref, contexte={"client": "B"})
        mutant = {"nouveau_document": d3 is not d1, "versions_du_nouveau": [v.version for v in versions if v.document is d3]}
    finally:
        for k, v in sauve.items():
            if v is None: sys.modules.pop(k, None)
            else: sys.modules[k] = v
    supprimer, destroy, generer = _src(SUPPR, "supprimer"), _src(VUE, "perform_destroy"), _src(PDF, "generate_facture_pdf")
    router = _src(GED, "router_document_module")
    texte_suppr = SUPPR.read_text(encoding="utf-8")
    lecture = {
        "suppression.py_nomme_ged_ou_document": any(m in texte_suppr for m in ("ged", "GED", "document_produit", "routage")),
        "perform_destroy_nomme_ged": any(m in destroy for m in ("ged", "GED", "document_produit")),
        "generate_facture_pdf_route_reference_legale": "_emettre_document_produit(" in generer and "'ventes_facture'" in generer
                                                       and "est_reference_provisoire" in generer,
        "routage_pose_un_partage_client": any(m in router for m in ("AclGed", "partager", "client_id")),
    }
    return {"repro": (d1 is d2 and nb_docs == 1 and [v[0] for v in observe_versions] == [1, 2] and servi == pdf_b
                      and not lecture["suppression.py_nomme_ged_ou_document"] and not lecture["perform_destroy_nomme_ged"]
                      and lecture["generate_facture_pdf_route_reference_legale"]),
            "observe": {"methode": "rejeu + lecture", "reference_reprise": ref, "documents_ged": nb_docs,
                        "meme_document": d1 is d2, "versions": observe_versions, "mutant_corbeille": mutant,
                        "version_en_vigueur_servie": servi.decode() if servi else None, "lecture": lecture,
                        "portail": "visible seulement si un AclGed(client=…) a été posé à la main sur le document "
                                   "(selectors.documents_partages_client_portail) — le routage n'en pose aucun"}}

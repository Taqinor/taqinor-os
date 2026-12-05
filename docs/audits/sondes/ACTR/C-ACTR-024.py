# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-024 — la preuve d'un acte signé hache le contenu JSON, jamais les octets du PDF lu/signé ; un changement de
NIVEAU_RENDU refait le PDF rangé d'un acte SIGNÉ (nouvelle version GED servie au lien et au portail) sans que la
preuve dise quelle version GED était signée.
Exécute les VRAIES `document_a_jour`, `rafraichir_pdfs_ranges`, `empreinte`, `_poser_signature` (contrats/services.py)
chargées par `ast`, GED et rendu bouchonnés (`pdf_de_l_acte` compte les re-rendus), NIVEAU_RENDU lu du vrai
`contrats/rendu/__init__.py`. Mutant : la preuve porte le checksum et l'id de version GED du PDF signé → repro False."""
SONDE = {"constat": "C-ACTR-024", "sha": "ce5238539",
         "attendu": "acte SIGNÉ dont le PDF rangé porte niveau_rendu 1 : rafraichir_pdfs_ranges le refait (refaits=1) ; "
                    "la preuve n'a aucune clé de checksum/version GED du PDF signé"}
import ast, contextlib, hashlib, importlib.util, json, pathlib, re, sys, types
from datetime import datetime, timezone as tz
RACINE = pathlib.Path(__file__).resolve().parents[4]
CONTRATS = RACINE / "backend/django_core/apps/documents/contrats"


def _types():
    spec = importlib.util.spec_from_file_location("actr_types", CONTRATS / "types.py")
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body
             if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in noms for t in n.targets))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


def sonde():
    sys.dont_write_bytecode = True
    T = _types()
    niveau = int(re.search(r"^NIVEAU_RENDU = (\d+)", (CONTRATS / "rendu/__init__.py").read_text(encoding="utf-8"), re.M).group(1))
    maintenant = datetime(2026, 12, 5, 10, 0, tzinfo=tz.utc)
    horloge = types.SimpleNamespace(now=lambda: maintenant, localtime=lambda d: d)
    mods = {"apps.documents.contrats.rendu": types.SimpleNamespace(NIVEAU_RENDU=niveau),
            "apps.documents.contrats": types.SimpleNamespace()}
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        SV = _charger(CONTRATS / "services.py", {"_json_canonique", "empreinte", "document_a_jour", "rafraichir_pdfs_ranges",
                                                 "_MENTIONS_DE_SIGNATURE", "_poser_signature"},
                      {"T": T, "json": json, "hashlib": hashlib, "timezone": horloge,
                       "logger": types.SimpleNamespace(exception=print),
                       "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"})
        acte = types.SimpleNamespace(pk=9, type=T.CONTRAT, statut=T.EMIS, version=1, preuve=None,
                                     contenu={"version": 1, "reference": "CTR-9"}, contenu_ar=None)
        acte.save = lambda update_fields: None
        SV["_poser_signature"](acte, nom="Client", image="", mode=T.MODE_SUR_PLACE, signe_le=maintenant, user=None,
                               ip="", agent="")
        ged = {"fr": types.SimpleNamespace(pk=100, custom_data={"empreinte_sha256": SV["empreinte"](acte.contenu),
                                                                 "acte_version": 1, "acte_statut": T.SIGNE,
                                                                 "niveau_rendu": niveau - 1})}
        rendus = []
        def pdf_de_l_acte(a, langue="fr", deposer=True):
            rendus.append((a.pk, langue, a.statut))
            ged[langue] = types.SimpleNamespace(pk=101, custom_data=dict(ged[langue].custom_data, niveau_rendu=niveau))
            return b"%PDF nouveau rendu"
        SV["document_ged"] = lambda a, langue="fr": ged.get(langue)
        SV["pdf_de_l_acte"] = pdf_de_l_acte
        a_jour_avant = SV["document_a_jour"](ged["fr"], acte, acte.contenu)
        refaits, echecs = SV["rafraichir_pdfs_ranges"]([acte])
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    cles_pdf = [k for k in acte.preuve if any(m in k for m in ("checksum", "pdf", "ged", "octets"))]
    mutant = dict(acte.preuve, checksum_pdf_signe="ab" * 32, document_ged_version=100)
    repro = (acte.statut == T.SIGNE and not a_jour_avant and refaits == 1 and rendus == [(9, "fr", T.SIGNE)]
             and not cles_pdf and "checksum_pdf_signe" in mutant)
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "services._poser_signature/document_a_jour/rafraichir_pdfs_ranges",
        "niveau_rendu_en_vigueur": niveau, "statut": acte.statut, "pdf_signe_a_jour_avant": a_jour_avant,
        "refaits": refaits, "echecs": echecs, "rendus": rendus, "cles_preuve": sorted(acte.preuve),
        "cles_preuve_liees_au_pdf": cles_pdf, "version_ged_servie_apres": ged["fr"].pk}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

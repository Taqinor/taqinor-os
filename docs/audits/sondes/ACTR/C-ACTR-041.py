# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-041 — client société : le dialogue de signature (sur place et papier) pré-remplit « Nom du signataire » avec
la RAISON SOCIALE ; la preuve et le PDF disent « Signé … par <raison sociale> ». Et une raison sociale « à confirmer »
(fiche créée sans raison sociale : nom = la personne) est imprimée comme raison sociale, sans avertissement.
Charge les VRAIS modules contrats (types, gabarits, rendu/*, contenu) ; `apps.documents.builders._client_block` réel
chargé par `ast` ; lit l'expression de pré-remplissage des deux dialogues front (regex sur le source JSX) et rend le
cadre de signature réel (`composants.signatures`) avec la signature que `services._poser_signature` poserait
(`nom` = valeur pré-remplie). Mutant : pré-remplissage `client.type === 'entreprise' ? '' : nom_complet` (ou le
représentant) → la preuve nomme une personne, repro False."""
SONDE = {"constat": "C-ACTR-041", "sha": "ce5238539",
         "attendu": "les deux dialogues pré-remplissent contenu.client.nom_complet ; pour un client entreprise c'est la "
                    "raison sociale ; le cadre imprime « par SARL SOLEIL DU SUD » sous « Représentée par Karim Alaoui, "
                    "Gérant » ; raison_sociale_a_confirmer n'est jamais lue par le dossier contractuel"}
import ast, importlib.util, json, pathlib, re, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
CTR = RACINE / "backend/django_core/apps/documents/contrats"
FRONT = RACINE / "frontend/src/pages/installations/contrats"


def _charger_contrats():
    sys.dont_write_bytecode = True
    du = types.ModuleType("django.utils")
    du.timezone = types.SimpleNamespace(localtime=lambda d: d, now=lambda: None)
    sys.modules.setdefault("django", types.ModuleType("django")); sys.modules["django.utils"] = du
    for nom, chemin in (("ctr", CTR), ("ctr.rendu", CTR / "rendu")):
        p = types.ModuleType(nom); p.__path__ = [str(chemin)]; sys.modules[nom] = p
    mods = {}
    for nom, f in (("ctr.types", "types.py"), ("ctr.gabarits", "gabarits.py"), ("ctr.rendu.style", "rendu/style.py"),
                   ("ctr.rendu.libelles", "rendu/libelles.py"), ("ctr.rendu.composants", "rendu/composants.py"),
                   ("ctr.textes", "textes.py"), ("ctr.contenu", "contenu.py")):
        spec = importlib.util.spec_from_file_location(nom, CTR / f)
        m = importlib.util.module_from_spec(spec); sys.modules[nom] = m; spec.loader.exec_module(m); mods[nom] = m
    return mods


def _texte(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()


def sonde(ctx=None):
    cles = ("django", "django.", "ctr", "apps")
    sauve = {k: v for k, v in sys.modules.items() if k.startswith(cles)}
    try:
        m = _charger_contrats()
        K, C = m["ctr.contenu"], m["ctr.rendu.composants"]
        b = (RACINE / "backend/django_core/apps/documents/builders.py").read_text(encoding="utf-8")
        fn = [n for n in ast.parse(b).body if isinstance(n, ast.FunctionDef) and n.name == "_client_block"]
        ns = {}; exec(compile(ast.Module(fn, []), "builders.py", "exec"), ns)
        sys.modules["apps"] = types.ModuleType("apps"); sys.modules["apps.documents"] = types.ModuleType("apps.documents")
        sys.modules["apps.documents.builders"] = types.SimpleNamespace(_client_block=ns["_client_block"])
        societe = types.SimpleNamespace(nom="SARL SOLEIL DU SUD", prenom=None, email="", telephone="", adresse="Casa",
                                        type_client="entreprise", contact_nom="Karim Alaoui", contact_fonction="Gérant",
                                        cin="", ice="001234567000089", rc="", if_fiscal="", adresse_siege="",
                                        raison_sociale_a_confirmer=False)
        a_confirmer = types.SimpleNamespace(**{**vars(societe), "nom": "Karim Alaoui", "ice": "",
                                               "raison_sociale_a_confirmer": True})
        bloc = K._bloc_client(types.SimpleNamespace(client=societe))
        bloc_ac = K._bloc_client(types.SimpleNamespace(client=a_confirmer))
        prefill = {}
        for f in ("SignatureActeDialog.jsx", "SignaturePapierDialog.jsx"):
            s = (FRONT / f).read_text(encoding="utf-8")
            mm = re.search(r"const nom = nomSaisi \?\? ([^\n]+)", s)
            prefill[f] = mm.group(1).strip() if mm else None
        nom_prerempli = bloc["nom_complet"]  # ce que `detail?.contenu?.client?.nom_complet` rend au dialogue
        contenu = {"client": bloc, "societe": {"nom": "TAQINOR"}, "date_document": "2026-12-05", "lieu": "Casablanca",
                   "signatures": {"client": {"image": None, "nom": nom_prerempli, "signe_le": "2026-12-05",
                                             "preuve": " · signé sur place"}}}
        cadre = _texte(C.signatures(contenu, mention_client="", client_signe=True, exemplaires=False))
        lit_flag = "raison_sociale_a_confirmer" in "".join(
            p.read_text(encoding="utf-8") for p in CTR.rglob("*.py"))
    finally:
        for k in [k for k in sys.modules if k.startswith(cles)]:
            sys.modules.pop(k, None)
        sys.modules.update(sauve)
    repro = (all(v and "client?.nom_complet" in v and "representant" not in v for v in prefill.values())
             and nom_prerempli == "SARL SOLEIL DU SUD" and "par SARL SOLEIL DU SUD" in cadre and not lit_flag)
    return {"repro": repro, "observe": {
        "methode": "rejeu + lecture du source front", "prefill_dialogues": prefill, "bloc_client_societe": bloc,
        "cadre_signe_rendu": cadre, "bloc_client_raison_a_confirmer": bloc_ac,
        "dossier_contractuel_lit_raison_sociale_a_confirmer": lit_flag}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

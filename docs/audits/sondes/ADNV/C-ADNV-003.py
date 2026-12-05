# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-003 — recherche catalogue de l'assistant : « batterie de 10 kWh » ⇒ `statut: unique` et UNE ligne au prix d'UN module
de 5,12 kWh, alors que la composition imposée (`composition_imposee._batterie`, `resolution.nombre`) en posera 2.
Importe les VRAIS modules purs `apps.ventes.domain.resolution_catalogue` et `apps.ventes.domain.catalogue` (sans Django) et
exécute la VRAIE classe `CatalogueAssistantView` (views/assistant.py, chargée par `ast`, DRF bouchonné ; `_lire` remplacé par
le dict déjà validé, `rc.vivier` par le vivier en mémoire). Mutant : la vue sérialise aussi `nombre` (et le total de la banque)
quand `resolution.nombre` > 1 → l'assistant lit « × 2 », repro False."""
SONDE = {"constat": "C-ADNV-003", "sha": "5fa95dbf6",
         "attendu": "réponse : statut 'unique', une ligne kwh 5.12 prix_ttc 14400.00, aucune clé nombre/quantité ; "
                    "resoudre_batterie(kwh=10).nombre == 2 (banque réelle 28 800 TTC)"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
VUE = DJ / "apps/ventes/views/assistant.py"


def sonde():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(DJ))
    from apps.ventes.domain import catalogue, resolution_catalogue as rc
    sauve_cat = (catalogue.marque_preferee, catalogue._max_modules_par_banc, rc.vivier)
    try:
        catalogue.marque_preferee = lambda *a, **k: None          # aucune marque épinglée
        catalogue._max_modules_par_banc = lambda p: None           # pas de plafond de fiche
        dyn = types.SimpleNamespace(pk=31, nom="Batterie Dyness 5.12 kWh", marque="Dyness", quantite_stock=4,
                                    is_archived=False, prix_vente="12000.00", tva=20)
        entree = rc.Entree(dyn, rc.GENRE_BATTERIE, kwh=catalogue._parse_kwh(dyn.nom))
        rc.vivier = lambda company: [entree]
        arbre = ast.parse(VUE.read_text(encoding="utf-8"))
        corps = [n for n in arbre.body if (isinstance(n, ast.ClassDef) and n.name == "CatalogueAssistantView")
                 or (isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) in ("TAILLE_DU_GENRE", "_ORDRE_GENRE"))]
        lus = {"q": "", "genre": rc.GENRE_BATTERIE, "phase": "", "famille": "", "kw": None, "kwh": 10.0, "wc": None, "limite": 10}
        ns = {"rc": rc, "APIView": object, "LectureVentes": object, "PARAMETRES": [], "D": types.SimpleNamespace(
                  CatalogueAssistantResponse=None, ErreurDetail=None),
              "extend_schema": lambda **k: (lambda f: f), "ValidationError": Exception,
              "Response": lambda data: data, "_lire": lambda request: dict(lus)}
        exec(compile(ast.Module(corps, []), str(VUE), "exec"), ns)
        reponse = ns["CatalogueAssistantView"]().get(types.SimpleNamespace(user=types.SimpleNamespace(company="societe")))
        resolution = rc.resoudre_batterie("societe", [entree], kwh=10)
        # mutant : la vue sert le nombre de modules de la banque
        mutant = dict(reponse, lignes=[dict(l, nombre=resolution.nombre) for l in reponse["lignes"]])
    finally:
        catalogue.marque_preferee, catalogue._max_modules_par_banc, rc.vivier = sauve_cat
    ligne = reponse["lignes"][0] if reponse["lignes"] else {}
    repro = (reponse["statut"] == "unique" and len(reponse["lignes"]) == 1 and resolution.nombre == 2
             and "nombre" not in ligne and ligne.get("prix_ttc") == "14400.00"
             and mutant["lignes"][0].get("nombre") == 2)
    return {"repro": repro, "observe": {
        "methode": "rejeu", "statut": reponse["statut"], "raison": reponse["raison"], "total": reponse["total"],
        "ligne": ligne, "resolution_nombre_compose": resolution.nombre,
        "prix_banque_reelle_ttc": "%.2f" % (float(ligne.get("prix_ttc") or 0) * resolution.nombre),
        "mutant_nombre": mutant["lignes"][0].get("nombre")}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

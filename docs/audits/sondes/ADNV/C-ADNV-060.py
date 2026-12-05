# flake8: noqa  (sonde hôte PF16 « Devis : ce qui a changé depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-060 — « Devis final » (T4-X6-004) : la garde « pas de devis final sans la visite que le site exige » ne vit que
sur PATCH etude-params et sur le rendu par option de requête ; ``replace-lines`` et ``/atomic`` écrivent
``etude_params.devis_final`` (clé ECRAN/ENTRÉE du schéma) sans elle, et tout rendu suit ensuite la clé ENREGISTRÉE
(``options_pdf.devis_final_enregistre``, ``builder`` l.1819) sans la re-juger.
Exécute : la VRAIE ``etude_schema.fusionner`` (module chargé tel quel), la VRAIE ``_valider_etude_ecran``
(views/devis_edition.py, chargée par ast, ValidationError bouchonnée), la VRAIE ``refus_devis_final``
(views/devis_pdf.py, ast, crm/visites bouchonnés : site MT sans visite) et la VRAIE ``devis_final_enregistre``
(quote_engine/options_pdf.py, ast). Plus un relevé ast : quelles fonctions de devis_edition.py / devis_etudes.py /
devis_pdf.py appellent ``refus_devis_final``. Mutant : ``_valider_etude_ecran`` complétée de la garde → refus."""
SONDE = {"constat": "C-ADNV-060", "sha": "5fa95dbf6",
         "attendu": "etude-params refuse devis_final (motif visite) ; replace-lines/atomic l'acceptent "
                    "(_valider_etude_ecran passe, aucun appel à refus_devis_final) ; le rendu le lit enregistré → "
                    "document final (sans « préliminaire / à confirmer par la visite ») pour un site MT sans visite"}
import ast, importlib.util, json, pathlib, types, sys
RACINE = pathlib.Path(__file__).resolve().parents[4]
V = RACINE / "backend/django_core/apps/ventes"


def _module(chemin, nom):
    spec = importlib.util.spec_from_file_location(nom, chemin)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if isinstance(n, (ast.FunctionDef, ast.Assign)) and (
        getattr(n, "name", None) in noms or (isinstance(n, ast.Assign) and any(
            getattr(t, "id", None) in noms for t in n.targets)))]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


schema = _module(V / "domain/etude_schema.py", "etude_schema_sonde")


class ValidationError(Exception):
    def __init__(self, detail): super().__init__(detail); self.detail = detail


sys.modules["rest_framework"] = types.ModuleType("rest_framework")
sys.modules["rest_framework.exceptions"] = types.SimpleNamespace(ValidationError=ValidationError)
pkg = types.ModuleType("apps"); sys.modules.setdefault("apps", pkg)
sys.modules["apps.ventes"] = types.ModuleType("apps.ventes")
sys.modules["apps.ventes.domain"] = types.ModuleType("apps.ventes.domain")
sys.modules["apps.ventes.domain.etude_schema"] = schema
ns_ed = {"__name__": "apps.ventes.views.devis_edition", "__package__": "apps.ventes.views"}
sys.modules["apps.ventes.views"] = types.ModuleType("apps.ventes.views")
_charger(V / "views/devis_edition.py", {"_valider_etude_ecran"}, ns_ed)

# refus_devis_final : lead C&I MT, visite exigée, aucune visite enregistrée.
lead = types.SimpleNamespace(id=7, visite_effectuee=False)
devis = types.SimpleNamespace(lead=lead, lead_id=7, company_id=1, etude_params={})
sys.modules["apps.crm"] = types.ModuleType("apps.crm")
sys.modules["apps.crm.services"] = types.SimpleNamespace(
    visite_pro_avant_devis=lambda l: {"motifs": ["site MT : visite avant le devis final"]})
sys.modules["apps.visites"] = types.ModuleType("apps.visites")
sys.modules["apps.visites.selectors"] = types.SimpleNamespace(visite_feu_vert=lambda c, l: None)
ns_pdf = _charger(V / "views/devis_pdf.py", {"refus_devis_final", "MSG_DEVIS_FINAL_SANS_VISITE"}, {})
ns_opt = _charger(V / "quote_engine/options_pdf.py", {"devis_final_enregistre"}, {})

motif_patch = ns_pdf["refus_devis_final"](devis)
try:
    ns_ed["_valider_etude_ecran"]({"devis_final": True}); replace_lines_accepte = True
except ValidationError:
    replace_lines_accepte = False
devis.etude_params = schema.fusionner(devis.etude_params, proprietaire=schema.ECRAN, devis_final=True)
rendu_final = ns_opt["devis_final_enregistre"](devis)


def appelants(fichier):
    arbre = ast.parse(fichier.read_text(encoding="utf-8")); out = []
    for n in ast.walk(arbre):
        if isinstance(n, ast.FunctionDef) and any(
                isinstance(c, ast.Name) and c.id == "refus_devis_final" or
                isinstance(c, ast.Attribute) and c.attr == "refus_devis_final" for c in ast.walk(n)):
            out.append(n.name)
    return out


gardes = {f: appelants(V / "views" / f) for f in ("devis_edition.py", "devis_etudes.py", "devis_pdf.py")}


def mutant(etude_in):  # garde ajoutée à la pré-validation partagée par /atomic et replace-lines
    ns_ed["_valider_etude_ecran"](etude_in)
    if (etude_in or {}).get("devis_final") is True:
        m = ns_pdf["refus_devis_final"](devis)
        if m: raise ValidationError({"devis_final": m})


try:
    mutant({"devis_final": True}); mutant_refuse = False
except ValidationError:
    mutant_refuse = True

repro = bool(motif_patch) and replace_lines_accepte and rendu_final and not gardes["devis_edition.py"] and mutant_refuse
print(json.dumps({"constat": SONDE["constat"], "repro": repro, "motif_etude_params": motif_patch,
                  "replace_lines_et_atomic_acceptent": replace_lines_accepte,
                  "rendu_lit_la_cle_enregistree": rendu_final,
                  "appelants_refus_devis_final": gardes, "mutant_refuse": mutant_refuse},
                 ensure_ascii=False, indent=1))

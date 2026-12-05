# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-026 — lien public d'un acte : un échec du re-rendu du PDF (WeasyPrint, image de signature illisible…)
remonte en 500 brut ; la page dit alors « vérifiez votre réseau ».
Exécute la VRAIE méthode `ActePublicPdfView.get` (apps/documents/public_views.py), extraite par `ast`, avec
`_acte_du_jeton` rendant un acte émis et `services.pdf_de_l_acte` qui lève (repli de rendu sans PDF GED à jour) ;
l'exception est passée au VRAI `rest_framework.views.exception_handler` (Django/DRF du poste, settings minimaux) :
None = non gérée → DRF la relance → 500. Mutant : `get` entouré d'un try qui rend une réponse 503 neutre → repro False."""
SONDE = {"constat": "C-ACTR-026", "sha": "ce5238539",
         "attendu": "get laisse passer l'exception du rendu ; exception_handler de DRF rend None (500) ; aucun try dans la vue"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
PUBLIC = RACINE / "backend/django_core/apps/documents/public_views.py"


def sonde():
    sys.dont_write_bytecode = True
    from django.conf import settings
    if not settings.configured:
        settings.configure(SECRET_KEY="sonde-actr", USE_TZ=True, INSTALLED_APPS=["django.contrib.contenttypes",
                                                                                "django.contrib.auth", "rest_framework"])
        import django; django.setup()
    from rest_framework.views import exception_handler
    arbre = ast.parse(PUBLIC.read_text(encoding="utf-8"))
    classe = next(c for c in arbre.body if isinstance(c, ast.ClassDef) and c.name == "ActePublicPdfView")
    get = next(n for n in classe.body if isinstance(n, ast.FunctionDef) and n.name == "get")
    get.decorator_list = []
    essais = sum(isinstance(n, ast.Try) for n in ast.walk(classe))
    class PanneRendu(Exception): pass
    def pdf_de_l_acte(acte, langue, deposer=True): raise PanneRendu("weasyprint: image illisible")
    acte = types.SimpleNamespace(pk=42, reference="CTR-1")
    ns = {"_acte_du_jeton": lambda t: (acte, "fr"), "_lien_mort": lambda: "404",
          "services": types.SimpleNamespace(pdf_de_l_acte=pdf_de_l_acte), "HttpResponse": dict}
    exec(compile(ast.Module([get], []), str(PUBLIC), "exec"), ns)
    try:
        ns["get"](None, types.SimpleNamespace(), "jeton")
        leve, gere = None, "réponse"
    except PanneRendu as exc:
        leve = type(exc).__name__
        gere = exception_handler(exc, {})
    def get_mutant(self, request, token):
        try:
            return ns["get"](self, request, token)
        except Exception:
            return {"status": 503}
    mutant = get_mutant(None, None, "jeton")
    repro = leve == "PanneRendu" and gere is None and essais == 0 and mutant == {"status": 503}
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "public_views.ActePublicPdfView.get + rest_framework.views.exception_handler",
        "try_dans_la_vue": essais, "exception_levee": leve, "exception_handler_drf": repr(gere),
        "statut_http_deduit": 500 if gere is None else getattr(gere, "status_code", None), "mutant": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

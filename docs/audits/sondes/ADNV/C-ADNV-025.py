# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans base)
"""C-ADNV-025 — un entier « Unicode » (« ² », `str.isdigit()` vrai mais `int()` refuse) dans un paramètre des routes de
l'assistant (catalogue/limite, impayés-factures/client, devis/assistant-liste/limite, assistant-taille/nb_panneaux)
lève un `ValueError` non capturé → 500. Exécute les VRAIES `_limite`, `_lire_liste`, `_entier_borne`,
`_lire_liste_devis`, `_texte_q`, `_non_declares` (apps/ventes/views/assistant.py) et le VRAI `_exception_client` du
gestionnaire global (core/exceptions.py, regex `_ID_NON_NUMERIQUE`), chargés par `ast` ; `ValidationError` DRF
bouchonnée. Mutant : `brut.isdigit()` remplacé par `brut.isdecimal() and brut.isascii()` → 400 nommé → repro False."""
SONDE = {"constat": "C-ADNV-025", "sha": "5fa95dbf6",
         "attendu": "les 4 lecteurs lèvent ValueError (« invalid literal for int() ») ; _exception_client rend None "
                    "(pas traduit) → 500 ; mutant → ValidationError (400)"}
import ast, json, pathlib, re, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
VUE = RACINE / "backend/django_core/apps/ventes/views/assistant.py"
EXC = RACINE / "backend/django_core/core/exceptions.py"


class ValidationError(Exception):
    pass


class P(dict):
    def getlist(self, k): return [self[k]] if k in self else []


def _ns(source):
    arbre = ast.parse(source)
    noms = {"_limite", "_lire_liste", "_entier_borne", "_lire_liste_devis", "_texte_q", "_non_declares"}
    ns = {"LIMITE_DEFAUT": 10, "LIMITE_MAX": 25, "ID_MAX": 2 ** 31 - 1, "Q_MAX": 100, "BOOLEENS": {},
          "DATE_ISO": r"^\d{4}-\d{2}-\d{2}$", "ValidationError": ValidationError,
          "SA": types.SimpleNamespace(DEVIS_LIMITE_DEFAUT=20, DEVIS_LIMITE_MAX=50),
          "PARAMETRES_LISTE_DEVIS": [types.SimpleNamespace(name=n) for n in ("q", "statut", "depuis", "jusqu_a", "limite")]}
    exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []),
                 str(VUE), "exec"), ns)
    return ns


def _jouer(ns):
    def _erreurs(f):  # _limite / _entier_borne remplissent `erreurs`, l'appelant lève ValidationError
        e = {}
        f(e)
        if e:
            raise ValidationError(e)
    cas = {"catalogue ?limite=²": lambda: _erreurs(lambda e: ns["_limite"](P(limite="²"), e)),
           "factures ?client=²": lambda: ns["_lire_liste"](types.SimpleNamespace(query_params=P(client="²")), []),
           "assistant-taille ?nb_panneaux=²": lambda: _erreurs(lambda e: ns["_entier_borne"](P(nb_panneaux="²"), "nb_panneaux", e, 1, 200)),
           "devis/assistant-liste ?limite=²": lambda: ns["_lire_liste_devis"](types.SimpleNamespace(query_params=P(limite="²")))}
    out = {}
    for nom, f in cas.items():
        try:
            f(); out[nom] = "200 (accepté)"
        except ValidationError as e:
            out[nom] = "400 ValidationError"
        except Exception as e:
            out[nom] = f"{type(e).__name__}: {e}"
    return out


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    source = VUE.read_text(encoding="utf-8")
    reel = _jouer(_ns(source))
    mutant = _jouer(_ns(source.replace("brut.isdigit()", "(brut.isdecimal() and brut.isascii())")))
    arbre = ast.parse(EXC.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in ("_exception_client", "_kwargs_url"))
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "_ID_NON_NUMERIQUE" for t in n.targets))]
    ens = {"re": re, "DjangoValidationError": type("DVE", (Exception,), {}), "drf_exceptions": None,
           "get_error_detail": None}
    exec(compile(ast.Module(garde, []), str(EXC), "exec"), ens)
    try:
        int("²")
    except ValueError as e:
        traduit = ens["_exception_client"](e, {})
    tous_500 = all(v.startswith("ValueError") for v in reel.values())
    return {"repro": tous_500 and traduit is None and all(v.startswith("400") for v in mutant.values()), "observe": {
        "methode": "rejeu", "isdigit('²')": "²".isdigit(), "reel": reel, "gestionnaire_global_traduit": traduit,
        "mutant": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

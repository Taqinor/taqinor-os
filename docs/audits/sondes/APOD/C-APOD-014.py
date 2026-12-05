# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-014 — supprimer une facture (passe-outre) libère son numéro légal : en FIN de série il est réattribué.
Exécute la VRAIE numérotation `core/numbering.py` (`next_reference`, `create_with_reference`, `_bucket_prefix`,
`_period_segment`, ré-exportée par apps/ventes/utils/references.py) et la VRAIE `suppression.phrase_numero`, ast, modèle
et horloge bouchonnés (aujourd'hui = 04/12/2026). Cas : (1) dernier numéro du mois supprimé ; (2) numéro du milieu
supprimé ; (3) cas production : FAC-202610-0004 supprimée, 0005 existe, mois passé — en remise à zéro mensuelle puis
annuelle. Lit aussi : `create_numbered` sans `monotonic`, aucune lecture de `dgi_statut` / `factures_immuables` dans
`suppression.py` ni `perform_destroy`, alors que `remettre_brouillon` les ferme. Mutant : `monotonic=True` (compteur
persistant bouchonné) → le numéro de fin n'est plus repris."""
SONDE = {"constat": "C-APOD-014", "sha": "1a7cf659e",
         "attendu": "(1) le numéro supprimé en fin de série est redonné à la prochaine facture ; (2) un trou au milieu "
                    "n'est jamais réutilisé (plus haut + 1) ; (3) FAC-202610-0004 : trou définitif, jamais réattribué ; "
                    "aucune garde DGI / immuabilité sur la suppression"}
import ast, datetime, pathlib, re, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
NUM = DJ / "core/numbering.py"
SUPPR = DJ / "apps/facturation/suppression.py"
VUE = DJ / "apps/facturation/views/facture.py"
CYCLE = DJ / "apps/facturation/views/facture_cycle.py"
CFG = DJ / "apps/ventes/utils/company_settings.py"


class IntegrityError(Exception): pass


def _modele(refs, exclu=None):
    class Facture:
        objects = None
    def filtrer(**k):
        pref = next(v for c, v in k.items() if c.endswith("__startswith"))
        sel = [r for r in refs if r.startswith(pref)]
        return types.SimpleNamespace(values_list=lambda *a, **kk: list(sel),
                                     exclude=lambda pk: types.SimpleNamespace(values_list=lambda *a, **kk: [r for r in sel if r != exclu]))
    Facture.objects = types.SimpleNamespace(filter=filtrer)
    return Facture


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []), str(fichier), "exec"), ns)
    return ns


def _source(fichier, nom):
    texte = fichier.read_text(encoding="utf-8")
    for n in ast.walk(ast.parse(texte)):
        if isinstance(n, ast.FunctionDef) and n.name == nom:
            return ast.get_source_segment(texte, n)
    return ""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    horloge = types.SimpleNamespace(localdate=lambda: datetime.date(2026, 12, 4))
    compteur = {}
    def reserver_monotone(model, prefix, company, plancher, field):  # compteur persistant bouchonné (mutant)
        compteur[prefix] = max(compteur.get(prefix, 0), plancher) + 1
        return compteur[prefix]
    num = _charger(NUM, {"est_reference_provisoire", "_period_segment", "_bucket_prefix", "next_reference",
                         "create_with_reference"},
                   {"re": re, "_SUFFIX_RE": re.compile(r"-(\d+)$"), "timezone": horloge, "MAX_ATTEMPTS": 5,
                    "PREFIXE_PROVISOIRE": "BROUILLON-", "IntegrityError": IntegrityError,
                    "transaction": types.SimpleNamespace(atomic=lambda: __import__("contextlib").nullcontext()),
                    "_reserver_monotone": reserver_monotone})

    def emettre(refs, period="monthly", monotonic=False):
        return num["create_with_reference"](_modele(refs), "FAC", "societe", lambda ref: ref, padding=4,
                                            period=period, monotonic=monotonic)

    serie = [f"FAC-202612-{i:04d}" for i in range(1, 6)]
    fin = [r for r in serie if not r.endswith("0005")]          # 0005 supprimée
    milieu = [r for r in serie if not r.endswith("0004")]       # 0004 supprimée
    prod = ["FAC-202610-0001", "FAC-202610-0002", "FAC-202610-0003", "FAC-202610-0005"]
    # Mutant : la série a d'abord réservé 1..5 dans le compteur, puis 0005 est supprimée.
    compteur["FAC-202612"] = 5
    resultats = {
        "1_fin_de_serie_0005_supprimee": emettre(fin),
        "2_milieu_0004_supprimee": emettre(milieu),
        "3_prod_mensuel_prochaine": emettre(prod),
        "3_prod_annuel_prochaine (si reset yearly)": emettre(prod, period="yearly"),
        "mutant_monotonic_fin_de_serie": emettre(fin, monotonic=True),
    }
    # Ce que le Directeur a lu avant son oui (phrase_numero réelle).
    sauve = {k: sys.modules.get(k) for k in ("core.numbering", "apps.ventes.utils.company_settings")}
    sys.modules["core.numbering"] = types.SimpleNamespace(est_reference_provisoire=num["est_reference_provisoire"],
                                                          next_reference=num["next_reference"])
    sys.modules["apps.ventes.utils.company_settings"] = types.SimpleNamespace(
        numbering_config=lambda c, k: {"prefix": "FAC", "padding": 4, "period": "monthly"})
    try:
        ns = _charger(SUPPR, {"phrase_numero"}, {"_SUFFIXE": re.compile(r"-(\d+)$"), "_PIECES": {
            "facture": ("Elle", "la prochaine facture émise", "une prochaine facture", "aucune facture")}})
        def phrase(refs, ref):
            M = _modele(refs, exclu=ref)
            f = M(); f.reference = ref; f.company = "societe"; f.pk = 1
            return ns["phrase_numero"](f)
        phrases = {"fin": phrase(serie, "FAC-202612-0005"), "milieu": phrase(serie, "FAC-202612-0004"),
                   "prod_FAC-202610-0004": phrase(prod + ["FAC-202610-0004"], "FAC-202610-0004")}
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    lecture = {
        "create_numbered_passe_monotonic": "monotonic" in _source(CFG, "create_numbered"),
        "dgi_ou_immuable_dans_suppression.py": bool(re.search(r"dgi_statut|factures_immuables", SUPPR.read_text(encoding="utf-8"))),
        "dgi_ou_immuable_dans_perform_destroy": bool(re.search(r"dgi|immuable", _source(VUE, "perform_destroy"), re.I)),
        "remettre_brouillon_ferme_dgi_et_immuable": all(s in _source(CYCLE, "remettre_brouillon")
                                                       for s in ("transmise_dgi", "factures_immuables")),
        "docstring_numeroter_a_l_emission_dit_sans_reutilisation": "sans trou ni réutilisation" in _source(CFG, "numeroter_a_l_emission"),
    }
    return {"repro": resultats["1_fin_de_serie_0005_supprimee"] == "FAC-202612-0005"
                     and resultats["2_milieu_0004_supprimee"] == "FAC-202612-0006"
                     and resultats["mutant_monotonic_fin_de_serie"] == "FAC-202612-0006"
                     and not lecture["dgi_ou_immuable_dans_suppression.py"], "observe": {
        "methode": "rejeu + lecture", "prochaine_reference": resultats, "phrase_numero_annoncee": phrases, "lecture": lecture}}

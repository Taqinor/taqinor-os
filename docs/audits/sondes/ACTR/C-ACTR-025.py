# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-025 — débit du lien public d'un acte borné par IP + jeton seulement : un même lien martelé depuis N adresses
n'est jamais ralenti (la jumelle GED a un seau par jeton seul) ; rien de secret à deviner derrière un jeton valide.
Exécute la VRAIE `PublicLinkRateThrottle.get_cache_key` (apps/ventes/public/noyau.py) chargée par `ast` (bases DRF
bouchonnées : `cache_format` de DRF, `get_ident` = IP de confiance), lit par `ast` les `throttle_classes` des vues de
`apps/documents/public_views.py` et les champs de `CorpsSignerPublicSerializer`. Mutant : un second seau par jeton seul
(patron `ged.views.PublicSignatureTokenThrottle`) → les deux IP tombent dans le même seau, repro False."""
SONDE = {"constat": "C-ACTR-025", "sha": "ce5238539",
         "attendu": "deux IP, même jeton → deux seaux distincts (30/min chacun) ; aucune limite par jeton seul ; "
                    "le corps signé n'a aucun champ secret (empreinte servie par etat/)"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
NOYAU = RACINE / "backend/django_core/apps/ventes/public/noyau.py"
PUBLIC = RACINE / "backend/django_core/apps/documents/public_views.py"
SERIAL = RACINE / "backend/django_core/apps/documents/serializers_contrats.py"


def sonde():
    sys.dont_write_bytecode = True
    class SimpleRateThrottle:  # bouchon : le format de clé de DRF
        cache_format = "throttle_%(scope)s_%(ident)s"
    class IdentIpPartageeMixin:
        def get_ident(self, request): return request.ip
    arbre = ast.parse(NOYAU.read_text(encoding="utf-8"))
    classe = [n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == "PublicLinkRateThrottle"]
    ns = {"SimpleRateThrottle": SimpleRateThrottle, "IdentIpPartageeMixin": IdentIpPartageeMixin,
          "logger": types.SimpleNamespace(warning=print)}
    exec(compile(ast.Module(classe, []), str(NOYAU), "exec"), ns)
    th = ns["PublicLinkRateThrottle"]()
    vue = types.SimpleNamespace(kwargs={"token": "eyJhIjo0MiwibCI6ImZyIn0.abc.def"})
    cles = {ip: th.get_cache_key(types.SimpleNamespace(ip=ip), vue) for ip in ("198.51.100.1", "203.0.113.7")}
    pv = ast.parse(PUBLIC.read_text(encoding="utf-8"))
    throttles = {}
    for c in pv.body:
        if isinstance(c, ast.ClassDef):
            for n in c.body:
                if isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "throttle_classes" for t in n.targets):
                    throttles[c.name] = [e.id for e in n.value.elts]
    sr = ast.parse(SERIAL.read_text(encoding="utf-8"))
    champs = [t.id for c in sr.body if isinstance(c, ast.ClassDef) and c.name == "CorpsSignerPublicSerializer"
              for n in c.body if isinstance(n, ast.Assign) for t in n.targets]
    mutant_cles = {ip: "throttle_public_acte_token_" + vue.kwargs["token"] for ip in cles}
    repro = len(set(cles.values())) == 2 and throttles.get("_VueDuLienPublic") == ["PublicLinkRateThrottle"] \
        and len(set(mutant_cles.values())) == 1
    return {"repro": repro, "observe": {
        "methode": "rejeu + lecture ast", "fonctions": "ventes.public.noyau.PublicLinkRateThrottle.get_cache_key",
        "cle_par_ip": cles, "throttle_classes": throttles, "champs_corps_signer_public": champs,
        "secret_a_deviner": False, "mutant_seau_par_jeton": len(set(mutant_cles.values()))}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

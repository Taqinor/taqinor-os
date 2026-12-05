# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-020 — le lien public d'un acte, « mort si rouvert », revit à la ré-émission et fait signer la nouvelle version.
Exécute les VRAIES `jeton_public`, `lire_jeton`, `envoyable`, `signable_a_distance` (contrats/liens.py), la VRAIE
`acte_du_lien_public` (contrats/selectors.py) et la VRAIE `_garde_distance` (contrats/services.py), chargées par `ast`,
avec `django.core.signing` réel (SECRET_KEY de sonde) et l'ORM bouchonné en mémoire. Scénario : contrat émis v1, lien
préparé ; l'équipe le rouvre (pour « couper » le lien), puis le ré-émet (v2). Mutant : le jeton porte `v` = version
et `lire_jeton` refuse une version qui n'est plus celle de l'acte → l'ancien lien reste mort, repro False."""
SONDE = {"constat": "C-ACTR-020", "sha": "ce5238539",
         "attendu": "rouvert : 404 ; ré-émis v2 : le MÊME jeton (émis pour v1) rouvre l'acte, signable=True, et la "
                    "garde de signature à distance laisse signer v2 avec l'empreinte servie par etat/ ; mutant : mort"}
import ast, hashlib, importlib.util, json, pathlib, sys, types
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
    from django.conf import settings
    if not settings.configured:
        settings.configure(SECRET_KEY="sonde-actr", USE_TZ=True)
    from django.core import signing
    T = _types()
    L = _charger(CONTRATS / "liens.py", {"_SEL", "DUREE_JOURS", "_AGE_MAX_S", "STATUTS_ENVOYABLES", "envoyable",
                                         "signable_a_distance", "jeton_public", "lire_jeton"},
                 {"signing": signing, "T": T})
    liens = types.SimpleNamespace(**{k: v for k, v in L.items() if not k.startswith("__")})
    chantier = types.SimpleNamespace(annule=False)
    acte = types.SimpleNamespace(pk=42, type=T.CONTRAT, statut=T.EMIS, version=1, chantier=chantier,
                                 contenu={"version": 1, "reference": "CTR-1", "prix": "100 000"}, contenu_ar=None)
    class _Q:
        def select_related(self, *a): return self
        def filter(self, pk): self.pk = pk; return self
        def first(self): return acte if self.pk == acte.pk else None
    mods = {"apps.documents.models": types.SimpleNamespace(ActeContractuel=types.SimpleNamespace(objects=_Q())),
            "apps.documents.contrats.liens": liens,
            "apps.documents.contrats": types.SimpleNamespace(liens=liens)}
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        S = _charger(CONTRATS / "selectors.py", {"acte_du_lien_public"},
                     {"L": liens, "__name__": "apps.documents.contrats.selectors", "__package__": "apps.documents.contrats"})
        SV = _charger(CONTRATS / "services.py", {"ErreurActe", "_json_canonique", "empreinte", "LienPublicMort",
                                                 "_garde_distance"},
                      {"T": T, "json": json, "hashlib": hashlib,
                       "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"})

        def ouvre(jeton):
            lu = L["lire_jeton"](jeton)
            a = S["acte_du_lien_public"](lu[0]) if lu else None
            return {"sert_l_acte": a is not None, "signable": bool(a and L["signable_a_distance"](a)),
                    "version_servie": a.version if a else None}

        def garde(empreinte_lue):
            try:
                SV["_garde_distance"](acte, "fr", empreinte_lue); return "signature acceptée"
            except SV["LienPublicMort"]:
                return "404 lien mort"
            except SV["ErreurActe"] as exc:
                return exc.code

        jeton_v1 = L["jeton_public"](acte, "fr")
        e1 = ouvre(jeton_v1)
        # rouvrir (services._remettre_en_brouillon) : brouillon, contenu vidé, version + 1
        acte.statut, acte.contenu, acte.version = T.BROUILLON, None, 2
        e2 = ouvre(jeton_v1)
        # ré-émission (services.emettre) : contenu v2 figé, émis
        acte.statut, acte.contenu = T.EMIS, {"version": 2, "reference": "CTR-1", "prix": "120 000"}
        e3 = ouvre(jeton_v1)
        g3 = garde(SV["empreinte"](acte.contenu))  # l'empreinte que etat/ sert au détenteur du lien
        charge = signing.loads(jeton_v1.replace(".", ":"), salt=L["_SEL"])
        # Mutant : version dans le jeton, refusée si ce n'est plus celle de l'acte.
        def jeton_mutant(a, langue): return signing.dumps({"a": a.pk, "l": langue, "v": a.version}, salt=L["_SEL"])
        def ouvre_mutant(j, a):
            d = signing.loads(j, salt=L["_SEL"]); return d.get("v") == a.version and L["envoyable"](a)
        acte.version, acte.contenu = 1, {"version": 1}
        jm = jeton_mutant(acte, "fr"); acte.version = 2
        mutant = ouvre_mutant(jm, acte)
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (e1["sert_l_acte"] and not e2["sert_l_acte"] and e3["sert_l_acte"] and e3["signable"]
             and g3 == "signature acceptée" and mutant is False)
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "liens.jeton_public/lire_jeton/envoyable/signable_a_distance + "
                                         "selectors.acte_du_lien_public + services._garde_distance",
        "charge_du_jeton": charge, "emis_v1": e1, "rouvert": e2, "reemis_v2_meme_jeton": e3,
        "garde_distance_v2": g3, "mutant_jeton_versionne_sert_v2": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans base)
"""C-ADNV-022 — les lectures de factures de l'assistant (`ventes.facture.chercher`, et la relance WhatsApp écrite par
`facture_de_la_portee`) ignorent le périmètre d'ENTITÉS du rôle (NTADM3) que l'écran des factures applique.
Exécute la VRAIE `_factures_de_la_portee` (apps/ventes/selectors_assistant.py) et les VRAIES `entites_visibles_ids` /
`scope_entite_queryset` (core/entite_scoping.py, le filtre que `EntiteScopeMixin.get_queryset` ajoute à
`FactureViewSet`), chargées par `ast` ; `Q` de Django réel ; queryset en mémoire qui évalue les Q ; `scope_queryset`
(created_by) bouchonné en identité (le créateur est l'utilisateur dans les deux cas). Mutant : `_factures_de_la_portee`
passée en plus par `scope_entite_queryset` → mêmes factures que l'écran → repro False."""
SONDE = {"constat": "C-ADNV-022", "sha": "5fa95dbf6",
         "attendu": "rôle aux entités visibles {A} : l'assistant rend la facture de l'entité B que l'écran masque (404)"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SEL = DJ / "apps/ventes/selectors_assistant.py"
ENT = DJ / "core/entite_scoping.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


def _vrai(objet, q):
    from django.db.models import Q
    if isinstance(q, Q):
        res = [_vrai(objet, c) for c in q.children]
        v = any(res) if q.connector == "OR" else all(res)
        return not v if q.negated else v
    cle, val = q
    champ, _, op = cle.partition("__")
    x = getattr(objet, champ)
    if op == "isnull":
        return (x is None) == val
    if op == "in":
        return x in val
    return x == val


class _QS(list):
    def filter(self, *qs, **kw):
        from django.db.models import Q
        tests = list(qs) + [Q(**{k: v}) for k, v in kw.items()]
        return _QS(o for o in self if all(_vrai(o, t) for t in tests))


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    from django.db.models import Q
    factures = _QS([types.SimpleNamespace(pk=1, company_id=1, entite_id=10, reference="FAC-A"),
                    types.SimpleNamespace(pk=2, company_id=1, entite_id=20, reference="FAC-B"),
                    types.SimpleNamespace(pk=3, company_id=2, entite_id=None, reference="FAC-AUTRE-SOCIETE")])
    role = types.SimpleNamespace(entites_visibles=types.SimpleNamespace(
        values_list=lambda *a, **k: [10]))
    user = types.SimpleNamespace(company_id=1, is_authenticated=True, is_superuser=False, role=role)
    mods = {"authentication.scoping": types.SimpleNamespace(scope_queryset=lambda qs, u, champs: qs)}
    sauve = {k: sys.modules.get(k) for k in ("authentication", "authentication.scoping", "apps", "apps.ventes", "apps.ventes.models")}
    sys.modules["authentication"] = types.ModuleType("authentication")
    sys.modules["authentication.scoping"] = mods["authentication.scoping"]
    pkg = types.ModuleType("apps.ventes"); pkg.__path__ = []
    sys.modules.setdefault("apps", types.ModuleType("apps")).__path__ = []
    sys.modules["apps.ventes"] = pkg
    sys.modules["apps.ventes.models"] = types.SimpleNamespace(Facture=types.SimpleNamespace(
        objects=types.SimpleNamespace(filter=lambda **kw: factures.filter(**kw))))
    try:
        sel = _charger(SEL, {"_factures_de_la_portee"}, {"__name__": "apps.ventes.selectors_assistant",
                                                         "__package__": "apps.ventes"})
        ent = _charger(ENT, {"entites_visibles_ids", "scope_entite_queryset"}, {"Q": Q})
        assistant = sorted(f.reference for f in sel["_factures_de_la_portee"](user))
        ecran = sorted(f.reference for f in ent["scope_entite_queryset"](
            factures.filter(company_id=1), user, "entite"))
        mutant = sorted(f.reference for f in ent["scope_entite_queryset"](
            sel["_factures_de_la_portee"](user), user, "entite"))
        sans_perimetre = types.SimpleNamespace(**{**vars(user), "role": types.SimpleNamespace(
            entites_visibles=types.SimpleNamespace(values_list=lambda *a, **k: []))})
        ids_sans = ent["entites_visibles_ids"](sans_perimetre)
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    return {"repro": assistant != ecran and "FAC-B" in assistant and mutant == ecran, "observe": {
        "methode": "rejeu", "fonctions": "selectors_assistant._factures_de_la_portee + entite_scoping.scope_entite_queryset",
        "assistant_voit": assistant, "ecran_voit": ecran, "mutant_voit": mutant,
        "role_sans_entites_visibles_ids": ids_sans}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

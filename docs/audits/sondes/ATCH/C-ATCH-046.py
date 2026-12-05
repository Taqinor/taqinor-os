# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-046 — « l'activité ERP porte une tâche » est cherché dans TOUTE la société (`company_id` seul, jamais
`proprietaire`) : une activité liée par un collègue X puis réassignée à Y n'est pas comptée dans les « faites » de Y
quand il la clôt, et « Lier une tâche » répond 409 `deja_lie` à Y (il apprend qu'un collègue a une tâche dessus,
dans un espace dit privé — D-TCH-1).
Exécute les VRAIES `taches.selectors.journee.activites_closes_du_jour` et `taches.services.creation._activite_verifiee`,
chargées par `ast` ; ORM et `records.selectors.activites_closes_par` bouchonnés en mémoire (activité 300 close par Y
aujourd'hui). Mutant : `portees` filtrées aussi par `proprietaire=user` → l'activité compte pour Y, repro False.
NB : la contrainte `taches_tache_act_uniq` (company, activite_origine) interdit de toute façon une seconde tâche vivante
sur la même activité : le refus de liaison relève d'une DÉCISION, le compteur non."""
SONDE = {"constat": "C-ATCH-046", "sha": "2c98fd0df",
         "attendu": "Y clôt l'activité 300 portée par la tâche de X : activites_closes_du_jour(Y) = [] ; "
                    "_activite_verifiee(Y, 300) lève ConflitEtat deja_lie"}
import ast, contextlib, datetime, json, pathlib, sys, types
from django.db.models import Q
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"


def _charger(fichier, noms, ns, remplacer=None):
    source = fichier.read_text(encoding="utf-8")
    if remplacer:
        assert remplacer[0] in source, remplacer[0]
        source = source.replace(*remplacer)
    arbre = ast.parse(source)
    garde = [n for n in arbre.body if isinstance(n, (ast.FunctionDef, ast.Assign)) and (
        getattr(n, "name", None) in noms or (isinstance(n, ast.Assign) and any(
            getattr(t, "id", None) in noms for t in n.targets)))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


# --- ORM en mémoire : filtres Django évalués sur des objets Python ------------------------------
_OPS = {"exact": lambda a, b: a == b, "in": lambda a, b: a in [_pk(x) for x in b],
        "gt": lambda a, b: a is not None and a > b, "lt": lambda a, b: a is not None and a < b,
        "gte": lambda a, b: a is not None and a >= b, "lte": lambda a, b: a is not None and a <= b,
        "isnull": lambda a, b: (a is None) == b}


def _pk(x):
    if isinstance(x, dict) and len(x) == 1:
        return next(iter(x.values()))
    return getattr(x, "pk", x)


def _match(obj, cle, val):
    parts = cle.split("__")
    op = parts.pop() if parts[-1] in _OPS else "exact"
    for p in parts:
        obj = getattr(obj, p, None)
        if obj is None:
            break
    return _OPS[op](_pk(obj), val if op == "in" else _pk(val))


def _q(obj, q):
    r = [(_q(obj, c) if isinstance(c, Q) else _match(obj, *c)) for c in q.children]
    r = all(r) if q.connector == "AND" else any(r)
    return not r if q.negated else r


class QS(list):
    def filter(self, *qs, **kw):
        return QS(o for o in self if all(_q(o, q) for q in qs) and all(_match(o, k, v) for k, v in kw.items()))
    def exclude(self, *qs, **kw):
        garde = set(map(id, self.filter(*qs, **kw)))
        return QS(o for o in self if id(o) not in garde)
    def select_for_update(self, *a, **k): return self
    def select_related(self, *a): return self
    def order_by(self, *champs):
        out = list(self)
        for c in reversed(champs):
            out.sort(key=lambda o: getattr(o, c.lstrip("-")), reverse=c.startswith("-"))
        return QS(out)
    def first(self): return self[0] if self else None
    def exists(self): return bool(self)
    def count(self): return len(self)
    def values_list(self, *champs, flat=False):
        return [getattr(o, champs[0]) for o in self] if flat else [tuple(getattr(o, c) for c in champs) for o in self]
    def update(self, **kw):
        for o in self:
            for k, v in kw.items(): setattr(o, k, v)
        return len(self)


class Tache(types.SimpleNamespace):
    def save(self, update_fields=None):  # VerrouOptimisteMixin : +1 à chaque save d'une ligne existante
        self.lock_version += 1
    def soft_delete(self, user=None, record=True):
        self.is_deleted = True
        self.save()


def sonde():
    sys.dont_write_bytecode = True
    X, Y = types.SimpleNamespace(pk=6, company_id=1), types.SimpleNamespace(pk=5, company_id=1)
    TACHES = QS([types.SimpleNamespace(pk=1, company_id=1, proprietaire=X, activite_origine_id=300, is_deleted=False)])
    class QSV(QS):
        def values(self, champ): return QS({champ: getattr(o, champ)} for o in self)
        def filter(self, *a, **k): return QSV(QS.filter(self, *a, **k))
    Tache = types.SimpleNamespace(all_objects=types.SimpleNamespace(filter=lambda *a, **k: QSV(TACHES).filter(*a, **k)),
                                  objects=types.SimpleNamespace(filter=lambda *a, **k: QSV(TACHES).filter(*a, **k)))
    activite = types.SimpleNamespace(pk=300, company_id=1, assigned_to_id=Y.pk, created_by_id=X.pk, personnelle=False)
    class Closes(QS):
        def exclude(self, *a, **k): return Closes(QS.exclude(self, *a, **k))
        def values_list(self, *c, flat=False): return QS.values_list(self, *c, flat=flat)
    sauve = {k: sys.modules.get(k) for k in ("apps.records.selectors",)}
    sys.modules["apps.records.selectors"] = types.SimpleNamespace(activites_closes_par=lambda u, d, f: Closes([activite]))
    ConflitEtat = type("ConflitEtat", (Exception,), {})
    try:
        res = {}
        for cas, remplacer in (("reel", None), ("mutant", (
                "Tache.all_objects.filter(company_id=user.company_id, activite_origine_id__isnull=False)",
                "Tache.all_objects.filter(company_id=user.company_id, proprietaire=user, activite_origine_id__isnull=False)"))):
            jou = _charger(APP / "selectors/journee.py", {"activites_closes_du_jour"},
                           {"Tache": Tache, "bornes_du_jour": lambda j: (None, None)}, remplacer)
            res[cas] = {"activites_closes_du_jour_Y": jou["activites_closes_du_jour"](Y, datetime.date(2026, 12, 6))}
        cre = _charger(APP / "services/creation.py", {"_activite_verifiee"},
                       {"Tache": Tache, "Http404": type("Http404", (Exception,), {}), "ConflitEtat": ConflitEtat,
                        "MESSAGE_DEJA_LIE": "deja"})
        try:
            cre["_activite_verifiee"](Y, activite, 1)
            lier = "accepte"
        except ConflitEtat as e:
            lier = e.args[0]
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    return {"repro": res["reel"]["activites_closes_du_jour_Y"] == [] and res["mutant"]["activites_closes_du_jour_Y"] == [300]
                     and isinstance(lier, dict) and lier.get("code") == "deja_lie",
            "observe": {**res, "lier_une_tache_par_Y": lier}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

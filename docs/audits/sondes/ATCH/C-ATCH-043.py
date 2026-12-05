# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-043 — deux verdicts jumeaux pour le même lien ERP : la fiche (`taches.reverifier_lien` : ok sinon
introuvable) et la nuit (`erp._verdict` : introuvable / archive / inaccessible / ok) ne disent pas la même chose ;
et la nuit teste l'archivage AVANT la portée : un compte qui ne voit plus le lead apprend qu'il est « Archivé ».
Exécute les VRAIES `taches.services.taches.reverifier_lien`, `taches.services.erp._verdict` et
`records.serializers.resolve_target`/`module_refuse`, chargées par `ast`. La porte crm `libelle_de_cible` est
bouchonnée selon sa lecture (`crm.portee_selectors.leads_visibles` = `Lead.objects` + portée, sans filtre
`is_archived`). Mutant : `_verdict` aligné sur la fiche (libellé d'abord, archivage seulement s'il est visible)
→ mêmes états, repro False."""
SONDE = {"constat": "C-ATCH-043", "sha": "2c98fd0df",
         "attendu": "lead archivé visible : fiche ok + nom, nuit archive (libellé vidé) ; lead archivé HORS portée : "
                    "fiche introuvable, nuit archive (révèle l'état d'un objet invisible)"}
import ast, contextlib, datetime, json, pathlib, sys, types
from django.db.models import Q
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"
RECORDS = RACINE / "backend/django_core/apps/records/serializers.py"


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
    choix = {"__name__": "choix"}
    exec(compile((APP / "choix.py").read_text(encoding="utf-8"), "choix.py", "exec"), choix)
    LienEtat, CibleLiable = choix["LienEtat"], choix["CibleLiable"]
    societe = types.SimpleNamespace(pk=1, id=1)
    lead = types.SimpleNamespace(pk=40, company_id=1, is_archived=True, is_deleted=False)

    class Lead:
        DoesNotExist = type("DoesNotExist", (Exception,), {})
    ct = types.SimpleNamespace(model_class=lambda: Lead, get_object_for_this_type=lambda pk: lead)
    rec = _charger(RECORDS, {"resolve_target", "module_refuse"}, {
        "ALLOWED_TARGETS": {("crm", "lead")}, "CibleIntrouvable": type("CibleIntrouvable", (ValueError,), {}),
        "ContentType": types.SimpleNamespace(DoesNotExist=Exception, objects=types.SimpleNamespace(get=lambda **k: ct))})
    sauve = {k: sys.modules.get(k) for k in ("apps.records.serializers",)}
    sys.modules["apps.records.serializers"] = types.SimpleNamespace(resolve_target=rec["resolve_target"])
    # porte crm (lecture) : leads_visibles n'exclut pas is_archived ; hors portée → None
    libelle = lambda u, c, i: "Aziz Benali — Casablanca" if u.voit else None
    MAJ = []
    Tache = types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda **k: types.SimpleNamespace(
        update=lambda **v: MAJ.append(v))))
    try:
        erp = _charger(APP / "services/erp.py", {"_verdict"}, {"CibleLiable": CibleLiable, "LienEtat": LienEtat,
                       "libelle_de_cible": libelle})
        mut = _charger(APP / "services/erp.py", {"_verdict"}, {"CibleLiable": CibleLiable, "LienEtat": LienEtat,
                       "libelle_de_cible": libelle},
                       ("    if getattr(objet, 'is_archived', False) or getattr(objet, 'is_deleted', False):\n"
                        "        return LienEtat.ARCHIVE, ''\n    libelle = libelle_de_cible(user, cible, object_id)\n"
                        "    if libelle is None:\n        return LienEtat.INACCESSIBLE, ''\n",
                        "    libelle = libelle_de_cible(user, cible, object_id)\n    if libelle is None:\n"
                        "        return LienEtat.INTROUVABLE, ''\n"))
        fiche = _charger(APP / "services/taches.py", {"reverifier_lien"}, {"LienEtat": LienEtat, "libelle_de_cible": libelle,
                         "Tache": Tache, "timezone": types.SimpleNamespace(now=lambda: datetime.datetime(2026, 12, 6, 10))})
        res = {}
        for cas, voit in (("visible", True), ("hors_portee", False)):
            u = types.SimpleNamespace(pk=5, company=societe, voit=voit)
            t = types.SimpleNamespace(pk=1, content_type_id=1, object_id=40, lien_etat=LienEtat.ARCHIVE, lien_libelle="",
                                      lien_verifie_le=None, content_type=types.SimpleNamespace(app_label="crm", model="lead"))
            f = fiche["reverifier_lien"](u, t)
            res[cas] = {"fiche": (f.lien_etat, f.lien_libelle), "nuit": erp["_verdict"](u, "crm.lead", 40),
                        "nuit_mutant": mut["_verdict"](u, "crm.lead", 40)}
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    diverge = lambda r: r["fiche"][0] != r["nuit"][0]
    return {"repro": diverge(res["visible"]) and res["hors_portee"]["nuit"][0] == LienEtat.ARCHIVE
                     and not any(r["fiche"][0] != r["nuit_mutant"][0] for r in res.values() if r is not res["visible"]),
            "observe": res}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

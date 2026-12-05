# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-044 — le libellé STOCKÉ d'un lien ERP est servi sans recontrôle de la portée : un commercial dessaisi d'un
lead (réattribution) garde, sur sa tâche FAITE, le nom du lead et l'url de sa fiche, indéfiniment (la nuit ne revoit
que les tâches ouvertes ; seule l'ouverture de la fiche corrige).
Exécute les VRAIES `taches.services.erp.reverifier_liens` (nuit) et `taches.serializers.formes._cible_de`, `lien`,
`lien_de_tache` (forme LIEN des listes, recherche, export), chargées par `ast` ; la porte crm (`_verdict_isole` de la
nuit) est bouchonnée : le compte ne voit plus le lead → `inaccessible`. Mutant : la nuit revoit toutes les tâches liées
(sans `statut__in=OUVERTES`) → libellé vidé, url retirée, repro False."""
SONDE = {"constat": "C-ATCH-044", "sha": "2c98fd0df",
         "attendu": "après la nuit, la tâche faite liée au lead dont le compte a été dessaisi sert encore "
                    "libellé « Aziz Benali — Casablanca », état ok et url de la fiche"}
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
    choix = {"__name__": "choix"}
    exec(compile((APP / "choix.py").read_text(encoding="utf-8"), "choix.py", "exec"), choix)
    StatutTache, LienEtat = choix["StatutTache"], choix["LienEtat"]
    formes = _charger(APP / "serializers/formes.py", {"LIBELLE_LEAD_EFFACE", "ETATS_LIBELLE_SERVI", "_cible_de",
                      "lien", "lien_de_tache"}, {"LienEtat": LienEtat, "url_de_cible": lambda c, i: f"/crm/leads?lead={i}"})
    ct = types.SimpleNamespace(pk=1, app_label="crm", model="lead")
    res = {}
    for cas, remplacer in (("reel", None), ("mutant_nuit_toutes", ("statut__in=OUVERTES, ", ""))):
        TACHES = [types.SimpleNamespace(pk=p, company_id=1, proprietaire_id=5, content_type=ct, content_type_id=1,
                                        object_id=40, statut=s, lien_etat=LienEtat.OK, lien_libelle="Aziz Benali — Casablanca",
                                        lien_verifie_le=None) for p, s in ((1, StatutTache.FAIT), (2, StatutTache.A_FAIRE))]
        Tache = types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda *a, **k: QS(TACHES).filter(*a, **k),
                                      bulk_update=lambda o, c, batch_size=0: None))
        erp = _charger(APP / "services/erp.py", {"OUVERTES", "reverifier_liens"},
                       {"StatutTache": StatutTache, "LienEtat": LienEtat, "Tache": Tache, "timezone": None,
                        "_verdict_isole": lambda t: (LienEtat.INACCESSIBLE, "")}, remplacer)
        revues = erp["reverifier_liens"](1, datetime.date(2026, 12, 6), maintenant=datetime.datetime(2026, 12, 6, 3))
        res[cas] = {"revues": revues, "servi_tache_faite": formes["lien_de_tache"](TACHES[0]),
                    "servi_tache_ouverte": formes["lien_de_tache"](TACHES[1])}
    garde = lambda r: r["servi_tache_faite"]["libelle"] != "" and r["servi_tache_faite"]["url"] is not None
    return {"repro": garde(res["reel"]) and not garde(res["mutant_nuit_toutes"]), "observe": res}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

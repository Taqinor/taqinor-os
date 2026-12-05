# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-045 — deux écritures du lien ERP ignorent l'état `efface` (« Lead effacé ») :
(1) la nuit (`erp.reverifier_liens`) lit un instantané puis `bulk_update` sans condition : un effacement 09-08 posé
pendant son passage est écrasé (lien redevenu `ok` + nom) ;
(2) annuler un geste qui avait retiré le lien d'une tâche `efface` (`gestes._poser_lien`) le repose `ok` au libellé
vide ; la fiche (`taches.reverifier_lien`) le relit alors comme un lien vivant (lead anonymisé lisible par `crm_voir`).
Exécute les VRAIES `erp.reverifier_liens`, `gestes._poser`, `gestes._poser_lien`, `selectors.liens.identifiant`,
`taches.reverifier_lien`, chargées par `ast` ; base simulée par des lignes séparées des instances (instantané).
Mutants : (1) écriture conditionnée `exclude(lien_etat=EFFACE)` ligne à ligne ; (2) `_poser_lien` qui garde `efface`
quand le lien reposé était effacé → plus de résurrection, repro False."""
SONDE = {"constat": "C-ATCH-045", "sha": "2c98fd0df",
         "attendu": "(1) ligne effacée pendant la nuit → relue ok + « Aziz Benali » ; (2) annulation → ok + '' puis la fiche "
                    "→ ok + « Anonymisé »"}
import ast, contextlib, copy, datetime, json, pathlib, sys, types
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
    StatutTache, LienEtat, CibleLiable = choix["StatutTache"], choix["LienEtat"], choix["CibleLiable"]
    ct = types.SimpleNamespace(pk=1, app_label="crm", model="lead")
    # (1) course nuit / effacement
    def course(mutant):
        BASE = {1: types.SimpleNamespace(pk=1, company_id=1, proprietaire_id=5, content_type=ct, content_type_id=1,
                                         object_id=40, statut=StatutTache.A_FAIRE, lien_etat=LienEtat.OK,
                                         lien_libelle="Aziz Benali — Casablanca", lien_verifie_le=None)}
        def bulk_update(objs, champs, batch_size=0):
            for o in objs:
                if mutant and BASE[o.pk].lien_etat == LienEtat.EFFACE:
                    continue  # UPDATE … WHERE lien_etat <> 'efface'
                for c in champs: setattr(BASE[o.pk], c, getattr(o, c))
        Tache = types.SimpleNamespace(objects=types.SimpleNamespace(
            filter=lambda *a, **k: QS(copy.copy(r) for r in BASE.values()).filter(*a, **k), bulk_update=bulk_update))
        def verdict_pendant_effacement(t):  # l'effacement 09-08 passe pendant que la nuit interroge crm
            BASE[1].lien_etat, BASE[1].lien_libelle = LienEtat.EFFACE, ""
            return LienEtat.OK, "Aziz Benali — Casablanca"
        erp = _charger(APP / "services/erp.py", {"OUVERTES", "reverifier_liens"},
                       {"StatutTache": StatutTache, "LienEtat": LienEtat, "Tache": Tache, "timezone": None,
                        "_verdict_isole": verdict_pendant_effacement})
        erp["reverifier_liens"](1, datetime.date(2026, 12, 6), maintenant=datetime.datetime(2026, 12, 6, 3))
        return (BASE[1].lien_etat, BASE[1].lien_libelle)
    # (2) annulation d'un retrait de lien sur une tâche « Lead effacé »
    liens = _charger(APP / "selectors/liens.py", {"ID_MAX", "identifiant"}, {})
    sauve = {k: sys.modules.get(k) for k in ("apps.taches.selectors.liens",)}
    sys.modules["apps.taches.selectors.liens"] = types.SimpleNamespace(
        cible_visible=lambda u, c, i: True, identifiant=liens["identifiant"])  # lead anonymisé lisible (crm_voir)
    try:
        def annuler(remplacer=None):
            ges = _charger(APP / "services/gestes.py", {"_Refus", "_poser_lien", "_poser"},
                           {"CibleLiable": CibleLiable, "ContentType": types.SimpleNamespace(objects=types.SimpleNamespace(
                               get_by_natural_key=lambda a, m: ct)), "timezone": types.SimpleNamespace(
                               now=lambda: datetime.datetime(2026, 12, 6, 10)), "Exception": Exception}, remplacer)
            # ast ne garde que les fonctions : _Refus défini à la main (classe d'exception du module)
            ges.setdefault("_Refus", type("_Refus", (Exception,), {}))
            t = types.SimpleNamespace(pk=1, content_type=None, content_type_id=None, object_id=None, lien_etat="",
                                      lien_libelle="", lien_verifie_le=None,
                                      _meta=types.SimpleNamespace(concrete_fields=[types.SimpleNamespace(name="updated_at")]))
            ges["_poser"](types.SimpleNamespace(pk=5), t, {"lien": {"cible": "crm.lead", "id": 40}})
            t.content_type_id = 1 if t.content_type is not None else None
            apres_annulation = (t.lien_etat, t.lien_libelle)
            fiche = _charger(APP / "services/taches.py", {"reverifier_lien"}, {"LienEtat": LienEtat,
                             "libelle_de_cible": lambda u, c, i: "Anonymisé — —", "timezone": types.SimpleNamespace(
                                 now=lambda: datetime.datetime(2026, 12, 6, 10)),
                             "Tache": types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda **k: types.SimpleNamespace(
                                 update=lambda **v: None)))})
            fiche["reverifier_lien"](types.SimpleNamespace(pk=5), t)
            return {"apres_annulation": apres_annulation, "apres_ouverture_fiche": (t.lien_etat, t.lien_libelle)}
        annul_reel = annuler()
        annul_mut = annuler(("    tache.lien_etat, tache.lien_libelle, tache.lien_verifie_le = 'ok', '', timezone.now()",
                             "    tache.lien_etat, tache.lien_libelle, tache.lien_verifie_le = 'efface', '', timezone.now()"))
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    reel, mut = course(False), course(True)
    return {"repro": reel[0] == LienEtat.OK and mut[0] == LienEtat.EFFACE
                     and annul_reel["apres_ouverture_fiche"][0] == LienEtat.OK
                     and annul_mut["apres_ouverture_fiche"][0] == LienEtat.EFFACE,
            "observe": {"course_nuit_reel": reel, "course_nuit_mutant": mut, "annulation_reel": annul_reel,
                        "annulation_mutant": annul_mut,
                        "note": "le mutant (2) est grossier (repose toujours efface) : il montre seulement que l'état "
                                "posé par _poser_lien décide de la résurrection"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

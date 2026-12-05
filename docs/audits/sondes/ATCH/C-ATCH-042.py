# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-042 — hors requête (nuit, balayage), `taches` lit la société d'ATTACHE du compte (`proprietaire.company`,
FK jamais modifiée — XPLT19) et non celle de la ligne : pour un compte multi-sociétés qui travaille dans sa société
ACTIVE B, (a) la nuit juge `introuvable` le lead de B lié à sa tâche de B (libellé vidé, url retirée) ;
(b) le rappel de B est notifié avec `company` = A.
Exécute les VRAIES `records.serializers.resolve_target` (contrôle de société), `taches.services.erp._verdict`,
`taches.balayage._envoyer_rappels`, chargées par `ast` ; ORM bouchonné en mémoire. Mutant : `_verdict` résout dans la
société de la TÂCHE (et la notification part avec la société du rappel) → `ok` + libellé, company B, repro False.
Gravité bornée par la prod (1 société au 05/12) : défaut latent."""
SONDE = {"constat": "C-ATCH-042", "sha": "2c98fd0df",
         "attendu": "compte attaché à A, tâche et lead dans B : _verdict → introuvable (libellé vide) ; "
                    "rappel de B notifié avec company=A"}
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
    LienEtat, CibleLiable, StatutRappel = choix["LienEtat"], choix["CibleLiable"], choix["StatutRappel"]
    A, B = types.SimpleNamespace(pk=1, id=1, nom="A"), types.SimpleNamespace(pk=2, id=2, nom="B")
    lead_b = types.SimpleNamespace(pk=40, company_id=B.id, is_archived=False, is_deleted=False)
    Introuvable = type("CibleIntrouvable", (ValueError,), {})

    class Lead:
        DoesNotExist = type("DoesNotExist", (Exception,), {})
    ct = types.SimpleNamespace(model_class=lambda: Lead, get_object_for_this_type=lambda pk: lead_b)
    rec = _charger(RECORDS, {"resolve_target", "module_refuse"}, {"ALLOWED_TARGETS": {("crm", "lead")}, "CibleIntrouvable": Introuvable,
                   "ContentType": types.SimpleNamespace(DoesNotExist=Exception,
                                                        objects=types.SimpleNamespace(get=lambda **k: ct))})
    sauve = {k: sys.modules.get(k) for k in ("apps.records.serializers",)}
    sys.modules["apps.records.serializers"] = types.SimpleNamespace(resolve_target=rec["resolve_target"])
    libelle = lambda u, c, i: "Aziz Benali — Casablanca" if u.company is B else None  # porte crm : société du compte
    try:
        def verdict(remplacer=None):
            erp = _charger(APP / "services/erp.py", {"_verdict"}, {"CibleLiable": CibleLiable, "LienEtat": LienEtat,
                           "libelle_de_cible": libelle}, remplacer)
            return erp["_verdict"]
        # Requête (société ACTIVE B posée sur l'instance) : le lien est posé « ok »
        en_requete = verdict()(types.SimpleNamespace(pk=5, company=B), "crm.lead", 40)
        # Nuit : `proprietaire` relu de la base → société d'attache A
        proprietaire_nuit = types.SimpleNamespace(pk=5, company=A, company_id=A.id)
        nuit = verdict()(proprietaire_nuit, "crm.lead", 40)
        mutant = verdict(("resolve_target(cible, object_id, user.company)",
                          "resolve_target(cible, object_id, SOCIETE_DE_LA_LIGNE)"))
        mutant.__globals__["SOCIETE_DE_LA_LIGNE"] = B
        nuit_mutant = mutant(types.SimpleNamespace(pk=5, company=B), "crm.lead", 40)
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    # Balayage : un rappel de B (posé en requête, company_id = société active) notifié
    NOTIFS = []
    rappel = types.SimpleNamespace(pk=100, company_id=B.id, statut=StatutRappel.EN_ATTENTE, proprietaire=proprietaire_nuit,
                                   tache=types.SimpleNamespace(pk=11), tache_id=11, heure=datetime.time(9, 0))
    class Mgr:
        def __getattr__(self, nom): return getattr(QS([rappel]), nom)
    bal = _charger(APP / "balayage.py", {"CHARGEMENT_RAPPEL", "LIEN_AUJOURDHUI", "_envoyer_rappels"},
                   {"Rappel": types.SimpleNamespace(objects=Mgr()), "StatutRappel": StatutRappel,
                    "transaction": types.SimpleNamespace(atomic=lambda: contextlib.nullcontext()),
                    "timezone": types.SimpleNamespace(now=lambda: datetime.datetime(2026, 12, 8, 9)),
                    "sel": types.SimpleNamespace(reglages_de=lambda u: None, compter_journee=lambda u, j: 0),
                    "format_heure_dite": str, "texte": lambda *a: "Rappel", "_variante": lambda m: 0, "_nommer": lambda r: None,
                    "EventType": types.SimpleNamespace(TACHES_RAPPEL="taches_rappel"),
                    "notify": lambda u, ev, t, **k: NOTIFS.append({"company": k["company"].nom, "link": k["link"]})})
    bal["_envoyer_rappels"]([100], datetime.datetime(2026, 12, 8, 9))
    return {"repro": nuit[0] == LienEtat.INTROUVABLE and en_requete[0] == LienEtat.OK
                     and NOTIFS and NOTIFS[0]["company"] == "A" and nuit_mutant[0] == LienEtat.OK,
            "observe": {"verdict_en_requete_societe_active_B": en_requete, "verdict_nuit_societe_attache_A": nuit,
                        "verdict_mutant_societe_de_la_ligne": nuit_mutant, "rappel_company_id": rappel.company_id,
                        "notification": NOTIFS}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

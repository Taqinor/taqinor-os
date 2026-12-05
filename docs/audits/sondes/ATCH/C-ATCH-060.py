# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-060 — « Restaurer » une tâche (ou un projet) depuis « Supprimées récemment » la rend sans son rappel :
la suppression a passé ses rappels en attente à `annule` (invariant 19), la restauration ne les repose jamais. Le
rappel de demain 09:00 ne sonne pas, et rien ne le dit (la fiche restaurée montre « Rappel annulé » au mieux).
« Annuler » le geste de suppression (toast, 7 jours), lui, les repose : deux chemins de retour, deux résultats.
Exécute les VRAIES `taches._supprimer_dans`, `restaurer_tache`, `projets._annuler_les_rappels`, `supprimer_projet`,
`restaurer_projet`, `rappels.annuler_rappels`, `_en_attente_de`, chargées par `ast` ; ORM bouchonné en mémoire
(filtres et `Q` évalués ligne à ligne). Témoin : les opérations du geste de suppression portent bien l'ancien statut
du rappel (`op_champ('rappel', …, 'statut', 'en_attente')`), que `annuler_geste` remet. Mutant : `restaurer_tache`
/ `restaurer_projet` suivies d'une remise `en_attente` des rappels annulés au même instant que la suppression →
rappel en attente, repro False."""
SONDE = {"constat": "C-ATCH-060", "sha": "2c98fd0df",
         "attendu": "tâche T (rappel 06/12 09:00 en_attente) supprimée le 05/12 puis restaurée : T vivante, rappel "
                    "resté « annule » ; projet P (tâche U, rappel 07/12 08:00) supprimé puis restauré : idem ; "
                    "le geste de suppression, lui, garde l'op rappel.statut=en_attente (Annuler la remettrait)"}
import ast, contextlib, datetime, json, pathlib, sys, types
from django.db.models import Q
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms) or (
        isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


_OPS = {"exact": lambda a, b: a == b, "in": lambda a, b: a in [_pk(x) for x in b],
        "gte": lambda a, b: a is not None and a >= b, "lte": lambda a, b: a is not None and a <= b,
        "isnull": lambda a, b: (a is None) == b}


def _pk(x):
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
    def first(self): return self[0] if self else None
    def exists(self): return bool(self)
    def values_list(self, *champs, flat=False):
        return [getattr(o, champs[0]) for o in self] if flat else [tuple(getattr(o, c) for c in champs) for o in self]
    def update(self, **kw):
        for o in self:
            for k, v in kw.items(): setattr(o, k, v)
        return len(self)


class Ligne(types.SimpleNamespace):
    def save(self, update_fields=None): pass
    def soft_delete(self, user=None, record=True):
        self.is_deleted, self.deleted_at = True, INSTANT
    def restore(self):
        self.is_deleted, self.deleted_at = False, None


INSTANT = datetime.datetime(2026, 12, 5, 10, 0)


def sonde(mutant=False):
    sys.dont_write_bytecode = True
    choix = {"__name__": "choix"}
    exec(compile((APP / "choix.py").read_text(encoding="utf-8"), "choix.py", "exec"), choix)
    StatutRappel = choix["StatutRappel"]
    TACHES, PROJETS, RAPPELS, GESTES = [], [], [], []
    user = types.SimpleNamespace(pk=5, company_id=1)
    vivants = lambda liste: QS(o for o in liste if not o.is_deleted)
    Mgr = lambda liste: types.SimpleNamespace(
        filter=lambda *a, **k: QS(liste).filter(*a, **k), select_for_update=lambda *a, **k: QS(liste))
    Tache = types.SimpleNamespace(all_objects=Mgr(TACHES), objects=Mgr([]))
    Projet = types.SimpleNamespace(all_objects=Mgr(PROJETS))
    Rappel = types.SimpleNamespace(objects=Mgr(RAPPELS))
    nul = lambda *a, **k: contextlib.nullcontext()
    op_champ = lambda objet, inst, champ, avant: {"objet": objet, "id": inst.pk, "champ": champ, "avant": avant}
    commun = {"transaction": types.SimpleNamespace(atomic=nul), "StatutRappel": StatutRappel,
              "Http404": type("Http404", (Exception,), {}), "op_champ": op_champ,
              "op_suppression_douce": lambda o, t: {"objet": o, "id": t.pk, "suppression": True},
              "op_creation": lambda o, t: {"objet": o, "id": t.pk, "creation": True},
              "enregistrer_geste": lambda u, typ, msg, ops: GESTES.append((typ, list(ops))) or types.SimpleNamespace(pk=len(GESTES)),
              "taches_de": lambda u: vivants(TACHES), "projets_de": lambda u: vivants(PROJETS),
              "rappels_de": lambda u: QS(RAPPELS), "timezone": types.SimpleNamespace(now=lambda: INSTANT)}
    rap = _charger(APP / "services/rappels.py", {"_en_attente_de", "annuler_rappels"}, dict(commun, Rappel=Rappel))
    commun["annuler_rappels"] = rap["annuler_rappels"]
    tac = _charger(APP / "services/taches.py", {"FENETRE_SUPPRESSION_GROUPEE", "_supprimer_dans", "restaurer_tache"},
                   dict(commun, datetime=datetime, Tache=Tache, detacher_d_un_parent_supprime=lambda t: None,
                        tache_du_compte=lambda u, pk, verrou=False: next(t for t in vivants(TACHES) if t.pk == pk),
                        ResultatEcriture=lambda t, g=None, **k: (t, g)))
    pro = _charger(APP / "services/projets.py", {"_annuler_les_rappels", "supprimer_projet", "restaurer_projet"},
                   dict(commun, Tache=Tache, Projet=Projet, ResultatProjet=lambda p, **k: (p, k),
                        _verrouiller_projet=lambda u, pk, version=None: next(p for p in vivants(PROJETS) if p.pk == pk),
                        ConflitEtat=RuntimeError, MESSAGE_INTROUVABLE="Introuvable.", MESSAGE_NOM_PRIS="", CODE_NOM_PRIS=""))

    def reposer(tache_ids):  # mutant : la restauration remet les rappels annulés par la suppression
        for r in RAPPELS:
            if mutant and r.tache_id in tache_ids and r.statut == StatutRappel.ANNULE:
                r.statut = StatutRappel.EN_ATTENTE

    P = Ligne(pk=3, company_id=1, proprietaire=user, is_deleted=False, deleted_at=None, nom_cle="chantier")
    T = Ligne(pk=10, company_id=1, proprietaire=user, projet_id=None, projet=None, parent=None, parent_id=None,
              is_deleted=False, deleted_at=None)
    U = Ligne(pk=11, company_id=1, proprietaire=user, projet_id=3, projet=P, parent=None, parent_id=None,
              is_deleted=False, deleted_at=None)
    PROJETS.append(P); TACHES.extend([T, U])
    rT = Ligne(pk=100, company_id=1, tache_id=10, tache=T, statut=StatutRappel.EN_ATTENTE, jour=datetime.date(2026, 12, 6), heure="09:00")
    rU = Ligne(pk=101, company_id=1, tache_id=11, tache=U, statut=StatutRappel.EN_ATTENTE, jour=datetime.date(2026, 12, 7), heure="08:00")
    RAPPELS.extend([rT, rU])
    # A — tâche seule : supprimer (geste) puis Restaurer depuis « Supprimées récemment »
    ops = []
    tac["_supprimer_dans"](user, T, ops)
    statut_apres_suppression = rT.statut
    tac["restaurer_tache"](user, T.pk); reposer({10})
    # B — projet : supprimer puis Restaurer
    pro["supprimer_projet"](user, P.pk)
    pro["restaurer_projet"](user, P.pk); reposer({11})
    op_rappel_tache = [o for o in ops if o.get("objet") == "rappel"]
    op_rappel_projet = [o for o in GESTES[-1][1] if o.get("objet") == "rappel"] if GESTES else []
    observe = {"A_tache_vivante": not T.is_deleted, "A_rappel_apres_suppression": rT.statut,
               "A_rappel_apres_restauration": rT.statut, "A_ops_du_geste_suppression": op_rappel_tache,
               "B_tache_du_projet_vivante": not U.is_deleted, "B_rappel_apres_restauration": rU.statut,
               "B_ops_du_geste_suppression": op_rappel_projet}
    repro = (not T.is_deleted and not U.is_deleted and statut_apres_suppression == StatutRappel.ANNULE
             and rT.statut == StatutRappel.ANNULE and rU.statut == StatutRappel.ANNULE and bool(op_rappel_tache))
    return {"repro": repro, "observe": observe}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    reel, mut = sonde(), sonde(mutant=True)
    print(json.dumps({**SONDE, "repro": reel["repro"] and not mut["repro"], "observe": reel["observe"],
                      "mutant_repro": mut["repro"]}, ensure_ascii=False, indent=1, default=str))

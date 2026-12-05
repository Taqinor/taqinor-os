# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-040 — un rappel posé sur l'occurrence née d'une tâche récurrente survit à la suppression de cette
occurrence (« Rouvrir » la tâche close, ou « Annuler » le geste « Terminer ») et le balayage l'envoie quand même,
avec un lien vers la tâche supprimée.
Exécute les VRAIES `rappels._jour`, `_jour_du_rappel`, `_verrouiller_tache`, `_verifier_plafonds`, `_creer`
(services/rappels.py), `taches._poser_statut`, `_supprimer_la_suivante`, `rouvrir_tache` (services/taches.py),
`gestes._encore_utilise`, `_defaire_creation` (services/gestes.py) et `balayage._instant_q`, `_rappels_dus`,
`_isoler`, `_envoyer_rappels` (balayage.py), chargées par `ast` ; ORM bouchonné en mémoire (filtres et `Q`
évalués ligne à ligne). Scénario : tâche quotidienne T (occurrence du 07/12) faite, occurrence S du 08/12 née
(`lock_version` = VERSION_OCCURRENCE_NEUVE) ; rappel « 08/12 09:00 » posé sur S ; (A) on rouvre T ;
(B) on annule la création de S (geste « Terminer » défait) ; balayage le 08/12 à 09:00.
Mutant : `_rappels_dus` filtré aussi par `tache__is_deleted=False` (ou suppression qui annule les rappels)
→ aucune notification, repro False."""
SONDE = {"constat": "C-ATCH-040", "sha": "2c98fd0df",
         "attendu": "après Rouvrir (A) ou Annuler « Terminer » (B), S est supprimée mais son rappel reste en_attente ; "
                    "le balayage de 09:00 envoie une notification TACHES_RAPPEL dont le lien vise S supprimée"}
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
    StatutTache, StatutRappel = choix["StatutTache"], choix["StatutRappel"]
    TACHES, RAPPELS, NOTIFS = [], [], []
    user = types.SimpleNamespace(pk=5, id=5, company_id=1, company=types.SimpleNamespace(pk=1), is_active=True)

    def vivantes(*a, **k): return QS(t for t in TACHES if not t.is_deleted)
    TacheModele = types.SimpleNamespace(objects=types.SimpleNamespace(filter=lambda *a, **k: vivantes().filter(*a, **k)))

    class Mgr:
        def __getattr__(self, nom): return getattr(QS(RAPPELS), nom)
        def create(self, **kw):
            r = types.SimpleNamespace(pk=100 + len(RAPPELS), statut=StatutRappel.EN_ATTENTE, **kw)
            r.tache_id, r.proprietaire_id = r.tache.pk, r.proprietaire.pk
            RAPPELS.append(r); return r
    Rappel = types.SimpleNamespace(objects=Mgr())
    nul = lambda *a, **k: contextlib.nullcontext()
    transaction = types.SimpleNamespace(atomic=nul)
    commun = {"StatutTache": StatutTache, "StatutRappel": StatutRappel, "transaction": transaction,
              "Http404": type("Http404", (Exception,), {}), "refus_etat": lambda d: RuntimeError(d)}
    # 1. services/rappels.py — poser un rappel (réel)
    rap = _charger(APP / "services/rappels.py", {"_jour", "_jour_du_rappel", "_verrouiller_tache",
                   "_verifier_plafonds", "_creer", "MAX_PAR_TACHE", "MAX_PAR_COMPTE", "DECALAGE_MIN", "STATUTS_CLOS"},
                   dict(commun, datetime=datetime, AncreRappel=choix["AncreRappel"], Rappel=Rappel,
                        ReglagesRythme=types.SimpleNamespace(objects=types.SimpleNamespace(
                            select_for_update=lambda: types.SimpleNamespace(filter=lambda **k: QS()))),
                        taches_de=vivantes, rappels_de=lambda u: QS(RAPPELS)))
    # 2. services/taches.py — rouvrir (réel)
    tac = _charger(APP / "services/taches.py", {"VERSION_OCCURRENCE_NEUVE", "CHAMPS_STATUT", "OUVERTES",
                   "_poser_statut", "_supprimer_la_suivante", "rouvrir_tache"},
                   dict(commun, taches_de=vivantes, tache_du_compte=lambda u, pk, verrou=False: next(
                        t for t in vivantes() if t.pk == pk),
                        op_champ=lambda *a: ("champ",) + a[:1], op_suppression_douce=lambda o, t: ("suppr", o, t.pk),
                        enregistrer_geste=lambda u, typ, msg, ops: types.SimpleNamespace(ops=ops),
                        ResultatEcriture=lambda t, g=None, **k: (t, g), timezone=None))
    # 3. services/gestes.py — défaire la création de l'occurrence (réel)
    ges = _charger(APP / "services/gestes.py", {"_encore_utilise", "_defaire_creation"},
                   {"MODELES": {"tache": TacheModele}, "Tache": TacheModele, "EtiquetteTache": None,
                    "_instance": lambda u, objet, pk: next((t for t in vivantes() if t.pk == pk), None)})
    # 4. balayage.py — rappels dus (réel), avec et sans le mutant
    def balayage(remplacer=None):
        return _charger(APP / "balayage.py", {"RETARD_MANQUE", "CHARGEMENT_RAPPEL", "LIEN_AUJOURDHUI",
                        "_instant_q", "_rappels_dus", "_isoler", "_envoyer_rappels"},
                        dict(commun, datetime=datetime, Q=Q, Rappel=Rappel, logger=types.SimpleNamespace(error=print),
                             timezone=types.SimpleNamespace(now=lambda: datetime.datetime(2026, 12, 8, 9, 0)),
                             _comptes_admis=lambda ids: set(ids), sel=types.SimpleNamespace(
                                 reglages_de=lambda u: None, compter_journee=lambda u, j: 0),
                             format_heure_dite=str, texte=lambda *a: "Rappel", _variante=lambda m: 0,
                             _nommer=lambda r: None, EventType=types.SimpleNamespace(TACHES_RAPPEL="taches_rappel"),
                             notify=lambda u, ev, titre, **k: NOTIFS.append(dict(evenement=ev, **k))), remplacer)
    bal = balayage()
    mut = balayage((".filter(proprietaire__is_active=True)",
                    ".filter(proprietaire__is_active=True, tache__is_deleted=False)"))
    J, J1 = datetime.date(2026, 12, 7), datetime.date(2026, 12, 8)
    a_neuf = tac["VERSION_OCCURRENCE_NEUVE"]
    resultats = {}
    for cas in ("A_rouvrir", "B_annuler_terminer", "mutant_balayage"):
        TACHES.clear(); RAPPELS.clear(); NOTIFS.clear()
        T = Tache(pk=10, company_id=1, proprietaire=user, recurrence_id=7, occurrence_du=J, statut=StatutTache.FAIT,
                  fait_le=datetime.datetime(2026, 12, 7, 18), annule_le=None, triee_le=None, lock_version=4,
                  is_deleted=False, parent=None, jour_prevu=J, echeance=None)
        S = Tache(pk=11, company_id=1, proprietaire=user, recurrence_id=7, occurrence_du=J1, statut=StatutTache.A_FAIRE,
                  fait_le=None, annule_le=None, triee_le=None, lock_version=a_neuf, is_deleted=False, parent=None,
                  jour_prevu=J1, echeance=None)
        TACHES.extend([T, S])
        rappel, _q = rap["_creer"](user, S, heure=datetime.time(9, 0), jour=J1, ancre="", decalage_jours=0, source="manuel")
        version_apres_rappel = S.lock_version
        if cas == "B_annuler_terminer":
            bilan = types.SimpleNamespace(restauree=lambda o, pk: None, conflit=lambda *a: "conflit")
            ges["_defaire_creation"](user, {"objet": "tache", "id": S.pk}, bilan)
        else:
            tac["rouvrir_tache"](user, T.pk, maintenant=datetime.datetime(2026, 12, 7, 20))
        module = mut if cas == "mutant_balayage" else bal
        bilan_bal = module["_rappels_dus"](1, datetime.datetime(2026, 12, 8, 9, 0))
        resultats[cas] = {"lock_version_S_apres_rappel": version_apres_rappel, "S_supprimee": S.is_deleted,
                          "T_statut": T.statut, "rappel_statut": rappel.statut, "balayage": bilan_bal,
                          "notifications": NOTIFS[:]}
    fantome = lambda r: r["S_supprimee"] and r["notifications"] and r["notifications"][0]["link"].endswith("tache=11")
    return {"repro": bool(fantome(resultats["A_rouvrir"]) and fantome(resultats["B_annuler_terminer"])
                          and not resultats["mutant_balayage"]["notifications"]),
            "observe": dict(resultats, VERSION_OCCURRENCE_NEUVE=a_neuf)}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

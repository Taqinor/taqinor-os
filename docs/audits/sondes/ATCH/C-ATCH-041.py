# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — sans base, Django importé pour Q seulement)
"""C-ATCH-041 — l'effacement 09-08 (DSR `effacer_sujet` ou `lead_erased`) laisse le nom du client dans le libellé
copié d'une tâche liée à un DEVIS du sujet ; une tâche FAITE le garde à vie (la nuit ne revoit que les ouvertes),
servi par la forme LIEN (listes « Faites », recherche, Copilote) et par l'export « Mes données ».
Exécute les VRAIES `ventes.selectors_libelles._assembler`, `_client_nom`, `_libelle_devis` (libellé copié à la pose),
`taches.services.donnees._type_de`, `effacer_cibles`, `_ligne`, `taches.services.erp.reverifier_liens` et
`taches.serializers.formes._cible_de`, `lien`, `lien_de_tache`, chargées par `ast` ; ORM bouchonné en mémoire.
Scénario : lead 40 / client 30 « Benali », devis 90 du client ; trois tâches : liée au lead (faite), liée au devis
(faite), liée au devis (ouverte) ; effacement du sujet (leads [40], clients [30]) puis nuit (verdict du moment
bouchonné : « client anonymisé »). Mutant : `effacer_cibles` traite aussi les devis du sujet → plus aucun « Benali »,
repro False."""
SONDE = {"constat": "C-ATCH-041", "sha": "2c98fd0df",
         "attendu": "après l'effacement et la nuit, la tâche faite liée au devis sert encore « DEV-… — Benali — … » "
                    "(forme LIEN, état ok, url) et l'export Mes données porte lien_libelle avec Benali"}
import ast, contextlib, datetime, json, pathlib, sys, types
from decimal import Decimal
from django.db.models import Q
RACINE = pathlib.Path(__file__).resolve().parents[4]
APP = RACINE / "backend/django_core/apps/taches"
VENTES = RACINE / "backend/django_core/apps/ventes/selectors_libelles.py"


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
    CT = {c: types.SimpleNamespace(pk=i, id=i, app_label=c.split(".")[0], model=c.split(".")[1])
          for i, c in enumerate(CibleLiable.values, start=1)}
    ContentType = types.SimpleNamespace(objects=types.SimpleNamespace(
        get_by_natural_key=lambda a, m: CT[f"{a}.{m}"]))
    TACHES = []
    # 1. libellé copié à la pose d'un lien devis : vraie fonction de ventes
    sauve = {k: sys.modules.get(k) for k in ("apps.ventes.selectors",)}
    sys.modules["apps.ventes.selectors"] = types.SimpleNamespace(
        montants_devis=lambda ids, c: {90: {"ttc": Decimal("84500.00")}})
    try:
        ven = _charger(VENTES, {"_assembler", "_client_nom", "_libelle_devis", "_montant_ttc"},
                       {"__name__": "apps.ventes.selectors_libelles", "__package__": "apps.ventes", "Decimal": Decimal,
                        "DEVISE": "MAD", "formater_montant": lambda d, dev: f"{d:,.2f}".replace(",", " ") + f" {dev}"})
        devis = types.SimpleNamespace(pk=90, reference="DEV-202611-0045", company=1,
                                      client=types.SimpleNamespace(nom="Benali"), get_statut_display=lambda: "Envoyé")
        libelle_devis = ven["_libelle_devis"](devis)
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)

    def tache(pk, cible, oid, statut, libelle):
        return types.SimpleNamespace(pk=pk, company_id=1, proprietaire=types.SimpleNamespace(pk=5), proprietaire_id=5,
                                     content_type=CT[cible], content_type_id=CT[cible].pk, object_id=oid,
                                     statut=statut, lien_etat=LienEtat.OK, lien_libelle=libelle, lien_verifie_le=None,
                                     is_deleted=False)
    tous = lambda: QS(TACHES)
    Tache = types.SimpleNamespace(all_objects=types.SimpleNamespace(filter=lambda *a, **k: tous().filter(*a, **k)),
                                  objects=types.SimpleNamespace(filter=lambda *a, **k: tous().filter(*a, **k),
                                                                bulk_update=lambda objs, champs, batch_size=0: None))
    Suggestion = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda **k: types.SimpleNamespace(delete=lambda: (0, {}))))
    formes = _charger(APP / "serializers/formes.py", {"LIBELLE_LEAD_EFFACE", "ETATS_LIBELLE_SERVI", "_cible_de",
                      "lien", "lien_de_tache"}, {"LienEtat": LienEtat, "url_de_cible": lambda c, i: f"/{c}/{i}"})

    class Champ(types.SimpleNamespace): pass
    def meta(obj):
        noms = ["id", "titre", "statut", "content_type", "object_id", "lien_libelle", "lien_etat"]
        champs = {n: Champ(name=n, attname=("content_type_id" if n == "content_type" else
                                             "pk" if n == "id" else n)) for n in noms}
        return types.SimpleNamespace(concrete_fields=list(champs.values()), get_field=champs.__getitem__)

    def jouer(mutant):
        TACHES.clear()
        TACHES.extend([tache(1, "crm.lead", 40, StatutTache.FAIT, "Aziz Benali — Casablanca"),
                       tache(2, "ventes.devis", 90, StatutTache.FAIT, libelle_devis),
                       tache(3, "ventes.devis", 90, StatutTache.A_FAIRE, libelle_devis)])
        remplacer = None
        if mutant:
            remplacer = ("| Q(content_type=_type_de(CibleLiable.CLIENT), object_id__in=clients))",
                         "| Q(content_type=_type_de(CibleLiable.CLIENT), object_id__in=clients)"
                         " | Q(content_type=_type_de(CibleLiable.DEVIS), object_id__in=DEVIS_DU_SUJET))")
        don = _charger(APP / "services/donnees.py", {"_type_de", "effacer_cibles", "_ligne", "_valeur",
                       "CHAMPS_PERMIS", "CHAMPS_EXCLUS"},
                       {"Q": Q, "Tache": Tache, "SuggestionTache": Suggestion, "ContentType": ContentType,
                        "CibleLiable": CibleLiable, "LienEtat": LienEtat, "DEVIS_DU_SUJET": [90], "datetime": datetime,
                        "Decimal": Decimal, "timezone": None}, remplacer)
        touchees = don["effacer_cibles"](1, leads=[40], clients=[30])
        erp = _charger(APP / "services/erp.py", {"OUVERTES", "reverifier_liens"},
                       {"StatutTache": StatutTache, "LienEtat": LienEtat, "Tache": Tache, "timezone": None,
                        "_verdict_isole": lambda t: (LienEtat.OK, "DEV-202611-0045 — Client anonymisé — 84 500,00 MAD TTC (envoyé)")})
        revues = erp["reverifier_liens"](1, datetime.date(2026, 12, 6), maintenant=datetime.datetime(2026, 12, 6, 3))
        servis = {t.pk: formes["lien_de_tache"](t) for t in TACHES}
        for t in TACHES: t._meta = meta(t); t.titre = "Relancer"
        export = don["_ligne"]("tache", TACHES[1])
        return {"touchees_par_effacement": touchees, "revues_par_la_nuit": revues, "liens_servis": servis,
                "export_mes_donnees_tache_2": export}
    reel, mut = jouer(False), jouer(True)
    nom_reste = lambda r: "Benali" in r["liens_servis"][2]["libelle"] and "Benali" in r["export_mes_donnees_tache_2"]["lien_libelle"]
    return {"repro": nom_reste(reel) and not nom_reste(mut),
            "observe": {"libelle_copie_a_la_pose": libelle_devis, "reel": reel, "mutant_effacer_aussi_devis": mut}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); print(json.dumps({**SONDE, **sonde()}, ensure_ascii=False, indent=1, default=str))

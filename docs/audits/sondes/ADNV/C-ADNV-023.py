# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans base)
"""C-ADNV-023 — « combien de devis acceptés ce mois-ci ? » : `ventes.devis.chercher` (GET devis/assistant-liste/,
annoncé « portée EXACTE de l'écran ») compte la V1 remplacée (is_active=False, statut stocké « accepte », jamais réécrit
— règle #4, domain/revision.py) EN PLUS de sa V2 acceptée ; l'écran (`DevisList.jsx` envoie `actifs=1` par défaut,
`filtrer_liste_devis`) n'en compte qu'une. Exécute la VRAIE `devis_cherches` + `_devis_de_la_periode` + `_ligne_devis`
(apps/ventes/selectors_assistant.py) et la VRAIE `filtrer_liste_devis` (apps/ventes/selectors_listes.py), chargées par
`ast`, `Q` de Django réel, queryset en mémoire qui évalue les Q ; `q_expire_a_la_volee` bouchonné (aucun devis échu).
Mutant : `devis_cherches` appelée sur `qs.filter(is_active=True)` → total 1 = écran → repro False."""
SONDE = {"constat": "C-ADNV-023", "sha": "5fa95dbf6",
         "attendu": "assistant total=2 (V1 remplacée + V2) ; écran (actifs=1, statut Accepté) = 1"}
import ast, datetime as dt, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SA = DJ / "apps/ventes/selectors_assistant.py"
SL = DJ / "apps/ventes/selectors_listes.py"
OPS = {"gte": lambda x, v: x is not None and x >= v, "lte": lambda x, v: x is not None and x <= v,
       "isnull": lambda x, v: (x is None) == v, "in": lambda x, v: x in v, "exact": lambda x, v: x == v,
       "icontains": lambda x, v: v.lower() in str(x or "").lower()}


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in noms for t in n.targets))]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


def _vrai(o, q):
    from django.db.models import Q
    if isinstance(q, Q):
        r = [_vrai(o, c) for c in q.children]
        v = any(r) if q.connector == "OR" else all(r)
        return not v if q.negated else v
    cle, val = q
    parts = cle.split("__")
    op = parts.pop() if parts[-1] in OPS else "exact"
    x = o
    for p in parts:
        x = None if x is None else (x.date() if p == "date" and isinstance(x, dt.datetime) else getattr(x, p, None))
    return OPS[op](x, val)


class _QS(list):
    def filter(self, *qs, **kw):
        from django.db.models import Q
        t = list(qs) + [Q(**{k: v}) for k, v in kw.items()]
        return _QS(o for o in self if all(_vrai(o, c) for c in t))
    def exclude(self, *qs, **kw):
        keep = self.filter(*qs, **kw)
        return _QS(o for o in self if o not in keep)
    def prefetch_related(self, *a): return self
    def select_related(self, *a): return self
    def order_by(self, *a): return _QS(sorted(self, key=lambda d: (d.date_creation, d.pk), reverse=True))
    def count(self): return len(self)


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    from django.conf import settings
    if not settings.configured:  # hôte : timezone.localdate() lit USE_TZ
        settings.configure(USE_TZ=True, TIME_ZONE="Africa/Casablanca")
    from django.db.models import Q
    D = lambda pk, ref, actif, cree, accepte: types.SimpleNamespace(
        pk=pk, reference=ref, statut="accepte", is_active=actif, client=None, client_id=None, lead_id=7,
        total_ttc=Decimal("80000"), date_creation=dt.datetime(2026, 12, cree, 9), date_envoi=None,
        date_acceptation=dt.date(2026, 12, accepte), created_by_id=1)
    tous = _QS([D(1, "DEV-202612-0001", False, 1, 2), D(2, "DEV-202612-0001-V2", True, 3, 4)])
    ns = _charger(SA, {"devis_cherches", "_devis_de_la_periode", "_ligne_devis", "nom_du_client", "texte_montant",
                       "lien_devis", "DEVIS_LIMITE_DEFAUT", "DEVIS_LIMITE_MAX"},
                  {"Decimal": Decimal, "ROUND_HALF_UP": "ROUND_HALF_UP"})
    from decimal import ROUND_HALF_UP
    ns["ROUND_HALF_UP"] = ROUND_HALF_UP
    sauve = {k: sys.modules.get(k) for k in ("apps", "apps.ventes", "apps.ventes.utils", "apps.ventes.utils.expiry")}
    sys.modules.setdefault("apps", types.ModuleType("apps")).__path__ = []
    for k in ("apps.ventes", "apps.ventes.utils"):
        m = types.ModuleType(k); m.__path__ = []; sys.modules[k] = m
    sys.modules["apps.ventes.utils.expiry"] = types.SimpleNamespace(q_expire_a_la_volee=lambda c, j: Q(pk__in=[]))
    try:
        sl = _charger(SL, {"filtrer_liste_devis"}, {"__name__": "apps.ventes.selectors_listes", "__package__": "apps.ventes"})
        assistant = ns["devis_cherches"](tous, 1, statut="accepte", depuis=dt.date(2026, 12, 1))
        ecran = sl["filtrer_liste_devis"](tous, "societe", statut_effectif="accepte", actifs=True)
        mutant = ns["devis_cherches"](tous.filter(is_active=True), 1, statut="accepte", depuis=dt.date(2026, 12, 1))
        # Cas courant : un ENVOYÉ révisé (V1 envoyée remplacée par une V2 envoyée) — « mes devis envoyés à relancer ».
        env = _QS([types.SimpleNamespace(**{**vars(d), "statut": "envoye", "date_acceptation": None}) for d in tous])
        envoyes_assistant = ns["devis_cherches"](env, 1, statut="envoye")["total"]
        envoyes_ecran = sl["filtrer_liste_devis"](env, "societe", statut_effectif="envoye", actifs=True).count()
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    return {"repro": assistant["total"] == 2 and ecran.count() == 1 and mutant["total"] == 1, "observe": {
        "methode": "rejeu", "fonctions": "selectors_assistant.devis_cherches + selectors_listes.filtrer_liste_devis",
        "assistant_total": assistant["total"], "assistant_refs": [l["reference"] for l in assistant["lignes"]],
        "ecran_total_actifs": ecran.count(), "ecran_refs": [d.reference for d in ecran], "mutant_total": mutant["total"],
        "envoyes_revises_assistant": envoyes_assistant, "envoyes_revises_ecran": envoyes_ecran}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

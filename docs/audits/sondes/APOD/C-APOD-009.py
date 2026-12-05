# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-009 — la commission d'apporteur est figée à l'acceptation (`_calculer_commission_deal_on_devis_accepted`,
abonné de `devis_accepted`) ; une modification SUR PLACE d'un devis accepté (passe-outre) n'émet pas `devis_accepted`
et ne la recalcule pas, alors que la voie V2 la recalcule (QJR560). Le rapport des commissions commerciales relit, lui,
le HT des devis signés en direct.
Exécute la VRAIE fonction de commission (imports bouchonnés) : acceptation à 100 000 HT, puis V2 acceptée à 80 000 HT ;
lit (ast) qu'aucun chemin d'écriture du passe-outre n'émet `devis_accepted` ni n'appelle la commission ; lit le rapport
`reporting/insights.py::commissions` et les défauts des deux réglages (parcage). Jumeau V2 = mutant (montant suit)."""
SONDE = {"constat": "C-APOD-009", "sha": "1a7cf659e",
         "attendu": "commission 10 000 à l'acceptation ; sur place (80 000 HT) aucun recalcul (aucun émetteur) ; V2 → 8 000 ; "
                    "rapport commissions = d.total_ht en direct ; apporteurs_actif défaut False, commission_mode défaut 'off'"}
import ast, pathlib, re, sys, types
from contextlib import contextmanager
from decimal import Decimal

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
RECV = "apps/crm/receivers_clients.py"
ECRITURES = ["apps/ventes/views/devis_edition.py", "apps/ventes/views/ligne_devis.py", "apps/ventes/domain/lignes.py",
             "apps/ventes/domain/pipeline.py", "apps/ventes/domain/modifiabilite.py"]


def _src(rel):
    return (DJ / rel).read_text(encoding="utf-8")


def _paquet(nom):
    m = types.ModuleType(nom); m.__path__ = []
    return m


@contextmanager
def _bouchons(mods):
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    Statut = types.SimpleNamespace(APPROUVE="approuve", A_PAYER="a_payer")
    deal = types.SimpleNamespace(pk=5, statut=Statut.APPROUVE, montant_commission_du=None,
                                 apporteur=types.SimpleNamespace(taux_commission_pct=Decimal("10")))
    deal.save = lambda update_fields=None: None

    class _QS:
        def __init__(s, **k): s.k = k
        def select_related(s, *a): return s
        def first(s): return deal if deal.statut == s.k.get("statut") else None
    DealEnregistre = types.SimpleNamespace(Statut=Statut, objects=types.SimpleNamespace(filter=lambda **k: _QS(**k)))
    ht = {"v": Decimal("100000")}
    preds = {"v": []}
    mods = {"apps": _paquet("apps"), "apps.crm": _paquet("apps.crm"), "apps.ventes": _paquet("apps.ventes"),
            "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=lambda d, **k: {"ht": ht["v"]}),
            "apps.ventes.selectors": types.SimpleNamespace(devis_predecesseurs_revision_ids=lambda d: list(preds["v"])),
            "apps.crm.models": types.SimpleNamespace(DealEnregistre=DealEnregistre)}
    fn = next(n for n in ast.parse(_src(RECV)).body if isinstance(n, ast.FunctionDef)
              and n.name == "_calculer_commission_deal_on_devis_accepted")
    ns = {"__name__": "apps.crm.receivers_clients", "__package__": "apps.crm",
          "logger": types.SimpleNamespace(exception=lambda *a, **k: None)}
    with _bouchons(mods):
        exec(compile(ast.Module([fn], []), str(DJ / RECV), "exec"), ns)
        f = ns["_calculer_commission_deal_on_devis_accepted"]
        v1 = types.SimpleNamespace(pk=1, lead_id=7, company_id=1)
        f(sender=None, devis=v1, user=None, ancien_statut="envoye")
        a_l_acceptation = deal.montant_commission_du
        ht["v"] = Decimal("80000")  # passe-outre sur place : le total baisse, aucun devis_accepted n'est émis
        sur_place = deal.montant_commission_du
        v2 = types.SimpleNamespace(pk=2, lead_id=7, company_id=1)
        preds["v"] = [1]
        f(sender=None, devis=v2, user=None, ancien_statut="envoye")  # voie V2 (QJR560)
        apres_v2 = deal.montant_commission_du
    emetteurs = {rel: [m for m in ("devis_accepted", "commission") if m in ast.unparse(ast.parse(_src(rel)))]
                 for rel in ECRITURES}
    insights = _src("apps/reporting/insights.py")
    fn_c = next(n for n in ast.parse(insights).body if isinstance(n, ast.FunctionDef) and n.name == "commissions")
    rapport_direct = "Decimal(d.total_ht)" in ast.unparse(fn_c)
    prof = _src("apps/parametres/models_company.py")
    apporteurs_defaut = re.search(r"apporteurs_actif = models\.BooleanField\(\s*default=(\w+)", prof)
    mode_defaut = re.search(r"commission_mode = models\.CharField\([^)]*default='(\w+)'", prof)
    repro = (a_l_acceptation == Decimal("10000") and sur_place == Decimal("10000") and apres_v2 == Decimal("8000")
             and not any(emetteurs.values()) and rapport_direct)
    return {"repro": repro, "observe": {
        "methode": "rejeu (fonction réelle, imports bouchonnés) + ast",
        "commission_a_l_acceptation_100000_HT": a_l_acceptation, "commission_apres_passe_outre_80000_HT": sur_place,
        "commission_voie_V2_80000_HT (jumeau)": apres_v2,
        "chemins_passe_outre_qui_emettent_devis_accepted_ou_recalculent": emetteurs,
        "rapport_commissions_lit_total_ht_en_direct": rapport_direct,
        "defaut_apporteurs_actif": apporteurs_defaut.group(1) if apporteurs_defaut else None,
        "defaut_commission_mode": mode_defaut.group(1) if mode_defaut else None}}

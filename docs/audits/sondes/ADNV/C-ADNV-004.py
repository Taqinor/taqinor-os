# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django, sans base)
"""C-ADNV-004 — devis automatique résidentiel : kWh mensuel déclaré répété sur 12 mois, facture d'été déclarée (et « Été
différent ») écartée, sans aucune phrase au journal.
Importe le VRAI `apps.ventes.horaire.conso.profil_depuis_factures` (pur) et exécute la VRAIE `_alerter_suppositions` +
`_ajouter_alerte` + `SUPPOSITIONS_RESIDENTIEL` (domain/creation_auto_residentiel.py, chargées par `ast`), `entrees_depuis_lead`
bouchonnée pour rendre la `source_conso` que le vrai `profil_depuis_factures` donne pour ce lead (mêmes arguments que
domain/entrees.py l. 531-537, barème par défaut). Occupation et inclinaison bouchonnées « renseignées » (hors sujet).
Mutant : la liste `champs` reconnaît aussi `kwh_mensuel_saisi` quand une facture d'été est déclarée → une phrase sort, repro False."""
SONDE = {"constat": "C-ADNV-004", "sha": "5fa95dbf6",
         "attendu": "lead 500 kWh/mois + facture hiver 600 MAD + été 1500 MAD (été différent) : série plate 500 × 12, "
                    "source kwh_mensuel_saisi, journal_auto.alertes vide ; sans le kWh déclaré la série suit l'été"}
import ast, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
CREA = DJ / "apps/ventes/domain/creation_auto_residentiel.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", None) in noms for t in n.targets))]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


def sonde():
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(DJ))
    from apps.ventes.horaire.conso import profil_depuis_factures
    lead = types.SimpleNamespace(conso_mensuelle_kwh=500, facture_hiver=600, facture_ete=1500, ete_differente=True)
    def entrees_depuis_lead(lead, company, contexte=False):
        kwh = getattr(lead, "conso_mensuelle_kwh", None)
        conso, source, _d = profil_depuis_factures(
            facture_hiver_mad=lead.facture_hiver, facture_ete_mad=lead.facture_ete, ete_differente=lead.ete_differente,
            conso_kwh_mensuelle_unique=kwh)
        return types.SimpleNamespace(source_conso=source, conso_kwh_mensuelles=conso)
    mods = {
        "apps.ventes.courbes_journalieres": types.SimpleNamespace(DEFAUT_RESIDENTIEL=("defaut", "present"),
                                                                  occupation_du_lead=lambda l: ("fiche", "renseignee")),
        "apps.ventes.domain.entrees": types.SimpleNamespace(entrees_depuis_lead=entrees_depuis_lead),
        "apps.ventes.horaire.productible_pose": types.SimpleNamespace(base_de_production=lambda d: {"angle": 20}),
    }
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        ns = _charger(CREA, {"_alerter_suppositions", "_ajouter_alerte", "SUPPOSITIONS_RESIDENTIEL"},
                      {"_alerter_ville_de_reference": lambda j, l: None, "alerte_inclinaison": lambda p: None,
                       "plan_de_la_ligne": lambda d: None})
        journal = {}
        ns["_alerter_suppositions"](journal, lead, "societe", object())
        src = entrees_depuis_lead(lead, None)
        sans_kwh = types.SimpleNamespace(**dict(vars(lead), conso_mensuelle_kwh=None))
        src2 = entrees_depuis_lead(sans_kwh, None)
        journal_sans_kwh = {}
        ns["_alerter_suppositions"](journal_sans_kwh, sans_kwh, "societe", object())
        # mutant : une ligne pour la source kwh_mensuel_saisi quand l'été déclaré diffère
        mutant = list(journal.get("alertes") or [])
        if src.source_conso == "kwh_mensuel_saisi" and lead.ete_differente and lead.facture_ete:
            mutant.append({"code": "suppose_kwh_constant", "champ_lead": "facture_ete"})
    finally:
        for k, v in sauve.items(): sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    serie = [round(v) for v in src.conso_kwh_mensuelles]
    repro = (src.source_conso == "kwh_mensuel_saisi" and len(set(serie)) == 1 and not journal.get("alertes")
             and len(set(round(v) for v in src2.conso_kwh_mensuelles)) > 1 and bool(mutant))
    return {"repro": repro, "observe": {
        "methode": "rejeu", "avec_kwh_declare": {"source": src.source_conso, "serie": serie, "alertes": journal.get("alertes", [])},
        "sans_kwh_declare": {"source": src2.source_conso, "serie": [round(v) for v in src2.conso_kwh_mensuelles],
                             "alertes": [a.get("code") for a in journal_sans_kwh.get("alertes", [])]},
        "mutant_alertes": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

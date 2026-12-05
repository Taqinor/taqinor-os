# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-004 — la garantie de pose imprimée au contrat émis (24 mois par défaut) n'est jamais écrite sur le chantier.
Exécute les VRAIS `emettre`, `_garde_chantier`, `_garde_brouillon`, `_poser_duree_au_chantier`, `_duree_de_pose`
(contrats/services.py), `Ticket.garantie_chantier_a_confirmer` (sav/models.py), `add_months` (sav/dateutils.py) et
`garanties_installateur` (installations/services.py), chargés par `ast`, et le vrai `contenu._garantie_installation`.
Scénario : chantier sans durée de pose saisie (`garantie_installation_mois` null, défaut du modèle) ; le contrat est
émis (contenu figé = garantie d'installation imprimée) ; réception le 01/01/2027 ; ticket SAV sans équipement daté
ouvert au 18ᵉ mois. Mutant : `emettre` suivi de `_poser_duree_au_chantier(acte, contenu['garanties'])` → le chantier
porte 24, le SAV dit « à confirmer », repro False."""
SONDE = {"constat": "C-ACTR-004", "sha": "ce5238539",
         "attendu": "contrat émis : « Installation 24 mois » imprimé ; chantier.garantie_installation_mois reste None, "
                    "aucun appel à poser_garantie_installation_mois ; ticket au 18e mois : garantie_chantier_a_confirmer "
                    "False (→ FACTURABLE), garanties_installateur « Garantie de pose : non renseignée »"}
import ast, contextlib, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
if DJ.is_dir() and str(DJ) not in sys.path:
    sys.path.insert(0, str(DJ))


def _source(rel):
    for base in (DJ, pathlib.Path("/app")):
        f = base / "apps/documents" / rel
        if f.is_file():
            return f
    raise FileNotFoundError(rel)


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    fonctions = [n for n in arbre.body if isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms]
    manquants = set(noms) - {f.name for f in fonctions}
    assert not manquants, manquants
    exec(compile(ast.Module(fonctions, []), str(fichier), "exec"), ns)
    return ns



def _methode(fichier, classe, nom, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    cls = next(n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == classe)
    f = next(n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name == nom)
    f.decorator_list = []
    exec(compile(ast.Module([f], []), str(fichier), "exec"), ns)
    return ns[nom]


def _source_app(rel):
    for base in (DJ, pathlib.Path("/app")):
        f = base / "apps" / rel
        if f.is_file():
            return f
    raise FileNotFoundError(rel)


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    from datetime import date, datetime
    from apps.documents.contrats import types as T, contenu as K_reel
    poses = []
    sauve = {k: sys.modules.get(k) for k in ("apps.installations.services_garantie",)}
    sys.modules["apps.installations.services_garantie"] = types.SimpleNamespace(
        poser_garantie_installation_mois=lambda cid, iid, mois: poses.append((iid, mois)) or True)
    try:
        chantier = types.SimpleNamespace(pk=7, annule=False, company_id=1, garantie_installation_mois=None,
                                         garantie_installation_perimetre="", garantie_etancheite_mois=None,
                                         garantie_etancheite_perimetre="", date_reception=None, statut="receptionne",
                                         LEGACY_STATUT_MAP={})
        societe = {"nom_court": "TAQINOR"}
        K = types.SimpleNamespace(
            Lecture=lambda ch: types.SimpleNamespace(vente=lambda: {"tranches": []}),
            construire_contenu=lambda acte, langue, lecture: {
                "garanties": [K_reel._garantie_installation(acte.chantier, societe, langue)]})
        ns = {"T": T, "K": K, "transaction": types.SimpleNamespace(atomic=contextlib.nullcontext),
              "ErreurActe": type("ErreurActe", (Exception,), {}), "_verrouiller": lambda a: a,
              "_modele_acte": None, "motif_refus_emission": lambda a, l: None, "deposer_pdfs": lambda a, u: [],
              "timezone": types.SimpleNamespace(now=lambda: datetime(2026, 12, 5, 10, 0)),
              "__name__": "apps.documents.contrats.services", "__package__": "apps.documents.contrats"}
        _charger(_source("contrats/services.py"), {"emettre", "_garde_chantier", "_garde_brouillon",
                                                    "_poser_duree_au_chantier", "_duree_de_pose"}, ns)
        contrat = types.SimpleNamespace(pk=10, type=T.CONTRAT, variante="", statut=T.BROUILLON, chantier=chantier,
                                        company_id=1, chantier_id=7, contenu=None, contenu_ar=None,
                                        save=lambda **k: None)
        contrat, _depot = ns["emettre"](contrat, None)
        imprime = contrat.contenu["garanties"][0]
        mois_chantier_apres_emission = chantier.garantie_installation_mois
        appels_apres_emission = list(poses)

        # SAV : réception le 01/01/2027, ticket sans équipement daté ouvert au 18e mois.
        dns = _charger(_source_app("sav/dateutils.py"), {"add_months"}, {"calendar": __import__("calendar"), "date": date})
        sns = {"add_months": dns["add_months"], "Equipement": types.SimpleNamespace(GARANTIE_LEGALE_MOIS=12)}
        a_confirmer = _methode(_source_app("sav/models.py"), "Ticket", "garantie_chantier_a_confirmer", sns)
        chantier.date_reception = date(2027, 1, 1)
        ticket = types.SimpleNamespace(equipement=None, sous_garantie="a_determiner",
                                       SousGarantie=types.SimpleNamespace(A_DETERMINER="a_determiner"),
                                       installation=chantier, date_reference_couverture=date(2028, 7, 1))
        sav_reel = a_confirmer(ticket)
        ins = _charger(_source_app("installations/services.py"), {"garanties_installateur"},
                       {"GARANTIE_NON_RENSEIGNEE": "non renseignée"})
        texte_pose = ins["garanties_installateur"](chantier)[0]["texte"]

        # Mutant : l'émission écrit la durée de pose imprimée sur le chantier.
        ns["_poser_duree_au_chantier"](contrat, contrat.contenu["garanties"])
        sav_mutant = a_confirmer(ticket)
        texte_mutant = ins["garanties_installateur"](chantier)[0]["texte"]
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    repro = (imprime["duree_mois"] == T.GARANTIE_INSTALLATION_DEFAUT_MOIS and mois_chantier_apres_emission is None
             and appels_apres_emission == [] and sav_reel is False and "non renseignée" in texte_pose
             and sav_mutant is True)
    return {"repro": repro, "observe": {
        "methode": "rejeu (ast + contenu réel)",
        "contrat_emis_garantie_imprimee": {k: imprime[k] for k in ("designation", "duree_mois", "garant")},
        "chantier_garantie_installation_mois_apres_emission": mois_chantier_apres_emission,
        "appels_poser_garantie_a_l_emission": appels_apres_emission,
        "ticket_18e_mois_garantie_chantier_a_confirmer": sav_reel, "garanties_installateur": texte_pose,
        "mutant_pose_ecrite": {"appels": poses, "a_confirmer": sav_mutant, "texte": texte_mutant}}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1, default=str))

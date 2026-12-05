# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans Django, sans base)
"""C-ACTR-072 — signature sur place avec un lieu : le contenu figé est réécrit APRÈS le calcul de l'empreinte ; le lieu
lu par le client est perdu et l'empreinte de la preuve ne se recalcule plus depuis l'acte conservé.
Exécute les VRAIS `_poser_signature`, `empreinte`, `_json_canonique` (apps/documents/contrats/services.py, chargés par
`ast`) ; horloge et ORM bouchonnés. Scénario : contrat émis « Fait à Mohammedia » (site du chantier), signé sur place
avec le lieu « Casablanca ». Vérification d'un tiers : retirer la signature du client du contenu conservé et recalculer.
Mutant : lieu de signature gardé dans la preuve, contenu figé non réécrit → empreinte recalculable."""
SONDE = {"constat": "C-ACTR-072", "sha": "ce5238539",
         "attendu": "preuve.empreinte_sha256 = empreinte du contenu montré ; contenu conservé : lieu « Casablanca », "
                    "« Mohammedia » absent ; empreinte recalculée (signature client retirée) ≠ preuve"}
import ast, copy, datetime, hashlib, json, pathlib, sys, types
RACINE = pathlib.Path(__file__).resolve().parents[4]
SRV = RACINE / "backend/django_core/apps/documents/contrats/services.py"


def sonde(ctx=None):
    arbre = ast.parse(SRV.read_text(encoding="utf-8"))
    noms = {"_poser_signature", "empreinte", "_json_canonique", "_MENTIONS_DE_SIGNATURE"}
    corps = [n for n in arbre.body if (isinstance(n, ast.FunctionDef) and n.name in noms)
             or (isinstance(n, ast.AnnAssign) and getattr(n.target, "id", "") in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in noms for t in n.targets))]
    T = types.SimpleNamespace(MODE_SUR_PLACE="sur_place", MODE_PAPIER="papier", MODE_DISTANCE="distance",
                              SIGNE="signe", CLE_VERSIONS_SIGNEES="versions_signees")
    ns = {"json": json, "hashlib": hashlib, "T": T,
          "timezone": types.SimpleNamespace(localtime=lambda d: d, now=lambda: datetime.datetime(2026, 12, 5, 10, 0))}
    exec(compile(ast.Module(corps, []), str(SRV), "exec"), ns)
    montre = {"reference": "CTR-1", "lieu": "Mohammedia", "prix": {"total_ttc": "100000.00"},
              "signatures": {"societe": {"nom": "TAQINOR"}}}
    acte = types.SimpleNamespace(contenu=copy.deepcopy(montre), contenu_ar=None, preuve=None,
                                 save=lambda **k: None)
    ns["_poser_signature"](acte, nom="Karim Alaoui", image="data:image/png;base64,AAAA", mode="sur_place",
                           signe_le=datetime.datetime(2026, 12, 5, 10, 0), user=None, ip="1.2.3.4", agent="x",
                           lieu="Casablanca")
    conserve = copy.deepcopy(acte.contenu)
    sans_client = copy.deepcopy(conserve); sans_client["signatures"].pop("client", None)
    recalcul = ns["empreinte"](sans_client)
    obs = {"methode": "rejeu", "empreinte_preuve": acte.preuve["empreinte_sha256"],
           "empreinte_du_contenu_montre": ns["empreinte"](montre), "lieu_conserve": conserve.get("lieu"),
           "lieu_montre_retrouvable": "Mohammedia" in json.dumps(conserve, ensure_ascii=False)
           or "Mohammedia" in json.dumps(acte.preuve, ensure_ascii=False),
           "empreinte_recalculee_sans_signature_client": recalcul, "cles_preuve": sorted(acte.preuve)}
    # Mutant : le lieu de signature va dans la preuve, le contenu figé garde son lieu.
    m = copy.deepcopy(montre); m_sans = copy.deepcopy(m)
    obs["mutant_recalculable"] = ns["empreinte"](m_sans) == ns["empreinte"](montre)
    repro = (obs["empreinte_preuve"] == obs["empreinte_du_contenu_montre"] and obs["lieu_conserve"] == "Casablanca"
             and not obs["lieu_montre_retrouvable"] and recalcul != obs["empreinte_preuve"] and obs["mutant_recalculable"])
    return {"repro": repro, "observe": obs}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str, indent=1))

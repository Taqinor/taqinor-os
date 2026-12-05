# flake8: noqa  (sonde hôte PF13 « le Directeur passe outre un gel par statut », groupe APOD — lecture du source par ast)
"""C-APOD-027 — supprimer un chantier (passe-outre du Directeur au-delà de « Planifié ») laisse son abonnement de
supervision `monitoring.AbonnementMonitoring` ACTIF, rattaché à un id de chantier qui n'existe plus, et rien ne le
résilie ensuite.

Lecture du source par `ast` (pas de base) :
  * `apps/installations/suppression_chantier.py` (raisons_suppression_impossible, effet_suppression_chantier,
    supprimer_chantier) : aucune mention de l'abonnement ;
  * `apps/monitoring/models.py` : `AbonnementMonitoring.installation_id` = entier opaque (pas de clé étrangère, donc
    ni CASCADE ni PROTECT) ; `MonitoringConfig.installation` = OneToOne CASCADE ;
  * `apps/monitoring/tasks.py::balayage_quotidien` : la résiliation automatique (AMON81) ne parcourt que les
    `MonitoringConfig` — partis avec le chantier ;
  * aucun récepteur `post_delete`/`pre_delete` de chantier dans `apps/monitoring`.
Mutant : un `suppression_chantier.py` qui nommerait l'abonnement → repro False."""
SONDE = {"constat": "C-APOD-027", "sha": "1a7cf659e",
         "attendu": "suppression sans un mot de l'abonnement ; installation_id entier ; MonitoringConfig CASCADE ; "
                    "résiliation automatique seulement via MonitoringConfig"}
import ast, pathlib, re

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SUPPR = DJ / "apps/installations/suppression_chantier.py"
MODELES = DJ / "apps/monitoring/models.py"
TACHES = DJ / "apps/monitoring/tasks.py"
MON = DJ / "apps/monitoring"


def _champ(classe, nom):
    for n in classe.body:
        if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == nom and isinstance(n.value, ast.Call):
            appel = n.value
            kw = {k.arg: ast.unparse(k.value) for k in appel.keywords}
            return ast.unparse(appel.func), kw
    return None, {}


def analyser(texte_suppr):
    mention = bool(re.search(r"Abonnement|abonnement|monitoring", texte_suppr))
    arbre = ast.parse(MODELES.read_text(encoding="utf-8"))
    classes = {n.name: n for n in arbre.body if isinstance(n, ast.ClassDef)}
    type_id, _ = _champ(classes["AbonnementMonitoring"], "installation_id")
    type_cfg, kw_cfg = _champ(classes["MonitoringConfig"], "installation")
    taches = ast.parse(TACHES.read_text(encoding="utf-8"))
    bal = next(n for n in ast.walk(taches) if isinstance(n, ast.FunctionDef) and n.name == "balayage_quotidien")
    # la résiliation (resilier_abonnement_monitoring) est-elle imbriquée dans la boucle `for config in configs` ?
    dans_boucle_config = False
    for boucle in (n for n in ast.walk(bal) if isinstance(n, ast.For)):
        if ast.unparse(boucle.target) == "config" and "resilier_abonnement_monitoring" in ast.unparse(boucle):
            dans_boucle_config = True
    hors_boucle = "resilier_abonnement_monitoring" in "".join(
        ast.unparse(s) for s in bal.body if not isinstance(s, (ast.For, ast.ImportFrom)))
    recepteur = [str(p.relative_to(RACINE)) for p in MON.glob("*.py")
                 if re.search(r"(post|pre)_delete", p.read_text(encoding="utf-8"))]
    return {"suppression_chantier_mentionne_abonnement": mention,
            "AbonnementMonitoring.installation_id": type_id,
            "MonitoringConfig.installation": (type_cfg, kw_cfg.get("on_delete")),
            "resiliation_auto_dans_boucle_MonitoringConfig": dans_boucle_config,
            "resiliation_auto_hors_de_cette_boucle": hors_boucle,
            "recepteurs_delete_dans_monitoring": recepteur}


def sonde(ctx=None):
    o = analyser(SUPPR.read_text(encoding="utf-8"))
    repro = (not o["suppression_chantier_mentionne_abonnement"]
             and o["AbonnementMonitoring.installation_id"].endswith("PositiveIntegerField")
             and o["MonitoringConfig.installation"][1] == "models.CASCADE"
             and o["resiliation_auto_dans_boucle_MonitoringConfig"] and not o["resiliation_auto_hors_de_cette_boucle"]
             and not o["recepteurs_delete_dans_monitoring"])
    m = analyser(SUPPR.read_text(encoding="utf-8") + "\n# résilier AbonnementMonitoring actif avant supprimer(inst)\n")
    return {"repro": repro, "observe": {"methode": "lecture ast du source", **o,
                                        "mutant_suppression_nomme_l_abonnement": not m["suppression_chantier_mentionne_abonnement"] and repro}}

# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-011 — la suppression d'une facture emporte un paiement que la suppression du paiement SEUL refuse pour tous.
Exécute les VRAIES `blocage` et `blocage_paiement` (apps/facturation/suppression.py, ast, relations bouchonnées) sur trois
paiements : réglé par un lien de paiement, débit d'un mandat, encaissé au portail (avec son intention
`PaiementFacturePortail`, PROTECT, que `portail.services` crée toujours). Puis vérifie par lecture si les deux premiers
cas sont ATTEIGNABLES aujourd'hui : `verify_webhook` des fournisseurs enregistrés (payments/providers.py) et créateurs de
`TentativeDebitMandat` hors tests."""
SONDE = {"constat": "C-APOD-011", "sha": "1a7cf659e",
         "attendu": "lien / mandat : blocage None alors que blocage_paiement refuse (écart de mécanisme) ; portail : "
                    "blocage refuse aussi (paiements_portail) ; lien et mandat inatteignables en production à ce sha"}
import ast, pathlib, re, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
SUPPR = DJ / "apps/facturation/suppression.py"
PROVIDERS = DJ / "apps/ventes/payments/providers.py"


class _QS(list):
    def all(self): return self
    def exists(self): return bool(self)
    def first(self): return self[0] if self else None
    def select_related(self, *a): return self


def _paiement(note="", liens=(), tentatives=()):
    return types.SimpleNamespace(montant=Decimal("1000"), date_paiement=None, note=note, reference="R",
                                 lignes_remise_encaissement=_QS(), payment_links=_QS(liens),
                                 tentatives_debit_mandat=_QS(tentatives), affectations=_QS())


def _facture(paiement, portail=False):
    return types.SimpleNamespace(paiements_portail=_QS([object()] if portail else []), paiements=_QS([paiement]))


def _verify_webhook_peut_confirmer(arbre, classe):
    for n in arbre.body:
        if isinstance(n, ast.ClassDef) and n.name == classe:
            for f in n.body:
                if isinstance(f, ast.FunctionDef) and f.name == "verify_webhook":
                    for r in ast.walk(f):
                        if isinstance(r, ast.Return) and isinstance(r.value, ast.Dict):
                            for k, v in zip(r.value.keys, r.value.values):
                                if isinstance(k, ast.Constant) and k.value == "paid" and not (
                                        isinstance(v, ast.Constant) and v.value is False):
                                    return True
                    return False
    return None


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    arbre = ast.parse(SUPPR.read_text(encoding="utf-8"))
    noms = {"blocage", "blocage_paiement", "_remise_qui_porte", "_mad"}
    ns = {"Decimal": Decimal, "_NOTE_PORTAIL": "Paiement encaissé au portail client",
          "_NOTE_TROP_PERCU": "Trop-perçu après avoir "}
    exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []),
                 str(SUPPR), "exec"), ns)
    cas = {
        "lien_de_paiement": (_paiement(note="Paiement en ligne (lien « Payer en ligne »).", liens=[object()]), False),
        "debit_mandat": (_paiement(tentatives=[types.SimpleNamespace(periode="2026-11")]), False),
        "portail": (_paiement(note="Paiement encaissé au portail client."), True),
    }
    resultats = {}
    for nom, (p, portail) in cas.items():
        f = _facture(p, portail)
        resultats[nom] = {"blocage_facture": ns["blocage"](f, {"paiements": [p], "avances_nees": []}),
                          "blocage_paiement_seul": ns["blocage_paiement"](p)}
    ecart = [n for n, r in resultats.items() if r["blocage_facture"] is None and r["blocage_paiement_seul"]]
    # Atteignabilité : un PaymentLink ne porte un paiement que si verify_webhook confirme ``paid``.
    prov = ast.parse(PROVIDERS.read_text(encoding="utf-8"))
    src = PROVIDERS.read_text(encoding="utf-8")
    registre = re.search(r"_REGISTRY = \{(.*?)\}", src, re.S).group(1)
    confirme = {c: _verify_webhook_peut_confirmer(prov, c) for c in ("NoOpProvider", "HostedGatewayProvider")}
    createurs_tentative = []
    for fichier in (DJ / "apps").rglob("*.py"):
        s = str(fichier).replace("\\", "/")
        if "/tests" in s or "/migrations/" in s or fichier.name.startswith("test"):
            continue
        texte = fichier.read_text(encoding="utf-8", errors="ignore")
        if re.search(r"TentativeDebitMandat\.objects\.(create|get_or_create)|tentatives_debit_mandat\.create", texte):
            createurs_tentative.append(s.split("django_core/")[1])
    lien_atteignable = any(confirme.values())
    return {"repro": bool(ecart), "observe": {
        "methode": "rejeu + lecture", "resultats": resultats, "cas_ou_la_facture_emporte_ce_que_le_paiement_seul_refuse": ecart,
        "registre_fournisseurs_prod": registre.strip(), "verify_webhook_peut_renvoyer_paid_true": confirme,
        "lien_paye_atteignable_a_ce_sha": lien_atteignable,
        "createurs_TentativeDebitMandat_hors_tests": createurs_tentative,
        "portail_couvert_par_blocage": resultats["portail"]["blocage_facture"] is not None}}

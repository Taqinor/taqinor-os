# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-017 — passe-outre ÉCHÉANCIER d'un devis ACTIF refusé / expiré (PUT /ventes/devis/<id>/echeancier/) :
l'échéancier est écrit et COMMITÉ dans `modifier_echeancier_vente` (son `transaction.atomic`) ; la seule trace du
passe-outre (« Passe-outre du directeur » au journal + note au fil) est écrite APRÈS, par
`DevisViewSet.finalize_response` → `tracer_passe_outre_edition`, dans un try/except qui avale tout ; hors accepté,
`consigner_correction_apres_envoi` n'écrit rien. Un journal en panne laisse donc un échéancier modifié sans aucune ligne.
Exécute la VRAIE `modifier_echeancier_vente` (ast) et les VRAIS modules `modifiabilite.py`, `vente_facturation.py`,
`utils/echeancier.py`, `core/passe_outre.py`, journal bouchonné QUI LÈVE ; lit les settings (ATOMIC_REQUESTS).
Mutant : trace écrite DANS la transaction du geste ⇒ l'échec annule l'écriture ⇒ repro False."""
SONDE = {"constat": "C-APOD-017", "sha": "1a7cf659e",
         "attendu": "devis expiré : écriture commitée, puis journal en panne → 0 ligne de journal, 0 note, réponse 200, "
                    "échéancier changé ; ATOMIC_REQUESTS absent des settings"}
import ast, pathlib, re, sys, types
from contextlib import contextmanager
from decimal import Decimal

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODIF = "apps/ventes/domain/modifiabilite.py"
VF = "apps/ventes/vente_facturation.py"
ECH = "apps/ventes/utils/echeancier.py"
FV = "apps/ventes/domain/facturation_vente.py"
PO = "core/passe_outre.py"


def _src(rel):
    return (DJ / rel).read_text(encoding="utf-8")


def _paquet(nom):
    m = types.ModuleType(nom); m.__path__ = []
    return m


def _module(rel, nom):
    m = types.ModuleType(nom); m.__file__ = str(DJ / rel); m.__package__ = nom.rpartition(".")[0]
    sys.modules[nom] = m
    exec(compile(_src(rel), str(DJ / rel), "exec"), m.__dict__)
    return m


@contextmanager
def _bouchons(mods, charges=()):
    sauve = {k: sys.modules.get(k) for k in list(mods) + list(charges)}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)


def _jouer(mutant=False):
    evenements, journal, notes = [], [], []
    base = {"echeancier": [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 30, "unite": "pct"},
                           {"type": "solde", "libelle": "Solde", "pct_or_montant": 70, "unite": "pct"}]}

    class Devis:
        Statut = types.SimpleNamespace(ENVOYE="envoye", ACCEPTE="accepte")
        def get_statut_display(s): return "Expiré"
    devis = Devis()
    devis.__dict__.update(pk=1, id=1, company_id=1, company=None, statut="expire", is_active=True, superseded_by_id=None,
                          version_parent_id=None, mode_installation="residentiel", signature=None, lead=None,
                          echeancier=list(base["echeancier"]), factures=types.SimpleNamespace(all=lambda: []))

    class _QS:
        def __init__(s, **k): pass
        def filter(s, *a, **k): return s
        def select_related(s, *a): return s
        def first(s): return devis
        def update(s, **kw):
            base.update(kw); evenements.append("update echeancier"); return 1
    Devis.objects = types.SimpleNamespace(filter=lambda *a, **k: _QS(), get=lambda pk=None: devis,
                                          select_related=lambda *a: _QS())

    @contextmanager
    def atomic():
        instant = dict(base); evenements.append("BEGIN")
        try:
            yield
        except Exception:
            base.clear(); base.update(instant); evenements.append("ROLLBACK"); raise
        evenements.append("COMMIT")
    TF = types.SimpleNamespace(ACOMPTE="acompte", INTERMEDIAIRE="intermediaire", SOLDE="solde")

    def record(action, **k):
        raise RuntimeError("journal indisponible")
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.domain": _paquet("apps.ventes.domain"),
            "apps.ventes.models": types.SimpleNamespace(Facture=types.SimpleNamespace(TypeFacture=TF), Devis=Devis,
                                                        DevisActivity=None),
            "apps.ventes.activity": types.SimpleNamespace(log_devis_note=lambda d, u, t: notes.append(t)),
            "apps.ventes.utils.company_settings": types.SimpleNamespace(JALONS_CONNUS=(), payment_terms_for=lambda *a: []),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=lambda d, **k: {
                "ttc": Decimal("100000"), "ht": Decimal("83333.33"), "tva": Decimal("16666.67"),
                "tva_par_taux": [{"taux": "20", "base_ht": "0", "montant": "0"}]}),
            "apps.ventes.selectors": types.SimpleNamespace(predecesseurs_acceptes=lambda t: []),
            "apps.ventes.domain.etude_schema": types.SimpleNamespace(CALEPINAGE="calepinage", ecrire=lambda *a, **k: None),
            "core": _paquet("core"), "core.conflit_etat": types.SimpleNamespace(ConflitEtat=type("ConflitEtat", (Exception,), {})),
            "core.audit_registry": types.SimpleNamespace(record=record, current_request=lambda: None)}
    charges = ("apps.ventes.utils.echeancier", "apps.ventes.vente_facturation", "apps.ventes.domain.modifiabilite",
               "core.passe_outre")
    nouveau = [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 40, "unite": "pct"},
               {"type": "solde", "libelle": "Solde", "pct_or_montant": 60, "unite": "pct"}]
    with _bouchons(mods, charges):
        sys.modules["core"].audit_registry = mods["core.audit_registry"]
        sys.modules["core"].conflit_etat = mods["core.conflit_etat"]
        sys.modules["apps.ventes"].activity = mods["apps.ventes.activity"]
        _module(ECH, "apps.ventes.utils.echeancier")
        _module(VF, "apps.ventes.vente_facturation")
        modif = _module(MODIF, "apps.ventes.domain.modifiabilite")
        po = _module(PO, "core.passe_outre")
        sys.modules["core"].passe_outre = po
        fn = next(n for n in ast.parse(_src(FV)).body if isinstance(n, ast.FunctionDef) and n.name == "modifier_echeancier_vente")
        ns = {"__name__": "apps.ventes.domain.facturation_vente", "__package__": "apps.ventes.domain",
              "transaction": types.SimpleNamespace(atomic=atomic), "verrouiller_vente": lambda d: [d],
              "FacturationVenteRefusee": type("FacturationVenteRefusee", (Exception,), {})}
        exec(compile(ast.Module([fn], []), str(DJ / FV), "exec"), ns)
        directeur = types.SimpleNamespace(is_authenticated=True, is_superuser=True, pk=9)
        req = types.SimpleNamespace(headers={po.ENTETE: po.VALEUR}, user=directeur)
        modif.suivre_passe_outre(req)                                     # DevisViewSet.initial
        passe = (not modif.est_modifiable(devis, modif.ECHEANCIER)
                 and modif.passe_outre_edition(devis, modif.ECHEANCIER, req))  # echeancier_vente
        statut_reponse = 200
        try:
            if mutant:
                with atomic():
                    ns["modifier_echeancier_vente"](devis, nouveau, user=directeur, passe_outre=passe)
                    po.tracer(devis, "échéancier", request=req)          # trace DANS la transaction
            else:
                ns["modifier_echeancier_vente"](devis, nouveau, user=directeur, passe_outre=passe)
                evenements.append("réponse 200 → finalize_response")
                modif.tracer_passe_outre_edition(req, 200)               # DevisViewSet.finalize_response
        except RuntimeError:
            statut_reponse = 500
    return {"passe": passe, "evenements": evenements, "journal": len(journal), "notes": len(notes),
            "echeancier_final_acompte": base["echeancier"][0]["pct_or_montant"], "statut_reponse": statut_reponse}


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    reel = _jouer(False)
    mut = _jouer(True)
    reglages = {p.name: bool(re.search(r"^\s*ATOMIC_REQUESTS\s*=|['\"]ATOMIC_REQUESTS['\"]\s*:", p.read_text(encoding="utf-8"), re.M))
                for p in (DJ / "erp_agentique/settings").glob("*.py")}
    trace_fn = next(n for n in ast.parse(_src(MODIF)).body if isinstance(n, ast.FunctionDef) and n.name == "tracer_passe_outre_edition")
    avale = any(isinstance(h, ast.ExceptHandler) and getattr(h.type, "id", "") == "Exception" for h in ast.walk(trace_fn))
    i_commit = reel["evenements"].index("COMMIT") if "COMMIT" in reel["evenements"] else -1
    repro = (reel["passe"] and reel["statut_reponse"] == 200 and reel["echeancier_final_acompte"] == 40
             and reel["journal"] == 0 and reel["notes"] == 0 and 0 <= i_commit < reel["evenements"].index("réponse 200 → finalize_response")
             and avale and not any(reglages.values()))
    return {"repro": repro, "observe": {
        "methode": "rejeu (fonctions et modules réels, journal bouchonné qui lève) + ast",
        "passe_outre_accorde_devis_expire": reel["passe"], "ordre": reel["evenements"],
        "reponse": reel["statut_reponse"], "acompte_stocke": reel["echeancier_final_acompte"],
        "lignes_journal": reel["journal"], "notes_fil": reel["notes"],
        "tracer_passe_outre_edition_avale_Exception": avale, "ATOMIC_REQUESTS_dans_settings": reglages,
        "mutant_trace_dans_la_transaction": mut}}

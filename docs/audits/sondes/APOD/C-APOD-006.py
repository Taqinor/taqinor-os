# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-006 — le passe-outre ENTETE (PATCH /ventes/devis/<id>/ d'un devis ACCEPTÉ) rend `echeancier` écrivable sans
`_exiger_couvertes_inchangees` : une tranche déjà facturée change de valeur, ce que la route dédiée refuse à tous (409
`tranche_facturee`).
Rejoue le VRAI chemin PATCH, imports bouchonnés : `suivre_passe_outre` (DevisViewSet.initial) → `_gardes_mise_a_jour`
(devis_edition) avec le VRAI `core/passe_outre.py` (en-tête + superuser) → `EcheancierValidationMixin.validate_echeancier`
puis `.validate` (serializers) → écriture → `rebaser_echeancier_ou_409` ; puis, sur le MÊME corps, la VRAIE
`controler_echeancier_vente` (route dédiée) ; et `plan_facturation` relu. Lit (ast) tous les appelants de
`_exiger_couvertes_inchangees` / `controler_echeancier_vente` hors tests. Contrôle : même PATCH SANS en-tête ⇒ 409."""
SONDE = {"constat": "C-APOD-006", "sha": "1a7cf659e",
         "attendu": "PATCH {echeancier: acompte 50 % / solde 50 %} avec l'en-tête sur un accepté dont l'acompte 30 % est "
                    "facturé : gardes + validation passent, l'échéancier stocké dit 50 % ; la route dédiée lève "
                    "tranche_facturee ; _exiger_couvertes_inchangees n'est appelée que par controler_echeancier_vente"}
import ast, pathlib, sys, types
from contextlib import contextmanager
from decimal import Decimal

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODIF = "apps/ventes/domain/modifiabilite.py"
VF = "apps/ventes/vente_facturation.py"
ECH = "apps/ventes/utils/echeancier.py"
EDIT = "apps/ventes/views/devis_edition.py"
SER = "apps/ventes/serializers.py"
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


def _exec(rel, noms, ns):
    garder = [n for n in ast.parse(_src(rel)).body if isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms]
    exec(compile(ast.Module(garder, []), str(DJ / rel), "exec"), ns)
    return ns


@contextmanager
def _bouchons(mods, charges=()):
    sauve = {k: sys.modules.get(k) for k in list(mods) + list(charges)}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)


class ConflitEtat(Exception):
    def __init__(self, detail=None, code=None):
        super().__init__(detail); self.detail = detail


def _appelants(nom):
    """Fonctions (fichier::fonction) qui appellent ``nom``, hors tests, dans backend/django_core."""
    out = []
    for p in DJ.rglob("*.py"):
        rel = p.relative_to(DJ).as_posix()
        if "/tests" in "/" + rel or "/migrations/" in rel or p.name.startswith("test"):
            continue
        texte = p.read_text(encoding="utf-8", errors="ignore")
        if nom not in texte:
            continue
        for f in ast.walk(ast.parse(texte)):
            if isinstance(f, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if any(isinstance(c, ast.Call) and (getattr(c.func, "id", None) == nom or getattr(c.func, "attr", None) == nom)
                       for c in ast.walk(f)):
                    out.append(f"{rel}::{f.name}")
    return sorted(set(out))


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    TF = types.SimpleNamespace(ACOMPTE="acompte", INTERMEDIAIRE="intermediaire", SOLDE="solde")
    facture = types.SimpleNamespace(pk=50, statut="emise", type_facture="acompte", devis_id=1, bon_commande_id=None,
                                    cle_tranche="acompte", total_ttc=Decimal("30000"), total_ht=Decimal("25000"),
                                    total_tva=Decimal("5000"), avoirs=types.SimpleNamespace(all=lambda: []),
                                    ventilation_tva=None)
    ttc = Decimal("100000")

    class Devis:
        Statut = types.SimpleNamespace(BROUILLON="brouillon", ENVOYE="envoye", ACCEPTE="accepte")
        def get_statut_display(s): return "Accepté"
    devis = Devis()
    devis.__dict__.update(pk=1, id=1, company_id=1, company=None, statut="accepte", is_active=True, superseded_by_id=None,
                          version_parent_id=None, mode_installation="residentiel", signature=None,
                          echeancier=[{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 30, "unite": "pct"},
                                      {"type": "solde", "libelle": "Solde", "pct_or_montant": 70, "unite": "pct"}],
                          factures=types.SimpleNamespace(all=lambda: [facture]))
    ecrit = {}
    Devis.objects = types.SimpleNamespace(get=lambda pk=None: devis, filter=lambda **k: types.SimpleNamespace(
        update=lambda **kw: ecrit.update(kw) or 1))
    tot = lambda d, option=None, lignes=None: {"ttc": ttc, "ht": Decimal("83333.33"), "tva": Decimal("16666.67"),
                                               "tva_par_taux": [{"taux": "20", "base_ht": "0", "montant": "0"}]}
    journal = []
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.domain": _paquet("apps.ventes.domain"), "apps.ventes.views": _paquet("apps.ventes.views"),
            "apps.ventes.models": types.SimpleNamespace(Facture=types.SimpleNamespace(TypeFacture=TF), Devis=Devis),
            "apps.ventes.utils.company_settings": types.SimpleNamespace(JALONS_CONNUS=(), payment_terms_for=lambda *a: []),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=tot),
            "apps.ventes.selectors": types.SimpleNamespace(predecesseurs_acceptes=lambda t: []),
            "core": _paquet("core"), "core.conflit_etat": types.SimpleNamespace(ConflitEtat=ConflitEtat),
            "core.audit_registry": types.SimpleNamespace(record=lambda *a, **k: journal.append(k), current_request=lambda: None),
            "rest_framework": _paquet("rest_framework"),
            "rest_framework.exceptions": types.SimpleNamespace(ValidationError=type("ValidationError", (Exception,), {})),
            "rest_framework.serializers": None}
    charges = ("apps.ventes.utils.echeancier", "apps.ventes.vente_facturation", "apps.ventes.domain.modifiabilite",
               "core.passe_outre")
    nouveau = [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 50, "unite": "pct"},
               {"type": "solde", "libelle": "Solde", "pct_or_montant": 50, "unite": "pct"}]
    directeur = types.SimpleNamespace(is_authenticated=True, is_superuser=True, company=types.SimpleNamespace(id=1), pk=9)
    with _bouchons(mods, charges):
        sys.modules["core"].audit_registry = mods["core.audit_registry"]
        sys.modules["core"].conflit_etat = mods["core.conflit_etat"]
        ech = _module(ECH, "apps.ventes.utils.echeancier")
        vf = _module(VF, "apps.ventes.vente_facturation")
        modif = _module(MODIF, "apps.ventes.domain.modifiabilite")
        po = _module(PO, "core.passe_outre")
        sys.modules["core"].passe_outre = po
        plan_avant = vf.plan_facturation(devis)
        # Route dédiée PUT /echeancier/ (même corps) : la règle des tranches couvertes.
        try:
            modif.controler_echeancier_vente(devis, [dict(t) for t in nouveau], passe_outre=True)
            route_dediee = "acceptée"
        except modif.EcheancierRefuse as e:
            route_dediee = e.corps()
        # Chemin PATCH. 1) contrôle SANS en-tête : 409 attendu.
        vues = {"__name__": "apps.ventes.views.devis_edition", "__package__": "apps.ventes.views"}
        _exec(EDIT, {"_gardes_mise_a_jour"}, vues)
        sans = types.SimpleNamespace(headers={}, user=directeur)
        modif.suivre_passe_outre(sans)
        try:
            vues["_gardes_mise_a_jour"](devis, {"echeancier": nouveau}, directeur, request=sans)
            controle_sans_entete = "passe"
        except ConflitEtat as e:
            controle_sans_entete = e.detail
        # 2) avec l'en-tête.
        req = types.SimpleNamespace(headers={po.ENTETE: po.VALEUR}, user=directeur)
        modif.suivre_passe_outre(req)
        vues["_gardes_mise_a_jour"](devis, {"echeancier": nouveau}, directeur, request=req)
        ser_ns = {"__name__": "apps.ventes.serializers", "__package__": "apps.ventes",
                  "serializers": types.SimpleNamespace(ValidationError=type("VE", (Exception,), {})),
                  "EcheancierTrancheSerializer": lambda data=None, context=None: types.SimpleNamespace(is_valid=lambda: True, errors={})}
        _exec(SER, {"EcheancierValidationMixin"}, ser_ns)

        class _Base:
            def validate(s, attrs): return attrs
        S = type("S", (ser_ns["EcheancierValidationMixin"], _Base), {})
        s = S(); s.instance = devis; s.context = {}
        valeur = s.validate_echeancier([dict(t) for t in nouveau])
        attrs = s.validate({"echeancier": valeur})
        devis.echeancier = attrs["echeancier"]               # ModelSerializer.update (super().perform_update)
        modif.rebaser_echeancier_ou_409(devis, ttc_avant=ttc)  # perform_update, AGNR63
        plan_apres = vf.plan_facturation(devis)
    acompte_apres = next(t for t in plan_apres["tranches"] if t["cle"] == "acompte")
    appel_exiger = _appelants("_exiger_couvertes_inchangees")
    appel_controle = _appelants("controler_echeancier_vente")
    patch_route = [a for a in appel_exiger + appel_controle if a.startswith(("apps/ventes/views/devis_edition.py",
                                                                             "apps/ventes/serializers.py"))]
    repro = (isinstance(route_dediee, dict) and route_dediee.get("code") == "tranche_facturee"
             and controle_sans_entete != "passe" and devis.echeancier[0]["pct_or_montant"] == 50
             and acompte_apres["statut"] == "emise" and not patch_route)
    return {"repro": repro, "observe": {
        "methode": "rejeu du chemin PATCH (fonctions réelles, imports bouchonnés) + ast des appelants",
        "route_dediee_PUT_echeancier_meme_corps": route_dediee,
        "PATCH_sans_entete": controle_sans_entete if controle_sans_entete == "passe" else "409 ConflitEtat " + str(controle_sans_entete),
        "PATCH_avec_entete_gardes": "passe",
        "echeancier_stocke_apres_PATCH": devis.echeancier,
        "tranche_acompte_plan_avant": {k: str(plan_avant["tranches"][0][k]) for k in ("statut", "valeur", "montant_ttc")},
        "tranche_acompte_plan_apres": {k: str(acompte_apres[k]) for k in ("statut", "valeur", "montant_ttc")},
        "appelants__exiger_couvertes_inchangees": appel_exiger,
        "appelants_controler_echeancier_vente": appel_controle,
        "appel_depuis_PATCH_ou_serializer": patch_route,
        "note": "le plan d'argent reste cohérent (la tranche % émise vaut son facturé, 30 000) : seul l'échéancier stocké "
                "(document) contredit la facture émise ; mutant = la route dédiée sur le même corps (refus)"}}

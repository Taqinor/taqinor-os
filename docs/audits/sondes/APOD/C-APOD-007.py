# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-007 — le passe-outre ENTETE (PATCH d'un devis ACCEPTÉ) change `client` / `lead` / `tiers_payeur` /
`mode_installation` sans rien en aval : le bon de commande et les factures gardent leur propre `client` (et le BC son
`lead`), copiés à leur création ; l'effet annoncé au Directeur n'en dit rien.
Rejoue la VRAIE garde `_gardes_mise_a_jour` (devis_edition) avec le VRAI `core/passe_outre.py`, imports bouchonnés :
corps {client, lead} d'une autre fiche DE LA SOCIÉTÉ, sans en-tête (409) puis avec (passe). Lit (ast) : ces champs sont
écrivables dans `DevisWriteSerializer` ; `BonCommande` et `Facture` ont leur propre FK `client` ; `perform_update` ne
touche ni BC ni facture ; aucun code hors tests ne recopie `devis.client` sur un document existant ; texte réel de
`effet_edition_passe_outre`."""
SONDE = {"constat": "C-APOD-007", "sha": "1a7cf659e",
         "attendu": "garde : 409 sans en-tête, passe avec ; client/lead/tiers_payeur/mode_installation écrivables ; BC et "
                    "Facture ont leur FK client ; rien ne les resynchronise ; l'effet ne mentionne ni client ni lead"}
import ast, pathlib, re, sys, types
from contextlib import contextmanager

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODIF = "apps/ventes/domain/modifiabilite.py"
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
    garder = [n for n in ast.parse(_src(rel)).body if isinstance(n, ast.FunctionDef) and n.name in noms]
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


def _champs_serialiseur():
    cls = next(n for n in ast.parse(_src(SER)).body if isinstance(n, ast.ClassDef) and n.name == "DevisWriteSerializer")
    meta = next(n for n in cls.body if isinstance(n, ast.ClassDef) and n.name == "Meta")
    vals = {}
    for a in meta.body:
        if isinstance(a, ast.Assign) and a.targets[0].id in ("fields", "read_only_fields"):
            vals[a.targets[0].id] = ast.literal_eval(a.value)
    return vals.get("fields") or [], vals.get("read_only_fields") or []


def _fk_client(rel, classe):
    cls = next(n for n in ast.parse(_src(rel)).body if isinstance(n, ast.ClassDef) and n.name == classe)
    return [a.targets[0].id for a in cls.body if isinstance(a, ast.Assign) and getattr(a.targets[0], "id", "") in ("client", "lead")]


def _recopie_client_existante():
    """Écritures ``<doc>.client[_id] = devis.client[_id]`` (affectation sur un objet existant) hors tests."""
    out = []
    motif = re.compile(r"^\s*(\w+)\.client(_id)?\s*=\s*\w*\.?devis\.client(_id)?\b", re.M)
    for p in DJ.rglob("*.py"):
        rel = p.relative_to(DJ).as_posix()
        if "/tests" in "/" + rel or "/migrations/" in rel or p.name.startswith("test"):
            continue
        for m in motif.finditer(p.read_text(encoding="utf-8", errors="ignore")):
            out.append(f"{rel}: {m.group(0).strip()}")
    return out


def sonde(ctx=None):
    sys.dont_write_bytecode = True

    class Devis:
        def get_statut_display(s): return "Accepté"
    devis = Devis()
    devis.__dict__.update(pk=1, id=1, company_id=1, statut="accepte", is_active=True, signature=None, client_id=10, lead_id=20)
    Devis.objects = types.SimpleNamespace(get=lambda pk=None: devis)
    client_b = types.SimpleNamespace(pk=11, company_id=1)
    lead_b = types.SimpleNamespace(pk=21, company_id=1)
    directeur = types.SimpleNamespace(is_authenticated=True, is_superuser=True, company=types.SimpleNamespace(id=1), pk=9)
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.domain": _paquet("apps.ventes.domain"),
            "apps.ventes.views": _paquet("apps.ventes.views"), "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=lambda d, **k: {"ttc": 100}),
            "core": _paquet("core"), "core.conflit_etat": types.SimpleNamespace(ConflitEtat=ConflitEtat),
            "core.audit_registry": types.SimpleNamespace(record=lambda *a, **k: None, current_request=lambda: None),
            "rest_framework": _paquet("rest_framework"),
            "rest_framework.exceptions": types.SimpleNamespace(ValidationError=type("ValidationError", (Exception,), {}))}
    corps = {"client": client_b, "lead": lead_b}
    with _bouchons(mods, ("apps.ventes.domain.modifiabilite", "core.passe_outre")):
        sys.modules["core"].audit_registry = mods["core.audit_registry"]
        sys.modules["core"].conflit_etat = mods["core.conflit_etat"]
        modif = _module(MODIF, "apps.ventes.domain.modifiabilite")
        po = _module(PO, "core.passe_outre")
        sys.modules["core"].passe_outre = po
        vues = {"__name__": "apps.ventes.views.devis_edition", "__package__": "apps.ventes.views"}
        _exec(EDIT, {"_gardes_mise_a_jour"}, vues)
        sans = types.SimpleNamespace(headers={}, user=directeur); modif.suivre_passe_outre(sans)
        try:
            vues["_gardes_mise_a_jour"](devis, corps, directeur, request=sans); sans_entete = "passe"
        except ConflitEtat:
            sans_entete = "409"
        avec = types.SimpleNamespace(headers={po.ENTETE: po.VALEUR}, user=directeur); modif.suivre_passe_outre(avec)
        try:
            vues["_gardes_mise_a_jour"](devis, corps, directeur, request=avec); avec_entete = "passe"
        except Exception as e:
            avec_entete = type(e).__name__
        effet = modif.effet_edition_passe_outre(devis)
    fields, ro = _champs_serialiseur()
    ecrivables = {c: (c in fields and c not in ro) for c in ("client", "lead", "tiers_payeur", "mode_installation")}
    pu = next(n for n in ast.walk(ast.parse(_src(EDIT))) if isinstance(n, ast.FunctionDef) and n.name == "perform_update")
    pu_txt = ast.unparse(pu)  # sans les commentaires
    perform_update_touche_aval = [m for m in ("BonCommande", "bon_commande", "factures", "Facture") if m in pu_txt]
    recopies = _recopie_client_existante()
    # « la signature du client » n'est pas une annonce de changement de client : on cherche nouveau/ancien/autre client, ou lead.
    effet_dit_le_changement = bool(re.search(r"(nouveau|ancien|autre)\s+(client|lead|dossier)|lead|tiers", effet.lower()))
    repro = (sans_entete == "409" and avec_entete == "passe" and all(ecrivables.values())
             and "client" in _fk_client("apps/ventes/models_facturation.py", "BonCommande")
             and "client" in _fk_client("apps/facturation/models.py", "Facture")
             and not perform_update_touche_aval and not any("ventes" in r or "facturation" in r for r in recopies)
             and not effet_dit_le_changement)
    return {"repro": repro, "observe": {
        "methode": "rejeu de la garde (fonctions réelles, imports bouchonnés) + ast / lecture",
        "PATCH_client_lead_sans_entete": sans_entete, "PATCH_client_lead_avec_entete": avec_entete,
        "champs_ecrivables_DevisWriteSerializer": ecrivables,
        "BonCommande_FK": _fk_client("apps/ventes/models_facturation.py", "BonCommande"),
        "Facture_FK": _fk_client("apps/facturation/models.py", "Facture"),
        "perform_update_touche_BC_ou_factures": perform_update_touche_aval,
        "recopies_client_sur_objet_existant_hors_tests": recopies,
        "effet_annonce": effet, "effet_dit_le_changement_de_client_ou_lead": effet_dit_le_changement}}

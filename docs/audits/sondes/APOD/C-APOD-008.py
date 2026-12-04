# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-008 — `DevisViewSet.finalize_response` (et `LigneDevisViewSet.finalize_response`) appelle
`tracer_passe_outre_edition(request, status)` sans `rien_ecrit` : un geste franchi qui ne change RIEN (PATCH d'en-tête
renvoyant les valeurs actuelles) écrit quand même « Passe-outre du directeur : … » au journal et une note au fil du devis.
Exécute le VRAI module `modifiabilite.py` et le VRAI `core/passe_outre.py` (journal et fil bouchonnés) : passe-outre
accordé (`suivre_passe_outre` + `passe_outre_edition`), TTC inchangé, réponse 200, puis `tracer_passe_outre_edition`
comme la vue l'appelle ; lit (ast) les appels de la fonction hors tests. Mutant : `rien_ecrit=True` ⇒ 0 ligne."""
SONDE = {"constat": "C-APOD-008", "sha": "1a7cf659e",
         "attendu": "geste sans changement : 1 ligne de journal (changes None) + 1 note au fil ; aucun appelant de vue ne "
                    "passe rien_ecrit ; avec rien_ecrit=True : 0"}
import ast, pathlib, sys, types
from contextlib import contextmanager

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODIF = "apps/ventes/domain/modifiabilite.py"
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


def _appels_vues():
    out = []
    for p in (DJ / "apps").rglob("*.py"):
        rel = p.relative_to(DJ).as_posix()
        if "/tests" in "/" + rel or p.name.startswith("test"):
            continue
        texte = p.read_text(encoding="utf-8", errors="ignore")
        if "tracer_passe_outre_edition(" not in texte:
            continue
        for f in ast.walk(ast.parse(texte)):
            if isinstance(f, ast.FunctionDef):
                for c in ast.walk(f):
                    if isinstance(c, ast.Call) and getattr(c.func, "id", None) == "tracer_passe_outre_edition":
                        out.append({"ou": f"{rel}::{f.name}", "rien_ecrit": [ast.unparse(k.value) for k in c.keywords
                                                                             if k.arg == "rien_ecrit"]})
    return out


def _jouer(rien_ecrit, journal, notes, mods):
    with _bouchons(mods, ("apps.ventes.domain.modifiabilite", "core.passe_outre")):
        sys.modules["core"].audit_registry = mods["core.audit_registry"]
        sys.modules["core"].conflit_etat = mods["core.conflit_etat"]
        modif = _module(MODIF, "apps.ventes.domain.modifiabilite")
        po = _module(PO, "core.passe_outre")
        sys.modules["core"].passe_outre = po
        sys.modules["apps.ventes"].activity = mods["apps.ventes.activity"]
        devis = mods["apps.ventes.models"].Devis.objects.get(pk=1)
        directeur = types.SimpleNamespace(is_authenticated=True, is_superuser=True, pk=9)
        req = types.SimpleNamespace(headers={po.ENTETE: po.VALEUR}, user=directeur)
        modif.suivre_passe_outre(req)                       # DevisViewSet.initial
        franchi = modif.passe_outre_edition(devis, modif.ENTETE, req)  # _gardes_mise_a_jour
        # … PATCH qui renvoie les valeurs actuelles : rien n'est changé, 200 …
        modif.tracer_passe_outre_edition(req, 200, rien_ecrit=rien_ecrit)  # finalize_response
    return franchi


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    journal, notes = [], []

    class Devis:
        def get_statut_display(s): return "Accepté"
    devis = Devis(); devis.__dict__.update(pk=1, id=1, company_id=1, statut="accepte", is_active=True, signature=None)
    Devis.objects = types.SimpleNamespace(get=lambda pk=None: devis,
                                          filter=lambda pk=None: types.SimpleNamespace(first=lambda: devis))
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.domain": _paquet("apps.ventes.domain"),
            "apps.ventes.utils": _paquet("apps.ventes.utils"),
            "apps.ventes.utils.options": types.SimpleNamespace(option_totaux=lambda d, **k: {"ttc": 100000}),
            "apps.ventes.models": types.SimpleNamespace(Devis=Devis),
            "apps.ventes.activity": types.SimpleNamespace(log_devis_note=lambda d, u, texte: notes.append(texte)),
            "core": _paquet("core"),
            "core.conflit_etat": types.SimpleNamespace(ConflitEtat=type("ConflitEtat", (Exception,), {})),
            "core.audit_registry": types.SimpleNamespace(record=lambda action, **k: journal.append(k),
                                                         current_request=lambda: None)}
    franchi = _jouer(False, journal, notes, mods)
    n_journal, n_notes = len(journal), len(notes)
    detail, changes = (journal[0].get("detail"), journal[0].get("changes")) if journal else (None, None)
    _jouer(True, journal, notes, mods)
    mutant = len(journal) - n_journal
    appels = _appels_vues()
    vues_sans_rien_ecrit = [a["ou"] for a in appels if a["ou"].startswith("apps/ventes/views/") and not a["rien_ecrit"]]
    repro = franchi and n_journal == 1 and n_notes == 1 and changes is None and mutant == 0 and bool(vues_sans_rien_ecrit)
    return {"repro": repro, "observe": {
        "methode": "rejeu (modules réels, journal bouchonné) + ast",
        "passe_outre_accorde": franchi, "lignes_journal_geste_sans_changement": n_journal, "notes_fil": n_notes,
        "detail": detail, "changes": changes, "mutant_rien_ecrit_True_lignes": mutant,
        "appels_tracer_passe_outre_edition": appels, "vues_sans_rien_ecrit": vues_sans_rien_ecrit}}

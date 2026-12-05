# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-004 — un devis ACCEPTÉ modifié sur place (passe-outre) : aucun instantané de configuration n'est pris (ni
avant ni après le geste) et le PDF client /proposal imprime toujours « Accepté le … par … » sur le contenu NOUVEAU.
Exécute les VRAIES `debut_de_geste_devis` / `fin_de_geste_devis` / `_est_envoye` (modifiabilite), les VRAIES
`capturer_configuration_devis` / `instantane_de_geste` (historique_config) et le VRAI `_acceptance_stamp_html`
(generate_devis_premium), ORM bouchonné ; lit (ast) que le builder prend `accepte_par_nom` / `date_acceptation` du devis
COURANT. Mutant : début de geste qui traite aussi un accepté ⇒ instantané pris ⇒ repro False."""
SONDE = {"constat": "C-APOD-004", "sha": "1a7cf659e",
         "attendu": "accepté : debut_de_geste_devis → None, capturer (avant_correction / envoye) → None, 0 instantané ; "
                    "tampon d'acceptation rendu ; le builder lit le devis courant"}
import ast, pathlib, re, sys, types
from contextlib import contextmanager

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODIF = "apps/ventes/domain/modifiabilite.py"
HISTO = "apps/ventes/domain/historique_config.py"
MOTEUR = "apps/ventes/quote_engine/generate_devis_premium.py"
BUILDER = "apps/ventes/quote_engine/builder.py"


def _src(rel):
    return (DJ / rel).read_text(encoding="utf-8")


def _exec(rel, noms, ns, remplacer=None):
    arbre = ast.parse(_src(rel))
    garder = [n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms]
    code = ast.unparse(ast.Module(garder, []))
    if remplacer:
        code = code.replace(*remplacer)
    exec(compile(code, str(DJ / rel), "exec"), ns)
    return ns


@contextmanager
def _bouchons(mods):
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)


def _dict_litteral(rel, nom, cle):
    for n in ast.parse(_src(rel)).body:
        if isinstance(n, ast.Assign) and any(getattr(t, "id", "") == nom for t in n.targets):
            return ast.literal_eval(n.value)[cle]


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    instantanes = []
    Statut = types.SimpleNamespace(BROUILLON="brouillon", ENVOYE="envoye", ACCEPTE="accepte")

    class Devis:
        def __init__(s, pk, statut):
            s.pk = s.id = pk; s.statut = statut; s.company = object()
    base = {1: Devis(1, "accepte")}

    class _QS:
        def __init__(s, pk): s.pk = pk
        def values_list(s, *a, **k): return types.SimpleNamespace(first=lambda: base[s.pk].statut if s.pk in base else None)
        def first(s): return base.get(s.pk)
        def select_related(s, *a): return s
    Devis.Statut = Statut
    Devis.objects = types.SimpleNamespace(filter=lambda pk=None: _QS(pk), get=lambda pk=None: base[pk],
                                          select_related=lambda *a: types.SimpleNamespace(filter=lambda pk=None: _QS(pk)))
    Snap = types.SimpleNamespace(objects=types.SimpleNamespace(
        filter=lambda **k: types.SimpleNamespace(order_by=lambda *a: types.SimpleNamespace(first=lambda: None)),
        create=lambda **k: instantanes.append(k) or k))
    atomic = contextmanager(lambda: (yield))
    histo = {"__name__": "apps.ventes.domain.historique_config", "logger": types.SimpleNamespace(exception=lambda *a, **k: None),
             "configuration_devis_contenu": lambda devis: {"statut": devis.statut}}
    mods = {"django": types.ModuleType("django"), "django.db": types.SimpleNamespace(transaction=types.SimpleNamespace(atomic=atomic)),
            "apps": types.ModuleType("apps"), "apps.ventes": types.ModuleType("apps.ventes"),
            "apps.ventes.domain": types.ModuleType("apps.ventes.domain"),
            "apps.ventes.models": types.SimpleNamespace(Devis=Devis, ConfigurationDevisSnapshot=Snap)}
    with _bouchons(mods):
        _exec(HISTO, {"capturer_configuration_devis", "instantane_de_geste"}, histo)
        mods2 = {"apps.ventes.domain.historique_config": types.SimpleNamespace(**{k: histo[k] for k in (
            "capturer_configuration_devis", "instantane_de_geste")})}
        with _bouchons(mods2):
            modif = {"__name__": "apps.ventes.domain.modifiabilite", "logger": types.SimpleNamespace(warning=lambda *a, **k: None),
                     "empreinte_visible": lambda devis: {"statut": devis.statut}}
            _exec(MODIF, {"_est_envoye", "debut_de_geste_devis", "fin_de_geste_devis"}, modif)
            debut = modif["debut_de_geste_devis"](base[1], user=None)
            fin = modif["fin_de_geste_devis"](base[1], user=None, avant=debut, objet="lignes")
            avant_corr = histo["capturer_configuration_devis"](base[1], avant_correction=True)
            apres_geste = histo["instantane_de_geste"](base[1])
            n_reel = len(instantanes)
            # Contrôle : un ENVOYÉ, même chemin → instantané pris.
            base[2] = Devis(2, "envoye")
            controle = modif["debut_de_geste_devis"](base[2], user=None)
            n_controle = len(instantanes) - n_reel
            # Mutant (correctif simulé) : le début de geste ET la capture traitent aussi un accepté.
            histo_mut = {k: v for k, v in histo.items() if k in ("__name__", "logger", "configuration_devis_contenu")}
            _exec(HISTO, {"capturer_configuration_devis"}, histo_mut,
                  remplacer=("(Devis.Statut.BROUILLON, Devis.Statut.ENVOYE) if",
                             "(Devis.Statut.BROUILLON, Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE) if"))
            mut = {"__name__": "apps.ventes.domain.modifiabilite", "logger": modif["logger"],
                   "empreinte_visible": modif["empreinte_visible"]}
            _exec(MODIF, {"_est_envoye", "debut_de_geste_devis"}, mut,
                  remplacer=("return statut == Devis.Statut.ENVOYE", "return statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE)"))
            avant_mut = len(instantanes)
            with _bouchons({"apps.ventes.domain.historique_config": types.SimpleNamespace(
                    capturer_configuration_devis=histo_mut["capturer_configuration_devis"])}):
                mut["debut_de_geste_devis"](base[1], user=None)
            histo_mut_capture = len(instantanes) - avant_mut
    # Tampon : la VRAIE fonction, avec les globals que le moteur pose depuis build_quote_data.
    tampon_ns = {"ACCEPTE_PAR_NOM": "M. Client", "DATE_ACCEPTATION": "02/11/2026", "CAL": "#eee", "CA": "#0a0", "CN": "#000",
                 "_doc_text_langue": lambda *a: None,
                 "DEFAULT_DOC_TEXTS": {"acceptance_stamp": _dict_litteral(MOTEUR, "DEFAULT_DOC_TEXTS", "acceptance_stamp")}}
    _exec(MOTEUR, {"_acceptance_stamp_html"}, tampon_ns)
    tampon = tampon_ns["_acceptance_stamp_html"]()
    b = _src(BUILDER)
    builder_lit_devis_courant = bool(re.search(r'"accepte_par_nom": \(getattr\(devis, "accepte_par_nom", ""\)', b))
    moteur_pose = '_esc(data.get("accepte_par_nom")' in _src(MOTEUR)
    repro = (debut is None and fin is None and avant_corr is None and apres_geste is None and n_reel == 0
             and n_controle == 1 and "Accepté le 02/11/2026 par M. Client" in tampon and builder_lit_devis_courant)
    return {"repro": repro, "observe": {
        "methode": "rejeu (fonctions réelles, ORM bouchonné) + lecture",
        "debut_de_geste_devis(accepté)": debut, "fin_de_geste_devis(accepté)": fin,
        "capturer_configuration_devis(accepté, avant_correction=True)": avant_corr,
        "instantane_de_geste(accepté)": apres_geste, "instantanes_crees_pour_l_accepte": n_reel,
        "controle_envoye_instantanes": n_controle,
        "tampon_pdf": re.sub(r"<[^>]+>", "", tampon),
        "builder_lit_accepte_par_nom_du_devis_courant": builder_lit_devis_courant, "moteur_pose_le_global_depuis_data": moteur_pose,
        "mutant_debut_traite_accepte_instantanes": histo_mut_capture,
        "note": "les instantanés pris AVANT l'acceptation (brouillon / envoyé) ne sont pas touchés : non rejoué ici"}}

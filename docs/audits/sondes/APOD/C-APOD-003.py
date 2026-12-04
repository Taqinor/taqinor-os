# flake8: noqa  (sonde hôte PF13 « passe-outre du directeur », groupe APOD — sans Django, sans base)
"""C-APOD-003 — le passe-outre LIGNES d'un devis ACCEPTÉ (replace-lines, ou DELETE d'une ligne) supprime les lignes du
devis ; `LigneLivraisonBC.ligne_devis` est en CASCADE : les quantités livrées du bon de commande partent avec elles, et le
reliquat du BC (`BonCommande.reliquat_par_ligne`, lu par id de ligne) repart à « livré 0 ».
Méthode : lit `on_delete` (ast), vérifie que `remplacer_lignes` supprime puis recrée sans regarder les livraisons (ast),
puis exécute la VRAIE propriété `reliquat_par_ligne` (+ `_reporter_livraisons_de_revision`) avant / après le geste, et
la VRAIE `lignes_reliquat_vente` (sortie de stock « une vente = une sortie ») pour dire si le matériel ressort une
seconde fois. Mutant : livraisons re-pointées vers la nouvelle ligne de même produit ⇒ repro False."""
SONDE = {"constat": "C-APOD-003", "sha": "1a7cf659e",
         "attendu": "après replace-lines : 0 LigneLivraisonBC, reliquat = commandé sur toutes les lignes alors que 5 unités "
                    "sont sorties du stock ; la sortie de stock suivante reste bornée au reliquat PRODUIT (pas de 2e sortie)"}
import ast, pathlib, re, sys, types
from contextlib import contextmanager
from decimal import Decimal

RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
MODELES = "apps/ventes/models_facturation.py"
LIGNES = "apps/ventes/domain/lignes.py"
OPS = "apps/ventes/domain/facturation_ops.py"
BC_VUE = "apps/ventes/views/bon_commande.py"


def _src(rel):
    return (DJ / rel).read_text(encoding="utf-8")


def _exec(rel, noms, ns, classe=None):
    arbre = ast.parse(_src(rel))
    corps = arbre.body if classe is None else next(
        n for n in arbre.body if isinstance(n, ast.ClassDef) and n.name == classe).body
    garder = []
    for n in corps:
        if isinstance(n, ast.FunctionDef) and n.name in noms:
            n.decorator_list = []
            garder.append(n)
    exec(compile(ast.Module(garder, []), str(DJ / rel), "exec"), ns)
    return ns


def _paquet(nom):
    m = types.ModuleType(nom); m.__path__ = []
    return m


@contextmanager
def _bouchons(mods):
    sauve = {k: sys.modules.get(k) for k in mods}
    sys.modules.update(mods)
    try:
        yield
    finally:
        for k, v in sauve.items():
            if v is None:
                sys.modules.pop(k, None)
            else:
                sys.modules[k] = v


def _on_delete_ligne_devis():
    for n in ast.parse(_src(MODELES)).body:
        if isinstance(n, ast.ClassDef) and n.name == "LigneLivraisonBC":
            for a in n.body:
                if isinstance(a, ast.Assign) and any(getattr(t, "id", "") == "ligne_devis" for t in a.targets):
                    kw = {k.arg: k.value for k in a.value.keywords}
                    return getattr(kw.get("on_delete"), "attr", None)
    return None


def _remplacer_lignes_mecanisme():
    fn = next(n for n in ast.parse(_src(LIGNES)).body if isinstance(n, ast.FunctionDef) and n.name == "remplacer_lignes")
    texte = ast.get_source_segment(_src(LIGNES), fn)
    ligne_delete = next((n.lineno for n in ast.walk(fn) if isinstance(n, ast.Call)
                         and ast.unparse(n) == "devis.lignes.all().delete()"), None)
    ligne_creer = min((n.lineno for n in ast.walk(fn) if isinstance(n, ast.Call)
                       and ast.unparse(n.func) == "creer_ligne"), default=None)
    supprimer = next(n for n in ast.parse(_src(LIGNES)).body if isinstance(n, ast.FunctionDef) and n.name == "supprimer_ligne")
    return {"delete_ligne": ligne_delete, "premier_creer_ligne": ligne_creer,
            "regarde_les_livraisons": "livraison" in texte.lower(),
            "supprimer_ligne_regarde_les_livraisons": "livraison" in ast.get_source_segment(_src(LIGNES), supprimer).lower()}


class _Ligne:
    def __init__(s, pk, produit_id, quantite, designation):
        s.id = s.pk = pk; s.produit_id = produit_id; s.quantite = Decimal(quantite)
        s.designation = designation; s.compte_dans_totaux = True


def _reliquat(lignes_devis, rangees, ns):
    """Exécute la VRAIE propriété sur un BC dont les livraisons sont préchargées (chemin AUD115)."""
    livraisons = {}
    for liv_id, ligne_id, q in rangees:
        livraisons.setdefault(liv_id, []).append(types.SimpleNamespace(ligne_devis_id=ligne_id, quantite_livree=Decimal(q)))
    livs = [types.SimpleNamespace(lignes=types.SimpleNamespace(all=lambda l=l: l)) for l in livraisons.values()]
    devis = types.SimpleNamespace(pk=1, id=1, lignes_courantes=lignes_devis)
    bc = types.SimpleNamespace(devis_id=1, devis=devis, _prefetched_objects_cache={"livraisons": livs},
                               livraisons=types.SimpleNamespace(all=lambda: livs))
    return ns["reliquat_par_ligne"](bc)


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    on_delete = _on_delete_ligne_devis()
    meca = _remplacer_lignes_mecanisme()
    vendus = {}
    argent = types.SimpleNamespace(lignes_vendues=lambda devis: devis.lignes_courantes)
    mods = {"apps": _paquet("apps"), "apps.ventes": _paquet("apps.ventes"), "apps.ventes.domain": _paquet("apps.ventes.domain"),
            "apps.ventes.utils": _paquet("apps.ventes.utils"), "apps.ventes.domain.argent": argent,
            "apps.ventes.multivilla": types.SimpleNamespace(nombre_proprietes=lambda devis: 1),
            "apps.ventes.models": types.SimpleNamespace(LigneDevis=None),
            "apps.ventes.utils.options": types.SimpleNamespace(option_lines=lambda devis: devis.lignes_courantes),
            "apps.ventes.selectors": types.SimpleNamespace(sorties_de_la_vente=lambda devis_id, company: dict(vendus)),
            "apps.installations": _paquet("apps.installations"),
            "apps.installations.selectors": types.SimpleNamespace(installation_for_devis=lambda devis, company=None: None),
            "apps.installations.services": types.SimpleNamespace(quantite_deja_sortie_chantier=lambda inst, pid: 0)}
    with _bouchons(mods):
        ns = {"__name__": "apps.ventes.models_facturation", "__package__": "apps.ventes"}
        _exec(MODELES, {"reliquat_par_ligne"}, ns, classe="BonCommande")
        _exec(MODELES, {"_reporter_livraisons_de_revision"}, ns)
        ops = {"__name__": "apps.ventes.domain.facturation_ops", "__package__": "apps.ventes.domain"}
        _exec(OPS, {"_panier_vendu", "quantites_deja_sorties_pour_vente", "lignes_reliquat_vente"}, ops)
        # Avant : devis accepté, 10 panneaux (ligne 11, produit 7) + 1 onduleur (ligne 12, produit 8) ; une livraison
        # partielle de 5 panneaux (LigneLivraisonBC) et sa sortie de stock sous la référence du BC (5 unités du produit 7).
        avant_lignes = [_Ligne(11, 7, "10", "Panneau"), _Ligne(12, 8, "1", "Onduleur")]
        rangees = [(100, 11, "5")]
        vendus[7] = Decimal("5")
        avant = _reliquat(avant_lignes, rangees, ns)
        # Passe-outre LIGNES : remplacer_lignes → devis.lignes.all().delete() puis creer_ligne (nouveaux id 21, 22),
        # mêmes produits. La base applique on_delete de LigneLivraisonBC.ligne_devis (lu ci-dessus).
        supprimees = {li.id for li in avant_lignes}
        if on_delete == "CASCADE":
            apres_rangees = [r for r in rangees if r[1] not in supprimees]
        elif on_delete in ("PROTECT", "RESTRICT"):
            apres_rangees = None  # la suppression serait refusée
        else:
            apres_rangees = rangees
        apres_lignes = [_Ligne(21, 7, "10", "Panneau"), _Ligne(22, 8, "1", "Onduleur")]
        apres = _reliquat(apres_lignes, apres_rangees or [], ns)
        # Stock : ce que « Livrer » / une facture directe / livrer-partiel sortiraient encore (lu par PRODUIT).
        devis_apres = types.SimpleNamespace(pk=1, id=1, lignes_courantes=apres_lignes)
        reste_stock = {li.produit_id: li.quantite for li in ops["lignes_reliquat_vente"](devis_apres, None)}
        # Mutant (correctif simulé) : les livraisons re-pointées vers la nouvelle ligne de même produit.
        mutant = _reliquat(apres_lignes, [(100, 21, "5")], ns)
    cap = re.search(r"qte_entiere = min\(reste\.get\(produit\.id, 0\)", _src(BC_VUE)) is not None
    livre_avant = {r["ligne_devis_id"]: str(r["quantite_livree"]) for r in avant}
    livre_apres = {r["ligne_devis_id"]: str(r["quantite_livree"]) for r in apres}
    repro = (on_delete == "CASCADE" and meca["delete_ligne"] is not None and not meca["regarde_les_livraisons"]
             and livre_avant.get(11) == "5" and all(r["quantite_livree"] == 0 for r in apres)
             and all(r["reliquat"] == r["quantite_commandee"] for r in apres))
    return {"repro": repro, "observe": {
        "methode": "rejeu (propriété réelle) + ast",
        "LigneLivraisonBC.ligne_devis.on_delete": on_delete,
        "remplacer_lignes": meca,
        "lignes_livraison_bc_restantes_apres": 0 if apres_rangees is not None and not apres_rangees else apres_rangees,
        "reliquat_avant": [{k: str(v) for k, v in r.items()} for r in avant],
        "reliquat_apres": [{k: str(v) for k, v in r.items()} for r in apres],
        "stock_deja_sorti_sous_le_BC": {7: "5"},
        "reliquat_stock_par_produit_apres (lignes_reliquat_vente)": {k: str(v) for k, v in reste_stock.items()},
        "livrer_partiel_borne_la_sortie_au_reliquat_produit": cap,
        "double_sortie_de_stock": not (cap and reste_stock.get(7) == Decimal("5")),
        "mutant_livraisons_repointees_livre": {r["ligne_devis_id"]: str(r["quantite_livree"]) for r in mutant},
        "mutant_repro": all(r["quantite_livree"] == 0 for r in mutant)}}

# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans base)
"""C-ADNV-024 — retirer par l'assistant une ligne COMMUNE dans UNE option : la réponse (`lignes_touchees`) annonce la
ligne retirée avec « quantité 0, 0,00 DH » et l'id d'une copie qui n'a jamais été vue ni n'existe plus ; la ligne
d'origine, passée de commune à « avec », n'est pas listée. Exécute les VRAIES `supprimer`, `_visees_separees`,
`lignes_visees`, `separer`, `_autre`, `_touchee`, `_lignes_rendues` (apps/ventes/domain/lignes_assistant.py, chargées
par `ast`), ORM bouchonné (`_lignes_produit`, `.lignes.creer_ligne/supprimer_ligne/CHAMPS_CLONES` en mémoire), `avant` /
`apres` construits comme `lignes_ttc(avec_ids=True)`. Mutant : rendre la ligne retirée par la ligne SOURCE (id et
quantité d'origine) → quantité 10 → repro False."""
SONDE = {"constat": "C-ADNV-024", "sha": "5fa95dbf6",
         "attendu": "lignes_touchees = [{ligne_id: <copie>, etat: retiree, quantite: 0, total_ttc: '0.00'}] ; "
                    "la ligne 41 (désormais « avec ») absente de la réponse"}
import ast, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
FICHIER = RACINE / "backend/django_core/apps/ventes/domain/lignes_assistant.py"


class _QS(list):
    def filter(self, **kw):
        return _QS(l for l in self if all(getattr(l, k.replace("__", "_")) == v if "__" not in k else True
                                          for k, v in kw.items()))
    def first(self): return self[0] if self else None


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    lignes = []
    prochain = [76]

    class Ligne(types.SimpleNamespace):
        def save(self, update_fields=None): pass

    def creer_ligne(devis, **champs):
        prochain[0] += 1
        li = Ligne(pk=prochain[0], devis=devis, **champs); lignes.append(li); return li

    def supprimer_ligne(li):
        lignes.remove(li); li.pk = None

    source = Ligne(pk=41, devis="DEV", produit_id=5, designation="Structure acier", quantite=Decimal(10),
                   variante="", prix_unitaire=Decimal(1000))
    lignes.append(source)
    rendu = lambda: {l.pk: {"ligne_id": l.pk, "designation": l.designation, "quantite": l.quantite,
                            "variante": l.variante, "total_ttc": str(l.quantite * l.prix_unitaire * Decimal("1.2"))}
                     for l in lignes}
    sauve = {k: sys.modules.get(k) for k in ("apps", "apps.ventes", "apps.ventes.domain", "apps.ventes.domain.lignes")}
    for k in ("apps", "apps.ventes", "apps.ventes.domain"):
        m = types.ModuleType(k); m.__path__ = []; sys.modules[k] = m
    sys.modules["apps.ventes.domain.lignes"] = types.SimpleNamespace(
        CHAMPS_CLONES=("produit_id", "designation", "quantite", "prix_unitaire"),
        creer_ligne=creer_ligne, supprimer_ligne=supprimer_ligne)
    try:
        arbre = ast.parse(FICHIER.read_text(encoding="utf-8"))
        noms = {"supprimer", "_visees_separees", "lignes_visees", "separer", "_autre", "_touchee", "_lignes_rendues"}
        ns = {"__name__": "apps.ventes.domain.lignes_assistant", "__package__": "apps.ventes.domain",
              "SANS": "sans", "AVEC": "avec", "_LIBELLES_OPTION": {"sans": "sans batterie", "avec": "avec batterie"},
              "LignesRefusees": Exception, "_lignes_produit": lambda devis: _QS(lignes)}
        exec(compile(ast.Module([n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms], []),
                     str(FICHIER), "exec"), ns)
        avant = rendu()
        touchees = ns["supprimer"]("devis", ligne_id=41, variante="sans", deux=True)
        apres = rendu()
        reponse = ns["_lignes_rendues"](touchees, avant, apres)
    finally:
        for k, v in sauve.items():
            sys.modules.pop(k, None) if v is None else sys.modules.__setitem__(k, v)
    r = reponse[0]
    mutant = {**r, "ligne_id": 41, "quantite": avant[41]["quantite"], "total_ttc": avant[41]["total_ttc"]}
    return {"repro": r["quantite"] == 0 and r["total_ttc"] == "0.00" and r["ligne_id"] not in avant
            and r["ligne_id"] not in apres and mutant["quantite"] != 0, "observe": {
        "methode": "rejeu", "fonctions": "lignes_assistant.supprimer/separer/_lignes_rendues",
        "lignes_touchees": reponse, "lignes_apres": apres, "ids_avant": sorted(avant), "mutant": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — sans Django configuré, sans base)
"""C-ADNV-020 — « ajoute une batterie au devis » (assistant, action directe sans carte) sur un devis à deux options
dont les lignes portent déjà une variante : la batterie est posée AUSSI en variante « sans » et comptée dans l'option
« Sans batterie ». Exécute les VRAIES `variantes_a_poser`, `ajouter`, `_touchee` (apps/ventes/domain/lignes_assistant.py,
chargées par `ast`) et la VRAIE règle de panier `panier_de_ligne` (apps/ventes/utils/options.py, importée) avec les VRAIS
`role_va_dans_sans/avec` (core/product_roles.py). ORM bouchonné : `_lignes_produit` et `_nouvelle_ligne` en mémoire.
Mutant : `variantes_a_poser` qui écarte l'option dont le rôle du produit est exclu (role_va_dans_sans('batterie') faux)
→ une seule ligne « avec », total « sans » inchangé, repro False."""
SONDE = {"constat": "C-ADNV-020", "sha": "5fa95dbf6",
         "attendu": "ajouter(produit=batterie, variante=None) sur un devis à options déclarées crée ['sans','avec'] ; "
                    "panier_de_ligne('sans','batterie',…) = (True, False) : la batterie entre au total de l'option "
                    "Sans batterie (+12 000 HT) ; aucune alerte"}
import ast, json, pathlib, sys, types
from decimal import Decimal
RACINE = pathlib.Path(__file__).resolve().parents[4]
DJ = RACINE / "backend/django_core"
LIGNES = DJ / "apps/ventes/domain/lignes_assistant.py"


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    corps = [n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name in noms]
    exec(compile(ast.Module(corps, []), str(fichier), "exec"), ns)
    return ns


class _QS(list):
    def exclude(self, variante): return _QS(l for l in self if l.variante != variante)
    def exists(self): return bool(self)


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    if str(DJ) not in sys.path:
        sys.path.insert(0, str(DJ))
    from apps.ventes.utils.options import panier_de_ligne
    from core.product_roles import role_va_dans_sans
    L = lambda nom, role, pu, q, v: types.SimpleNamespace(pk=None, designation=nom, role=role,
                                                         prix=Decimal(pu), quantite=Decimal(q), variante=v)
    lignes = [L("Panneau 710W", "panneau", "1000", 6, ""), L("Onduleur réseau Huawei 5kW", "onduleur_reseau", "10000", 1, "sans"),
              L("Onduleur hybride Deye 5kW", "onduleur_hybride", "15000", 1, "avec"),
              L("Batterie Dyness 5 kWh", "batterie", "12000", 1, "avec")]
    batterie = types.SimpleNamespace(nom="Batterie Dyness 5 kWh", role="batterie", prix_vente=Decimal("12000"))
    compteur = [100]

    def _nouvelle_ligne(devis, produit, quantite, variante, **k):
        compteur[0] += 1
        li = L(produit.nom, produit.role, produit.prix_vente, quantite, variante); li.pk = compteur[0]
        lignes.append(li); return li

    ns = _charger(LIGNES, {"variantes_a_poser", "ajouter", "_touchee"},
                  {"SANS": "sans", "AVEC": "avec", "LES_DEUX": "les_deux", "Decimal": Decimal,
                   "_lignes_produit": lambda devis: _QS(lignes), "_nouvelle_ligne": _nouvelle_ligne})

    def totaux():
        t = {"sans": Decimal(0), "avec": Decimal(0)}
        for li in lignes:
            s, a = panier_de_ligne(li.variante, li.role, li.designation.lower())
            t["sans"] += li.prix * li.quantite if s else 0
            t["avec"] += li.prix * li.quantite if a else 0
        return {k: str(v) for k, v in t.items()}

    avant = totaux()
    touchees = ns["ajouter"]("devis", produit=batterie, quantite=Decimal(1), variante=None, deux=True)
    apres = totaux()
    variantes_creees = [t[2].variante for t in touchees]
    # Mutant (correctif simulé) : l'option dont le rôle exclut le produit n'est pas posée.
    mutant = [v for v in ns["variantes_a_poser"]("devis", None, True)
              if not (v == "sans" and role_va_dans_sans(batterie.role) is False)]
    repro = "sans" in variantes_creees and Decimal(apres["sans"]) > Decimal(avant["sans"]) and mutant == ["avec"]
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "lignes_assistant.variantes_a_poser/ajouter + options.panier_de_ligne",
        "variantes_creees": variantes_creees, "totaux_ht_avant": avant, "totaux_ht_apres": apres,
        "panier_ligne_sans_batterie": panier_de_ligne("sans", "batterie", "batterie dyness 5 kwh"),
        "panier_ligne_sans_variante_batterie": panier_de_ligne("", "batterie", "batterie dyness 5 kwh"),
        "mutant_variantes": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

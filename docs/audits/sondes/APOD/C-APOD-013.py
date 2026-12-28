# flake8: noqa  (sonde APOD « stock d'une facture défaite » : vraies routes, base jetable)
"""C-APOD-013 — une facture émise (SORTIE de stock posée), remise en brouillon puis supprimée ou annulée, ne rend PAS
le stock.

Trois devis de 10 « Facturés » (stock 50 → 40 chacun sur son produit). A, témoin : suppression de la facture émise.
B : remise en brouillon puis suppression. C : remise en brouillon puis annulation. `repro` = après B ou C le stock
reste sorti sans facture vivante."""
SONDE = {"constat": "C-APOD-013", "sha": "1a7cf659e",
         "attendu": "A : 10 rendus, réservation rouverte de 10 ; B : 0 rendu (stock reste sorti sans facture vivante), "
                    "réservation NON rouverte (la formule de rouvrir lit le net sorti) — le résultat dépend du chemin"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    observe = {"methode": "facturer-complet, remettre-brouillon, DELETE ou annuler (routes réelles)"}
    with O["stockage"]():
        for nom, brouillon, geste in (("A_emise_supprimee", False, "supprimer"),
                                      ("B_brouillon_supprimee", True, "supprimer"),
                                      ("C_brouillon_annulee", True, "annuler")):
            p = O["produit"](s, stock=50)
            f = O["facturer"](api, O["devis"](s, directeur, lignes=[(p, 10, 1000)]))
            essai = {"stock_apres_emission": O["stock"](p)}
            if brouillon:
                essai["remise_en_brouillon"] = api.post(B + "factures/%d/remettre-brouillon/" % f.pk,
                                                        passer=True).status_code
            url = B + "factures/%d/" % f.pk
            if geste == "supprimer":
                reponse = api.delete(url, passer=True)
            else:
                reponse = api.post(url + "annuler/", {"motif": "Erreur de saisie"}, passer=True)
            essai.update(geste=O["corps"](reponse), stock_final=O["stock"](p))
            if essai["stock_apres_emission"] != 40 or reponse.status_code >= 300 or essai.get(
                    "remise_en_brouillon", 200) >= 300:
                raise RuntimeError("scénario %s non posé : %s" % (nom, essai))
            observe[nom] = essai
    reste_sorti = [n for n in ("B_brouillon_supprimee", "C_brouillon_annulee") if observe[n]["stock_final"] < 50]
    observe["stock_non_rendu"] = reste_sorti
    return {"repro": bool(reste_sorti), "observe": observe}

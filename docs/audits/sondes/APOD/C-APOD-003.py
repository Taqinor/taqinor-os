# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-003 — le passe-outre LIGNES d'un devis ACCEPTÉ (replace-lines, ou DELETE d'une ligne) supprime les lignes du
devis ; `LigneLivraisonBC.ligne_devis` est en CASCADE : les quantités livrées du bon de commande partent avec elles, et le
reliquat du BC (`BonCommande.reliquat_par_ligne`, lu par id de ligne) repart à « livré 0 ».

Deux devis acceptés de 10 panneaux, BC confirmé, 5 livrés par `livrer-partiel`. Devis A : `replace-lines` avec l'en-tête
« Passer outre » ; devis B : `DELETE devis-lignes/<id>/` de même. `repro` = un geste ACCEPTÉ (2xx) fait perdre des
quantités livrées."""
SONDE = {"constat": "C-APOD-003", "sha": "1a7cf659e",
         "attendu": "après replace-lines : 0 LigneLivraisonBC, reliquat = commandé sur toutes les lignes alors que 5 unités "
                    "sont sorties du stock ; la sortie de stock suivante reste bornée au reliquat PRODUIT (pas de 2e sortie)"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from django.db.models import Sum
    from apps.ventes.models import BonCommande, LigneLivraisonBC

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)

    def monde(etiquette):
        p = O["produit"](s, stock=50)
        d = O["devis"](s, directeur, lignes=[(p, 10, 1000)])
        bc = BonCommande.objects.create(company=s, reference="BC-APOD-%s" % etiquette, devis=d, client=d.client,
                                        statut="confirme")
        ligne = d.lignes.get()
        livraison = api.post(B + "bons-commande/%d/livrer-partiel/" % bc.pk,
                             {"lignes": [{"ligne_devis": ligne.pk, "quantite": 5}]})
        return p, d, bc, ligne, livraison

    def etat(p, bc):
        bc = BonCommande.objects.get(pk=bc.pk)
        p.refresh_from_db()
        return {
            "quantite_livree_en_base": float(LigneLivraisonBC.objects.filter(livraison__bon_commande=bc)
                                             .aggregate(q=Sum("quantite_livree"))["q"] or 0),
            "quantite_livree_au_reliquat": float(sum(l["quantite_livree"] for l in bc.reliquat_par_ligne)),
            "stock": p.quantite_stock}

    observe, pertes = {"methode": "routes réelles (livrer-partiel puis replace-lines / DELETE de la ligne)"}, []
    for nom in ("A_replace_lines", "B_delete_ligne"):
        p, d, bc, ligne, livraison = monde(nom[0])
        avant = etat(p, bc)
        if nom.startswith("A"):
            geste = api.post(B + "devis/%d/replace-lines/" % d.pk, {"lignes": [
                {"produit": p.pk, "designation": p.nom, "quantite": "12", "prix_unitaire": "1000", "remise": "0",
                 "taux_tva": "20"}]}, passer=True)
        else:
            geste = api.delete(B + "devis-lignes/%d/" % ligne.pk, passer=True)
        apres = etat(p, bc)
        observe[nom] = {"livraison": O["corps"](livraison)["code"], "avant": avant, "geste": O["corps"](geste),
                        "apres": apres}
        if avant["quantite_livree_en_base"] != 5:
            raise AssertionError("scénario non monté : %s" % observe[nom])
        if geste.status_code < 300 and (apres["quantite_livree_en_base"] < 5 or apres["quantite_livree_au_reliquat"] < 5):
            pertes.append(nom)
    observe["gestes_qui_effacent_des_livraisons"] = pertes
    return {"repro": bool(pertes), "observe": observe}

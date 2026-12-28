# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-005 — un devis accepté dont le total est baissé SUR PLACE (passe-outre) sous le déjà facturé : le plan de
facturation ramène le reste à 0 et AUCUN avoir n'est proposé (l'avoir de révision n'existe que si la tête remplace une
version acceptée — chemin V2).

Devis accepté 100 000 TTC, facture complète émise (`facturer-complet`), puis `replace-lines` avec « Passer outre » à
80 000 TTC, puis lecture de `etat_vente` (l'écran de la vente). `repro` = le geste est accepté, le facturé dépasse le
prix convenu et la vente ne propose pas l'avoir et ne dit rien."""
SONDE = {"constat": "C-APOD-005", "sha": "1a7cf659e",
         "attendu": "facture complète émise 100 000 TTC, devis ramené à 80 000 : reste_a_facturer 0, prevu 100 000, "
                    "avoir à confirmer 0, raison bloquée vide ; en V2 l'avoir proposé vaut 20 000"}
import datetime, pathlib, runpy
from decimal import Decimal


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import Devis, Facture
    from apps.ventes.vente_facturation import etat_vente, plan_facturation

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50, prix="83333.33")
    d = O["devis"](s, directeur, lignes=[(p, 1, "83333.33")])
    with O["stockage"]():
        facturation = api.post(B + "devis/%d/facturer-complet/" % d.pk, {"paiements": []})
        geste = api.post(B + "devis/%d/replace-lines/" % d.pk, {"lignes": [
            {"produit": p.pk, "designation": p.nom, "quantite": "1", "prix_unitaire": "66666.67", "remise": "0",
             "taux_tva": "20"}]}, passer=True)
    emises = list(Facture.objects.filter(company=s).exclude(statut__in=["brouillon", "annulee"]))
    facture_ttc = sum((f.total_ttc for f in emises), Decimal("0"))
    vue = etat_vente(Devis.objects.get(pk=d.pk), directeur)
    propose = bool((vue.get("peut") or {}).get("confirmer_avoir_revision"))
    raison = vue.get("raison_bloquee") or ""
    plan = plan_facturation(Devis.objects.get(pk=d.pk))
    prix = Decimal(str(plan["prix_convenu_ttc"]))
    observe = {"methode": "facturer-complet + replace-lines (routes réelles) puis etat_vente",
               "facturation": O["corps"](facturation), "geste": O["corps"](geste)["code"],
               "facture_emise_ttc": str(facture_ttc), "prix_convenu_ttc": str(prix),
               "prevu": str(plan["prevu"]), "reste_a_facturer": str(plan["reste_a_facturer"]),
               "avoir_de_revision_propose": propose, "raison_bloquee": str(raison)}
    if not emises or facture_ttc != Decimal("100000.00"):
        raise AssertionError("scénario non monté : %s" % observe)
    silencieux = not propose and not raison
    return {"repro": geste.status_code < 300 and facture_ttc > prix and silencieux, "observe": observe}

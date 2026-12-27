# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable)
"""C-APOD-031 — la suppression d'une facture rend au stock la sortie posée sous `devis.reference` sans retirer ce qu'un
retour de matériel VALIDÉ du chantier a déjà rendu : le même matériel rentre deux fois.

Stock 50 ; chantier né du devis ; « Facturer » (SORTIE 10) ; retour de 3 unités validé sur le chantier (+3) ; puis le
Directeur supprime la facture. `repro` = le stock dépasse 50 : des unités fantômes sont nées."""
SONDE = {"constat": "C-APOD-031", "sha": "1a7cf659e",
         "attendu": "stock 50, facture directe SORTIE 10 sous DEV-1 (40), retour chantier validé +3 sous RETOUR-CHT-1 (43) : "
                    "retournable avant retour = 10 ; suppression rend 10 sous DEV-1 → 53 au lieu de 50 (3 unités fantômes)"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.installations.models_retour_materiel import RetourMateriel, RetourMaterielLigne
    from apps.ventes.models import Facture

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    cli = O["client"](s)
    p = O["produit"](s, stock=50)
    d = O["devis"](s, directeur, cli, lignes=[(p, 10, 1000)])
    with O["stockage"]():
        cht = O["chantier"](s, cli, devis=d)
        f = O["facturer"](api, d)
        apres_emission = O["stock"](p)
        retour = RetourMateriel.objects.create(company=s, installation=cht, created_by=directeur)
        RetourMaterielLigne.objects.create(retour=retour, produit=p, designation=p.nom, quantite=3)
        validation = api.post("/api/django/installations/retours-materiel/%d/valider/" % retour.pk)
        apres_retour = O["stock"](p)
        suppression = api.delete(B + "factures/%d/" % f.pk, passer=True)
    final = O["stock"](p)
    observe = {"methode": "facturer-complet, retours-materiel/<id>/valider, DELETE par le Directeur (routes réelles)",
               "stock_initial": 50, "stock_apres_emission": apres_emission, "validation_du_retour":
               O["corps"](validation), "stock_apres_retour": apres_retour, "suppression": O["corps"](suppression),
               "stock_final": final, "facture_supprimee": not Facture.objects.filter(pk=f.pk).exists()}
    if apres_emission != 40 or apres_retour != 43 or suppression.status_code >= 300:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": final > 50, "observe": observe}

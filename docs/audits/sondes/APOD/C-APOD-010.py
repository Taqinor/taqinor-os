# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable)
"""C-APOD-010 — supprimer (passe-outre) une facture dont un avoir de retour a été remis en stock rend le stock deux
fois.

Stock 50 ; « Facturer » un devis de 10 (SORTIE 10) ; `retour-client` de 4 avec remise en stock (ENTRÉE 4) ; puis le
Directeur supprime la facture avec « Passer outre ». `repro` = le stock dépasse ce qu'il peut être (50) : des unités
fantômes sont nées."""
SONDE = {"constat": "C-APOD-010", "sha": "1a7cf659e",
         "attendu": "blocage ne refuse pas ; supprimer rend 10 sous DEV-1 en plus des 4 déjà rentrés sous AVO-1 : "
                    "stock final 54 au lieu de 50 au plus (4 unités fantômes), mouvements AVO-1 orphelins ; "
                    "blocage_avoir refuserait l'avoir seul"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import Facture

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50)
    d = O["devis"](s, directeur, lignes=[(p, 10, 1000)])
    with O["stockage"]():
        f = O["facturer"](api, d)
        apres_emission = O["stock"](p)
        retour = api.post(B + "factures/%d/retour-client/" % f.pk, {
            "motif": "Retour de 4 unités", "restocker": True, "lignes": [{"produit": p.pk, "quantite": "4"}]})
        apres_retour = O["stock"](p)
        suppression = api.delete(B + "factures/%d/" % f.pk, passer=True)
    final = O["stock"](p)
    observe = {"methode": "facturer-complet, retour-client restocké, DELETE par le Directeur (routes réelles)",
               "stock_initial": 50, "stock_apres_emission": apres_emission, "retour_client": retour.status_code,
               "stock_apres_retour": apres_retour, "suppression": O["corps"](suppression), "stock_final": final,
               "facture_supprimee": not Facture.objects.filter(pk=f.pk).exists()}
    if retour.status_code >= 300 or apres_retour != 44:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": final > 50, "observe": observe}

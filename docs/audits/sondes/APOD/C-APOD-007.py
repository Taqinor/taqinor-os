# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-007 — le passe-outre ENTETE (PATCH d'un devis ACCEPTÉ) change `client` / `lead` / `tiers_payeur` /
`mode_installation` sans rien en aval : le bon de commande et les factures gardent leur propre `client` (et le BC son
`lead`), copiés à leur création ; l'effet annoncé au Directeur n'en dit rien.

Devis accepté avec son BC et sa facture, PATCH `client` = une autre fiche de la société : sans en-tête (le 409 porte
l'effet annoncé au Directeur) puis avec « Passer outre ». `repro` = le client du devis change, BC et facture gardent
l'ancien, et l'effet annoncé ne le dit pas."""
SONDE = {"constat": "C-APOD-007", "sha": "1a7cf659e",
         "attendu": "garde : 409 sans en-tête, passe avec ; client/lead/tiers_payeur/mode_installation écrivables ; BC et "
                    "Facture ont leur FK client ; rien ne les resynchronise ; l'effet ne mentionne ni client ni lead"}
import pathlib, re, runpy

ANNONCE = re.compile(r"(nouveau|ancien|autre)\s+(client|lead|dossier)|gardent le client|\blead\b|tiers payeur")


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import BonCommande, Devis, Facture

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50)
    a, b = O["client"](s, "Client A"), O["client"](s, "Client B")
    d = O["devis"](s, directeur, cli=a, lignes=[(p, 10, 1000)])
    BonCommande.objects.create(company=s, reference="BC-APOD-1", devis=d, client=a, statut="confirme")
    O["facture"](s, directeur, a, 12000, devis=d)
    url = B + "devis/%d/" % d.pk
    with O["stockage"]():
        sans = api.patch(url, {"client": b.pk})
        avec = api.patch(url, {"client": b.pk}, passer=True)
    effet = str(getattr(sans, "data", ""))
    observe = {"methode": "PATCH réel sans puis avec l'en-tête ; l'effet est lu dans le 409",
               "PATCH_sans_entete": sans.status_code, "effet_annonce": effet[:600],
               "PATCH_avec_entete": O["corps"](avec)["code"],
               "client_du_devis": Devis.objects.get(pk=d.pk).client_id, "client_A": a.pk, "client_B": b.pk,
               "client_du_BC": BonCommande.objects.get(devis=d).client_id,
               "client_de_la_facture": Facture.objects.get(devis=d).client_id}
    if sans.status_code != 409:
        raise AssertionError("scénario non monté : %s" % observe)
    change = observe["client_du_devis"] == b.pk
    anciens = observe["client_du_BC"] == a.pk and observe["client_de_la_facture"] == a.pk
    observe["effet_dit_que_les_documents_gardent_l_ancien_client"] = bool(ANNONCE.search(effet.lower()))
    repro = avec.status_code < 300 and change and anciens and not observe["effet_dit_que_les_documents_gardent_l_ancien_client"]
    return {"repro": repro, "observe": observe}

# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable, stockage mémoire)
"""C-APOD-030 — la copie GED d'une facture supprimée par le Directeur reste en place ; quand son numéro est repris,
le PDF de la facture SUIVANTE (autre client) devient la version 2 du MÊME document GED.

Routage `ventes_facture` actif. « Facturer » le devis du client A et rendre son PDF (archivé en GED) ; le Directeur
supprime la facture ; « Facturer » le devis du client B et rendre son PDF. `repro` = un même document GED porte les
versions des deux clients. (Le moteur PDF est remplacé par un rendu qui recopie le HTML.)"""
SONDE = {"constat": "C-APOD-030", "sha": "1a7cf659e",
         "attendu": "après suppression de FAC-…-0005 (client A) et réémission du numéro pour le client B : UN document GED, "
                    "2 versions, la version en vigueur = PDF du client B ; rien dans suppression.py ne touche la GED"}
import pathlib, runpy
from unittest import mock


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ged.models import Document, RoutageDocumentaire

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    RoutageDocumentaire.objects.get_or_create(company=s, source="ventes_facture", defaults={
        "chemin_gabarit": "Ventes/Factures/{annee}", "actif": True})
    p = O["produit"](s, stock=50)
    rendu = mock.patch("apps.ventes.utils.pdf._html_to_pdf", lambda html, *a, **k: b"%PDF-1.4 " + html.encode())
    pieces = []
    with O["stockage"](), rendu:
        for nom in ("Client A", "Client B"):
            d = O["devis"](s, directeur, O["client"](s, nom), lignes=[(p, 10, 1000)])
            with O["apres_commit"]():
                f = O["facturer"](api, d)
                pdf = api.get(B + "factures/%d/telecharger-pdf/" % f.pk)
            piece = {"client": nom, "reference": f.reference, "pdf": pdf.status_code,
                     "documents_ged": sorted(doc.pk for doc in Document.objects.filter(company=s)
                                             if (doc.custom_data or {}).get("routage_reference") == f.reference)}
            if nom == "Client A":
                piece["suppression"] = api.delete(B + "factures/%d/" % f.pk, passer=True).status_code
            pieces.append(piece)
    documents = [{"id": doc.pk, "nom": doc.nom, "versions": doc.versions.count()}
                 for doc in Document.objects.filter(company=s).order_by("pk")]
    partages = sorted(set(pieces[0]["documents_ged"]) & set(pieces[1]["documents_ged"]))
    melange = [x for x in documents if x["versions"] > 1 and x["id"] in pieces[1]["documents_ged"]]
    observe = {"methode": "facturer-complet, telecharger-pdf, DELETE, puis le client suivant (routes réelles)",
               "factures": pieces, "documents_ged": documents, "numero_repris":
               pieces[0]["reference"] == pieces[1]["reference"], "documents_communs_aux_deux_clients": partages}
    if pieces[0]["suppression"] >= 300 or not pieces[0]["documents_ged"] or len(documents) < 1:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": bool(melange), "observe": observe}

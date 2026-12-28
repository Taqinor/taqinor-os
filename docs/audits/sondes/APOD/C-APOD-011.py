# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable)
"""C-APOD-011 — la suppression d'une facture emporte un paiement que la suppression du paiement SEUL refuse pour tous.

Trois paiements que la route « supprimer le paiement » refuse au Directeur : réglé par un lien de paiement, débit d'un
mandat, encaissé au portail (avec son intention). Pour chacun, puis `DELETE factures/<id>/` avec « Passer outre ».
`repro` = le paiement seul est refusé mais la facture part avec lui."""
SONDE = {"constat": "C-APOD-011", "sha": "1a7cf659e",
         "attendu": "lien / mandat : blocage None alors que blocage_paiement refuse (écart de mécanisme) ; portail : "
                    "blocage refuse aussi (paiements_portail) ; lien et mandat inatteignables en production à ce sha"}
import datetime, pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.portail.models import PaiementFacturePortail
    from apps.ventes.models import Facture, MandatPaiement, Paiement, PaymentLink, TentativeDebitMandat

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    jour = datetime.date.today()
    observe, emportes = {"methode": "DELETE paiements/<id>/ puis DELETE factures/<id>/, routes réelles"}, []
    with O["stockage"]():
        for moyen in ("lien_de_paiement", "debit_de_mandat", "portail"):
            cli = O["client"](s)
            f = O["facture"](s, directeur, cli, 12000)
            pai = Paiement.objects.create(company=s, facture=f, montant=5000, date_paiement=jour, mode="virement",
                                          created_by=directeur)
            if moyen == "lien_de_paiement":
                PaymentLink.objects.create(company=s, facture=f, paiement=pai, montant=5000, statut="paye")
            elif moyen == "debit_de_mandat":
                mandat = MandatPaiement.objects.create(company=s, client=cli, token="jeton-factice")
                TentativeDebitMandat.objects.create(company=s, mandat=mandat, periode="2026-12", statut="reussi",
                                                    paiement=pai)
            else:  # `portail.services` pose l'intention ET la note du paiement
                pai.note = "Paiement encaissé au portail client"
                pai.save(update_fields=["note"])
                PaiementFacturePortail.objects.create(company=s, facture=f, montant=5000, methode="virement",
                                                      statut="paye")
            seul = api.delete(B + "paiements/%d/" % pai.pk, passer=True)
            avec = api.delete(B + "factures/%d/" % f.pk, passer=True)
            parti = not Paiement.objects.filter(pk=pai.pk).exists()
            observe[moyen] = {"paiement_seul": seul.status_code, "facture": O["corps"](avec), "paiement_emporte": parti,
                              "facture_supprimee": not Facture.objects.filter(pk=f.pk).exists()}
            if seul.status_code >= 300 and parti:
                emportes.append(moyen)
    observe["paiements_emportes_avec_la_facture"] = emportes
    return {"repro": bool(emportes), "observe": observe}

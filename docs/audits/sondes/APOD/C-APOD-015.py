# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable)
"""C-APOD-015 — supprimer une facture efface en cascade RAS, abandons, promesses et quittances sans les annoncer ni
les journaliser.

Une facture portant une retenue à la source de 1 200, un abandon de créance de 500, une promesse de paiement et un
paiement à quittance REC-0007. Le Directeur demande la suppression (l'effet annoncé est relevé), puis confirme avec
« Passer outre » (le journal d'audit est relu). `repro` = l'effet annoncé ou le journal tait l'un des quatre."""
SONDE = {"constat": "C-APOD-015", "sha": "1a7cf659e",
         "attendu": "effet et changements ne nomment ni la retenue, ni l'abandon, ni la promesse, ni la quittance REC-0007 "
                    "(seulement « 1 paiement (…) ») ; effet_paiement nomme retenue et quittance ; les trois FK sont CASCADE"}
import datetime, pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import AbandonCreance, Facture, Paiement, PromessePaiement, RetenueSubie

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    jour = datetime.date.today()
    f = O["facture"](s, directeur, O["client"](s), 12000)
    Paiement.objects.create(company=s, facture=f, montant=5000, date_paiement=jour, mode="virement",
                            numero_recu="REC-0007", created_by=directeur)
    RetenueSubie.objects.create(company=s, facture=f, base=12000, taux=10, montant=1200, created_by=directeur)
    AbandonCreance.objects.create(company=s, facture=f, montant=500, motif="geste commercial", date_abandon=jour)
    PromessePaiement.objects.create(company=s, facture=f, montant_promis=2000, date_promise=jour)
    url = B + "factures/%d/" % f.pk
    with O["stockage"]():
        demande = api.delete(url)
        effet = str(getattr(demande, "data", None) and demande.data.get("passe_outre_effet") or "")
        suppression = api.delete(url, passer=True)
    lignes = " ".join(O["journal"]())
    attendus = {"retenue": "retenue", "abandon": "abandon", "promesse": "promesse", "quittance": "REC-0007"}
    tus_effet = [n for n, mot in attendus.items() if mot.lower() not in effet.lower()]
    tus_journal = [n for n, mot in attendus.items() if mot.lower() not in lignes.lower()]
    observe = {"methode": "DELETE factures/<id>/ sans puis avec « Passer outre » (route réelle)",
               "sans_en_tete": demande.status_code, "effet_annonce": effet, "suppression": O["corps"](suppression),
               "facture_supprimee": not Facture.objects.filter(pk=f.pk).exists(),
               "tus_par_l_effet": tus_effet, "tus_par_le_journal": tus_journal}
    if not observe["facture_supprimee"]:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": bool(tus_effet or tus_journal), "observe": observe}

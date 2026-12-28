# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-006 — le passe-outre ENTETE (PATCH /ventes/devis/<id>/ d'un devis ACCEPTÉ) rend `echeancier` écrivable sans la
règle des tranches déjà facturées : une tranche facturée change de valeur, ce que la route dédiée refuse à tous (409
`tranche_facturee`).

Devis accepté 30 % / 70 %, acompte facturé par `generer-facture`, puis le MÊME corps 50 % / 50 % : en `PUT echeancier`
(route dédiée), en PATCH sans en-tête, en PATCH avec « Passer outre ». `repro` = le PATCH passe et l'échéancier stocké
contredit la facture émise."""
SONDE = {"constat": "C-APOD-006", "sha": "1a7cf659e",
         "attendu": "PATCH {echeancier: acompte 50 % / solde 50 %} avec l'en-tête sur un accepté dont l'acompte 30 % est "
                    "facturé : gardes + validation passent, l'échéancier stocké dit 50 % ; la route dédiée lève "
                    "tranche_facturee ; _exiger_couvertes_inchangees n'est appelée que par controler_echeancier_vente"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import Devis, Facture

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50)

    def echeancier(acompte):
        return [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": acompte, "unite": "pct"},
                {"type": "solde", "libelle": "Solde", "pct_or_montant": 100 - acompte, "unite": "pct"}]

    d = O["devis"](s, directeur, lignes=[(p, 10, 1000)], echeancier=echeancier(30))
    url = B + "devis/%d/" % d.pk
    with O["stockage"]():
        facturation = api.post(url + "generer-facture/")
        dediee = api.put(url + "echeancier/", {"tranches": echeancier(50)}, passer=True)
        sans = api.patch(url, {"echeancier": echeancier(50)})
        avec = api.patch(url, {"echeancier": echeancier(50)}, passer=True)
    emises = list(Facture.objects.filter(company=s).exclude(statut__in=["brouillon", "annulee"]))
    stocke = Devis.objects.get(pk=d.pk).echeancier
    observe = {"methode": "generer-facture, puis PUT echeancier et PATCH réels",
               "facturation": O["corps"](facturation)["code"], "acompte_facture_ttc": [str(f.total_ttc) for f in emises],
               "PUT_echeancier_meme_corps": O["corps"](dediee), "PATCH_sans_entete": O["corps"](sans)["code"],
               "PATCH_avec_entete": O["corps"](avec), "echeancier_stocke": stocke}
    if len(emises) != 1:
        raise AssertionError("scénario non monté : %s" % observe)
    repro = avec.status_code < 300 and float(stocke[0]["pct_or_montant"]) != 30
    return {"repro": repro, "observe": observe}

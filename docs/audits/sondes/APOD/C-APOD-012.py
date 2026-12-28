# flake8: noqa  (sonde APOD « remise en brouillon d'une facture payée » : vraies routes, base jetable)
"""C-APOD-012 — une facture payée remise en brouillon (passe-outre) puis baissée sous le payé perd le trop-perçu.

Devis de 10 × 1 000 HT « Facturé » et payé en entier (12 000 TTC) ; le Directeur la remet en brouillon ; la quantité
passe à 5 (6 000 TTC) ; on ré-émet comme le ferait l'équipe, sans « Passer outre », puis, si c'est refusé, le
Directeur avec. `repro` = la facture est ré-émise en ayant reçu plus que son total et l'écart n'est crédité nulle part
(aucune avance du client)."""
SONDE = {"constat": "C-APOD-012", "sha": "1a7cf659e",
         "attendu": "édition du brouillon acceptée (montant + lignes) ; réémise : statut payée, reste dû 0, payé 10 000 > "
                    "facturé 6 000, aucune avance créée ; relevé client lit montant_du (borné à 0) : les 4 000 disparaissent"}
import datetime, pathlib, runpy
from decimal import Decimal


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import Facture, Paiement

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    equipe = O["Api"](O["utilisateur"](s, "responsable"))
    p = O["produit"](s, stock=50)
    d = O["devis"](s, directeur, lignes=[(p, 10, 1000)])
    with O["stockage"]():
        f = O["facturer"](api, d, [{"montant": "12000", "date_paiement": str(datetime.date.today()),
                                    "mode_paiement": "virement"}])
        remise = api.post(B + "factures/%d/remettre-brouillon/" % f.pk, passer=True)
        ligne = f.lignes.get()
        baisse = equipe.patch(B + "factures-lignes/%d/" % ligne.pk, {"quantite": "5"})
        if baisse.status_code >= 300:
            baisse = api.patch(B + "factures-lignes/%d/" % ligne.pk, {"quantite": "5"}, passer=True)
        reemission = equipe.post(B + "factures/%d/emettre/" % f.pk)
        par_le_directeur = None
        if reemission.status_code >= 300:
            par_le_directeur = api.post(B + "factures/%d/emettre/" % f.pk, passer=True)
    f = Facture.objects.get(pk=f.pk)
    paye = sum((x.montant for x in f.paiements.all()), Decimal("0"))
    avances = sum((x.montant for x in Paiement.objects.filter(company=s, facture__isnull=True)), Decimal("0"))
    trop = paye - f.total_ttc
    observe = {"methode": "remettre-brouillon, ligne modifiée, emettre (routes réelles)",
               "remise_en_brouillon": remise.status_code, "ligne": baisse.status_code,
               "reemission_equipe": O["corps"](reemission),
               "reemission_directeur": par_le_directeur and O["corps"](par_le_directeur), "statut": f.statut,
               "total_ttc": str(f.total_ttc), "paye_sur_la_facture": str(paye), "du": str(f.montant_du),
               "avances_du_client": str(avances)}
    if remise.status_code >= 300 or baisse.status_code >= 300:
        raise RuntimeError("scénario non posé : %s" % observe)
    perdu = f.statut != Facture.Statut.BROUILLON and trop > Decimal("0.01") and avances < trop
    return {"repro": bool(perdu), "observe": observe}

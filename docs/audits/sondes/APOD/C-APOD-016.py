# flake8: noqa  (sonde APOD « supprimer une facture » : vraies routes, base jetable)
"""C-APOD-016 — supprimer une facture émise AVEC ses paiements (passe-outre) n'exige pas le droit `encaisser`, alors
que supprimer un paiement seul l'exige du même Directeur (ADRG79).

Compte : un rôle qui passe outre (les deux écritures du droit : `journal_activite_voir` et `passe_outre_directeur`)
et porte les droits de vente, dont `ventes_supprimer`, mais PAS `encaisser`. Témoin : il supprime le paiement seul
(refus attendu). Puis la facture entière, paiement compris. `repro` = la facture part avec son paiement."""
SONDE = {"constat": "C-APOD-016", "sha": "1a7cf659e",
         "attendu": "gardes de destroy facture = PEUT_ANNULER + DroitDeLaGrille('ventes_supprimer'), sans encaisser ; "
                    "même compte refusé (motif encaisser) sur la suppression d'un paiement seul"}
import datetime, pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.ventes.models import Facture, Paiement

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    comptable_role = O["role"](s, "Comptable sans caisse", [
        "journal_activite_voir", "passe_outre_directeur", "users_voir", "ventes_voir", "ventes_creer",
        "ventes_modifier", "ventes_supprimer", "ventes_valider"])
    api = O["Api"](O["utilisateur"](s, "admin", role=comptable_role))
    f = O["facture"](s, directeur, O["client"](s), 12000)
    pai = Paiement.objects.create(company=s, facture=f, montant=5000, date_paiement=datetime.date.today(),
                                  mode="virement", created_by=directeur)
    with O["stockage"]():
        seul = api.delete(B + "paiements/%d/" % pai.pk, passer=True)
        entiere = api.delete(B + "factures/%d/" % f.pk, passer=True)
    supprimee = not Facture.objects.filter(pk=f.pk).exists()
    observe = {"methode": "DELETE paiements/<id>/ puis DELETE factures/<id>/ par un rôle sans encaisser",
               "paiement_seul": O["corps"](seul), "facture_entiere": O["corps"](entiere),
               "facture_supprimee": supprimee, "paiement_emporte": not Paiement.objects.filter(pk=pai.pk).exists()}
    if seul.status_code != 403:
        raise RuntimeError("témoin non posé (le paiement seul devait être refusé) : %s" % observe)
    return {"repro": supprimee, "observe": observe}

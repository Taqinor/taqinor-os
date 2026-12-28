# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-008 — `DevisViewSet.finalize_response` (et `LigneDevisViewSet.finalize_response`) appelle
`tracer_passe_outre_edition(request, status)` sans `rien_ecrit` : un geste franchi qui ne change RIEN écrit quand même
« Passe-outre du directeur : … » au journal et une note au fil du devis.

Quatre gestes qui renvoient les valeurs ACTUELLES, avec « Passer outre » : en-tête, remplacement des lignes et ligne
seule d'un devis accepté ; `PUT echeancier` identique d'un devis refusé. `repro` = le défaut ENTIER : un seul geste sans
changement qui écrit la trace suffit."""
SONDE = {"constat": "C-APOD-008", "sha": "1a7cf659e",
         "attendu": "geste sans changement : 1 ligne de journal (changes None) + 1 note au fil ; aucun appelant de vue ne "
                    "passe rien_ecrit ; avec rien_ecrit=True : 0"}
import datetime, pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.audit.models import AuditLog
    from apps.ventes.models import Devis, DevisActivity

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    p = O["produit"](s, stock=50)
    tranches = [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": 30, "unite": "pct"},
                {"type": "solde", "libelle": "Solde", "pct_or_montant": 70, "unite": "pct"}]

    def traces():
        journal = AuditLog.objects.filter(detail__startswith="Passe-outre").count()
        notes = sum(1 for a in DevisActivity.objects.filter(company=s)
                    if any("Passe-outre" in str(getattr(a, f.attname)) for f in a._meta.concrete_fields))
        return journal, notes

    def devis(**champs):
        d = O["devis"](s, directeur, lignes=[(p, 10, 1000)], **champs)
        return d, d.lignes.get(), B + "devis/%d/" % d.pk

    def entete():
        d, _, url = devis()
        return d, lambda: api.patch(url, {"taux_tva": "20.00"}, passer=True)

    def lignes():
        # Les lignes sont d'abord écrites par la ROUTE (brouillon), puis le devis passe accepté : des lignes posées à
        # l'ORM n'ont pas les champs que le serveur dérive (`role_devis`), et le renvoi ne serait pas identique.
        d, ligne, url = devis(statut="brouillon")

        def renvoi(passer):
            return api.post(url + "replace-lines/", {"lignes": [
                {"produit": p.pk, "designation": ligne.designation, "quantite": "10.00", "prix_unitaire": "1000.00",
                 "remise": "0.00", "taux_tva": "20.00"}]}, passer=passer)

        renvoi(False)
        Devis.objects.filter(pk=d.pk).update(statut="accepte", date_acceptation=datetime.date.today(),
                                             accepte_par_nom="M. Client")
        return d, lambda: renvoi(True)

    def une_ligne():
        d, ligne, _ = devis()
        return d, lambda: api.patch(B + "devis-lignes/%d/" % ligne.pk, {"quantite": "10.00"}, passer=True)

    def echeancier():
        d, _, url = devis(statut="refuse", echeancier=tranches)
        return d, lambda: api.put(url + "echeancier/", {"tranches": tranches}, passer=True)

    observe, fautifs = {"methode": "quatre gestes réels sans changement, journal et fil comptés"}, []
    with O["stockage"]():
        for nom, fabrique in (("entete", entete), ("replace_lines", lignes), ("ligne_seule", une_ligne),
                              ("echeancier_identique_devis_refuse", echeancier)):
            d, geste = fabrique()
            ttc_avant, avant = Devis.objects.get(pk=d.pk).total_ttc, traces()
            reponse = geste()
            apres = traces()
            essai = {"reponse": reponse.status_code, "lignes_journal": apres[0] - avant[0],
                     "notes_fil": apres[1] - avant[1], "ttc_inchange": Devis.objects.get(pk=d.pk).total_ttc == ttc_avant}
            if reponse.status_code >= 300:
                essai["corps"] = O["corps"](reponse)["corps"]
            elif essai["lignes_journal"] or essai["notes_fil"]:
                fautifs.append(nom)
            observe[nom] = essai
    observe["gestes_sans_changement_qui_ecrivent_la_trace"] = fautifs
    return {"repro": bool(fautifs), "observe": observe}

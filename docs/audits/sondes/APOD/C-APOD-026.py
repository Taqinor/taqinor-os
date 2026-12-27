# flake8: noqa  (sonde APOD « chantier clôturé changé de client » : vraie route, base jetable, stockage mémoire)
"""C-APOD-026 — le Directeur change le client (A → B) d'un chantier CLÔTURÉ : le PV de réception signé par A et le bon
de livraison passent au portail de B, alors que le PV de réception définitive et les PDF des actes contractuels restent
partagés avec A seul. L'effet annoncé avant le oui ne dit que « client : A → B ».

Chantier clôturé de A : PV, bon de livraison, PV définitif et un acte signé (fr, ar), tous lus par A. Changement de
client par le Directeur (route réelle), sans puis avec « Passer outre ». `repro` = après coup les documents du chantier
sont répartis entre les deux clients, ou l'effet annoncé ne dit rien de ce que A a sur son portail."""
SONDE = {"constat": "C-APOD-026", "sha": "1a7cf659e",
         "attendu": "après passe-outre : PV + BL partagés à B seul ; PV définitif et actes contractuels toujours à A ; "
                    "effet = « client : A → B » sans un mot des documents"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from apps.documents import builders as B_

    s = O["societe"]()
    api = O["Api"](O["utilisateur"](s, "admin"))
    a, b = O["client"](s, "Client A"), O["client"](s, "Client B")
    with O["stockage"]():
        cht = O["chantier"](s, a, cloture_verrouillee=True)
        documents = {}
        for nom, source in (("PV de réception", B_.SOURCE_PV_RECEPTION), ("Bon de livraison", B_.SOURCE_BON_LIVRAISON),
                            ("PV de réception définitive", B_.SOURCE_PV_RECEPTION_DEFINITIVE)):
            documents[nom] = O["deposer_ged"](s, source, cht.pk, nom)
            B_._partager_au_client_portail(cht, source)
        documents.update(O["acte_signe"](cht, a)[1])
        avant = {n: O["lecteurs"](d) for n, d in documents.items()}
        if any(v != {a.pk} for v in avant.values()):
            raise RuntimeError("partages de départ non posés : %s" % avant)
        url = "/api/django/installations/chantiers/%d/" % cht.pk
        demande = api.patch(url, {"client": b.pk})
        effet = str(getattr(demande, "data", None) and demande.data.get("passe_outre_effet") or "")
        changement = api.patch(url, {"client": b.pk}, passer=True)
    cht.refresh_from_db()
    apres = {n: O["lecteurs"](d) for n, d in documents.items()}
    encore_a = sorted(n for n, v in apres.items() if a.pk in v)
    chez_b = sorted(n for n, v in apres.items() if b.pk in v)
    muet = "portail" not in effet.lower()
    observe = {"methode": "PATCH chantiers/<id>/ {client} sans puis avec « Passer outre » (route réelle)",
               "sans_en_tete": demande.status_code, "effet_annonce": effet, "changement": changement.status_code,
               "client_du_chantier_est_B": cht.client_id == b.pk, "encore_lus_par_A": encore_a, "lus_par_B": chez_b,
               "effet_muet_sur_le_portail": muet}
    if changement.status_code >= 300 or cht.client_id != b.pk:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": bool(encore_a and chez_b) or muet, "observe": observe}

# flake8: noqa  (sonde APOD « rouvrir un acte signé » : vraie route, base jetable, stockage mémoire)
"""C-APOD-029 — rouvrir un acte SIGNÉ par passe-outre retire son PDF (français et arabe) du portail du client : le
client perd la lecture de l'acte qu'il a signé. L'effet relu par le Directeur avant son oui dit seulement « la version
signée et sa preuve restent conservées », sans un mot du portail.

Acte signé, PDF fr et ar lus par le client. `rouvrir` par le Directeur (route réelle), sans puis avec « Passer outre ».
`repro` = le client perd la lecture sans que l'effet annoncé l'ait dit."""
SONDE = {"constat": "C-APOD-029", "sha": "1a7cf659e",
         "attendu": "acte signé rouvert : statut brouillon, version+1, preuve archivée, partages portail fr/ar retirés ; "
                    "effet annoncé sans mention du portail"}
import pathlib, runpy


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))

    s = O["societe"]()
    api = O["Api"](O["utilisateur"](s, "admin"))
    a = O["client"](s, "Client A")
    with O["stockage"]():
        acte, documents = O["acte_signe"](O["chantier"](s, a), a)
        avant = sorted(n for n, d in documents.items() if a.pk in O["lecteurs"](d))
        url = "/api/django/documents/actes/%d/rouvrir/" % acte.pk
        demande = api.post(url)
        effet = str(getattr(demande, "data", None) and demande.data.get("passe_outre_effet") or "")
        reouverture = api.post(url, passer=True)
    acte.refresh_from_db()
    apres = sorted(n for n, d in documents.items() if a.pk in O["lecteurs"](d))
    perdus = sorted(set(avant) - set(apres))
    observe = {"methode": "POST actes/<id>/rouvrir/ sans puis avec « Passer outre » (route réelle)",
               "sans_en_tete": demande.status_code, "effet_annonce": effet, "reouverture": O["corps"](reouverture),
               "statut_apres": acte.statut, "version_apres": acte.version, "lus_par_le_client_avant": avant,
               "lus_par_le_client_apres": apres}
    if len(avant) != 2 or acte.statut != "brouillon":
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": bool(perdus) and "portail" not in effet.lower(), "observe": observe}

# flake8: noqa  (sonde APOD « remise en brouillon d'une facture envoyée » : vraies routes, base jetable, stockage mémoire)
"""C-APOD-019 — une facture déjà envoyée au client, remise en brouillon par le Directeur puis corrigée, est re-rendue
sous le MÊME numéro et la MÊME clé de stockage `factures/<société>/<référence>.pdf` : ce fichier (celui que l'e-mail a
joint) est écrasé, et `EmailLog` ne garde que son nom.

« Facturer », `envoyer-email` (la pièce jointe est relevée), remise en brouillon, quantité 10 → 9, ré-émission, nouveau
rendu. Le moteur PDF est remplacé par un rendu qui recopie le HTML (les octets disent donc le contenu). `repro` = dans
le stockage des PDF, plus aucun objet ne porte les octets envoyés (la GED, routage facultatif, n'est pas comptée)."""
SONDE = {"constat": "C-APOD-019", "sha": "1a7cf659e",
         "attendu": "même clé factures/<société>/<référence>.pdf avant/après : le fichier joint à l'e-mail est écrasé ; "
                    "EmailLog ne garde que le nom ; refus « déjà envoyée » franchissable par le Directeur ; la version "
                    "envoyée survit SEULEMENT en GED (v1, routage actif par défaut), la corrigée devient la v2"}
import pathlib, runpy
from unittest import mock


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from django.conf import settings
    from django.core import mail
    from apps.ventes.models import EmailLog

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    cli = O["client"](s)
    cli.email = "client@example.test"
    cli.save(update_fields=["email"])
    p = O["produit"](s, stock=50)
    d = O["devis"](s, directeur, cli, lignes=[(p, 10, 1000)])
    mail.outbox = getattr(mail, "outbox", [])
    rendu = mock.patch("apps.ventes.utils.pdf._html_to_pdf", lambda html, *a, **k: b"%PDF-1.4 " + html.encode())
    with O["stockage"]() as minio, rendu, O["apres_commit"]():
        f = O["facturer"](api, d)
        envoi = api.post(B + "factures/%d/envoyer-email/" % f.pk, {})
        if envoi.status_code >= 300 or not mail.outbox or not mail.outbox[-1].attachments:
            raise RuntimeError("envoi de départ non posé : %s" % O["corps"](envoi))
        piece = mail.outbox[-1].attachments[-1]
        envoye = piece[1] if isinstance(piece, tuple) else piece.get_payload(decode=True)
        envoye = envoye.encode() if isinstance(envoye, str) else bytes(envoye)
        remise = api.post(B + "factures/%d/remettre-brouillon/" % f.pk, passer=True)
        ligne = f.lignes.get()
        correction = api.patch(B + "factures-lignes/%d/" % ligne.pk, {"quantite": "9"}, passer=True)
        reemission = api.post(B + "factures/%d/emettre/" % f.pk, passer=True)
        rerendu = api.get(B + "factures/%d/telecharger-pdf/" % f.pk)
    f.refresh_from_db()
    pdfs = {cle: octets for (seau, cle), octets in minio.objets.items() if seau == settings.MINIO_BUCKET_PDF}
    gardent = sorted(cle for cle, octets in pdfs.items() if bytes(octets) == envoye)
    courant = bytes(pdfs.get(f.fichier_pdf, b""))
    log = EmailLog.objects.filter(facture=f).first()
    observe = {"methode": "facturer-complet, envoyer-email, remettre-brouillon, emettre, telecharger-pdf",
               "envoi": envoi.status_code, "remise_en_brouillon": remise.status_code,
               "correction": correction.status_code, "reemission": reemission.status_code,
               "nouveau_rendu": rerendu.status_code, "cle_courante": f.fichier_pdf, "cles_pdf": sorted(pdfs),
               "cles_qui_gardent_la_version_envoyee": gardent, "piece_jointe_du_log": log and log.piece_jointe,
               "version_courante_differe": courant != envoye}
    if remise.status_code >= 300 or correction.status_code >= 300 or reemission.status_code >= 300 or courant == envoye:
        raise RuntimeError("scénario non posé : %s" % observe)
    return {"repro": not gardent, "observe": observe}

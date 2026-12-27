# flake8: noqa  (sonde APOD « passe-outre du directeur » : vraies routes, base jetable)
"""C-APOD-017 — passe-outre ÉCHÉANCIER d'un devis ACTIF refusé / expiré (PUT /ventes/devis/<id>/echeancier/) :
l'échéancier est écrit et COMMITÉ ; la seule trace du passe-outre (journal + note au fil) est écrite APRÈS, à la réponse,
dans un try/except qui avale tout. Un journal en panne laisse donc un échéancier modifié sans aucune ligne.

Devis refusé, `PUT echeancier` avec « Passer outre » pendant que l'enregistreur du journal
(`core.audit_registry.record`) lève. `repro` = l'échéancier est changé et il n'existe ni ligne de journal ni note. Un
contrôle sans panne vérifie que la trace s'écrit ; une seconde mesure (observée, non jugée) coupe la table du journal
sous le vrai enregistreur, qui avale ses propres erreurs."""
SONDE = {"constat": "C-APOD-017", "sha": "1a7cf659e",
         "attendu": "devis expiré : écriture commitée, puis journal en panne → 0 ligne de journal, 0 note, réponse 200, "
                    "échéancier changé ; ATOMIC_REQUESTS absent des settings"}
import pathlib, runpy
from unittest import mock


def sonde(ctx=None):
    O = runpy.run_path(str(pathlib.Path(__file__).with_name("_apod.py")))
    from django.db import DatabaseError
    from apps.audit.models import AuditLog
    from apps.ventes.models import Devis, DevisActivity

    B = O["BASE"]
    s = O["societe"]()
    directeur = O["utilisateur"](s, "admin")
    api = O["Api"](directeur)
    api.client.raise_request_exception = False
    p = O["produit"](s, stock=50)

    def echeancier(acompte):
        return [{"type": "acompte", "libelle": "Acompte", "pct_or_montant": acompte, "unite": "pct"},
                {"type": "solde", "libelle": "Solde", "pct_or_montant": 100 - acompte, "unite": "pct"}]

    def essai(panne):
        d = O["devis"](s, directeur, statut="refuse", lignes=[(p, 10, 1000)], echeancier=echeancier(30))
        avant = AuditLog.objects.filter(detail__startswith="Passe-outre").count()
        with panne:
            reponse = api.put(B + "devis/%d/echeancier/" % d.pk, {"tranches": echeancier(40)}, passer=True)
        notes = sum(1 for a in DevisActivity.objects.filter(devis=d)
                    if any("Passe-outre" in str(getattr(a, f.attname)) for f in a._meta.concrete_fields))
        return {"reponse": reponse.status_code,
                "acompte_stocke": float(Devis.objects.get(pk=d.pk).echeancier[0]["pct_or_montant"]),
                "lignes_journal": AuditLog.objects.filter(detail__startswith="Passe-outre").count() - avant,
                "notes_fil": notes}

    def rien():
        return mock.patch.dict({}, {})

    temoin = essai(rien())
    panne = essai(mock.patch("core.audit_registry.record", side_effect=DatabaseError("journal indisponible")))
    table = essai(mock.patch.object(AuditLog, "save", side_effect=DatabaseError("table du journal indisponible")))
    observe = {"methode": "PUT réel, enregistreur du journal en panne", "temoin_sans_panne": temoin,
               "enregistreur_en_panne": panne, "table_du_journal_en_panne (observé, non jugé)": table}
    if temoin["acompte_stocke"] != 40 or not (temoin["lignes_journal"] and temoin["notes_fil"]):
        raise AssertionError("scénario non monté : %s" % observe)
    repro = panne["acompte_stocke"] == 40 and not panne["lignes_journal"] and not panne["notes_fil"]
    return {"repro": repro, "observe": observe}

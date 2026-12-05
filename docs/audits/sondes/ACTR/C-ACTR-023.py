# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-023 — signature « sur papier » : date sans borne basse ; sur le PV de réception elle devient le départ des
garanties imprimées au quitus/certificat.
Exécute les VRAIES `marquer_signe_papier`, `_garde_signature`, `_poser_signature` (contrats/services.py), la VRAIE
méthode `Lecture.date_reception_signee` (contrats/contenu.py, extraite de sa classe, `self` bouchonné), les VRAIES
`_bloc_paiement` (branche quitus), `_finaliser`, `_completer_cles_garanties`, `_dater_garanties`, `ajouter_mois`, `_iso`
(contenu.py) et `_date` (gabarits.py), chargées par `ast`. Scénario : PV REC émis le 05/12/2026, l'agent tape 2025-12-05
(faute d'année) au « Marquer signé ». Mutant : refus d'une date antérieure à `emis_le` → repro False."""
SONDE = {"constat": "C-ACTR-023", "sha": "ce5238539",
         "attendu": "date du 05/12/2025 acceptée pour un PV émis le 05/12/2026 ; le quitus date la fin d'une garantie "
                    "de 24 mois au 2027-12-05 au lieu du 2028-12-05 (un an trop tôt, imprimé au client)"}
import ast, base64, binascii, contextlib, hashlib, importlib.util, json, pathlib, sys, types
from datetime import datetime, date, time, timedelta, timezone as tz
RACINE = pathlib.Path(__file__).resolve().parents[4]
CONTRATS = RACINE / "backend/django_core/apps/documents/contrats"


def _types():
    spec = importlib.util.spec_from_file_location("actr_types", CONTRATS / "types.py")
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod


def _charger(fichier, noms, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    garde = [n for n in arbre.body
             if (isinstance(n, (ast.FunctionDef, ast.ClassDef)) and n.name in noms)
             or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") in noms for t in n.targets))]
    exec(compile(ast.Module(garde, []), str(fichier), "exec"), ns)
    return ns


def _methode(fichier, classe, nom, ns):
    arbre = ast.parse(fichier.read_text(encoding="utf-8"))
    for c in arbre.body:
        if isinstance(c, ast.ClassDef) and c.name == classe:
            f = next(n for n in c.body if isinstance(n, ast.FunctionDef) and n.name == nom)
            exec(compile(ast.Module([f], []), str(fichier), "exec"), ns)
            return ns[nom]


def sonde():
    sys.dont_write_bytecode = True
    T = _types()
    maintenant = datetime(2026, 12, 5, 15, 0, tzinfo=tz.utc)
    horloge = types.SimpleNamespace(now=lambda: maintenant, localtime=lambda d: d, localdate=lambda: date(2026, 12, 5),
                                    make_aware=lambda d: d.replace(tzinfo=tz.utc))
    GA = _charger(CONTRATS / "gabarits.py", {"_date"}, {"date": date})
    KN = _charger(CONTRATS / "contenu.py", {"_iso", "ajouter_mois", "_dater_garanties", "_completer_cles_garanties",
                                           "_finaliser", "_bloc_paiement"},
                  {"T": T, "_date": GA["_date"], "date": date, "timedelta": timedelta, "timezone": horloge})
    SV = _charger(CONTRATS / "services.py", {"ErreurActe", "_json_canonique", "empreinte", "_valider_nom",
                                             "_garde_chantier", "_garde_signature", "_MENTIONS_DE_SIGNATURE",
                                             "_poser_signature", "marquer_signe_papier"},
                  {"T": T, "json": json, "hashlib": hashlib, "timezone": horloge, "datetime": datetime, "time": time,
                   "G": types.SimpleNamespace(_date=GA["_date"]),
                   "transaction": types.SimpleNamespace(atomic=contextlib.nullcontext)})
    chantier = types.SimpleNamespace(annule=False, date_reception=None)
    rec = types.SimpleNamespace(pk=7, type=T.RECEPTION, statut=T.EMIS, version=1, chantier=chantier, preuve=None,
                                emis_le=maintenant, contenu={"version": 1, "type": T.RECEPTION}, contenu_ar=None)
    rec.save = lambda update_fields: None
    SV["_verrouiller"] = lambda a: rec
    SV["deposer_pdfs"] = lambda a, u=None: []
    try:
        SV["marquer_signe_papier"](rec, signataire_nom="Client", signe_le="2025-12-05", user=None)
        accepte = True
    except SV["ErreurActe"] as exc:
        accepte = exc.code
    # Lecture.date_reception_signee (réelle) sur l'acte REC signé
    ns = {"T": T, "_date": GA["_date"], "timezone": horloge}
    methode = _methode(CONTRATS / "contenu.py", "Lecture", "date_reception_signee", ns)
    lecture = types.SimpleNamespace(_acte=lambda t: rec if t == T.RECEPTION else None, _une_fois=lambda cle, f: f())
    depart = methode(lecture)
    # Le quitus : _bloc_paiement (branche clôture) pose reception.date, _finaliser date les garanties.
    quitus = {"type": T.CLOTURE, "garanties": [{"cle": "installation", "duree_mois": 24}]}
    KN["_bloc_paiement"](quitus, {}, "", "fr", chantier, depart)
    KN["_finaliser"](quitus)
    fin = quitus["garanties"][0]["fin"]
    fin_attendue = KN["_iso"](KN["ajouter_mois"](date(2026, 12, 5), 24))
    mutant = "refus" if date(2025, 12, 5) < rec.emis_le.date() else "accepté"
    repro = accepte is True and str(depart) == "2025-12-05" and fin == "2027-12-05" and fin != fin_attendue and mutant == "refus"
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "services.marquer_signe_papier ; contenu.Lecture.date_reception_signee, "
                                         "_bloc_paiement, _finaliser, _dater_garanties",
        "emis_le": rec.emis_le.isoformat(), "date_tapee": "2025-12-05", "acceptee": accepte,
        "signe_le_imprime": rec.contenu["signatures"]["client"]["signe_le"], "depart_des_garanties": str(depart),
        "quitus_reception_date": quitus["reception"]["date"], "fin_garantie_24_mois_imprimee": fin,
        "fin_si_signe_a_l_emission": fin_attendue, "mutant_borne_basse_emis_le": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

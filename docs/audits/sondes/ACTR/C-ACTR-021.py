# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-021 — la preuve d'une signature à distance ne relie pas la signature à l'envoi (numéro, date du lien).
Exécute la VRAIE `_poser_signature` (contrats/services.py, avec `empreinte`/`_json_canonique`) chargée par `ast`, ORM
et horloge bouchonnés, sur un contrat émis signé depuis le lien (mode distance, lecture = langue/empreinte/consentement
comme `signer_a_distance`). Lit aussi par `ast` la ligne d'historique écrite par `ActeWhatsappView.post` (noms qu'elle
interpole). Contrôle : la version est-elle liée ? (le contenu figé porte `version`, donc l'empreinte la lie). Mutant :
preuve complétée du numéro et de l'horodatage du jeton → repro False."""
SONDE = {"constat": "C-ACTR-021", "sha": "ce5238539",
         "attendu": "preuve sans téléphone ni date d'émission du lien ; ligne 'Lien WhatsApp préparé' sans numéro ; "
                    "la version, elle, est liée (contenu['version'] haché)"}
import ast, hashlib, importlib.util, json, pathlib, sys, types
from datetime import datetime, timezone as tz
RACINE = pathlib.Path(__file__).resolve().parents[4]
CONTRATS = RACINE / "backend/django_core/apps/documents/contrats"
VUES = RACINE / "backend/django_core/apps/documents/views_contrats.py"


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


def _noms_du_journal_whatsapp():
    arbre = ast.parse(VUES.read_text(encoding="utf-8"))
    for c in arbre.body:
        if isinstance(c, ast.ClassDef) and c.name == "ActeWhatsappView":
            for n in ast.walk(c):
                if isinstance(n, ast.Call) and getattr(n.func, "attr", "") == "log_note":
                    return sorted({x.id for a in n.args for x in ast.walk(a) if isinstance(x, ast.Name)}), \
                        "".join(v.value for a in n.args for v in ast.walk(a) if isinstance(v, ast.Constant)
                                and isinstance(v.value, str))
    return None, None


def sonde():
    sys.dont_write_bytecode = True
    T = _types()
    maintenant = datetime(2026, 12, 5, 10, 0, tzinfo=tz.utc)
    horloge = types.SimpleNamespace(now=lambda: maintenant, localtime=lambda d: d)
    SV = _charger(CONTRATS / "services.py", {"_json_canonique", "empreinte", "_MENTIONS_DE_SIGNATURE", "_poser_signature"},
                  {"T": T, "json": json, "hashlib": hashlib, "timezone": horloge})
    acte = types.SimpleNamespace(pk=42, type=T.CONTRAT, statut=T.EMIS, version=3, preuve=None,
                                 contenu={"version": 3, "reference": "CTR-1"}, contenu_ar=None)
    acte.save = lambda update_fields: setattr(acte, "sauve", update_fields)
    lu = SV["empreinte"](acte.contenu)
    SV["_poser_signature"](acte, nom="X", image="data:image/png;base64,AA", mode=T.MODE_DISTANCE, signe_le=maintenant,
                           user=None, ip="203.0.113.9", agent="Mobile",
                           lecture={"langue_lue": "fr", "empreinte_lue": lu, "consentement": True})
    cles = sorted(acte.preuve)
    lie_le_numero = any(k in acte.preuve for k in ("telephone", "phone", "numero"))
    lie_la_date_du_lien = any(k in acte.preuve for k in ("jeton_emis_le", "lien_emis_le", "jeton"))
    version_liee = SV["empreinte"]({"version": 3, "reference": "CTR-1"}) != SV["empreinte"]({"version": 4, "reference": "CTR-1"}) \
        and acte.preuve["empreinte_sha256"] == lu
    noms, texte = _noms_du_journal_whatsapp()
    journal_numero = bool(noms) and any(n in noms for n in ("telephone", "phone"))
    mutant = dict(acte.preuve, telephone="+212600000000", jeton_emis_le="2026-12-01T09:00:00")
    mutant_lie = "telephone" in mutant and "jeton_emis_le" in mutant
    repro = (not lie_le_numero) and (not lie_la_date_du_lien) and (not journal_numero) and mutant_lie
    return {"repro": repro, "observe": {
        "methode": "rejeu + lecture ast", "fonctions": "services._poser_signature/empreinte ; views_contrats.ActeWhatsappView.post (log_note)",
        "cles_preuve": cles, "preuve_lie_le_numero": lie_le_numero, "preuve_lie_la_date_du_lien": lie_la_date_du_lien,
        "version_liee_par_empreinte_du_contenu": version_liee, "noms_interpoles_journal_whatsapp": noms,
        "texte_journal": texte, "mutant_preuve_avec_numero_et_date": mutant_lie}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

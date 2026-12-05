# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-022 — signature sur place (et sur papier) : aucune version ni empreinte du document montré au client ;
une régénération entre l'aperçu et le clic fait signer une version que le client n'a pas lue.
Exécute les VRAIES `signer_sur_place`, `marquer_signe_papier`, `_garde_signature`, `_garde_chantier`, `_valider_trace`,
`_valider_nom`, `_poser_signature`, `empreinte` (contrats/services.py) chargées par `ast` ; `_verrouiller` (relecture en
base) bouchonné pour rendre l'acte tel qu'il est en base APRÈS la régénération d'un collègue (v2). Mutant : la
signature sur place reçoit l'empreinte de l'aperçu et la compare au contenu verrouillé (comme `_garde_distance`) → 409
`document_modifie`, repro False."""
SONDE = {"constat": "C-ACTR-022", "sha": "ce5238539",
         "attendu": "signer_sur_place/marquer_signe_papier n'acceptent ni version ni empreinte ; la signature tracée "
                    "devant l'aperçu v1 est posée sur v2 et la preuve garde l'empreinte de v2"}
import ast, base64, binascii, contextlib, hashlib, importlib.util, inspect, json, pathlib, struct, sys, types, zlib
from datetime import datetime, date, time, timezone as tz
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


def _png(l=60, h=20, alpha=255):
    brut = b"".join(b"\x00" + bytes([0, 0, 0, alpha]) * l for _ in range(h))
    def bloc(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    octets = b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", l, h, 8, 6, 0, 0, 0)) \
        + bloc(b"IDAT", zlib.compress(brut)) + bloc(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(octets).decode()


def sonde():
    sys.dont_write_bytecode = True
    T = _types()
    maintenant = datetime(2026, 12, 5, 10, 0, tzinfo=tz.utc)
    horloge = types.SimpleNamespace(now=lambda: maintenant, localtime=lambda d: d, localdate=lambda: date(2026, 12, 5),
                                    make_aware=lambda d: d.replace(tzinfo=tz.utc))
    G = types.SimpleNamespace(_date=lambda v: date.fromisoformat(v))
    chantier = types.SimpleNamespace(annule=False)
    en_base = types.SimpleNamespace(pk=42, type=T.CONTRAT, statut=T.EMIS, version=1, chantier=chantier, preuve=None,
                                    contenu={"version": 1, "prix_ttc": "100 000"}, contenu_ar=None)
    en_base.save = lambda update_fields: None
    ns = {"T": T, "json": json, "hashlib": hashlib, "base64": base64, "binascii": binascii, "timezone": horloge,
          "G": G, "datetime": datetime, "time": time,
          "transaction": types.SimpleNamespace(atomic=contextlib.nullcontext)}
    SV = _charger(CONTRATS / "services.py", {
        "TAILLE_MAX_SIGNATURE", "COTE_MAX_SIGNATURE", "PIXELS_MAX_SIGNATURE", "PREFIXE_SIGNATURE", "ErreurActe",
        "_json_canonique", "empreinte", "_valider_trace", "_dimensions_png", "_valider_nom", "_garde_chantier",
        "_garde_signature", "_MENTIONS_DE_SIGNATURE", "_poser_signature", "signer_sur_place", "marquer_signe_papier",
        "_garde_distance"}, ns)
    ns["_verrouiller"] = lambda a: en_base          # relecture en base sous verrou
    ns["deposer_pdfs"] = lambda a, u=None: []
    params_place = list(inspect.signature(SV["signer_sur_place"]).parameters)
    params_papier = list(inspect.signature(SV["marquer_signe_papier"]).parameters)
    # 1. la tablette montre l'aperçu v1 au client
    vu = types.SimpleNamespace(pk=42)
    empreinte_vue = SV["empreinte"](en_base.contenu)
    # 2. un collègue « Régénère » (services.regenerer : rouvrir + émettre) : v2, prix du jour
    en_base.version, en_base.contenu = 2, {"version": 2, "prix_ttc": "118 000"}
    empreinte_v2 = SV["empreinte"](en_base.contenu)
    # 3. le client trace sa signature devant v1 ; l'agent enregistre
    SV["signer_sur_place"](vu, signature_client=_png(), signataire_nom="Client", user=None, ip="10.0.0.1", agent="Tablette")
    signe = {"statut": en_base.statut, "version_signee": en_base.version,
             "preuve_empreinte_est_v2": en_base.preuve["empreinte_sha256"] == empreinte_v2,
             "preuve_empreinte_est_celle_vue": en_base.preuve["empreinte_sha256"] == empreinte_vue}
    # Mutant : même chemin, mais l'empreinte de l'aperçu est exigée et comparée.
    en_base.statut, en_base.preuve = T.EMIS, None
    try:
        if empreinte_vue != empreinte_v2:
            raise SV["ErreurActe"](T.CODE_DOCUMENT_MODIFIE, "Document refait depuis l'aperçu.")
        mutant = "signé"
    except SV["ErreurActe"] as exc:
        mutant = exc.code
    repro = ("empreinte" not in " ".join(params_place + params_papier) and "version" not in params_place + params_papier
             and signe["statut"] == T.SIGNE and signe["preuve_empreinte_est_v2"] and not signe["preuve_empreinte_est_celle_vue"]
             and mutant == T.CODE_DOCUMENT_MODIFIE)
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "services.signer_sur_place/_garde_signature/_poser_signature/empreinte",
        "parametres_signer_sur_place": params_place, "parametres_marquer_signe_papier": params_papier,
        "apres_regeneration_puis_signature": signe, "mutant_empreinte_exigee": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

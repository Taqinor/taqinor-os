# flake8: noqa  (sonde hôte PF14 « dossier contractuel du chantier », groupe ACTR — sans base)
"""C-ACTR-027 — le serveur accepte une signature tracée VIDE (PNG entièrement transparent) et n'importe quel nom tapé,
sans jamais le rapprocher du client particulier du chantier.
Exécute les VRAIES `_valider_trace`, `_dimensions_png`, `_valider_nom`, `_garde_distance` et `_poser_signature`
(contrats/services.py) chargées par `ast` : un PNG 600x180 dont chaque pixel a alpha=0, le nom « Mickey Mouse » sur
un contrat dont le client figé est « Ahmed Alaoui ». Mutant : `_valider_trace` refuse une image sans pixel opaque →
repro False."""
SONDE = {"constat": "C-ACTR-027", "sha": "ce5238539",
         "attendu": "PNG transparent accepté et posé comme signature ; nom sans rapport avec le client accepté et "
                    "imprimé, sans avertissement"}
import ast, base64, binascii, hashlib, importlib.util, json, pathlib, struct, sys, types, zlib
from datetime import datetime, timezone as tz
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


def _png(l, h, alpha):
    brut = b"".join(b"\x00" + bytes([0, 0, 0, alpha]) * l for _ in range(h))
    def bloc(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", l, h, 8, 6, 0, 0, 0)) \
        + bloc(b"IDAT", zlib.compress(brut)) + bloc(b"IEND", b"")


def sonde():
    sys.dont_write_bytecode = True
    T = _types()
    maintenant = datetime(2026, 12, 5, 10, 0, tzinfo=tz.utc)
    SV = _charger(CONTRATS / "services.py", {
        "TAILLE_MAX_SIGNATURE", "COTE_MAX_SIGNATURE", "PIXELS_MAX_SIGNATURE", "PREFIXE_SIGNATURE", "ErreurActe",
        "_valider_trace", "_dimensions_png", "_valider_nom", "_json_canonique", "empreinte", "_MENTIONS_DE_SIGNATURE",
        "_poser_signature"},
        {"T": T, "json": json, "hashlib": hashlib, "base64": base64, "binascii": binascii,
         "timezone": types.SimpleNamespace(now=lambda: maintenant, localtime=lambda d: d)})
    vide = "data:image/png;base64," + base64.b64encode(_png(600, 180, 0)).decode()
    try:
        SV["_valider_trace"](vide); trace = "ACCEPTÉ"
    except SV["ErreurActe"] as exc:
        trace = exc.code
    nom = SV["_valider_nom"]("Mickey Mouse")
    acte = types.SimpleNamespace(pk=1, type=T.CONTRAT, statut=T.EMIS, version=1, preuve=None, contenu_ar=None,
                                 contenu={"version": 1, "client": {"type": "particulier", "nom_complet": "Ahmed Alaoui"}})
    acte.save = lambda update_fields: None
    SV["_poser_signature"](acte, nom=nom, image=vide, mode=T.MODE_DISTANCE, signe_le=maintenant, user=None, ip="", agent="")
    imprime = acte.contenu["signatures"]["client"]
    def trace_mutant(s):
        png = base64.b64decode(s.split(",", 1)[1]); i = png.index(b"IDAT"); n = int.from_bytes(png[i - 4:i], "big")
        octets = zlib.decompress(png[i + 4:i + 4 + n])  # pixels RGBA, un octet de filtre par ligne
        return "refusé" if not any(octets[i] for i in range(4, len(octets), 4)) else "accepté"
    mutant = trace_mutant(vide)
    repro = trace == "ACCEPTÉ" and imprime["nom"] == "Mickey Mouse" and imprime["image"] == vide and mutant == "refusé"
    return {"repro": repro, "observe": {
        "methode": "rejeu", "fonctions": "services._valider_trace/_valider_nom/_poser_signature",
        "png_600x180_alpha0": trace, "nom_accepte": nom, "client_fige": acte.contenu["client"]["nom_complet"],
        "signature_imprimee_nom": imprime["nom"], "image_vide_posee": imprime["image"] == vide,
        "mutant_refus_trace_vide": mutant}}


if __name__ == "__main__":
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

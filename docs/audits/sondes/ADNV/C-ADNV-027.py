# flake8: noqa  (sonde hôte PF16 « devis depuis le 11/11 », groupe ADNV — node sur le vrai module, sans navigateur)
r"""C-ADNV-027 — le champ nombre du générateur (`ChampDecimal`, lecture `lireSaisieDecimale` → `toNumber` → `Number()`)
lit « 0x10 » = 16, « 0b11 » = 3, « 0o17 » = 15, « 1e3 » = 1000 sans rien dire, alors que sa propre règle écrite est
« une saisie illisible ne devient jamais un autre nombre ». Copie hors dépôt du VRAI `frontend/src/lib/format.js`
(son seul ré-export retiré), exécutée par `node`. Mutant : `toNumber` refuse tout texte hors chiffres / séparateurs / signe
(/^[+-]?[0-9.,]+$/ après nettoyage) → « illisible » → repro False."""
SONDE = {"constat": "C-ADNV-027", "sha": "5fa95dbf6",
         "attendu": "0x10→16, 0b11→3, 0o17→15, 1e3→1000 (etat 'nombre') ; 12,5→12.5 et 4 800,50→4800.5 inchangés"}
import json, pathlib, shutil, subprocess, sys, tempfile
RACINE = pathlib.Path(__file__).resolve().parents[4]
FORMAT = RACINE / "frontend/src/lib/format.js"
SAISIES = ["0x10", "0b11", "0o17", "1e3", "2E2", "12,5", "4 800,50", "1e", "abc"]


def _jouer(source):
    with tempfile.TemporaryDirectory() as tmp:
        (pathlib.Path(tmp) / "format.mjs").write_text(source, encoding="utf-8")
        (pathlib.Path(tmp) / "jouer.mjs").write_text(
            "import { lireSaisieDecimale } from './format.mjs'\n"
            f"const s = {json.dumps(SAISIES)}\n"
            "const out = {}; for (const x of s) { const r = lireSaisieDecimale(x); out[x] = [r.etat, r.valeur] }\n"
            "console.log(JSON.stringify(out))\n", encoding="utf-8")
        sortie = subprocess.run(["node", str(pathlib.Path(tmp) / "jouer.mjs")], capture_output=True, text=True, timeout=60)
    return json.loads(sortie.stdout.strip().splitlines()[-1])


def sonde(ctx=None):
    if shutil.which("node") is None:
        return "STATIQUE — node absent"
    import re
    # Ré-exports d'autres modules (`export { todayLocalIso } from './dateLocale.js'`) retirés : imports bouchonnés.
    motif = r"^export \{[^}]*\} from '[^']+'$"
    source = re.sub(motif, "", FORMAT.read_text(encoding="utf-8"), flags=re.M)
    reel = _jouer(source)
    ancre = "  const n = Number(cleaned)\n"
    mutant = _jouer(source.replace(ancre, "  if (!/^[+-]?[0-9.]+$/.test(cleaned)) return null\n" + ancre, 1))
    faux = {k: v for k, v in reel.items() if k in ("0x10", "0b11", "0o17", "1e3", "2E2") and v[0] == "nombre"}
    repro = len(faux) == 5 and reel["12,5"] == ["nombre", 12.5] and all(mutant[k][0] == "illisible" for k in faux)
    return {"repro": repro, "observe": {"methode": "rejeu node", "reel": reel, "lus_comme_un_autre_nombre": faux,
                                        "mutant": mutant}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, default=str))

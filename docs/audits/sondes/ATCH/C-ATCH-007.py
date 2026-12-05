# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur le vrai module + lecture)
"""C-ATCH-007 — écrans : « aujourd'hui » pris à l'heure de l'APPAREIL (et figé), relecture d'Aujourd'hui sans garde
d'ordre, doubles clics sur « Créer le jeton / Régénérer ».
D-12 : exécute sous `node` la VRAIE `features/taches/lib/textes.js::aujourdhuiIso` (copiée hors dépôt) au même instant
2026-12-05T23:30Z avec TZ=UTC puis TZ=Africa/Casablanca — la règle publiée (`docs/taches/reference/textes.md` « Les jours
suivent l'heure du Maroc, même en voyage ») exige le même jour ; liste les écrans qui la figent dans `useMemo(…, [])`.
D-10 : lit `pages/taches/Aujourdhui.jsx::useAujourdhui.charger` (aucun compteur de rang) face à `Agenda.jsx` (`derniere`).
D-13 : lit `features/taches/iphone/MonIphone.jsx::useJetons.creer` et `BlocJeton` (aucune garde « en cours »/disabled).
D-11 (revokeObjectURL sur Safari iOS) : NON rejoué — appareil requis.
Mutant : aujourdhuiIso calculé en Africa/Casablanca (Intl.DateTimeFormat timeZone) → même jour sous les deux TZ → repro False."""
SONDE = {"constat": "C-ATCH-007", "sha": "2c98fd0df",
         "attendu": "à 23:30 UTC le 05/12, l'appareil en UTC dit 2026-12-05 alors que Casablanca est le 2026-12-06 ; "
                    "5 écrans figent le jour au montage ; charger sans rang ; creer sans garde"}
import json, os, pathlib, re, shutil, subprocess, sys, tempfile
RACINE = pathlib.Path(__file__).resolve().parents[4]
FRONT = RACINE / "frontend/src"


def jour_sous(tz):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="sonde-atch-"))
    try:
        shutil.copy(FRONT / "features/taches/lib/textes.js", tmp / "textes.js")
        (tmp / "package.json").write_text('{"type": "module"}', encoding="utf-8")
        (tmp / "p.js").write_text("import { aujourdhuiIso } from './textes.js'\n"
                                  "console.log(aujourdhuiIso(new Date('2026-12-05T23:30:00Z')))\n", encoding="utf-8")
        r = subprocess.run(["node", str(tmp / "p.js")], capture_output=True, text=True, env={**os.environ, "TZ": tz}, timeout=30)
        if r.returncode != 0:
            raise RuntimeError(r.stderr)
        return r.stdout.strip()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def sonde(ctx=None):
    utc, casa = jour_sous("UTC"), jour_sous("Africa/Casablanca")
    figes = sorted(str(p.relative_to(FRONT)).replace("\\", "/") for p in list((FRONT / "pages/taches").rglob("*.jsx")) + list((FRONT / "features/taches").rglob("*.jsx"))
                   if "useMemo(() => aujourdhuiIso(), [])" in p.read_text(encoding="utf-8"))
    auj = (FRONT / "pages/taches/Aujourdhui.jsx").read_text(encoding="utf-8")
    d = auj.index("const charger = useCallback(async () => {")
    charger = auj[d:auj.index("}, [tout, userId])", d)]
    agenda = (FRONT / "pages/taches/Agenda.jsx").read_text(encoding="utf-8")
    moniphone = (FRONT / "features/taches/iphone/MonIphone.jsx").read_text(encoding="utf-8")
    c = moniphone.index("const creer = async (usage) => {")
    creer = moniphone[c:moniphone.index("const revoquer", c)]
    bloc = moniphone[moniphone.index("function BlocJeton"):moniphone.index("function BlocJeton") + 2500]
    garde_creer = bool(re.search(r"enCours|occupe|disabled", creer + bloc))
    rang_charger = bool(re.search(r"rang|sequence|derniere\.current", charger))
    repro = utc == "2026-12-05" and casa == "2026-12-06" and len(figes) >= 1 and not rang_charger and "derniere.current" in agenda and not garde_creer
    return {"repro": repro, "observe": {"methode": "node (D-12) + lecture (D-10, D-13)", "instant": "2026-12-05T23:30:00Z",
            "aujourdhuiIso_TZ_UTC": utc, "aujourdhuiIso_TZ_Casablanca": casa, "ecrans_jour_fige_useMemo": figes,
            "charger_a_un_rang": rang_charger, "agenda_a_un_rang": "derniere.current" in agenda,
            "creer_jeton_garde_en_cours": garde_creer, "D11": "non rejoué (Safari iOS requis)",
            "mutant": "aujourdhuiIso en timeZone Africa/Casablanca → même jour → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules + lecture)
"""C-ATCH-006 — cinq défauts mineurs de la file hors ligne (D-5..D-9).
node sur les VRAIS `captureQueue.js`, `offlineOutbox.js`, `tachesApi.js` (imports réécrits, axios simulé) :
D-5 : ops d'un autre compte retirées au MONTAGE (la coquille appelle `rejouerFile()` sans lire `jetees`) ;
D-6 : un conflit de version, après rechargement (Map `conflits` en mémoire perdue), devient une op « refusée » invisible
tant qu'une autre op non marquée reste en file ;
D-7 : une phrase hors ligne dont la création a été appliquée mais la réponse perdue → au rejeu l'aperçu voit ses propres
tâches en doublon (`saisie/collage.py` L350 : `cochee=False`) → « Aucune ligne lisible » → op refusée alors que tout existe.
Lecture : D-8 `reinitialiserBadgeTaches` jamais appelé hors tests ; D-9 `definirProprietaire` posé seulement par la
coquille et la feuille de saisie, jamais remis à null à la déconnexion.
Mutant : `conflits` persisté avec l'op (serverError='conflit_version' relu comme conflit) → D-6 visible en conflit → repro False."""
SONDE = {"constat": "C-ATCH-006", "sha": "2c98fd0df",
         "attendu": "D-5 jetees non vide au montage sans toast ; D-6 après rechargement l'op en conflit est classée refusees ; "
                    "D-7 2e rejeu refusé « Aucune ligne lisible. » alors que la tâche existe"}
import re
import json, pathlib, shutil, subprocess, sys, tempfile
RACINE = pathlib.Path(__file__).resolve().parents[4]
FRONT = RACINE / "frontend/src"
STUBS = {
    "react.stub.js": "export const useSyncExternalStore = () => 0\n",
    "lib/frenchError.stub.js": "export function frenchError(e, fb) { return e?.response?.data?.detail || fb }\nexport default frenchError\n",
    "lib/toast.stub.js": "export const errorMessageFrom = (e) => e?.message\nexport const toastError = (m) => { (globalThis.__toasts ||= []).push(m) }\n",
    "utils/fetchAllPages.stub.js": "export const fetchAllPages = async () => []\n",
    # instance axios simulée : `validateStatus` lu À L'APPEL (comme axios), réponse fournie par globalThis.__serveur
    "api/axios.stub.js": (
        "const inst = { defaults: { validateStatus: (s) => s >= 200 && s < 300 } }\n"
        "for (const v of ['get', 'post', 'put', 'patch', 'delete']) inst[v] = (url, a, b) => {\n"
        "  const vs = inst.defaults.validateStatus\n"
        "  const lecture = v === 'get' || v === 'delete'\n"
        "  const config = lecture ? a : b\n"
        "  return Promise.resolve().then(() => globalThis.__serveur(v, url, lecture ? undefined : a, config)).then((rep) => {\n"
        "    if (rep.reseau) throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })\n"
        "    const reponse = { status: rep.status, data: rep.data, config }\n"
        "    if (vs(rep.status)) return reponse\n"
        "    throw Object.assign(new Error('Request failed with status code ' + rep.status), { response: reponse })\n"
        "  })\n"
        "}\nexport default inst\n"),
    # navigateur minimal : window (EventTarget) + localStorage en mémoire, posé AVANT tout import
    "env.js": (
        "const data = new Map()\n"
        "const ls = { get length() { return data.size }, key: (i) => [...data.keys()][i] ?? null,\n"
        "  getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)),\n"
        "  removeItem: (k) => data.delete(k), clear: () => data.clear() }\n"
        "Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true })\n"
        "const w = new EventTarget(); w.localStorage = ls\n"
        "Object.defineProperty(globalThis, 'window', { value: w, configurable: true, writable: true })\n"
        "Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true, writable: true })\n"),
}
COPIES = {
    "lib/offlineStore.js": [],
    "lib/offlineOutbox.js": [],
    "api/tachesApi.js": [("from './axios'", "from './axios.stub.js'"), ("from '../lib/toast'", "from '../lib/toast.stub.js'"),
                         ("from '../utils/fetchAllPages'", "from '../utils/fetchAllPages.stub.js'")],
    "features/taches/horsligne/cacheJournee.js": [],
    "features/taches/horsligne/captureQueue.js": [
        ("from 'react'", "from '../../../react.stub.js'"), ("from '../../../lib/offlineOutbox'", "from '../../../lib/offlineOutbox.js'"),
        ("from '../../../lib/offlineStore'", "from '../../../lib/offlineStore.js'"), ("from '../../../api/tachesApi'", "from '../../../api/tachesApi.js'"),
        ("from '../../../lib/frenchError'", "from '../../../lib/frenchError.stub.js'"), ("from './cacheJournee'", "from './cacheJournee.js'")],
    "providers/session-bridge.js": [("from '../lib/offlineStore'", "from '../lib/offlineStore.js'")],
}


def executer_noeud(pilote):
    """Copie les VRAIS modules (imports réécrits vers des bouchons) dans un dossier temporaire HORS dépôt, lance `node`."""
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="sonde-atch-"))
    try:
        for rel, remplacements in COPIES.items():
            src = (FRONT / rel).read_text(encoding="utf-8")
            for a, b in remplacements:
                assert a in src, (rel, a)
                src = src.replace(a, b)
            (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
            (tmp / rel).write_text(src, encoding="utf-8")
        for rel, txt in STUBS.items():
            (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
            (tmp / rel).write_text(txt, encoding="utf-8")
        (tmp / "package.json").write_text('{"type": "module"}', encoding="utf-8")
        (tmp / "pilote.js").write_text("import './env.js'\n" + pilote + "\nprocess.exit(0)\n", encoding="utf-8")
        r = subprocess.run(["node", str(tmp / "pilote.js")], capture_output=True, text=True, encoding="utf-8", timeout=60)
        if r.returncode != 0:
            raise RuntimeError(r.stderr[-2000:])
        return json.loads(r.stdout.strip().splitlines()[-1])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

PILOTE = r"""
const cq = await import('./features/taches/horsligne/captureQueue.js')
const { memoryStore } = await import('./lib/offlineOutbox.js')
let mode = null; const serveur = new Map(); let perdre = false
globalThis.__serveur = (v, url, corps) => {
  if (url.includes('/planifier/')) return mode === 'conflit' ? { status: 409, data: { code: 'conflit_version', lock_version: 9, actuel: { id: 11 } } } : { reseau: true }
  if (url === '/taches/saisie-rapide/' && corps.apercu) {
    return { status: 200, data: { lignes: [{ index: 0, titre: 'Rappeler Karim', champs: {}, cochee: !serveur.has('Rappeler Karim') }] } }
  }
  if (url === '/taches/saisie-rapide/') { for (const l of corps.lignes) serveur.set(l.titre, l.client_id); if (perdre) { perdre = false; return { reseau: true } } return { status: 201, data: {} } }
  return { status: 200, data: {} }
}
// D-5
cq.remplacerFile(cq.creerFile({ store: memoryStore() })); cq.definirCompteFile(7, 1)
await cq.enfilerAjout([{ index: 0, client_id: 'a:0', titre: 'De 7' }])
cq.definirCompteFile(8, 1)
const d5 = await cq.rejouerFile()
// D-6
const magasin = memoryStore(); cq.remplacerFile(cq.creerFile({ store: magasin })); cq.definirCompteFile(7, 1)
mode = 'conflit'; await cq.enfilerReport(11, { jour_prevu: '2026-12-07', lock_version: 5 }); await cq.rejouerFile()
const avantRecharge = await cq.etatFile()
mode = 'reseau'; await cq.enfilerReport(12, { jour_prevu: '2026-12-07', lock_version: 3 })
cq.remplacerFile(cq.creerFile({ store: magasin }))   // rechargement : même magasin, module neuf (Map vide)
const apresRecharge = await cq.etatFile()
// D-7
cq.remplacerFile(cq.creerFile({ store: memoryStore() })); cq.definirCompteFile(7, 1)
await cq.enfilerPhrase({ textes: ['Rappeler Karim'], cid: 'p1' })
perdre = true; await cq.rejouerFile()          // créée côté serveur, réponse perdue
const d7 = await cq.rejouerFile(); const e7 = await cq.etatFile()
console.log(JSON.stringify({ D5: { jetees: d5.jetees.length, flushed: d5.flushed },
  D6: { avant: { conflits: avantRecharge.conflits.length, refusees: avantRecharge.refusees.length },
        apres: { conflits: apresRecharge.conflits.length, refusees: apresRecharge.refusees.map((o) => o.serverError), enAttente: apresRecharge.enAttente } },
  D7: { rejeu2: d7, refusees: e7.refusees.map((o) => o.serverError), taches_serveur: [...serveur.keys()] } }))
"""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    obs = executer_noeud(PILOTE)
    coquille = (FRONT / "features/taches/coquille/CoquilleTaches.jsx").read_text(encoding="utf-8")
    montage_sans_jetees = bool(re.search(r"\n\s*rejouerFile\(\)\n", coquille))
    hors_tests = lambda motif: sorted(str(p.relative_to(FRONT)).replace("\\", "/") for p in FRONT.rglob("*.js*")
                                      if ".test." not in p.name and re.search(motif, p.read_text(encoding="utf-8", errors="ignore")))
    d8 = hors_tests(r"reinitialiserBadgeTaches\(")
    d9 = hors_tests(r"definirProprietaire\(")
    repro = (obs["D5"]["jetees"] == 1 and montage_sans_jetees and obs["D6"]["avant"]["conflits"] == 1
             and obs["D6"]["apres"]["conflits"] == 0 and obs["D6"]["apres"]["refusees"] == ["conflit_version"]
             and obs["D7"]["refusees"] == ["Aucune ligne lisible."] and obs["D7"]["taches_serveur"] == ["Rappeler Karim"])
    return {"repro": repro, "observe": {"methode": "rejeu node + lecture", **obs, "D5_montage_ignore_jetees": montage_sans_jetees,
            "D8_fichiers_avec_reinitialiserBadgeTaches(": d8, "D9_fichiers_avec_definirProprietaire(": d9,
            "mutant": "conflit persisté avec l'op → D-6 reste en conflit après rechargement → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

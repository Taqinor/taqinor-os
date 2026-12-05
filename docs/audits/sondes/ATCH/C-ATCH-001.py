# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules, sans navigateur)
"""C-ATCH-001 — une op hors ligne REFUSÉE par le serveur (400/403/404) disparaît du compteur et n'est dite nulle part.
Exécute sous `node` les VRAIS `captureQueue.js` (enfilerAjout, rejouerFile, etatFile), `offlineOutbox.js` (Outbox.flush),
`tachesApi.js` (saisieRapide, appeler, classerErreur) copiés hors dépôt, imports réécrits vers des bouchons (axios simulé,
toast, react). Scénario : compte 7 hors ligne ajoute « Appeler Karim » ; au retour du réseau `saisie-rapide/` répond 403.
Puis lit (texte) qui consomme `etatFile()` : la coquille ne rend que `enAttente` et `conflits`, et le badge d'en-tête
(`pendingModuleOps`) ne parcourt que `OFFLINE_MODULES`, sans `taches`.
Mutant : la coquille rend `file.refusees` (bandeau « Refusée · Abandonner ») OU `enAttente` compte les ops marquées
→ repro False."""
SONDE = {"constat": "C-ATCH-001", "sha": "2c98fd0df",
         "attendu": "après le refus, etatFile = {enAttente: 0, refusees: [1 op]} ; aucun écran ne lit `refusees` ; "
                    "`taches` absent de OFFLINE_MODULES : le geste disparaît sans un mot"}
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
const appels = []
globalThis.__serveur = (v, url) => { appels.push(v + ' ' + url); return { status: 403, data: { detail: "Le module Tâches n'est pas activé pour votre société." } } }
cq.remplacerFile(cq.creerFile({ store: memoryStore() }))
cq.definirCompteFile(7, 1)
await cq.enfilerAjout([{ index: 0, client_id: 'c1:0', titre: 'Appeler Karim' }])
const avant = await cq.etatFile()
const res = await cq.rejouerFile()
const apres = await cq.etatFile()
console.log(JSON.stringify({ avant: { enAttente: avant.enAttente, refusees: avant.refusees.length },
  rejeu: res, apres: { enAttente: apres.enAttente, refusees: apres.refusees.map((o) => o.serverError), conflits: apres.conflits.length },
  appels }))
"""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    obs = executer_noeud(PILOTE)
    coquille = (FRONT / "features/taches/coquille/CoquilleTaches.jsx").read_text(encoding="utf-8")
    lus = sorted(set(re.findall(r"\bfile\.(\w+)", coquille)))
    modules = re.search(r"export const OFFLINE_MODULES = \[([^\]]*)\]", (FRONT / "lib/offlineOutbox.js").read_text(encoding="utf-8")).group(1)
    consommateurs = sorted(str(p.relative_to(FRONT)).replace("\\", "/") for p in FRONT.rglob("*.js*")
                           if ".test." not in p.name and "etatFile(" in p.read_text(encoding="utf-8", errors="ignore"))
    rendu_refusees = "refusees" in lus
    repro = (obs["avant"]["enAttente"] == 1 and obs["apres"]["enAttente"] == 0 and len(obs["apres"]["refusees"]) == 1
             and not rendu_refusees and "'taches'" not in modules)
    return {"repro": repro, "observe": {"methode": "rejeu node + lecture", "file": obs,
            "coquille_lit_file.": lus, "OFFLINE_MODULES": modules.strip(), "appelants_etatFile": consommateurs,
            "mutant": "coquille qui rend file.refusees → rendu_refusees True → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

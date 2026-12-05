# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules, sans navigateur)
"""C-ATCH-002 — rejeu d'un lot coupé en plein vol : un « reporter » DÉJÀ appliqué repart avec son ancien lock_version
et revient en FAUX conflit de version ; deux reports hors ligne de la même tâche : le second en conflit contre le premier.
Exécute sous `node` les VRAIS `captureQueue.js` (enfilerReport, rejouerFile, sender/rejouerUne, etatFile),
`offlineOutbox.js` (Outbox.flush) et `tachesApi.js` (planifierTache — aucune Idempotency-Key), copiés hors dépôt ;
serveur simulé fidèle à `services/planification.py::_verrouiller` (409 `conflit_version` si lock_version ≠, +1 sinon).
A) file [t11 lv5, t12 lv7], réseau coupé pendant t12 ; B) même file, t12 répond 503 trois fois ; C) t11 reporté deux fois
hors ligne (lv5 du cache, deux fois). Mutant : `planifierTache` envoie `Idempotency-Key = client_op_id` et le serveur
rejoue la réponse gardée → aucun 409 en A, repro False."""
SONDE = {"constat": "C-ATCH-002", "sha": "2c98fd0df",
         "attendu": "A : t11 envoyé deux fois (lv=5 puis lv=5), le second reçoit 409 → bandeau de conflit pour un geste déjà "
                    "fait ; B : après 3×503 les deux ops sont marquées ; C : le 2e report en conflit_version"}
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
let srv, appels, panne
const reset = () => { srv = { 11: { lv: 5 }, 12: { lv: 7 } }; appels = []; panne = null }
globalThis.__serveur = (v, url, corps, config) => {
  const id = Number(url.match(/taches\/(\d+)\/planifier/)[1])
  if (panne && panne.id === id) { if (panne.type === 'reseau') return { reseau: true }; appels.push(`planifier ${id} -> 503`); return { status: 503, data: {} } }
  appels.push(`planifier ${id} lv=${corps.lock_version} cle=${config?.headers?.['Idempotency-Key'] ?? 'aucune'}`)
  if (srv[id].lv !== corps.lock_version) return { status: 409, data: { code: 'conflit_version', detail: 'Modifiée ailleurs.', lock_version: srv[id].lv, actuel: { id, lock_version: srv[id].lv } } }
  srv[id].lv += 1; return { status: 200, data: { id, lock_version: srv[id].lv } }
}
cq.definirCompteFile(7, 1)
const etat = async () => { const e = await cq.etatFile(); return { enAttente: e.enAttente, refusees: e.refusees.map((o) => o.payload.tacheId + ':' + o.serverError), conflits: e.conflits.length } }
// A
reset(); cq.remplacerFile(cq.creerFile({ store: memoryStore() }))
await cq.enfilerReport(11, { jour_prevu: '2026-12-07', lock_version: 5 }); await cq.enfilerReport(12, { jour_prevu: '2026-12-07', lock_version: 7 })
panne = { id: 12, type: 'reseau' }; const a1 = await cq.rejouerFile(); panne = null; const a2 = await cq.rejouerFile()
const A = { flush1: a1, flush2: a2, appels: [...appels], srv_lv_t11: srv[11].lv, etat: await etat() }
// B
reset(); cq.remplacerFile(cq.creerFile({ store: memoryStore() }))
await cq.enfilerReport(11, { jour_prevu: '2026-12-07', lock_version: 5 }); await cq.enfilerReport(12, { jour_prevu: '2026-12-07', lock_version: 7 })
panne = { id: 12, type: '503' }; const b = []; for (let i = 0; i < 3; i++) b.push(await cq.rejouerFile())
const B = { flushs: b, appels: [...appels], etat: await etat() }
// C
reset(); cq.remplacerFile(cq.creerFile({ store: memoryStore() }))
await cq.enfilerReport(11, { jour_prevu: '2026-12-07', lock_version: 5 }); await cq.enfilerReport(11, { jour_prevu: '2026-12-09', lock_version: 5 })
const c = await cq.rejouerFile()
const C = { flush: c, appels: [...appels], etat: await etat() }
console.log(JSON.stringify({ A, B, C }))
"""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    obs = executer_noeud(PILOTE)
    a = obs["A"]
    t11 = [x for x in a["appels"] if x.startswith("planifier 11")]
    repro = (len(t11) == 2 and all("cle=aucune" in x for x in t11) and a["etat"]["conflits"] == 1 and a["srv_lv_t11"] == 6
             and obs["C"]["etat"]["conflits"] == 1)
    return {"repro": repro, "observe": {"methode": "rejeu node", **obs,
            "mutant": "Idempotency-Key = client_op_id + réponse rejouée par le serveur → t11 non re-verrouillé → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

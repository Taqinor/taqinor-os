# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules + lecture)
"""C-ATCH-004 — « Déconnexion » avec des gestes hors ligne non envoyés : la file `taches` est vidée sans un mot.
node sur les VRAIS `providers/session-bridge.js::emitAuthLogout` (→ viderStockagesPersonnels), `lib/offlineStore.js`
(adaptateur localStorage réel sur un localStorage en mémoire), `captureQueue.js` (file PAR DÉFAUT du module) : trois tâches
ajoutées hors ligne, puis la suite de `authSlice.logoutUser` hors ligne (POST /auth/logout/ échoue, la thunk continue,
emitAuthLogout). Lit aussi `Header.jsx`/`Sidebar.jsx::handleLogout` et `authSlice.logoutUser` : aucune lecture de la file
avant de vider. Mutant : logoutUser qui lit `etatFile().enAttente` et refuse / demande confirmation si > 0 → la file garde
ses 3 ops → repro False."""
SONDE = {"constat": "C-ATCH-004", "sha": "2c98fd0df",
         "attendu": "3 ops en file avant, 0 après emitAuthLogout ; aucun avertissement possible (handleLogout ne lit pas la file)"}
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
const sb = await import('./providers/session-bridge.js')
const { createModuleOutboxStore } = await import('./lib/offlineStore.js')
globalThis.__serveur = () => ({ reseau: true })
cq.remplacerFile(null); cq.definirCompteFile(7, 1)
for (const t of ['Appeler Karim', 'Devis Benali', 'Relancer SAV']) await cq.enfilerAjout([{ index: 0, client_id: t, titre: t }])
const avant = (await createModuleOutboxStore('taches').load()).map((o) => o.payload.corps.lignes[0].titre)
const evenements = []; window.addEventListener('taqinor:auth-logout', () => evenements.push('taqinor:auth-logout'))
sb.emitAuthLogout()
await new Promise((r) => setTimeout(r, 20))
const apres = await createModuleOutboxStore('taches').load()
console.log(JSON.stringify({ avant, apres_nb: apres.length, evenements, files_videes: sb.FILES_VIDEES_A_LA_DECONNEXION }))
"""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    obs = executer_noeud(PILOTE)
    lit_file = {}
    for rel in ("components/layout/Header.jsx", "components/layout/Sidebar.jsx", "features/auth/store/authSlice.js"):
        txt = (FRONT / rel).read_text(encoding="utf-8")
        lit_file[rel] = bool(re.search(r"etatFile|enAttente|pendingModuleOps|fileTaches|pending\(", txt))
    repro = len(obs["avant"]) == 3 and obs["apres_nb"] == 0 and not any(lit_file.values())
    return {"repro": repro, "observe": {"methode": "rejeu node + lecture", **obs, "lit_la_file_avant_logout": lit_file,
            "mutant": "logout qui lit enAttente et avertit/refuse → apres_nb 3 → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

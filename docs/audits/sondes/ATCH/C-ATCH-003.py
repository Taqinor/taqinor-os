# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules + lecture)
"""C-ATCH-003 — « Tout effacer » ne vide ni la file hors ligne ni le cache de la journée : une tâche en attente d'envoi
est RECRÉÉE au rejeu suivant, et les titres effacés restent lisibles sur l'appareil.
(1) Lit le corps réel de `features/taches/reglages/Rubriques.jsx::DialogueEffacer.confirmer` et `pages/taches/Reglages.jsx`
(onEfface) : aucun appel qui vide la file `taches`, le cache `taches:aujourdhui:*` ou les brouillons.
(2) node sur les VRAIS `captureQueue.js`/`offlineOutbox.js`/`tachesApi.js`/`cacheJournee.js` : une tâche ajoutée hors
ligne dont le 1er envoi a reçu un 503 (op gardée, « En attente d'envoi (1) »), journée en cache ; « tout effacer » côté
serveur simulé (dédup par client_id comme `services/creation.py::_tache_existante`, qui ne trouve plus rien après la
suppression dure) ; puis rejeu. Mutant : `confirmer` appelle `fileTaches().clear()` + `viderCache()` → la file est vide,
rien n'est recréé → repro False."""
SONDE = {"constat": "C-ATCH-003", "sha": "2c98fd0df",
         "attendu": "après « Tout effacer », le rejeu recrée « Rdv notaire » côté serveur et lireJournee rend encore les titres"}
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
const cj = await import('./features/taches/horsligne/cacheJournee.js')
const { memoryStore } = await import('./lib/offlineOutbox.js')
let serveur = new Map(); let panne = true; const appels = []
globalThis.__serveur = (v, url, corps) => {
  if (url === '/taches/tout-effacer/') { serveur = new Map(); appels.push('tout-effacer'); return { status: 200, data: { effacees: { tache: 1 } } } }
  if (panne) { appels.push('saisie-rapide -> 503'); return { status: 503, data: {} } }
  for (const l of corps.lignes) if (!serveur.has(l.client_id)) serveur.set(l.client_id, l.titre)
  appels.push('saisie-rapide cree ' + corps.lignes.map((l) => l.titre).join(','))
  return { status: 201, data: { taches: [] } }
}
const api = await import('./api/tachesApi.js')
cq.remplacerFile(cq.creerFile({ store: memoryStore() })); cq.definirCompteFile(7, 1)
cj.ecrireJournee(7, '2026-12-05', { taches: [{ id: 1, titre: 'Rdv notaire (confidentiel)' }] })
await cq.enfilerAjout([{ index: 0, client_id: 'c9:0', titre: 'Rdv notaire' }])
await cq.rejouerFile()                     // 1er envoi : 503 → op gardée, non marquée
const avant = await cq.etatFile()
panne = false
await api.toutEffacer({ confirmation: 'EFFACER' })   // ce que fait DialogueEffacer.confirmer côté réseau
const apresEffacement = { file: (await cq.etatFile()).enAttente, cache: cj.lireJournee(7, '2026-12-05')?.donnees ?? null }
await cq.rejouerFile()                     // retour réseau / montage de la coquille
console.log(JSON.stringify({ enAttente_avant: avant.enAttente, apresEffacement, serveur_apres_rejeu: [...serveur.values()], appels }))
"""


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    rub = (FRONT / "features/taches/reglages/Rubriques.jsx").read_text(encoding="utf-8")
    debut = rub.index("const confirmer = async () => {")
    corps = rub[debut:rub.index("\n  return (", debut)]
    appeles = sorted(set(re.findall(r"\b([A-Za-z_]\w*)\(", corps)))
    reglages = (FRONT / "pages/taches/Reglages.jsx").read_text(encoding="utf-8")
    on_efface = re.search(r"<MesDonnees onEfface=\{([^\n]*)\}", reglages).group(1)
    videurs = {"viderCache", "clear", "fileTaches", "remplacerFile", "abandonner", "createModuleOutboxStore", "emitAuthLogout", "removeItem"}
    obs = executer_noeud(PILOTE)
    repro = (not (videurs & set(appeles)) and "navigate" in on_efface and obs["enAttente_avant"] == 1
             and obs["apresEffacement"]["file"] == 1 and obs["apresEffacement"]["cache"] is not None
             and obs["serveur_apres_rejeu"] == ["Rdv notaire"])
    return {"repro": repro, "observe": {"methode": "lecture + rejeu node", "confirmer_appelle": appeles,
            "onEfface": on_efface.strip(), **obs,
            "mutant": "confirmer qui vide fileTaches() et viderCache() → file 0, serveur vide → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

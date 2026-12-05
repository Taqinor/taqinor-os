# flake8: noqa  (sonde hôte PF15 « tâches et agenda personnels », groupe ATCH — node sur les vrais modules + ast)
"""C-ATCH-005 — file hors ligne rejouée dans une AUTRE société du même compte ; cache de la journée sans société.
node sur les VRAIS `captureQueue.js` (enfilerAjout, rejouerFile/rejouerUne) et `cacheJournee.js` (ecrireJournee,
lireJournee) ; VRAIE `apps/taches/serializers/saisie.py::verifier_proprietaire` chargée par `ast`. Scénario : compte 7
hors ligne en société 1 ajoute « Appeler X » et garde sa journée ; il bascule en société 2 (la coquille rappelle
definirCompteFile(7, 2)) puis le réseau revient. Mutant : `rejouerUne` compare aussi `op.payload.companyId` à
`compte.companyId` → op jetée, aucun appel → repro False."""
SONDE = {"constat": "C-ATCH-005", "sha": "2c98fd0df",
         "attendu": "l'op faite en société 1 part pendant que la société 2 est active (la tâche naît dans 2) ; le serveur "
                    "accepte proprietaire_attendu=7 quelle que soit la société ; la journée de 1 se lit sous 2"}
import ast, types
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
globalThis.__societe = 1
const crees = []
globalThis.__serveur = (v, url, corps) => { crees.push({ societe_active: globalThis.__societe, titre: corps.lignes[0].titre, proprietaire_attendu: corps.proprietaire_attendu }); return { status: 201, data: {} } }
cq.remplacerFile(cq.creerFile({ store: memoryStore() }))
cq.definirCompteFile(7, 1)
cj.ecrireJournee(7, '2026-12-05', { societe: 1, taches: [{ titre: 'Dossier client société 1' }] })
await cq.enfilerAjout([{ index: 0, client_id: 'x:0', titre: 'Appeler X' }])
const op = (await cq.fileTaches().pending())[0].payload
cq.definirCompteFile(7, 2); globalThis.__societe = 2
const res = await cq.rejouerFile()
console.log(JSON.stringify({ op_company: op.companyId, rejeu: res, crees, journee_lue_sous_societe_2: cj.lireJournee(7, '2026-12-05')?.donnees ?? null, cle: cj.cleCache(7, '2026-12-05') }))
"""


def verifier_serveur():
    src = RACINE / "backend/django_core/apps/taches/serializers/saisie.py"
    arbre = ast.parse(src.read_text(encoding="utf-8"))
    fn = [n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "verifier_proprietaire"]
    class ConflitEtat(Exception): pass
    ns = {"ConflitEtat": ConflitEtat, "MESSAGE_AUTRE_COMPTE": "autre compte"}
    exec(compile(ast.Module(fn, []), str(src), "exec"), ns)
    user_societe_2 = types.SimpleNamespace(pk=7, company_id=2)
    try:
        ns["verifier_proprietaire"](user_societe_2, 7)
        return "accepté"
    except ConflitEtat:
        return "409 autre_compte"


def sonde(ctx=None):
    sys.dont_write_bytecode = True
    obs = executer_noeud(PILOTE)
    serveur = verifier_serveur()
    repro = (obs["op_company"] == 1 and len(obs["crees"]) == 1 and obs["crees"][0]["societe_active"] == 2
             and serveur == "accepté" and obs["journee_lue_sous_societe_2"] is not None)
    return {"repro": repro, "observe": {"methode": "rejeu node + ast", **obs, "verifier_proprietaire(user pk7 société 2, 7)": serveur,
            "mutant": "rejouerUne qui compare companyId → op jetée, crees [] → repro False"}}


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(sonde(), ensure_ascii=False, indent=1))

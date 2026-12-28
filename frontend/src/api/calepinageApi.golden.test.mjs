import { test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { extraireCles } from './calepinageApi.usage.test.mjs'
import { lireSourceCalepinageApi } from './calepinage/lireSource.mjs'

/* ============================================================================
   SPL291 — GOLDEN de `calepinageApi.js`, capturé AVANT tout déplacement.
   ----------------------------------------------------------------------------
   Le fichier le plus chaud d'un seul propriétaire (88 clés de feuille + le
   CRUD partagé) va être éclaté en fragments (SPL292-SPL295, move only). Ce
   golden fige ce que la façade FAIT — pas ce que son texte dit :
     - chaque clé de `calepinageApi.calepinages|moteur|parametres` (et chaque
       méthode de `crud('calepinages')`) est APPELÉE avec des arguments fixes ;
     - un axios factice ENREGISTREUR remplace `./axios` (et lui seul) : la
       façade et `makeResourceFactory` sont les VRAIS modules ;
     - l'instantané `{verbe, url, data, config}` de chaque appel est comparé à
       `calepinageApi.golden.json`.

   L'ensemble des clés est un PLANCHER (⊇) : une capacité neuve ne rougit pas,
   une clé retirée ou une URL changée rougit et exige une mise à jour
   VOLONTAIRE de l'instantané dans le même commit :
     CALEPINAGE_GOLDEN_ECRIRE=1 node --test src/api/calepinageApi.golden.test.mjs

   Pourquoi `node:test` + un crochet de résolution plutôt que Vitest : CI ne
   lance les `*.test.mjs` que sous `node --test` (vitest n'inclut que
   `.test.js(x)`), et `calepinageApi.js` importe `./axios` / `./resource` SANS
   extension (résolution Vite). Le crochet ci-dessous ajoute `.js` aux imports
   relatifs de `src/api/` et sert `./axios` depuis l'enregistreur — rien
   d'autre n'est substitué (la source testée n'est jamais mockée).
   ========================================================================== */

const here = dirname(fileURLToPath(import.meta.url))
const GOLDEN_PATH = join(here, 'calepinageApi.golden.json')
const API_PATH = join(here, 'calepinageApi.js')

// Valeur CAPTURÉE le 04/10/2026 (79 `calepinages` + 3 `moteur` + 6 `parametres`, puis +2 en vague B, +4 en vague C ACAL, +1 ACAL222 remettreDocument, +2 ACAL23 enregistrerLayoutCalepinageConditionnel/enregistrerSectionLayout, -1 ACAL185 creerDepuisModele retirée, +4 ACAL242 gabarits.liste/creer/modifier/supprimer, +1 ACAL268 supprimerPoseReelle, +2 ACAL203 modifierPhoto/supprimerPhoto, -1 ACAL364 enregistrerLayoutCalepinage retirée).
const NOMBRE_CLES_EXTRAITES = 155 // D-ACAL-374 +2 (parametres.facteurCo2/enregistrerFacteurCo2), R104-10 +1 (calepinages.nePlusRetenirVariante), ACAL2178 +2 (calepinages.ecartsDevis/arbitrerDevis), lot 73 +1 (calepinages.duLead), ACAL1917 +1 (calepinages.couverture), ACAL1320 +1 (calepinages.apercuResync), ACAL1508 +1 (calepinages.sldPdf), lane E9 +1 (calepinages.apercuDevis), H3 +1 (calepinages.cibleFactures), ACAL840 +2 (calepinages.lireFactureDisponible/lireFactureConsommation), ACAL887 +2 (calepinages.productionMesuree/enregistrerProductionMesuree), ACAL847 +1 (calepinages.ecartMesures), ACAL536 +1 (calepinages.exportKml), ACAL535 +1 (calepinages.suggestionPenteRelief), ACAL719 +1 (calepinages.soleilLegal), ACAL860 +1 (calepinages.pretAEnvoyer ; relu à la construction : 136 sans elle), ACAL871 +1 (calepinages.explications), ACAL761 +1 (calepinages.diagrammeEnergie), ACAL617/628/631 +3 (relu à la construction : 131 sur HEAD, soit +1 hors tâche déjà là) (calepinages.configurationsOnduleur/controleChaine/importerAffectation), ACAL600 +1 (calepinages.variantesParModule), ACAL559 +4 (systemesFixation.liste/creer/modifier/supprimer), ACAL960 +1 (parametres.catalogueMateriel), ACAL466 +1 (calepinages.penteTerrain), ACAL488 +2 (calepinages.detectionToitDisponible/detectionToit), ACAL469 +1 (calepinages.balayer), ACAL405 +3 (parametres.profilDepart/appliquerProfilDepart/retirerProfilDepart), ACAL311 +1 (calepinages.proposerConsommation), ACAL400 +3 (brouillon/envoyerBrouillon/effacerBrouillon), ACAL392 +1 (parcours)

/* ── L'axios factice ENREGISTREUR (module autonome, servi en data: URL) ──── */
const AXIOS_ENREGISTREUR = `
const appels = (globalThis.__CALEPINAGE_GOLDEN_APPELS__ ??= [])
const SANS_CORPS = new Set(['get', 'delete', 'head', 'options'])
const reponse = { data: { nom: 'source', roof_layout: { k: 1 }, resultat: { r: 1 } } }
function verbe(nom) {
  return (url, a, b) => {
    appels.push(SANS_CORPS.has(nom)
      ? { verbe: nom, url, data: null, config: a }
      : { verbe: nom, url, data: a, config: b })
    return Promise.resolve(reponse)
  }
}
export default {
  get: verbe('get'), post: verbe('post'), put: verbe('put'),
  patch: verbe('patch'), delete: verbe('delete'),
}
`

const CROCHETS = `
const AXIOS = ${JSON.stringify(`data:text/javascript,${encodeURIComponent(AXIOS_ENREGISTREUR)}`)}
const API_DIR = ${JSON.stringify(pathToFileURL(here).href + '/')}
export async function resolve(specifier, context, next) {
  const parent = context.parentURL || ''
  if (parent.startsWith(API_DIR) && (specifier === './axios' || specifier === '../axios')) {
    return { url: AXIOS, shortCircuit: true }
  }
  if (parent.startsWith(API_DIR) && /^\\.\\.?\\//.test(specifier) && !/\\.[cm]?js$/.test(specifier)) {
    return next(specifier + '.js', context)
  }
  return next(specifier, context)
}
`
register(`data:text/javascript,${encodeURIComponent(CROCHETS)}`)

const { default: calepinageApi } = await import(pathToFileURL(API_PATH).href)
const APPELS = globalThis.__CALEPINAGE_GOLDEN_APPELS__

/* ── Arguments fixes par clé (défaut [7, 3, {k: 1}, 'x']) ─────────────────── */
function formulaire() {
  const fd = new FormData()
  fd.append('fichier', new Blob(['abc'], { type: 'image/png' }), 'toit.png')
  fd.append('genre', 'photo')
  return fd
}
const DEFAUT = () => [7, 3, { k: 1 }, 'x']
const ARGS = {
  'calepinages.envoyerImage': () => [7, formulaire()],
  'calepinages.ajouterPhoto': () => [7, formulaire()],
  'calepinages.deposerMeteoFichier': () => [7, formulaire()],
  'calepinages.importerPlan': () => [7, formulaire()],
  'calepinages.importerProjet': () => [formulaire()],
  'calepinages.deposerImageDocument': () => [7, { genre: 'plan', fichier: 'data:x' }],
  'calepinages.telechargerSortie': () => ['/calepinage/calepinages/7/sorties/x/', { k: 1 }],
  'calepinages.telechargerDocument': () => ['/calepinage/calepinages/7/documents/x/', { k: 1 }],
  'calepinages.simuler': () => [7, { forcer: true }],
  'calepinages.comparatifXlsx': () => [7, [8, 9]],
  'calepinages.comparerProjets': () => [[7, 8]],
  'calepinages.dupliquerVariante': () => [7, 3, 'Ma copie'],
}

/* ── Sérialisation stable d'un appel (FormData/Blob/undefined lisibles) ──── */
function normaliser(valeur) {
  if (valeur === undefined) return null
  if (typeof FormData !== 'undefined' && valeur instanceof FormData) {
    return { FormData: [...valeur.entries()].map(([k, v]) => [k, normaliser(v)]) }
  }
  if (typeof Blob !== 'undefined' && valeur instanceof Blob) {
    return { Blob: { type: valeur.type, size: valeur.size, name: valeur.name ?? null } }
  }
  if (Array.isArray(valeur)) return valeur.map(normaliser)
  if (valeur && typeof valeur === 'object') {
    return Object.fromEntries(Object.keys(valeur).sort().map((k) => [k, normaliser(valeur[k])]))
  }
  return valeur
}

async function instantane() {
  const out = {}
  for (const ns of Object.keys(calepinageApi).sort()) {
    for (const cle of Object.keys(calepinageApi[ns]).sort()) {
      const id = `${ns}.${cle}`
      const args = (ARGS[id] ?? DEFAUT)()
      APPELS.length = 0
      await calepinageApi[ns][cle](...args)
      out[id] = APPELS.map(normaliser)
    }
  }
  return out
}

const actuel = await instantane()

if (process.env.CALEPINAGE_GOLDEN_ECRIRE === '1') {
  writeFileSync(GOLDEN_PATH, `${JSON.stringify(actuel, null, 2)}\n`)
}
const golden = JSON.parse(readFileSync(GOLDEN_PATH, 'utf8'))

/* ── Verdict pur, réutilisé par le test-du-test ci-dessous ────────────────── */
export function comparerAuGolden(reference, courant) {
  const ecarts = []
  for (const id of Object.keys(reference)) {
    if (!(id in courant)) {
      ecarts.push(`${id} : clé retirée de la façade`)
    } else if (JSON.stringify(reference[id]) !== JSON.stringify(courant[id])) {
      ecarts.push(`${id} : ${JSON.stringify(reference[id])} → ${JSON.stringify(courant[id])}`)
    }
  }
  return ecarts
}

test('SPL291 — chaque clé figée appelle le MÊME verbe/URL/corps/config (plancher ⊇)', () => {
  const ecarts = comparerAuGolden(golden, actuel)
  assert.deepEqual(ecarts, [],
    `Écart au golden — si c'est voulu, régénérer l'instantané dans le même commit :\n${ecarts.join('\n')}`)
})

test('SPL291 — le golden couvre toutes les clés de feuille + le CRUD partagé', () => {
  const cles = Object.keys(golden)
  // ACAL120 — les seules méthodes CRUD SERVIES (DELETE/PUT ⇒ 405) : `remove`
  // n'est plus exposée.
  for (const m of ['list', 'get', 'create', 'update']) {
    assert.ok(cles.includes(`calepinages.${m}`), `crud('calepinages').${m} absent du golden`)
  }
  assert.ok(!cles.includes('calepinages.remove'), 'calepinages.remove ne doit plus être figée')
  assert.ok(!('remove' in calepinageApi.calepinages), "calepinages n'expose pas remove (ACAL120)")
  // Les clés de feuille + 4 méthodes CRUD.
  assert.equal(cles.length, NOMBRE_CLES_EXTRAITES + 4)
  for (const id of cles) assert.ok(golden[id].length >= 1, `${id} n'a émis aucun appel HTTP`)
})

test('SPL291 — extraireCles(calepinageApi.js) rend exactement les NOMBRE_CLES_EXTRAITES clés capturées', () => {
  const cles = extraireCles(lireSourceCalepinageApi())
  assert.equal(cles.length, NOMBRE_CLES_EXTRAITES)
  const runtime = new Set(Object.keys(golden))
  for (const { namespace, cle } of cles) {
    assert.ok(runtime.has(`${namespace}.${cle}`), `${namespace}.${cle} extraite mais non servie`)
  }
})

/* ACAL2075 — ce que la façade FAIT à l'ouverture d'Expert : les quatre lectures qui calculent sur la simulation partent avec
   le délai lent (60 s au lieu des 20 s globaux) et sans toast d'expiration ; une écriture reste au délai par défaut (elle a
   peut-être abouti : le message d'expiration est celui de l'intercepteur) ; les lectures légères restent au délai par défaut. */
test('ACAL2075 — les lectures d\u2019ouverture d\u2019Expert partent à 60 s sans toast d\u2019expiration, les écritures non', () => {
  const config = (id) => actuel[id][0].config ?? {}
  for (const id of ['raccordement', 'troncons', 'productionMesuree', 'meteoFichier', 'comparer',
    'couverture', 'cibleFactures']) { // L93J-2 : 6,3 s seules, au-delà de 20 s avec les autres lectures de l'ouverture
    assert.equal(config(`calepinages.${id}`).timeout, 60000, `${id} : délai de lecture lent attendu`)
    assert.equal(config(`calepinages.${id}`).silencieuxExpiration, true, `${id} : aucun toast d'expiration attendu`)
  }
  for (const id of ['enregistrerRaccordement', 'enregistrerProductionMesuree', 'explications']) {
    assert.equal(config(`calepinages.${id}`).timeout, undefined, `${id} : délai par défaut attendu`)
    assert.notEqual(config(`calepinages.${id}`).silencieuxExpiration, true, `${id} : l'expiration doit rester dite`)
  }
})

/* ── Test-du-test : le golden ROUGIT sur une façade mutée ─────────────────── */
test('SPL291 — test-du-test : une URL mutée ou une clé retirée rougit', () => {
  const muteUrl = structuredClone(golden)
  muteUrl['calepinages.layout'][0].url = '/calepinage/calepinages/7/layout-MUTE/'
  assert.equal(comparerAuGolden(golden, muteUrl).length, 1)

  const sansCle = structuredClone(golden)
  delete sansCle['moteur.pose']
  assert.match(comparerAuGolden(golden, sansCle).join('\n'), /moteur\.pose : clé retirée/)

  const avecCleNeuve = { ...structuredClone(golden), 'calepinages.capaciteNeuve': [] }
  assert.deepEqual(comparerAuGolden(golden, avecCleNeuve), [], 'une clé neuve ne rougit pas')

  // Nombre de clés muté dans une copie du source ⇒ extraireCles s'écarte de 92.
  const src = lireSourceCalepinageApi()
  const mute = src.replace(/^ {4}modeles: \(\) =>[^\n]*\n/m, '')
  assert.notEqual(mute, src)
  assert.equal(extraireCles(mute).length, NOMBRE_CLES_EXTRAITES - 1)
})

/* ── ACAL2047 : la clé servie est celle que le serveur lit ────────────────── */
test("ACAL2047 — depuisModele pose l'en-tête `Idempotency-Key` (et le drapeau d'expiration) ; sans option, aucune config", async () => {
  APPELS.length = 0
  await calepinageApi.calepinages.depuisModele({ client_id: 3 }, { idempotencyKey: 'cle-2047', silencieuxExpiration: true })
  const [avec] = APPELS
  assert.equal(avec.url, '/calepinage/calepinages/depuis-modele/')
  assert.equal(avec.config.headers['Idempotency-Key'], 'cle-2047')
  assert.equal(avec.config.silencieuxExpiration, true)

  APPELS.length = 0
  await calepinageApi.calepinages.depuisModele({ client_id: 3 })
  assert.equal(APPELS[0].config, undefined)
})

test("ajouterPhoto pose l'en-tête `Idempotency-Key` quand une clé est donnée ; sans clé, la config reste celle d'avant", async () => {
  APPELS.length = 0
  await calepinageApi.calepinages.ajouterPhoto(7, formulaire(), { idempotencyKey: 'cle-photo-1' })
  const [avec] = APPELS
  assert.equal(avec.url, '/calepinage/calepinages/7/photos/')
  assert.equal(avec.config.headers['Idempotency-Key'], 'cle-photo-1')
  assert.equal(avec.config.suppressErrorToast, true)

  APPELS.length = 0
  await calepinageApi.calepinages.ajouterPhoto(7, formulaire())
  assert.deepEqual(APPELS[0].config, { suppressErrorToast: true })
})

/* ACAL767 — l'option `suppressErrorToast` d'`exportCsv` est COPIÉE dans la config axios : c'est ce maillon qui coupe le
   toast (l'intercepteur lit `config.suppressErrorToast`). Le golden ci-dessus n'appelle `exportCsv` que sans `options`. */
test('ACAL767 — exportCsv copie { suppressErrorToast: true } dans la config axios, et seulement alors', async () => {
  APPELS.length = 0
  await calepinageApi.calepinages.exportCsv(7, 'horaire', null, { suppressErrorToast: true })
  assert.equal(APPELS.length, 1)
  assert.equal(APPELS[0].config.suppressErrorToast, true)

  APPELS.length = 0
  await calepinageApi.calepinages.exportCsv(7, 'horaire', null)
  assert.equal(APPELS.length, 1)
  assert.ok(!('suppressErrorToast' in APPELS[0].config), 'sans option, la clé ne doit pas être portée')
})

test("ACAL2178 — enregistrer l'entrée électrique prévient les écrans de CE calepinage, et rend la réponse du serveur", async () => {
  const { ecouterMateriel } = await import(pathToFileURL(join(here, 'calepinageMateriel.js')).href)
  let vus = 0
  const arret = ecouterMateriel('7', () => { vus += 1 })
  const reponse = await calepinageApi.calepinages.enregistrerEntreeElectrique(7, { onduleur_produit: 3 })
  await calepinageApi.calepinages.enregistrerEntreeElectrique(8, { onduleur_produit: 3 })
  arret()
  assert.equal(vus, 1)
  assert.ok(reponse.data)
})

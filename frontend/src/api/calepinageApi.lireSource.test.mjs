import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { corpsDuFragment, lireSourceCalepinageApi } from './calepinage/lireSource.mjs'
import { extraireCles } from './calepinageApi.usage.test.mjs'

/* ============================================================================
   SPL292 — `lireSourceCalepinageApi()` recompose la façade et ses fragments.
   ----------------------------------------------------------------------------
   Sans ce lecteur, une clé déplacée dans `api/calepinage/<theme>.js` sortirait
   silencieusement des gardes de SOURCE (`calepinageApi.test.mjs`,
   `calepinageApi.usage.test.mjs`) : faux vert. On le prouve sur un arbre
   TEMPORAIRE (jamais sur le dépôt), puis on vérifie le dépôt réel.
   ========================================================================== */

const here = dirname(fileURLToPath(import.meta.url))

const FACADE = [
  "import api from './axios'",
  "import { fragment } from './calepinage/fragment'",
  '',
  'const calepinageApi = {',
  '  calepinages: {',
  "    layout: (id) => api.get(`/calepinage/calepinages/${id}/layout/`),",
  '    ...fragment,',
  '  },',
  '  moteur: {',
  "    calculer: (corps) => api.post('/calepinage/moteur/calculer/', corps),",
  '  },',
  '}',
  '',
  'export default calepinageApi',
  '',
].join('\n')

const FRAGMENT = [
  "import api from '../axios'",
  "import { pivot } from './_base'",
  '',
  'export const fragment = {',
  '    // CALX1 — première clé déplacée.',
  '    sorties: (id) => api.get(`${pivot(id)}sorties/`),',
  '    archiver: (id) =>',
  '      api.post(`${pivot(id)}archiver/`),',
  '}',
  '',
].join('\n')

const BASE = 'export const pivot = (id) => `/calepinage/calepinages/${id}/`\n'

function arbre(avecFragment) {
  const racine = mkdtempSync(join(tmpdir(), 'spl292-'))
  mkdirSync(join(racine, 'calepinage'))
  writeFileSync(join(racine, 'calepinageApi.js'), FACADE)
  writeFileSync(join(racine, 'calepinage', '_base.js'), BASE)
  if (avecFragment) writeFileSync(join(racine, 'calepinage', 'fragment.js'), FRAGMENT)
  return racine
}

function cles(code) {
  return extraireCles(code).map((c) => `${c.namespace}.${c.cle}`).sort()
}

test('SPL292 — un fragment de 2 clés est spliçé dans `calepinages` à la place de `...fragment,`', () => {
  const racine = arbre(true)
  try {
    // Rouge AVANT lireSource : la façade seule ne porte pas les 2 clés.
    assert.deepEqual(cles(readFileSync(join(racine, 'calepinageApi.js'), 'utf8')),
      ['calepinages.layout', 'moteur.calculer'])
    const texte = lireSourceCalepinageApi(racine)
    assert.deepEqual(cles(texte),
      ['calepinages.archiver', 'calepinages.layout', 'calepinages.sorties', 'moteur.calculer'])
    // Le corps est inséré VERBATIM, commentaire compris, et `_base.js` suit.
    assert.match(texte, / {4}\/\/ CALX1 — première clé déplacée\.\n {4}sorties:/)
    assert.ok(texte.endsWith(BASE))
    assert.doesNotMatch(texte, /\.\.\.fragment,/)
  } finally {
    rmSync(racine, { recursive: true, force: true })
  }
})

test('SPL292 — sans fichier de fragment, la ligne de spread reste telle quelle', () => {
  const racine = arbre(false)
  try {
    const texte = lireSourceCalepinageApi(racine)
    assert.equal(texte, `${FACADE}\n${BASE}`)
  } finally {
    rmSync(racine, { recursive: true, force: true })
  }
})

test('SPL292 — dépôt réel : façade + `_base.js`, 155 clés (D-ACAL-374 +2 `facteurCo2`/`enregistrerFacteurCo2`, R104-10 +1 `nePlusRetenirVariante`, ACAL2178 +2 `ecartsDevis`/`arbitrerDevis`, lot 73 +1 `duLead`, ACAL1917 +1 `couverture`, ACAL1320 +1 `apercuResync`, ACAL1508 +1 `sldPdf`, T4-X5-010 +1 `apercuDevis`, H3 +1, ACAL840 +2, ACAL887 +2, ACAL847 +1, ACAL860 +1, ACAL871 +1, ACAL761 +1, ACAL617/628/631 +3, ACAL536 +1, ACAL719 +1, ACAL600 +1, ACAL559 +4, ACAL535 +1, ACAL960 +1, ACAL466 +1, ACAL488 +2, ACAL469 +1, ACAL242 +4, ACAL268 +1, ACAL203 +2, ACAL364 −1, ACAL311 +1, ACAL400 +3, ACAL392 +1, ACAL405 +3), la racine `pivot` est lisible', () => {
  const facade = readFileSync(join(here, 'calepinageApi.js'), 'utf8')
  const base = readFileSync(join(here, 'calepinage', '_base.js'), 'utf8')
  const texte = lireSourceCalepinageApi()
  // SPL293+ — les fragments (`...<theme>,`) sont spliçés : le texte recomposé
  // n'est plus façade + base, mais ne contient plus AUCUNE ligne de spread de
  // fragment, finit par `_base.js` et porte le corps de chaque fragment.
  const fragments = readdirSync(join(here, 'calepinage'))
    .filter((f) => f.endsWith('.js') && f !== '_base.js').map((f) => f.slice(0, -3))
  for (const nom of fragments) {
    assert.doesNotMatch(texte, new RegExp(`^ {4}\\.\\.\\.${nom},`, 'm'))
    assert.ok(facade.includes(`    ...${nom},`), `la façade compose ...${nom}`)
    const corps = corpsDuFragment(readFileSync(join(here, 'calepinage', `${nom}.js`), 'utf8'), nom)
    assert.ok(corps.length > 0 && texte.includes(corps.join('\n')), `corps de ${nom} spliçé`)
  }
  assert.ok(texte.endsWith(base))
  assert.equal(extraireCles(texte).length, 155)
  assert.match(texte, /const pivot = \(id\) => `\/calepinage\/calepinages\/\$\{id\}\/`/)
  // Aucun jumeau : `pivot` n'est plus DÉFINI dans la façade.
  assert.doesNotMatch(facade, /const pivot =/)
})

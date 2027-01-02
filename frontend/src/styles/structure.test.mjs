// SPL282 — structure d'index.css : il ne porte AUCUNE règle, seulement des
// @import et des commentaires. Le CSS vit dans styles/<propriétaire>/NN-<thème>.css,
// importé dans l'ordre d'origine (la cascade en dépend). Le nombre de fichiers
// n'est figé nulle part : tout est recompté depuis index.css et le disque.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const INDEX = join(HERE, '..', 'index.css')
const source = readFileSync(INDEX, 'utf8')
const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, '')
const instructions = sansCommentaires.split('\n').map((l) => l.trim()).filter(Boolean)

// Imports hors styles/<dossier>/ : Tailwind, jetons, feuille d'impression.
const IMPORTS_RACINE = new Set([
  '@import "tailwindcss";', '@import "./design/tokens.css";', '@import "./styles/print.css";',
])
const SOUS_DOSSIER = /^@import "\.\/styles\/([^/"]+)\/([^/"]+\.css)";$/
const importsStyles = instructions.map((l) => l.match(SOUS_DOSSIER)).filter(Boolean)

test('SPL282 — index.css ne contient que des @import et des commentaires', () => {
  const regles = instructions.filter((l) => !IMPORTS_RACINE.has(l) && !SOUS_DOSSIER.test(l))
  assert.deepEqual(regles, [], `règle(s) CSS restée(s) dans index.css : ${regles.slice(0, 3).join(' | ')}`)
  assert.ok(importsStyles.length > 0, 'index.css doit importer au moins un fichier de styles/<propriétaire>/')
})

test('SPL282 — chaque @import désigne un fichier existant sous styles/<propriétaire>/', () => {
  for (const [, dossier, fichier] of importsStyles) {
    assert.ok(existsSync(join(HERE, dossier, fichier)), `@import absent du disque : styles/${dossier}/${fichier}`)
  }
  assert.equal(new Set(importsStyles.map((m) => m[0])).size, importsStyles.length, '@import en double')
})

test('SPL282 — la numérotation NN est strictement croissante dans l\'ordre des imports', () => {
  const numeros = importsStyles
    .map(([, , fichier]) => fichier.match(/^(\d+)-/))
    .filter(Boolean)
    .map((m) => Number(m[1]))
  assert.ok(numeros.length > 0, 'aucun fichier numéroté NN-<thème>.css')
  for (let i = 1; i < numeros.length; i += 1) {
    assert.ok(numeros[i] > numeros[i - 1], `NN pas strictement croissant : ${numeros[i - 1]} puis ${numeros[i]}`)
  }
})

test('SPL282 — aucun fichier de styles/<propriétaire>/ n\'est orphelin', () => {
  const importes = new Set(importsStyles.map(([, dossier, fichier]) => `${dossier}/${fichier}`))
  const presents = []
  for (const dossier of readdirSync(HERE)) {
    if (!statSync(join(HERE, dossier)).isDirectory()) continue
    for (const f of readdirSync(join(HERE, dossier))) {
      if (f.endsWith('.css')) presents.push(`${dossier}/${f}`)
    }
  }
  const orphelins = presents.filter((p) => !importes.has(p))
  assert.deepEqual(orphelins, [], `fichier(s) jamais importé(s) par index.css : ${orphelins.join(', ')}`)
})

// AVIS48 — le plancher tactile de 44 px vit dans `@layer base` : hors couche il
// l'emportait sur les utilitaires Tailwind et rabotait `min-h-12` / `min-h-14`.
test('AVIS48 — la règle du plancher tactile de 44 px est dans un bloc @layer base', () => {
  const css = readFileSync(join(HERE, 'deploy', '01-base.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const pile = []
  let debut = 0
  let enveloppes = null
  for (let i = 0; i < css.length; i += 1) {
    if (css[i] === '{') { pile.push(css.slice(debut, i).trim()); debut = i + 1 }
    else if (css[i] === '}') { pile.pop(); debut = i + 1 }
    else if (css[i] === ';') { debut = i + 1 }
    else if (css.startsWith('min-height: 44px', i) && pile.some((p) => p.includes('[role="button"]'))) {
      enveloppes = [...pile]
      break
    }
  }
  assert.ok(enveloppes, 'règle min-height: 44px du plancher tactile introuvable')
  assert.ok(enveloppes.includes('@layer base'), `règle hors @layer base : ${enveloppes.join(' > ')}`)
  assert.ok(enveloppes.some((p) => p.startsWith('@media') && p.includes('pointer: coarse')), 'doit rester sous @media (pointer: coarse)')
})

// L5 m2 — à 390 px, « 388 en retard (équipe) » était coupé au bord droit.
test('accueil au téléphone : le mot sous une tuile passe à la ligne', () => {
  const css = readFileSync(join(HERE, 'deploy', '31-menu-apps.css'), 'utf8')
  assert.match(css, /@media \(max-width: 768px\) \{[^@]*\.home-menu-tile-compte \{ white-space: normal; \}/)
})

const regleDe = (fichier, selecteur) => {
  const css = readFileSync(join(HERE, 'deploy', fichier), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const debut = css.indexOf(selecteur)
  assert.ok(debut > 0, `règle absente de ${fichier} : ${selecteur}`)
  return css.slice(debut, css.indexOf('}', debut))
}

test('au doigt, la case et l\'interrupteur gardent leur forme (pas 44 px de haut)', () => {
  assert.match(regleDe('01-base.css', 'button:is([role="checkbox"], [role="switch"])[data-state] {'), /min-height: 0;/)
})

test('au téléphone, la barre des actions groupées passe au-dessus de la barre d\'onglets', () => {
  const barre = readFileSync(join(HERE, '..', 'ui', 'datatable', 'BulkActionBar.jsx'), 'utf8')
  assert.match(barre, /'dt-barre-selection fixed /)
  assert.match(regleDe('12-progression-mobile.css', '.dt-barre-selection {'), /bottom: calc\(64px \+/)
})

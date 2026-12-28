// Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs
// (regardés : src/styles/structure.test.mjs, qui ne juge que l'ordre des @import, et
// src/styles/chantiers/, dont les jetons n'ont pas de source dans docs/).
// Les jetons du CRM ont UNE source, docs/audits/l5-crm-commun/jetons-maquette.css,
// partagée avec la session du suivi. Ce test lit les deux fichiers et compare
// chaque variable, nom et valeur.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ICI = dirname(fileURLToPath(import.meta.url))
const lire = (...morceaux) => readFileSync(join(ICI, ...morceaux), 'utf8')
const sansCommentaires = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const SOURCE = sansCommentaires(lire('..', '..', '..', '..', 'docs', 'audits', 'l5-crm-commun', 'jetons-maquette.css'))
const CODE = sansCommentaires(lire('00-jetons-crm.css'))

// Un bloc = un sélecteur et ses déclarations ; aucun des deux fichiers n'imbrique.
function blocs(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selecteur, corps]) => ({
    selecteur: selecteur.trim(),
    declarations: corps.split(';').map((d) => d.trim()).filter(Boolean),
  }))
}

function variables(declarations) {
  return declarations.map((d) => {
    const coupe = d.indexOf(':')
    return [d.slice(0, coupe).trim(), d.slice(coupe + 1).trim().replace(/\s+/g, ' ')]
  })
}

test('le fichier de jetons ne porte qu\'une règle, sur la classe .crm-jetons', () => {
  const regles = blocs(CODE)
  assert.deepEqual(regles.map((r) => r.selecteur), ['.crm-jetons'])
  assert.equal(CODE.replace(/([^{}]+)\{([^{}]*)\}/g, '').trim(), '', 'rien hors de la règle')
})

test('rien dans cette règle n\'est autre chose qu\'une variable', () => {
  const [{ declarations }] = blocs(CODE)
  const intrus = variables(declarations).map(([nom]) => nom).filter((nom) => !nom.startsWith('--'))
  assert.deepEqual(intrus, [])
})

test('chaque variable de la source est dans le code, même nom, même valeur, même ordre', () => {
  const source = blocs(SOURCE)
  assert.equal(source.length, 1, 'la source tient en un seul bloc')
  const attendu = variables(source[0].declarations)
  const obtenu = variables(blocs(CODE)[0].declarations)
  assert.ok(attendu.length > 0, 'la source déclare des variables')
  assert.deepEqual(obtenu, attendu)
})

test('aucune variable n\'est déclarée deux fois', () => {
  const noms = variables(blocs(CODE)[0].declarations).map(([nom]) => nom)
  assert.equal(new Set(noms).size, noms.length)
})

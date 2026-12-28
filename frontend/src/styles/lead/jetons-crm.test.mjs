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

/* L5S-141 — le trait entre deux lignes de la file se voit : contraste APCA (Lc) d'au moins 15 sur la
   pièce, dans les deux thèmes. Le thème sombre reprend la règle claire, sauf ce qu'une règle sombre
   redirait ; les jetons du CRM n'en ont aucune aujourd'hui. */
const SUIVI = sansCommentaires(lire('suivi.css'))

const jetons = (theme) => Object.fromEntries(blocs(CODE)
  .filter((r) => theme === 'sombre' || !/dark|sombre/.test(r.selecteur))
  .flatMap((r) => variables(r.declarations)))

function rvba(valeur) {
  const hexa = /^#([0-9a-f]{6})$/i.exec(valeur)
  if (hexa) return [0, 2, 4].map((i) => parseInt(hexa[1].slice(i, i + 2), 16)).concat(1)
  const fonction = /^rgba?\(([^)]+)\)$/.exec(valeur)
  assert.ok(fonction, `couleur lisible : ${valeur}`)
  const [r, v, b, a = 1] = fonction[1].split(',').map(Number)
  return [r, v, b, a]
}

// APCA 0.1.9 : la clarté d'un sRGB, les noirs relevés, puis l'écart selon le sens.
function clarte([r, v, b]) {
  const y = 0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (v / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4
  return y < 0.022 ? y + (0.022 - y) ** 1.414 : y
}

function lc(trait, fond) {
  const [r, v, b, a] = trait
  const pose = [r, v, b].map((c, i) => c * a + fond[i] * (1 - a))
  const yt = clarte(pose)
  const yf = clarte(fond)
  const s = yf > yt ? (yf ** 0.56 - yt ** 0.57) * 1.14 : (yf ** 0.65 - yt ** 0.62) * 1.14
  return Math.abs(s) < 0.1 ? 0 : (Math.abs(s) - 0.027) * 100
}

test('le trait entre les lignes de la file atteint Lc 15 sur la pièce, clair et sombre', () => {
  const trait = /li\.cs-ligne::after\s*\{[^}]*border-bottom:\s*1px solid var\((--[\w-]+)\)/.exec(SUIVI)
  assert.ok(trait, 'la feuille du suivi dessine le trait avec un jeton')
  for (const theme of ['clair', 'sombre']) {
    const t = jetons(theme)
    const mesure = lc(rvba(t[trait[1]]), rvba(t['--surface']))
    assert.ok(mesure >= 15, `${theme} : Lc ${mesure.toFixed(1)}`)
  }
})

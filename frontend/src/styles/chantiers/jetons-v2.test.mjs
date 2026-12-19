// Nouveau fichier car : premier fichier du dossier de style du module
// ACHT1100 — les jetons v2 du module Chantiers (--ch-*) ne vivent que sous
// .chantiers-v2 : un jeton posé sur :root (ou tout autre sélecteur) déborderait
// sur les autres écrans. Toutes les feuilles de styles/ sont lues depuis le disque.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postcss from 'postcss'

const HERE = dirname(fileURLToPath(import.meta.url))
const STYLES = join(HERE, '..')
const JETONS = join(HERE, '60-jetons-v2.css')

// Analyse réelle par postcss : on lit les déclarations de l'arbre obtenu, pas le texte.
const analyser = (chemin) => postcss.parse(readFileSync(chemin, 'utf8'), { from: chemin })

// Chaque déclaration `--ch-x:` avec la pile des sélecteurs/@règles qui l'enveloppent.
function declarations(css) {
  const out = []
  css.walkDecls((d) => {
    if (!d.prop.startsWith('--ch-')) return
    const pile = []
    for (let p = d.parent; p && p.type !== 'root'; p = p.parent) {
      pile.unshift(p.type === 'atrule' ? `@${p.name} ${p.params}`.trim() : p.selector)
    }
    out.push({ nom: d.prop, pile })
  })
  return out
}

function feuilles(dossier) {
  const tout = []
  for (const f of readdirSync(dossier)) {
    const p = join(dossier, f)
    if (statSync(p).isDirectory()) tout.push(...feuilles(p))
    else if (f.endsWith('.css')) tout.push(p)
  }
  return tout
}

const sousChantiers = (pile) => {
  const regle = pile.filter((p) => !p.startsWith('@')).at(-1) || ''
  return regle !== '' && regle.split(',').every((s) => /(^|\s)\.chantiers-v2(?![\w-])/.test(s.trim()))
}

test('ACHT1100 — tout jeton --ch-* est déclaré sous .chantiers-v2, jamais sur :root', () => {
  const fautifs = []
  for (const p of feuilles(STYLES)) {
    for (const d of declarations(analyser(p))) {
      if (!sousChantiers(d.pile)) fautifs.push(`${p.slice(STYLES.length + 1)} : ${d.nom} sous « ${d.pile.join(' > ') || '(racine)'} »`)
    }
  }
  assert.deepEqual(fautifs, [])
})

test('ACHT1100 — la feuille de jetons pose les jetons de base, en clair et en sombre', () => {
  const decl = declarations(analyser(JETONS))
  const clair = new Set(decl.filter((d) => d.pile.at(-1) === '.chantiers-v2').map((d) => d.nom))
  const sombre = new Set(decl.filter((d) => d.pile.at(-1) === '.dark .chantiers-v2').map((d) => d.nom))
  for (const nom of ['--ch-navy', '--ch-or', '--ch-fond', '--ch-surface', '--ch-texte-1', '--ch-texte-2']) {
    assert.ok(clair.has(nom), `${nom} absent du thème clair`)
  }
  for (const nom of sombre) assert.ok(clair.has(nom), `${nom} n'existe qu'en sombre`)
  assert.ok(sombre.has('--ch-fond') && sombre.has('--ch-texte-1'), 'le thème sombre doit redéfinir fond et texte')
})

test('ACHT1100 — la feuille de jetons ne porte que des jetons, sans couleur hexadécimale', () => {
  const hors = []
  const hex = []
  analyser(JETONS).walkDecls((d) => {
    if (!d.prop.startsWith('--ch-')) hors.push(d.prop)
    if (/#[0-9a-fA-F]{3,8}\b/.test(d.value)) hex.push(`${d.prop}: ${d.value}`)
  })
  assert.deepEqual(hex, [])
  assert.deepEqual(hors, [])
})

test('ACHT1100 — chaque var(--ch-*) utilisée dans les styles du module existe', () => {
  const connus = new Set(declarations(analyser(JETONS)).map((d) => d.nom))
  const inconnus = []
  for (const p of feuilles(HERE)) {
    analyser(p).walkDecls((d) => {
      for (const m of d.value.matchAll(/var\(\s*(--ch-[\w-]+)/g)) {
        if (!connus.has(m[1])) inconnus.push(`${p.slice(HERE.length + 1)} : ${m[1]}`)
      }
    })
  }
  assert.deepEqual(inconnus, [])
})

// Preuve du mutant : l'analyseur doit voir un jeton posé sous :root comme fautif.
test('ACHT1100 — mutant « jeton sous :root » : détecté', () => {
  const mutant = postcss.parse(':root { --ch-fuite: 1px }\n.chantiers-v2 { --ch-ok: 2px }')
  const fautifs = declarations(mutant).filter((d) => !sousChantiers(d.pile)).map((d) => d.nom)
  assert.deepEqual(fautifs, ['--ch-fuite'])
})

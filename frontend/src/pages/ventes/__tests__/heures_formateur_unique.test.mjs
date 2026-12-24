// LOT69 (D-ACAL-120) — garde : un écran des ventes n'affiche jamais une date ou une heure au fuseau du poste.
// Seuls `dateMaroc`, `dateHeureMaroc` (lib/format.js) et `heureMaroc` (lib/dateLocale.js) sont permis.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'

const SRC = fileURLToPath(new URL('../../../', import.meta.url))
const RACINES = ['pages/ventes', 'features/ventes']
// Liste blanche explicite : chaque entrée dit pourquoi.
const LISTE_BLANCHE = new Set([
  'pages/ventes/ToitureDesign.jsx', // fichier mur, tenu par une autre session : non modifié
])
const INTERDITS = ['toLocaleDateString(', 'toLocaleTimeString(', 'formatDate(', 'formatDateTime(']

function sources(dossier) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(chemin)
    return /\.(m?js|jsx|ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [chemin] : []
  })
}

test('aucun formatage de date hors du formateur unique dans les ventes', () => {
  const fautes = []
  for (const fichier of RACINES.flatMap((r) => sources(join(SRC, r)))) {
    const nom = relative(SRC, fichier).replaceAll('\\', '/')
    if (LISTE_BLANCHE.has(nom)) continue
    readFileSync(fichier, 'utf8').split('\n').forEach((ligne, i) => {
      if (INTERDITS.some((motif) => ligne.includes(motif))) fautes.push(`${nom}:${i + 1}`)
    })
  }
  assert.deepEqual(fautes, [])
})

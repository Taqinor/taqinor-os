/* D-ACAL-120 — une date ou une heure AFFICHÉE par le calepinage passe par le formateur unique : `heureMaroc`
   (`lib/dateLocale.js`), `dateMaroc` / `dateHeureMaroc` (`lib/format.js`). Cette garde lit les sources. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const RACINE = fileURLToPath(new URL('..', import.meta.url))

// Fichiers tenus par une autre session (lecture seule pour ce lot) : à retirer d'ici quand ils repassent par la garde.
const TENUS_AILLEURS = [/^electrique\//, /^SchemaUnifilairePanel/, /^atelier\/coque\/etapes\/EtapeSchema/]

// Exceptions légitimes : aucun instant n'y est lu dans le fuseau du poste.
const EXCEPTIONS = {
  // Une date `AAAA-MM-JJ` fabriquée en UTC et lue en UTC (« 21 décembre ») : un jour calendaire, pas un instant.
  'atelier/coque/etapes/panneaux/formats.js': ['toLocaleDateString('],
  // Le NOM d'un mois (`new Date(2000, m - 1, 1)`), fabriqué et lu dans le même fuseau.
  'atelier/PanneauOptimiser.jsx': ['toLocaleDateString('],
}

const INTERDITS = ['toLocaleDateString(', 'toLocaleTimeString(', 'toLocaleString(', 'Intl.DateTimeFormat', 'formatDate(', 'formatDateTime(']

const sansCommentaires = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

function sources(dossier) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(chemin)
    return /\.(jsx?|mjs|tsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [chemin] : []
  })
}

test('aucun fichier du calepinage ne formate une date hors du formateur unique', () => {
  const fautes = sources(RACINE).flatMap((chemin) => {
    const nom = relative(RACINE, chemin).replaceAll('\\', '/')
    if (TENUS_AILLEURS.some((r) => r.test(nom))) return []
    const code = sansCommentaires(readFileSync(chemin, 'utf8'))
    return INTERDITS.filter((motif) => code.includes(motif) && !EXCEPTIONS[nom]?.includes(motif)).map((motif) => `${nom} : ${motif}`)
  })
  assert.deepEqual(fautes, [])
})

test('chaque exception déclarée existe encore', () => {
  for (const [nom, motifs] of Object.entries(EXCEPTIONS)) {
    const code = sansCommentaires(readFileSync(join(RACINE, nom), 'utf8'))
    for (const motif of motifs) assert.ok(code.includes(motif), `${nom} : ${motif} n’y est plus, retirer l’exception`)
  }
})

// Lot P1 — petits outils locaux des scripts `lotP1-*.mjs`. Ni `_commun.mjs` ni les fichiers des lots précédents ne sont modifiés.
// Lecture de page, lecture d'API (GET), relevé de chiffres entre deux lancements. Aucune écriture, aucun envoi.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { SORTIE } from './_commun.mjs'

export { API_CAL, aller, dire, trouverCles } from './lotO2-outils.mjs'

/** Texte entier visible de la page (espaces repliés). */
export async function textePage(page) {
  return (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
}

/** Extrait de `texte` autour du premier motif (jusqu'à `apres` caractères), ou null. */
export function extrait(texte, motif, apres = 160) {
  const m = motif.exec(texte || '')
  return m ? texte.slice(m.index, m.index + apres) : null
}

/** Premier nombre (virgule ou point décimal, espaces fines de milliers) d'un texte, ou null. */
export function premierNombre(texte) {
  const m = /-?\d[\d\s\u00a0\u202f]*(?:[.,]\d+)?/.exec(texte || '')
  return m ? Number(m[0].replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')) : null
}

/** Garde un relevé JSON dans SORTIE/releves/<nom>.json (pour comparer deux lancements). */
export function garderReleve(nom, valeur) {
  mkdirSync(join(SORTIE, 'releves'), { recursive: true })
  writeFileSync(join(SORTIE, 'releves', `${nom}.json`), `${JSON.stringify(valeur, null, 2)}\n`)
}
export function lireReleve(nom) {
  const f = join(SORTIE, 'releves', `${nom}.json`)
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
}

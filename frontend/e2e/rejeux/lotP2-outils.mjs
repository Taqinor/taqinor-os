// Lot P2 (ACAL1204 à ACAL1277, acceptation ACAL1254) — petits outils locaux des scripts `lotP2-*.mjs`.
// Rien ici ne touche `_commun.mjs` : ce sont des lectures de page, de JSON et de PDF (GET), jamais un envoi,
// jamais une acceptation, jamais une signature, jamais un réglage de société.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE_API, SORTIE } from './_commun.mjs'

/** Rectangle (x, y, w, h, droite, bas) du premier élément visible du sélecteur, ou null. */
export async function boite(page, selecteur) {
  return page.locator(selecteur).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), droite: Math.round(r.right), bas: Math.round(r.bottom) }
  }, null, { timeout: 4_000 }).catch(() => null)
}

/** Deux rectangles se recouvrent-ils (au pixel près) ? */
export const serecouvrent = (a, b) => a.x < b.droite && b.x < a.droite && a.y < b.bas && b.y < a.bas

/** `pdftotext` est-il installé sur la machine qui lance le rejeu ? */
export function pdftotextPresent() {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' })
    return true
  } catch (e) {
    return e.code !== 'ENOENT'
  }
}

/**
 * GET d'un PDF par l'API avec la session de la page ; sauvegarde SORTIE/documents/<nom>.
 * Rend { statut, type, taille, fichier, pages } (pages = texte page par page, index 0 = page 1, ou null).
 */
export async function pdfParGet(page, chemin, nom) {
  const reponse = await page.request.get(`${BASE_API}${chemin}`)
  const corps = await reponse.body().catch(() => Buffer.alloc(0))
  const rendu = { statut: reponse.status(), type: reponse.headers()['content-type'] || '', taille: corps.length, fichier: null, pages: null }
  if (!corps.length) return rendu
  const dossierDocs = join(SORTIE, 'documents')
  mkdirSync(dossierDocs, { recursive: true })
  rendu.fichier = join(dossierDocs, nom)
  writeFileSync(rendu.fichier, corps)
  if (corps.subarray(0, 4).toString('latin1') !== '%PDF' || !pdftotextPresent()) return rendu
  try {
    const sortie = execFileSync('pdftotext', ['-layout', rendu.fichier, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8')
    const pages = sortie.split('\f')
    if (pages.length && pages[pages.length - 1].trim() === '') pages.pop()
    rendu.pages = pages
  } catch { /* pdftotext a échoué : pages reste null */ }
  return rendu
}

/** Phrase de preuve HTTP d'un PDF téléchargé. */
export const phrasePdf = (d) => `statut ${d.statut}, ${d.type || 'type absent'}, ${d.taille} octets, ${d.pages ? d.pages.length : '?'} page(s) lue(s)`

/** Extrait de `texte` autour de la première occurrence de `motif` (± marge caractères), espaces écrasés ; null si absent. */
export function extrait(texte, motif, marge = 90) {
  const m = (motif instanceof RegExp ? motif : new RegExp(motif.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).exec(texte)
  if (!m) return null
  return texte.slice(Math.max(0, m.index - marge), m.index + m[0].length + marge).replace(/\s+/g, ' ').trim()
}

/** Texte court d'une valeur JSON, pour `texte_lu`. */
export const dire = (valeur, max = 480) => {
  const texte = JSON.stringify(valeur)
  return texte === undefined ? 'undefined' : texte.slice(0, max)
}

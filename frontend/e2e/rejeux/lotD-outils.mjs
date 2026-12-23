// Outils locaux du lot D (documents, parcours, liste) : ce que le socle `_commun.mjs` n'offre pas.
//   - télécharger un PDF / DXF par l'API (lecture seule, GET) et lire l'en-tête HTTP ;
//   - lire le texte et les coordonnées des mots d'un PDF avec `pdftotext` (poppler) ;
//   - rendre une page de PDF en PNG avec `pdftoppm`, pour le relecteur.
// Rien ici n'écrit dans l'application : un document se prouve par la réponse HTTP lue.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BASE_API, SORTIE } from './_commun.mjs'

export const PREFIXE_API = '/api/django/calepinage/calepinages'

/** `pdftotext` / `pdftoppm` sont-ils installés sur la machine qui lance le rejeu ? */
export function outilsPdfPresents() {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' })
    return true
  } catch (e) {
    // pdftotext -v rend parfois un code non nul tout en existant : on distingue « introuvable ».
    return e.code !== 'ENOENT'
  }
}

/**
 * GET d'un document ; sauvegarde le corps dans SORTIE/documents/<nom>.
 * Rend { statut, type, taille, debut, fichier } (fichier = null si le corps est vide).
 */
export async function telecharger(page, chemin, nom) {
  let reponse = await page.request.get(`${BASE_API}${chemin}`)
  // ACAL2174 — 202 = préparation en cours : la même route est redemandée.
  for (let essai = 0; reponse.status() === 202 && essai < 100; essai += 1) {
    await new Promise((suite) => { setTimeout(suite, 3000) })
    reponse = await page.request.get(`${BASE_API}${chemin}`)
  }
  const corps = await reponse.body().catch(() => Buffer.alloc(0))
  const dossierDocs = join(SORTIE, 'documents')
  mkdirSync(dossierDocs, { recursive: true })
  let fichier = null
  if (corps.length) {
    fichier = join(dossierDocs, nom)
    writeFileSync(fichier, corps)
  }
  return {
    statut: reponse.status(),
    type: reponse.headers()['content-type'] || '',
    taille: corps.length,
    debut: corps.subarray(0, 8).toString('latin1'),
    fichier,
    corps,
  }
}

/** Phrase de preuve HTTP : « 200 application/pdf 183442 octets, débute par %PDF-1.7 ». */
export function phraseHttp(d, libelle = '') {
  return `${libelle ? `${libelle} : ` : ''}statut ${d.statut}, ${d.type || 'type absent'}, ${d.taille} octets, débute par ${JSON.stringify(d.debut)}`
}

/** Texte du PDF, page par page (index 0 = page 1). Rend null si pdftotext manque ou échoue. */
export function pagesDuPdf(fichier) {
  try {
    const sortie = execFileSync('pdftotext', ['-layout', fichier, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8')
    const pages = sortie.split('\f')
    if (pages.length && pages[pages.length - 1].trim() === '') pages.pop()
    return pages
  } catch {
    return null
  }
}

/**
 * Mots et coordonnées (points PDF) : [{ largeur, hauteur, mots: [{ t, x1, x2, y1, y2, h }] }].
 * `h` = hauteur de la boîte du mot, qui approche la taille de police (un peu au-dessus : ≈ 1,1 à 1,2 fois).
 */
export function motsDuPdf(fichier) {
  try {
    const dossierTmp = mkdtempSync(join(tmpdir(), 'lotd-bbox-'))
    const html = join(dossierTmp, 'bbox.html')
    execFileSync('pdftotext', ['-bbox', fichier, html])
    const texte = readFileSync(html, 'utf8')
    const pages = []
    for (const bloc of texte.split('<page ').slice(1)) {
      const entete = /width="([\d.]+)" height="([\d.]+)"/.exec(bloc)
      const mots = []
      const motif = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g
      let m
      while ((m = motif.exec(bloc))) {
        const [x1, y1, x2, y2] = [m[1], m[2], m[3], m[4]].map(Number)
        mots.push({ t: m[5].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"), x1, x2, y1, y2, h: y2 - y1 })
      }
      pages.push({ largeur: Number(entete?.[1]), hauteur: Number(entete?.[2]), mots })
    }
    return pages
  } catch {
    return null
  }
}

/** Rend la page n (1-based) en PNG dans SORTIE/documents ; rend le chemin ou null. `resolution` en dpi. */
export function pageEnPng(fichier, numero, etiquette, resolution = 70) {
  try {
    const dossierDocs = join(SORTIE, 'documents')
    mkdirSync(dossierDocs, { recursive: true })
    const base = join(dossierDocs, `${etiquette}-p${numero}`)
    execFileSync('pdftoppm', ['-png', '-r', String(resolution), '-f', String(numero), '-l', String(numero), '-singlefile', fichier, base])
    return `${base}.png`
  } catch {
    return null
  }
}

/**
 * Affiche la page n du PDF (rendue par `pdftoppm`) dans la fenêtre du navigateur : la capture qui suit
 * (`preuve` photographie la page courante) est alors LE PDF, pas l'écran de l'application.
 * Rend '' si l'image est affichée ; sinon la phrase à ajouter à `texte_lu` pour dire que la capture
 * n'est pas le PDF. La page de l'application est perdue : le script rouvre ses adresses avec `ouvrir`.
 */
export async function afficherPageDuPdf(page, fichier, numero, etiquette) {
  if (!fichier) return "capture : page de l'application, pas le PDF (aucun PDF lu)"
  const png = pageEnPng(fichier, numero, etiquette, 90)
  if (!png) return "capture : page de l'application, pas le PDF (pdftoppm absent ou en échec)"
  try {
    const base64 = readFileSync(png).toString('base64')
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#777"><img id="pdf-page" alt="PDF page ${numero}" style="display:block;margin:0 auto;max-width:100%;max-height:100vh" src="data:image/png;base64,${base64}"></body></html>`)
    await page.waitForFunction(() => { const i = document.getElementById('pdf-page'); return Boolean(i) && i.complete && i.naturalWidth > 0 }, null, { timeout: 10_000 })
    return ''
  } catch {
    return "capture : page de l'application, pas le PDF (l'image du PDF n'a pas pu être affichée)"
  }
}

/** Ajoute la mention de `afficherPageDuPdf` (si elle n'est pas vide) à un texte lu. */
export const avecMention = (texte, mention) => (mention ? `${texte} ; ${mention}` : texte)

/** Premier index de page (0-based) dont le texte correspond, ou -1. */
export function pageContenant(pages, motif) {
  return pages.findIndex((p) => (motif instanceof RegExp ? motif.test(p) : p.includes(motif)))
}

/** Extrait de texte autour de la première occurrence d'un motif (pour `texte_lu`). */
export function extrait(texte, motif, avant = 40, apres = 160) {
  const m = motif instanceof RegExp ? motif.exec(texte) : { index: texte.indexOf(motif), 0: motif }
  if (!m || m.index < 0) return null
  return texte.slice(Math.max(0, m.index - avant), m.index + String(m[0]).length + apres).replace(/\s+/g, ' ').trim()
}

export const fichierExiste = (f) => Boolean(f) && existsSync(f)

/**
 * Ouvre un à un les « ? » (aria-label « Pourquoi ce chiffre ? ») d'une zone et rend le premier popover dont le
 * texte correspond au motif : { grandeur, texte, total, lues } ; `texte` = null si aucun ne correspond.
 * Geste local (rien n'est enregistré) ; chaque popover est refermé par Échap.
 */
export async function sonderPourquoi(page, zone, motif, { max = 40 } = {}) {
  const boutons = page.locator(`${zone} button[aria-label="Pourquoi ce chiffre ?"]`)
  const total = await boutons.count()
  const lues = []
  for (let i = 0; i < Math.min(total, max); i += 1) {
    const bouton = boutons.nth(i)
    const grandeur = await bouton.getAttribute('data-grandeur')
    try {
      await bouton.scrollIntoViewIfNeeded({ timeout: 2_000 })
      await bouton.click({ timeout: 2_000 })
      const contenu = page.locator('[data-radix-popper-content-wrapper]').last()
      await contenu.waitFor({ state: 'visible', timeout: 2_000 })
      const texte = ((await contenu.innerText()) || '').replace(/\s+/g, ' ').trim()
      lues.push(grandeur || `#${i}`)
      await page.keyboard.press('Escape')
      if (motif.test(`${grandeur || ''} ${texte}`)) return { grandeur, texte, total, lues }
    } catch {
      await page.keyboard.press('Escape').catch(() => {})
    }
  }
  return { grandeur: null, texte: null, total, lues }
}

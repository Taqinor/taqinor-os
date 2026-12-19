// Lot O2 (ACAL1950 à ACAL1983) — petits outils locaux partagés par les scripts `lotO2-*.mjs`.
// Rien ici ne touche `_commun.mjs` : ce sont des lectures de page et de JSON, aucune écriture, aucun clic.

/** Racine API d'un calepinage (le préfixe `/api/django` est celui de `frontend/src/api/axios.js`). */
export const API_CAL = (id) => `/api/django/calepinage/calepinages/${id}/`

/** Ouvre l'atelier d'un calepinage puis, si `cle` est donnée, l'étape du rail (`cal-etape-<cle>`). */
export async function aller({ page, ouvrir, cliquer }, id, cle = null, requete = '') {
  await ouvrir(`/calepinage/${id}${requete}`)
  if (cle) {
    await cliquer(`[data-testid="cal-etape-${cle}"]`)
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  }
}

/** Rectangle (x, y, w, h, droite, bas) du premier élément visible du sélecteur, ou null. */
export async function rect(page, selecteur) {
  return page.locator(selecteur).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), droite: Math.round(r.right), bas: Math.round(r.bottom) }
  }, null, { timeout: 4_000 }).catch(() => null)
}

/** Deux rectangles se recouvrent-ils (au pixel près) ? */
export const seRecouvrent = (a, b) => a.x < b.droite && b.x < a.droite && a.y < b.bas && b.y < a.bas

/** Parcourt un JSON et rend les `{chemin, valeur}` dont la CLÉ correspond au motif (profondeur bornée). */
export function trouverCles(objet, motif, chemin = '', profondeur = 0, sortie = []) {
  if (objet === null || typeof objet !== 'object' || profondeur > 6) return sortie
  for (const [cle, valeur] of Object.entries(objet)) {
    const ici = chemin ? `${chemin}.${cle}` : cle
    if (motif.test(cle)) sortie.push({ chemin: ici, valeur })
    trouverCles(valeur, motif, ici, profondeur + 1, sortie)
  }
  return sortie
}

/** Texte court d'une valeur JSON, pour `texte_lu`. */
export const dire = (valeur, max = 480) => {
  const texte = JSON.stringify(valeur)
  return texte === undefined ? 'undefined' : texte.slice(0, max)
}

/** Luminance relative (0 nuit, 1 blanc) d'une couleur `rgb(a)(r, g, b)` lue par le navigateur ; null si illisible. */
export function luminance(css) {
  const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(css || '')
  if (!m) return null
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => {
    const c = Number(v) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Fixe le thème du NAVIGATEUR de rejeu (clé `taqinor-theme` de `frontend/src/design/theme.js`) pour les pages ouvertes ensuite. */
export async function theme(page, valeur) {
  await page.addInitScript((v) => { try { localStorage.setItem('taqinor-theme', v) } catch { /* stockage fermé */ } }, valeur)
}

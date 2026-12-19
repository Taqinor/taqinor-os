// Lot P4 (ACAL490, ACAL1031, ACAL351) — petits outils locaux des scripts `lotP4-*.mjs`.
// Rien ici ne touche `_commun.mjs`. Lecture seule : ouvrir, cliquer sur des onglets, lire du texte et du JSON (GET).
// Aucun identifiant, aucun nom de client : tout vient de l'environnement ou du plan.

/** Racine API d'un calepinage (préfixe `/api/django` de `frontend/src/api/axios.js`). */
export const API_CAL = (id) => `/api/django/calepinage/calepinages/${id}/`

/**
 * Ouvre un calepinage. `onglet` = clé du registre (`pompage`, `production`, `batterie`, `optimiser`…), `etape` = clé d'étape
 * (`toit`, `panneaux`, `electrique`, `resultats`, `documents`), `expert` ajoute `mode=expert`.
 * Attend la coque, puis la barre d'état sortie de « Chargement… ».
 */
export async function aller({ page, ouvrir }, id, { etape = null, onglet = null, expert = false } = {}) {
  const q = new URLSearchParams()
  if (etape) q.set('etape', etape)
  if (onglet) q.set('onglet', onglet)
  if (expert) q.set('mode', 'expert')
  const suite = q.toString()
  await ouvrir(`/calepinage/${id}${suite ? `?${suite}` : ''}`)
  await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 60_000 }).catch(() => {})
  await page.waitForFunction(() => {
    const s = document.getElementById('rp9-status')
    return !s || !/^Chargement/.test(s.textContent || '')
  }, null, { timeout: 60_000 }).catch(() => {})
}

/** Texte visible d'un repère (espaces réduits), ou `null` après `delai` ms. Plus tolérant que `lire` : le repère peut être « attaché » seulement. */
export async function texte(page, repere, delai = 8_000) {
  const cible = (typeof repere === 'string' ? page.locator(repere) : repere).first()
  try {
    await cible.waitFor({ state: 'attached', timeout: delai })
    return ((await cible.innerText().catch(async () => (await cible.textContent()) || '')) || '').replace(/\s+/g, ' ').trim()
  } catch {
    return null
  }
}

/** Texte du panneau d'onglet ouvert (`cal-onglet-panneau`), sinon de la page entière. */
export async function panneau(page, delai = 8_000) {
  return (await texte(page, '[data-testid="cal-onglet-panneau"]', delai)) ?? texte(page, 'body', 2_000)
}

/** Texte de la coque entière de l'atelier (rail + étape + carte), pour une phrase dont on ignore le conteneur. */
export async function tout(page) {
  return texte(page, 'body', 4_000)
}

/** Verdict d'un motif lu dans un texte : PASS si le motif y est, FAIL s'il n'y est pas ; NON_PROUVE si rien n'a été lu. */
export function motif(lu, regle, { absent = false, note } = {}) {
  if (lu === null || lu === undefined || lu === '') return { verdict: 'NON_PROUVE', texte_lu: null, note: note || 'rien lu : repère absent ou écran non atteint' }
  const vu = regle instanceof RegExp ? regle.test(lu) : lu.includes(regle)
  const plein = lu.slice(0, 600)
  return { verdict: vu !== absent ? 'PASS' : 'FAIL', texte_lu: plein, ...(note ? { note } : {}) }
}

/** À juger sur la capture : NON_PROUVE avec le texte lu et la consigne. */
export function aJuger(lu, consigne) {
  return { verdict: 'NON_PROUVE', texte_lu: lu, note: `à juger par un relecteur sur la capture : ${consigne}` }
}

/** Parcourt un JSON et rend les `{chemin, valeur}` dont la CLÉ correspond au motif (profondeur bornée). */
export function trouverCles(objet, regle, chemin = '', profondeur = 0, sortie = []) {
  if (objet === null || typeof objet !== 'object' || profondeur > 6) return sortie
  for (const [cle, valeur] of Object.entries(objet)) {
    const ici = chemin ? `${chemin}.${cle}` : cle
    if (regle.test(cle)) sortie.push({ chemin: ici, valeur })
    trouverCles(valeur, regle, ici, profondeur + 1, sortie)
  }
  return sortie
}

/** Texte court d'une valeur JSON, pour `texte_lu`. */
export const dire = (valeur, max = 480) => {
  const t = JSON.stringify(valeur)
  return t === undefined ? 'undefined' : t.slice(0, max)
}

/** Rectangle du premier élément visible d'un sélecteur, ou null. */
export async function rect(page, selecteur) {
  return page.locator(selecteur).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }, null, { timeout: 4_000 }).catch(() => null)
}

/** Premier nombre (virgule française admise) d'un texte, ou null. */
export function nombre(t) {
  const m = /(-?\d[\d\s\u00a0\u202f]*(?:[,.]\d+)?)/.exec(t || '')
  return m ? Number(m[1].replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')) : null
}

/** Compte les requêtes (méthode quelconque) dont l'adresse répond au motif, le temps d'un geste. */
export function surveillerRequetes(page, regle) {
  const vues = []
  const ecoute = (r) => { if (regle.test(r.url())) vues.push(`${r.method()} ${r.url().replace(/\?.*$/, '')}`) }
  page.on('request', ecoute)
  return { vues, arreter: () => page.off('request', ecoute) }
}

/** PASS si le motif est lu ; sinon NON_PROUVE (jamais FAIL) : l'état voulu dépend d'un dossier ou d'un geste que le script ne maîtrise pas. */
export function presentOuNon(lu, regle, note) {
  if (lu === null || lu === undefined || lu === '') return { verdict: 'NON_PROUVE', texte_lu: null, note: note || 'rien lu : repère absent ou écran non atteint' }
  const vu = regle instanceof RegExp ? regle.test(lu) : lu.includes(regle)
  return vu ? { verdict: 'PASS', texte_lu: lu.slice(0, 600) } : { verdict: 'NON_PROUVE', texte_lu: lu.slice(0, 600), note: note || 'phrase attendue non lue sur ce dossier : essayer le dossier indiqué dans la carte' }
}

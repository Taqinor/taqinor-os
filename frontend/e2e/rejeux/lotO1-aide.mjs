// Petits outils locaux du lot O1 (le socle `_commun.mjs` n'est pas modifié : ce qui lui manque est ici).
// Aucun identifiant de connexion, aucun nom de client : tout vient de l'environnement ou du plan.

/** Adresse d'un calepinage : `/calepinage/<id>?etape=…&onglet=…&mode=expert`. */
export function adresse(id, requete = {}) {
  const q = new URLSearchParams(requete).toString()
  return `/calepinage/${id}${q ? `?${q}` : ''}`
}

/** Attend l'atelier : coque affichée, puis barre d'état de la carte sortie de « Chargement… ». */
export async function atelierPret(page) {
  await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 60_000 }).catch(() => {})
  await page.waitForFunction(() => {
    const s = document.getElementById('rp9-status')
    return !s || !/^Chargement/.test(s.textContent || '')
  }, null, { timeout: 60_000 }).catch(() => {})
}

/** Ouvre un calepinage et attend l'atelier. */
export async function ouvrirCal(ouvrir, page, id, requete = {}) {
  await ouvrir(adresse(id, requete))
  await atelierPret(page)
}

/** Texte brut (même vide) d'un repère présent dans la page, ou `null` s'il n'existe pas. */
export async function texteBrut(page, repere, delai = 8_000) {
  const cible = (typeof repere === 'string' ? page.locator(repere) : repere).first()
  try {
    await cible.waitFor({ state: 'attached', timeout: delai })
    return ((await cible.textContent()) || '').replace(/\s+/g, ' ').trim()
  } catch {
    return null
  }
}

/** Texte de la première phrase visible qui répond au motif (null si aucune dans le délai). */
export async function lireMotif(page, lire, motif, delai = 8_000) {
  return lire(page.getByText(motif), { delai })
}

/** Premier nombre entier d'un texte (« 16 panneaux · 11,36 kWc » -> 16), ou null. */
export function premierEntier(texte) {
  const m = /(\d[\d\s\u00a0\u202f]*)/.exec(texte || '')
  return m ? Number(m[1].replace(/[\s\u00a0\u202f]/g, '')) : null
}

/** Mesure d'un repère rendue en texte : « x 12, y 340, largeur 412 px, hauteur 44 px ». */
export async function mesureTexte(repere, delai = 8_000) {
  const cible = repere.first()
  try {
    await cible.waitFor({ state: 'visible', timeout: delai })
    const b = await cible.boundingBox()
    if (!b) return null
    const r = (v) => Math.round(v)
    return `x ${r(b.x)}, y ${r(b.y)}, largeur ${r(b.width)} px, hauteur ${r(b.height)} px`
  } catch {
    return null
  }
}

/** Propriété calculée d'un repère (couleur de fond, défilement…), lue en texte, ou null. */
export async function styleDe(repere, propriete, delai = 8_000) {
  const cible = repere.first()
  try {
    await cible.waitFor({ state: 'visible', timeout: delai })
    return await cible.evaluate((el, p) => getComputedStyle(el)[p], propriete)
  } catch {
    return null
  }
}

/** Thème de l'écran (clés réelles : `taqinor-theme` = light | dark | system), puis rechargement. */
export async function fixerTheme(page, theme) {
  await page.evaluate((t) => { try { localStorage.setItem('taqinor-theme', t) } catch { /* mode privé */ } }, theme)
  await page.reload()
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  await atelierPret(page)
}

/** Verdict à juger par une personne : NON_PROUVE avec le texte lu et la consigne. */
export function aJuger(texteLu, consigne) {
  return { verdict: 'NON_PROUVE', texte_lu: texteLu, note: `à juger par un relecteur sur la capture : ${consigne}` }
}

/** Verdict d'une égalité de nombres (PASS seulement si les deux sont lus et égaux). */
export function egaux(a, b, texteLu) {
  if (a === null || b === null || a === undefined || b === undefined) return { verdict: 'NON_PROUVE', texte_lu: texteLu ?? null }
  return { verdict: a === b ? 'PASS' : 'FAIL', texte_lu: texteLu }
}

/** Observe les écritures de brouillon (`PUT …/brouillon/`) émises pendant un geste. */
export function surveillerEcritures(page, motif = /\/brouillon\/?(\?|$)/) {
  const vues = []
  const ecoute = (requete) => {
    if (requete.method() !== 'GET' && requete.method() !== 'HEAD' && motif.test(new URL(requete.url()).pathname)) {
      vues.push(`${requete.method()} ${new URL(requete.url()).pathname}`)
    }
  }
  page.on('request', ecoute)
  return { vues, arreter: () => page.off('request', ecoute) }
}

/** Active le mode Expert par l'adresse déjà ouverte (ajoute `mode=expert`). */
export function enExpert(requete = {}) {
  return { ...requete, mode: 'expert' }
}

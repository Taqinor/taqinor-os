// Petits outils locaux du lot E (écrans v2, téléphone, tablette). Ce n'est PAS un script de rejeu :
// c'est le module que les scripts `lotE-*.mjs` importent. Le socle `_commun.mjs` n'est pas modifié ;
// ce qui lui manque (mesure d'une boîte, débordement horizontal, thème sombre, attente de l'atelier,
// planche à juger par un relecteur) est posé ici, et rien d'autre.

/** Boîte, rayon, fond et police du premier élément visible d'un sélecteur CSS ; `null` s'il n'y en a pas. */
export async function boite(page, selecteur) {
  try {
    await page.locator(selecteur).first().waitFor({ state: 'visible', timeout: 6_000 })
  } catch {
    return null
  }
  return page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    })
    if (!el) return null
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return {
      x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height),
      rayon: parseFloat(s.borderTopLeftRadius) || 0, fond: s.backgroundColor, police: parseFloat(s.fontSize) || 0,
      poids: s.fontWeight, famille: s.fontFamily.split(',')[0].replace(/["']/g, '').trim(), ombre: s.boxShadow,
    }
  }, selecteur)
}

/** « x 16, y 16, 1408 × 56 px, rayon 16 px » — le texte lu d'une mesure. */
export function dire(b) {
  if (!b) return null
  return `x ${b.x}, y ${b.y}, ${b.l} × ${b.h} px, rayon ${b.rayon} px, police ${b.police} px (poids ${b.poids}, ${b.famille}), fond ${b.fond}`
}

/**
 * Compare une boîte mesurée aux valeurs que la tâche annonce (`attendu` : x, y, l, h, rayon, police, poids,
 * fond), à `tol` px près. Boîte introuvable ⇒ NON_PROUVE ; sinon PASS ou FAIL, le texte lu dit ce qui a été mesuré.
 */
export function jugerBoite(b, attendu, tol = 2) {
  if (!b) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'élément introuvable' }
  const ecarts = []
  for (const cle of ['x', 'y', 'l', 'h', 'rayon', 'police']) {
    if (attendu[cle] !== undefined && Math.abs(b[cle] - attendu[cle]) > tol) ecarts.push(`${cle} ${b[cle]} ≠ ${attendu[cle]}`)
  }
  if (attendu.poids !== undefined && Number(b.poids) !== attendu.poids) ecarts.push(`poids ${b.poids} ≠ ${attendu.poids}`)
  if (attendu.fond !== undefined && !attendu.fond.test(b.fond)) ecarts.push(`fond ${b.fond}`)
  return { verdict: ecarts.length ? 'FAIL' : 'PASS', texte_lu: dire(b), ...(ecarts.length ? { note: ecarts.join(' ; ') } : {}) }
}

/** Convertit `#rrggbb` en motif de la forme `rgb(r, g, b)` que `getComputedStyle` rend. */
export function motifCouleur(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  return new RegExp(`^rgba?\\(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}(,|\\))`)
}

/**
 * Valeur calculée d'une propriété CSS (jeton `--cal-*` compris) sur le premier élément du sélecteur.
 * Un jeton `--cal-*` se lit sur l'élément qui le PORTE (`.cal-coque`, `.cliste`, `.cal-tel`, `.cal-client`,
 * `.cal-reglages`), jamais sur `body` : voir `jetonSur` pour le résoudre là où l'écran le voit.
 */
export async function styleCalcule(page, selecteur, propriete) {
  return page.evaluate(([sel, prop]) => {
    const el = document.querySelector(sel)
    if (!el) return null
    const s = getComputedStyle(el)
    return (prop.startsWith('--') ? s.getPropertyValue(prop) : s[prop]).trim()
  }, [selecteur, propriete])
}

/**
 * Couleur à laquelle `var(<jeton>)` se résout DANS l'élément du sélecteur (une sonde invisible y est posée puis retirée).
 * Un champ, une image ou un select ne peut pas porter d'enfant : la sonde va alors dans son parent. `null` si l'élément manque.
 */
export async function jetonSur(page, selecteur, jeton) {
  return page.evaluate(([sel, j]) => {
    const el = document.querySelector(sel)
    if (!el) return null
    const hote = ['INPUT', 'TEXTAREA', 'SELECT', 'IMG'].includes(el.tagName) ? el.parentElement : el
    const sonde = document.createElement('i')
    sonde.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;background-color:var(${j}, transparent)`
    hote.appendChild(sonde)
    const v = getComputedStyle(sonde).backgroundColor
    sonde.remove()
    return v
  }, [selecteur, jeton])
}

/** Premier fond non transparent en remontant de l'élément du sélecteur vers la racine (le fond réellement peint derrière lui). */
export async function fondPeint(page, selecteur) {
  return page.evaluate((sel) => {
    let el = document.querySelector(sel)
    if (!el) return null
    while (el) {
      const c = getComputedStyle(el).backgroundColor
      const m = c.match(/rgba?\(([^)]+)\)/)
      const alpha = m && m[1].split(',').length > 3 ? parseFloat(m[1].split(',')[3]) : 1
      if (m && alpha > 0) return c
      el = el.parentElement
    }
    return null
  }, selecteur)
}

/** Débordement horizontal de la page : largeur de défilement contre largeur de fenêtre. */
export async function debordement(page) {
  return page.evaluate(() => {
    const d = document.documentElement
    return { defile: d.scrollWidth, fenetre: d.clientWidth, deborde: d.scrollWidth > d.clientWidth + 1 }
  })
}

/** Attend que l'atelier ou la page ait fini de charger (rail ou repère de page), sans jamais échouer. */
export async function attendreEcran(page, { repere = '[data-testid="cal-rail-etapes"]', delai = 25_000 } = {}) {
  await page.locator(repere).first().waitFor({ state: 'visible', timeout: delai }).catch(() => {})
  await page.waitForFunction(() => {
    const s = document.querySelector('#rp9-status')
    return !s || !/^Chargement/.test(s.textContent || '')
  }, null, { timeout: delai }).catch(() => {})
  // Plus d'attente aveugle : la page est prête quand plus rien n'est « occupé » et que le réseau s'est calmé.
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: delai }).catch(() => {})
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}

/** Ouvre l'atelier d'un calepinage, puis (facultatif) clique l'étape du rail : toit, panneaux, electrique, resultats, documents. */
export async function atelier(outils, id, etape) {
  await outils.ouvrir(`/calepinage/${id}`)
  await attendreEcran(outils.page)
  if (etape) {
    await outils.cliquer(outils.page.getByTestId(`cal-etape-${etape}`))
    // L'étape est atteinte quand le rail la marque comme courante (aucun délai aveugle).
    await outils.page.locator(`[data-testid="cal-etape-${etape}"][aria-current="step"]`).first()
      .waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
    await attendreEcran(outils.page, { delai: 15_000 })
  }
}

/** Pose le thème (clair | sombre) : préférence du navigateur + clé locale de l'application, puis rechargement. */
export async function poserTheme(outils, theme) {
  const sombre = theme === 'sombre'
  await outils.page.emulateMedia({ colorScheme: sombre ? 'dark' : 'light' })
  await outils.page.evaluate((v) => { try { localStorage.setItem('taqinor-theme', v) } catch { /* ignoré */ } }, sombre ? 'dark' : 'light')
}

/** Blocs de l'atelier que la maquette mesure (bandeau, rail, carte, barre d'outils, panneau, bouton de pied, devis). */
export const BLOCS_ATELIER = {
  bandeau: '[data-testid="cal-barre-projet"]',
  rail: '[data-testid="cal-rail-etapes"]',
  carte: '#rp9-studio-scene',
  outils_carte: '[data-testid="cal-barre-outils-carte"]',
  panneau: '[data-testid="cal-panneau-etape"]',
  bouton_pied_panneau: '[data-testid="cal-action-etape-suivante"]',
  bouton_devis: '[data-testid="cal-bouton-devis"], [data-testid="cal-generer-devis"], [data-testid="cal-generer-devis-haut"]',
}

/** Les boîtes des blocs de l'atelier, lues en texte (« bandeau 16,16 1408×56 ; … »). */
export async function blocsAtelier(page, blocs = BLOCS_ATELIER) {
  const morceaux = []
  for (const [nom, sel] of Object.entries(blocs)) {
    const b = await boite(page, sel)
    morceaux.push(b ? `${nom} ${b.x},${b.y} ${b.l}×${b.h}` : `${nom} absent`)
  }
  return morceaux.join(' ; ')
}

/**
 * Une planche de la fidélité (ACAL1841) : l'écran est déjà ouvert à la taille de la maquette. Le script prend la capture
 * nommée, lit les mesures (débordement horizontal, boîtes) en texte, et rend NON_PROUVE : la fidélité à la maquette se
 * juge sur la capture, par un relecteur neuf. Une seconde preuve, automatisée, porte le débordement horizontal.
 */
export async function planche(outils, nom, { blocs = BLOCS_ATELIER } = {}) {
  const { page, preuve, capture } = outils
  const taille = page.viewportSize()
  const mesure = await debordement(page)
  const lus = blocs && Object.keys(blocs).length ? await blocsAtelier(page, blocs) : null
  const texte = `${nom} à ${taille.width}×${taille.height} ; largeur de page ${mesure.defile} px pour une fenêtre de ${mesure.fenetre} px${lus ? ` ; ${lus}` : ''}`
  await capture(`planche-${nom}`)
  await preuve('ACAL1841', `planche ${nom} : fidélité à la maquette v2`, async () => ({
    verdict: 'NON_PROUVE', texte_lu: texte, note: 'à juger par un relecteur sur la capture',
  }))
  await preuve('ACAL1841', `planche ${nom} : aucun débordement horizontal`, async () => ({
    verdict: mesure.deborde ? 'FAIL' : 'PASS', texte_lu: `largeur de page ${mesure.defile} px, fenêtre ${mesure.fenetre} px`,
  }))
}

/** Boîte d'un élément Playwright (locator) en texte, ou `null`. */
export async function boiteLocator(repere) {
  try {
    await repere.first().waitFor({ state: 'visible', timeout: 6_000 })
    const r = await repere.first().boundingBox()
    return r ? { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) } : null
  } catch {
    return null
  }
}

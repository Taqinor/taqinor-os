// Lot A (toit et gestes de dessin) — petits outils locaux partagés par les scripts lotA-*.mjs.
// Ce fichier n'est PAS un rejeu : il ne s'exécute pas seul. Il complète `_commun.mjs` (qu'on ne modifie pas) avec
// ce que le socle n'a pas : mesure d'un repère rendue en texte, lecture de valeur de champ, thème clair/sombre,
// sonde de la carte (même sonde que `frontend/e2e/helpers.js::sondeCarte`), tracé d'un toit à la souris.

/** Mesure d'un repère rendue en texte lisible : « largeur 412 px, hauteur 44 px ». `null` si le repère est absent. */
export async function mesurer(page, selecteur) {
  const cible = page.locator(selecteur).first()
  if (!(await cible.isVisible().catch(() => false))) return null
  const boite = await cible.boundingBox()
  if (!boite) return null
  return { largeur: Math.round(boite.width), hauteur: Math.round(boite.height),
    texte: `largeur ${Math.round(boite.width)} px, hauteur ${Math.round(boite.height)} px` }
}

/** Valeur d'un champ (`lire` du socle ne rend que le texte affiché, pas la valeur d'un <input>). */
export async function valeurChamp(page, selecteur) {
  const cible = page.locator(selecteur).first()
  if (!(await cible.isVisible().catch(() => false))) return null
  return cible.inputValue().catch(() => null)
}

/** Style calculé d'un repère rendu en texte : « bordure 1px, fond rgb(...), hauteur 44 px, police 14 px ». */
export async function styleCalcule(page, selecteur) {
  return page.locator(selecteur).first().evaluate((el) => {
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return { bordure: s.borderTopWidth, fond: s.backgroundColor, police: parseFloat(s.fontSize), hauteur: Math.round(r.height),
      texte: `bordure ${s.borderTopWidth}, fond ${s.backgroundColor}, hauteur ${Math.round(r.height)} px, police ${s.fontSize}` }
  }).catch(() => null)
}

/** Plus petite taille de police (px) des textes visibles dans un repère (HTML et SVG), rendue en nombre. */
export async function policeMini(page, selecteur) {
  return page.locator(selecteur).first().evaluate((racine) => {
    let mini = Infinity
    const parcours = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT)
    for (let n = parcours.nextNode(); n; n = parcours.nextNode()) {
      if (!n.textContent.trim() || !n.parentElement) continue
      const r = n.parentElement.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      mini = Math.min(mini, parseFloat(getComputedStyle(n.parentElement).fontSize))
    }
    return Number.isFinite(mini) ? mini : null
  }).catch(() => null)
}

/** Bascule le thème de l'écran (réglage local du navigateur, clé du code : design/theme.js) puis recharge l'adresse. */
export async function poserTheme(page, cle) {
  await page.evaluate((c) => localStorage.setItem('taqinor-theme', c), cle)
  await page.reload()
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  const sombre = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  return sombre
}

/** Même sonde que `helpers.js::sondeCarte` : `window.__carte440()` rend la carte MapLibre de `#rp9-map`.
 *  À installer AVANT le chargement de la page (contexte.addInitScript), puis rouvrir l'adresse. */
export function sondeCarte() {
  window.__cartes440 = []
  Object.defineProperty(Object.prototype, '_maxTileCacheSize', {
    configurable: true,
    get() { return undefined },
    set(v) {
      Object.defineProperty(this, '_maxTileCacheSize', { value: v, writable: true, configurable: true, enumerable: true })
      if (typeof this.project === 'function' && typeof this.getContainer === 'function') window.__cartes440.push(this)
    },
  })
  window.__carte440 = () => window.__cartes440.filter((m) => m.getContainer()?.isConnected && m.getContainer().id === 'rp9-map').pop()
}

/** Cadre la carte à l'échelle d'un toit (zoom 20, à plat, nord en haut) — sans quoi 4 clics tombent à l'échelle d'un pays. */
export async function cadrerCarte(page) {
  return page.evaluate(() => {
    const c = window.__carte440?.()
    if (!c) return false
    c.jumpTo({ zoom: 20, pitch: 0, bearing: 0 })
    return true
  })
}

/** Boîte stable de la carte (attend deux relevés identiques à 100 ms). */
export async function boiteCarte(page) {
  const carte = page.locator('#rp9-map')
  await carte.waitFor({ state: 'visible', timeout: 15_000 })
  let avant = await carte.boundingBox()
  for (let i = 0; i < 20; i += 1) {
    await page.waitForTimeout(100)
    const apres = await carte.boundingBox()
    if (avant && apres && avant.width === apres.width && avant.height === apres.height && avant.x === apres.x) return apres
    avant = apres
  }
  return avant
}

/** Trace un rectangle de `largeurPx` x `hauteurPx` pixels écran au centre de la carte (4 clics espacés de 260 ms : le
 *  double-clic est neutralisé par l'outil), SANS cliquer « Terminer le tracé ». Rend la boîte de la carte. */
export async function poserQuatreCoins(page, largeurPx, hauteurPx) {
  const boite = await boiteCarte(page)
  const cx = boite.x + boite.width / 2
  const cy = boite.y + boite.height / 2
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  for (const [sx, sy] of coins) {
    await page.mouse.click(cx + (sx * largeurPx) / 2, cy + (sy * hauteurPx) / 2)
    await page.waitForTimeout(260)
  }
  return boite
}

/** Sommes-nous encore sur le même chargement de page ? (aucun rechargement entre deux relevés) */
export async function poserMarque(page, nom) { await page.evaluate((n) => { window[n] = 1 }, nom) }
export async function marquePresente(page, nom) { return page.evaluate((n) => window[n] === 1, nom) }

/** Écoute les requêtes dont l'adresse correspond au motif ; `liste()` rend les « METHODE adresse » vues. */
export function ecouterRequetes(page, motif) {
  const vues = []
  page.on('request', (r) => { if (motif.test(r.url())) vues.push(`${r.method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')}`) })
  return () => vues.slice()
}

/** Brouillon de verdict « capture à juger » : jamais PASS, le relecteur tranche sur la capture. */
export function aJuger(texteLu, note = 'à juger par un relecteur sur la capture') {
  return { verdict: 'NON_PROUVE', texte_lu: texteLu ?? null, note }
}

/** Variable d'environnement facultative (dossier sans numéro dans le plan) : absente → `null`, la preuve se dit non prouvée. */
export function dossierFacultatif(nom) {
  const v = process.env[nom]
  return v ? String(v) : null
}

/** Verdict composé : PASS seulement si toutes les conditions sont vraies, sinon FAIL ; texte lu toujours rendu. */
export function toutesVraies(conditions, texteLu) {
  if (texteLu === null || texteLu === undefined || texteLu === '') return { verdict: 'NON_PROUVE', texte_lu: null }
  return { verdict: conditions.every(Boolean) ? 'PASS' : 'FAIL', texte_lu: String(texteLu).slice(0, 600) }
}

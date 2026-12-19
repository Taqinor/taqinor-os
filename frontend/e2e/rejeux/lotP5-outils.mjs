// Lot P5 — outils locaux des scripts `lotP5-*.mjs` (dalle en 3D, obstacle 3D, pièces posées sur la carte au téléphone).
// Ce n'est PAS un script de rejeu : un module importé. Il ne touche ni `_commun.mjs` ni README.md ; lectures de page,
// de JSON (GET) et de pixels seulement, aucun clic d'écriture. La seule « action » est la CAMÉRA de la carte
// (Plan / 3D / cap), jamais sérialisée : aucun brouillon, aucune écriture.
import { inflateSync } from 'node:zlib'

// ───────────────────────── accès à la carte (sonde) ─────────────────────────

/** Sonde injectée AVANT les scripts de la page (même principe que `sondeCarte` de `frontend/e2e/helpers.js`) :
 *  garde les cartes MapLibre créées ; `window.__carte440()` rend celle de l'atelier (`#rp9-map`). */
function sondeCarte() {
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

/** À appeler une fois, avant la première ouverture d'un calepinage. */
export async function installerSonde(contexte) {
  await contexte.addInitScript(sondeCarte)
}

/** Fixe le thème du NAVIGATEUR de rejeu (clé `taqinor-theme`) pour les pages ouvertes ensuite ; jamais un réglage de société. */
export async function theme(page, valeur) {
  await page.addInitScript((v) => { try { localStorage.setItem('taqinor-theme', v) } catch { /* stockage fermé */ } }, valeur)
}

/** Ouvre l'atelier d'un calepinage et attend carte, rail et fin du message « Chargement… ». Rend true si la carte est là. */
export async function ouvrirAtelier({ page, ouvrir }, id, delai = 30_000) {
  await ouvrir(`/calepinage/${id}`)
  await page.locator('[data-testid="cal-rail-etapes"]').first().waitFor({ state: 'visible', timeout: delai }).catch(() => {})
  await page.waitForFunction(() => Boolean(window.__carte440 && window.__carte440()), null, { timeout: delai }).catch(() => {})
  await page.waitForFunction(() => {
    const s = document.querySelector('#rp9-status')
    return !s || !/^Chargement/.test(s.textContent || '')
  }, null, { timeout: delai }).catch(() => {})
  await attendreCarte(page)
  return page.evaluate(() => Boolean(window.__carte440 && window.__carte440()))
}

/** Attend le repos de la carte (événement `idle`), au plus `delai` ms, puis une courte marge de rendu. */
export async function attendreCarte(page, delai = 8_000) {
  await page.evaluate((d) => new Promise((fini) => {
    const m = window.__carte440 && window.__carte440()
    if (!m) { fini(false); return }
    const minuteur = setTimeout(() => fini(false), d)
    m.once('idle', () => { clearTimeout(minuteur); fini(true) })
    m.triggerRepaint()
  }), delai).catch(() => {})
  await page.waitForTimeout(900)
}

/** Va à l'étape du rail (`cal-etape-<cle>`) et laisse la carte se reposer. Clic sur le RAIL seulement (navigation). */
export async function allerEtape({ page, cliquer }, cle) {
  await cliquer(`[data-testid="cal-etape-${cle}"]`)
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  await page.waitForTimeout(1800)
  await attendreCarte(page)
}

/** Vue de la caméra : tangage de la carte (0 = Plan). */
export async function tangage(page) {
  return page.evaluate(() => { const m = window.__carte440 && window.__carte440(); return m ? Math.round(m.getPitch() * 10) / 10 : null })
}

/** Bouton « Plan » ou « 3D » du segment « Vue » de la barre d'outils de la carte ; rend le tangage lu ensuite. */
export async function choisirVue({ page, cliquer }, vue) {
  await cliquer(page.locator('[role="group"][aria-label="Vue"] button', { hasText: new RegExp(`^${vue === 'plan' ? 'Plan' : '3D'}$`) }))
  await page.waitForTimeout(600)
  await attendreCarte(page, 10_000)
  await page.waitForTimeout(1200)
  return tangage(page)
}

/** Fait tourner la caméra (cap en degrés) sans rien enregistrer : deuxième angle de la 3D. */
export async function tournerCarte(page, deltaDeg) {
  await page.evaluate((d) => { const m = window.__carte440 && window.__carte440(); if (m) m.jumpTo({ bearing: m.getBearing() + d }) }, deltaDeg)
  await attendreCarte(page, 8_000)
}

// ───────────────────────── document du calepinage (GET seulement) ─────────────────────────

/** `roof_layout` d'un calepinage (GET), ou null. `base` = BASE_API du socle. */
export async function lireLayout(page, base, id) {
  const r = await page.request.get(`${base}/api/django/calepinage/calepinages/${id}/layout/`).catch(() => null)
  if (!r || !r.ok()) return null
  const corps = await r.json().catch(() => null)
  return (corps && (corps.roof_layout || corps.document)) || corps
}

/** Pans du document : `[{ id, vertices: [[lng, lat], …], obstacles: [...], pitchDeg }]`. */
export function pansDuDocument(doc) {
  return ((doc && doc.zones) || []).filter((z) => Array.isArray(z.vertices) && z.vertices.length >= 3)
    .map((z) => ({ id: z.id, label: z.label, vertices: z.vertices, obstacles: z.obstacles || [], pitchDeg: z.pitchDeg ?? null }))
}

/** Point dans un polygone (lancer de rayon), coordonnées [x, y]. */
export function dansPolygone(p, poly) {
  let dedans = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) dedans = !dedans
  }
  return dedans
}

/** Projette des polygones [lng, lat] à l'écran (px CSS de la fenêtre) avec la carte de l'atelier. */
export async function projeter(page, polygones) {
  return page.evaluate((polys) => {
    const m = window.__carte440 && window.__carte440()
    if (!m) return null
    const c = m.getContainer().getBoundingClientRect()
    return polys.map((poly) => poly.map(([lng, lat]) => { const p = m.project([lng, lat]); return [p.x + c.left, p.y + c.top] }))
  }, polygones)
}

/** Emprise (px CSS) du canevas de la carte. */
export async function emprise(page) {
  return page.evaluate(() => {
    const m = window.__carte440 && window.__carte440()
    if (!m) return null
    const r = m.getCanvas().getBoundingClientRect()
    return { x: r.left, y: r.top, droite: r.right, bas: r.bottom, w: r.width, h: r.height }
  })
}

// ───────────────────────── boîtes et intersections ─────────────────────────

/** Boîte {x, y, droite, bas, w, h} (px CSS, fenêtre) du premier élément visible du sélecteur, ou null. */
export async function boite(page, selecteur) {
  return page.evaluate((sel) => {
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect()
      if (r.width > 1 && r.height > 1) return { x: r.x, y: r.y, droite: r.right, bas: r.bottom, w: r.width, h: r.height }
    }
    return null
  }, selecteur)
}

/** Boîte d'un bouton (ou lien) visible dont le libellé (texte ou aria-label) est exactement `libelle`. */
export async function boiteBouton(page, libelle) {
  return page.evaluate((lib) => {
    const nu = (s) => (s || '').replace(/\s+/g, ' ').trim()
    for (const el of document.querySelectorAll('button, a[href], [role="button"]')) {
      if (nu(el.innerText) !== lib && nu(el.getAttribute('aria-label')) !== lib) continue
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none') return { x: r.x, y: r.y, droite: r.right, bas: r.bottom, w: r.width, h: r.height }
    }
    return null
  }, libelle)
}

/** Aire (px²) de l'intersection de deux boîtes {x, y, droite, bas}. */
export function inter(a, b) {
  if (!a || !b) return 0
  return Math.max(0, Math.min(a.droite, b.droite) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.bas, b.bas) - Math.max(a.y, b.y))
}

/** Boîte {x, y, droite, bas, w, h} depuis {x, y, largeur, hauteur} (crochet des cotes). */
export const depuisCote = (c) => ({ x: c.x, y: c.y, droite: c.x + c.largeur, bas: c.y + c.hauteur, w: c.largeur, h: c.hauteur })

/** Distance d'un point à un segment. */
function distSegment(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/** Aire (px², pas d'échantillonnage `pas`) de la boîte qui tombe DANS l'un des polygones, ou à moins de `marge` px de leur contour. */
export function aireDansPolygones(b, polys, { pas = 2, marge = 0 } = {}) {
  if (!b) return 0
  let n = 0
  for (let x = b.x + pas / 2; x < b.droite; x += pas) {
    for (let y = b.y + pas / 2; y < b.bas; y += pas) {
      const p = [x, y]
      let pris = false
      for (const poly of polys) {
        if (dansPolygone(p, poly)) { pris = true; break }
        if (marge > 0) {
          for (let i = 0; i < poly.length; i += 1) if (distSegment(p, poly[i], poly[(i + 1) % poly.length]) <= marge) { pris = true; break }
          if (pris) break
        }
      }
      if (pris) n += 1
    }
  }
  return Math.round(n * pas * pas)
}

/** Sommets de polygones qui tombent dans la boîte (la boîte « couvre un sommet du toit »). */
export function sommetsDans(b, polys) {
  if (!b) return 0
  let n = 0
  for (const poly of polys) for (const [x, y] of poly) if (x >= b.x && x <= b.droite && y >= b.y && y <= b.bas) n += 1
  return n
}

/** Texte compact d'une boîte : « x 12, y 440, 366 × 56 ». */
export const dit = (b) => (b ? `x ${Math.round(b.x)}, y ${Math.round(b.y)}, ${Math.round(b.w)} × ${Math.round(b.h)}` : 'absente')

// ───────────────────────── pièces posées sur la carte : relevé de toutes les boîtes ─────────────────────────

/** Pièces nommées d'une étape (sélecteurs de l'atelier). */
export const NOMMEES = {
  'zoom +': '.maplibregl-ctrl-zoom-in',
  'zoom −': '.maplibregl-ctrl-zoom-out',
  'bouton plein écran': '[data-testid="rp9-plein-ecran-toggle"]',
  boussole: '#rp9-compass',
  'bulle de consigne': '.cal-toit-bulle',
  'consigne #rp9-etat-vide': '#rp9-etat-vide',
  'note satellite / état #rp9-status': '#rp9-status',
  'pastille d’état': '.cal-coque-statut',
  chiffres: '[data-testid="cal-sur-carte-resume"]',
  'barre d’outils': '[data-testid="cal-barre-outils-carte"]',
  'puce du soleil': '.cal-soleil-puce',
  'légende du soleil': '.cal-pan-legende',
  'lecteur du soleil': '.cal-pan-lecteur',
  'légende des chaînes (cel-legende)': '.cel-legende',
  'actions de la carte (cal-elec-actions-carte)': '[data-testid="cal-elec-actions-carte"]',
  'poignée du tiroir': '.cal-tiroir-poignee',
  'bouton d’étape suivante': '[data-testid="cal-action-etape-suivante"]',
  'titre du panneau': '[data-testid="cal-panneau-etape-titre"]',
}

/**
 * Relève, dans la page, les « pièces » visibles de la coque (boutons, liens, champs, éléments portant leur propre texte, pièces
 * nommées), rognées par les ancêtres qui coupent, puis les paires dont les boîtes se recouvrent sans que l'une contienne l'autre.
 * Rend `{ n, pieces, paires, coupes }` : `paires[i] = { a, b, aire, dessus }`, `coupes[i]` = texte coupé (scrollWidth > clientWidth).
 * (Principe du relevé du lot 49 : même repères nommés, même rognage, même garde « l'une contient l'autre ».)
 */
export async function mesurerPieces(page) {
  return page.evaluate(({ nommees }) => {
    const racines = [...document.querySelectorAll('.cal-coque-scene, [data-testid="cal-panneau-etape"]')]
    const dans = (el) => racines.some((r) => r.contains(el))
    const clip = (el, r) => {
      let { left, top, right, bottom } = r
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p)
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const q = p.getBoundingClientRect()
          if (s.overflowX !== 'visible') { left = Math.max(left, q.left); right = Math.min(right, q.right) }
          if (s.overflowY !== 'visible') { top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom) }
        }
      }
      left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight)
      return { left, top, right, bottom }
    }
    const visible = (el) => {
      if (el.closest('[hidden], [aria-hidden="true"], [data-testid="bandeau-tri-problemes"], .maplibregl-canvas-container, canvas')) return false
      for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false }
      const r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1
    }
    const nom = (el) => {
      const t = (el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 38)
      const id = el.getAttribute('data-testid') || el.id || (typeof el.className === 'string' ? el.className.split(' ').filter(Boolean)[0] : '') || el.tagName.toLowerCase()
      return `${id} «${t}»`
    }
    const pieces = new Map()
    const ajouter = (el, etiquette, rect) => {
      const c = clip(el, rect)
      if (c.right - c.left <= 1 || c.bottom - c.top <= 1) return
      pieces.set(el, { etiquette, ...c })
    }
    for (const [lib, css] of Object.entries(nommees)) for (const el of document.querySelectorAll(css)) if (visible(el)) ajouter(el, `${lib} (${nom(el)})`, el.getBoundingClientRect())
    for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="status"], [role="alert"], h1, h2, h3, p, span, label, li, strong, div')) {
      if (pieces.has(el) || (!dans(el) && !el.closest('.maplibregl-ctrl'))) continue
      if (!visible(el)) continue
      const controle = el.matches('button, a[href], input, select, textarea')
      const propre = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (!controle && !propre) continue
      let rect = el.getBoundingClientRect()
      if (!controle) {
        const rr = []
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(n); rr.push(...g.getClientRects()) }
        if (rr.length) rect = { left: Math.min(...rr.map((x) => x.left)), top: Math.min(...rr.map((x) => x.top)), right: Math.max(...rr.map((x) => x.right)), bottom: Math.max(...rr.map((x) => x.bottom)) }
      }
      ajouter(el, nom(el), rect)
    }
    const liste = [...pieces.entries()]
    const paires = []
    for (let i = 0; i < liste.length; i += 1) {
      for (let j = i + 1; j < liste.length; j += 1) {
        const [a, A] = liste[i]
        const [b, B] = liste[j]
        if (a.contains(b) || b.contains(a)) continue
        const aire = Math.max(0, Math.min(A.right, B.right) - Math.max(A.left, B.left)) * Math.max(0, Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top))
        if (aire <= 0) continue
        const cx = (Math.max(A.left, B.left) + Math.min(A.right, B.right)) / 2
        const cy = (Math.max(A.top, B.top) + Math.min(A.bottom, B.bottom)) / 2
        const t = document.elementFromPoint(cx, cy)
        const dessus = !t ? 'hors fenêtre' : (a.contains(t) || t.contains(a)) ? 'dessus: A' : (b.contains(t) || t.contains(b)) ? 'dessus: B' : `dessus: ni A ni B (${nom(t)})`
        paires.push({ dessus, a: A.etiquette, b: B.etiquette, aire: Math.round(aire) })
      }
    }
    const coupes = []
    for (const [el, P] of liste) {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible' && el.clientWidth > 0) {
        coupes.push({ etiquette: P.etiquette, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, title: el.getAttribute('title') || '' })
      }
    }
    return {
      n: liste.length,
      pieces: liste.map(([, P]) => ({ etiquette: P.etiquette, x: P.left, y: P.top, droite: P.right, bas: P.bottom, w: P.right - P.left, h: P.bottom - P.top })),
      paires, coupes,
    }
  }, { nommees: NOMMEES })
}

/** Somme des aires des paires de `mesure.paires` dont un côté correspond à `ra` et l'autre à `rb` (regex sur l'étiquette). */
export function aireDesPaires(mesure, ra, rb) {
  return (mesure?.paires || []).filter((p) => (ra.test(p.a) && rb.test(p.b)) || (ra.test(p.b) && rb.test(p.a))).reduce((s, p) => s + p.aire, 0)
}

/** Les pièces dont l'étiquette correspond (boîtes). */
export const piecesQui = (mesure, re) => (mesure?.pieces || []).filter((p) => re.test(p.etiquette))

/** Boîte (px CSS) du texte d'un élément `selecteur` : scrollWidth, clientWidth, title, texte entier. */
export async function lireCoupe(page, selecteur) {
  return page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().width > 1)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { texte: (el.textContent || '').replace(/\s+/g, ' ').trim(), title: el.getAttribute('title') || '', scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, scrollLeft: el.scrollLeft, x: r.x, y: r.y, w: r.width, h: r.height }
  }, selecteur)
}

/** Cotes d'obstacle à l'écran (crochet de l'application `window.__rp9EtiquettesEcran`) : [{ texte, x, y, largeur, hauteur }] ou null. */
export async function cotesEcran(page) {
  return page.evaluate(() => (typeof window.__rp9EtiquettesEcran === 'function' ? window.__rp9EtiquettesEcran() : null))
}

/** Qui est au sommet à l'écran au centre d'une boîte : `canvas` (la carte), ou la description de l'élément qui la recouvre. */
export async function auSommet(page, b) {
  return page.evaluate((r) => {
    const t = document.elementFromPoint((r.x + r.droite) / 2, (r.y + r.bas) / 2)
    if (!t) return 'hors fenêtre'
    if (t.tagName === 'CANVAS' || t.closest('.maplibregl-canvas-container')) return 'carte'
    const id = t.getAttribute('data-testid') || t.id || (typeof t.className === 'string' ? t.className.split(' ').filter(Boolean)[0] : '') || t.tagName.toLowerCase()
    return `${id} «${(t.innerText || t.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30)}»`
  }, b)
}

// ───────────────────────── pixels : décodage PNG sans dépendance ─────────────────────────

/** Décode un PNG 8 bits non entrelacé (gris, gris+alpha, RVB, RVBA : ce que rendent les captures de Playwright) avec `node:zlib`. */
export function decoderPng(tampon) {
  if (tampon.readUInt32BE(0) !== 0x89504e47) throw new Error('pas un PNG')
  let pos = 8
  let w = 0
  let h = 0
  let profondeur = 0
  let type = 0
  let entrelace = 0
  const idat = []
  while (pos < tampon.length) {
    const longueur = tampon.readUInt32BE(pos)
    const nom = tampon.toString('ascii', pos + 4, pos + 8)
    const donnees = tampon.subarray(pos + 8, pos + 8 + longueur)
    if (nom === 'IHDR') { w = donnees.readUInt32BE(0); h = donnees.readUInt32BE(4); profondeur = donnees[8]; type = donnees[9]; entrelace = donnees[12] }
    else if (nom === 'IDAT') idat.push(donnees)
    else if (nom === 'IEND') break
    pos += 12 + longueur
  }
  if (profondeur !== 8 || entrelace !== 0 || ![0, 2, 4, 6].includes(type)) throw new Error(`PNG non géré (profondeur ${profondeur}, type ${type}, entrelacé ${entrelace})`)
  const canaux = { 0: 1, 2: 3, 4: 2, 6: 4 }[type]
  const brut = inflateSync(Buffer.concat(idat))
  const ligne = w * canaux
  const sortie = Buffer.alloc(h * ligne)
  for (let y = 0; y < h; y += 1) {
    const filtre = brut[y * (ligne + 1)]
    const src = y * (ligne + 1) + 1
    const dst = y * ligne
    for (let i = 0; i < ligne; i += 1) {
      const x = brut[src + i]
      const a = i >= canaux ? sortie[dst + i - canaux] : 0
      const b = y > 0 ? sortie[dst - ligne + i] : 0
      const c = i >= canaux && y > 0 ? sortie[dst - ligne + i - canaux] : 0
      let v
      if (filtre === 0) v = x
      else if (filtre === 1) v = x + a
      else if (filtre === 2) v = x + b
      else if (filtre === 3) v = x + ((a + b) >> 1)
      else {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)
      }
      sortie[dst + i] = v & 255
    }
  }
  return {
    w, h,
    /** [r, g, b] du pixel (x, y) ; hors image : null. */
    pixel(x, y) {
      if (x < 0 || y < 0 || x >= w || y >= h) return null
      const o = y * ligne + x * canaux
      return canaux <= 2 ? [sortie[o], sortie[o], sortie[o]] : [sortie[o], sortie[o + 1], sortie[o + 2]]
    },
  }
}

/** Capture de la fenêtre (PNG en mémoire, 1 px = 1 px CSS : le contexte du socle est à l'échelle 1) décodée. */
export async function pixelsDeLaFenetre(page) {
  const png = decoderPng(await page.screenshot({ type: 'png' }))
  const echelle = await page.evaluate(() => window.devicePixelRatio || 1)
  return { png, echelle }
}

const moy = (rgb) => (rgb[0] + rgb[1] + rgb[2]) / 3
const mediane = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }
const quantile = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null }
/** Un pixel « or » : le trait du contour (rouge dominant, bleu faible). */
const estOr = (rgb) => rgb[0] >= 140 && rgb[1] >= 90 && rgb[0] - rgb[2] >= 60 && rgb[0] >= rgb[1]

/**
 * Profil vertical du bord d'une dalle : pour chaque colonne `{ x, y }` (y = ordonnée écran du bord, vers le bas = l'intérieur), la
 * moyenne RVB de 3 colonnes voisines sur les lignes y-haut … y+bas, moyennée sur les colonnes. Rend aussi le trait or (lignes) et
 * la bande sombre juste dessous (lignes plus sombres que `seuil` × la dalle), avec leur épaisseur et leur contraste.
 */
export function profilBord(png, colonnes, { haut = 14, bas = 24, seuil = 0.65 } = {}) {
  const lignes = []
  for (let dy = -haut; dy <= bas; dy += 1) {
    const vals = []
    for (const c of colonnes) {
      for (const dx of [-1, 0, 1]) {
        const p = png.pixel(Math.round(c.x) + dx, Math.round(c.y) + dy)
        if (p) vals.push(p)
      }
    }
    if (!vals.length) continue
    const rgb = [0, 1, 2].map((k) => Math.round(vals.reduce((s, p) => s + p[k], 0) / vals.length))
    lignes.push({ dy, rgb, moy: Math.round(moy(rgb)), or: estOr(rgb) })
  }
  const or = lignes.filter((l) => l.or && Math.abs(l.dy) <= 8)
  const dernierOr = or.length ? Math.max(...or.map((l) => l.dy)) : 0
  const premierOr = or.length ? Math.min(...or.map((l) => l.dy)) : 0
  const dalle = quantile(lignes.filter((l) => l.dy >= dernierOr + 9 && l.dy <= dernierOr + 20).map((l) => l.moy), 0.75)
  const dessous = lignes.filter((l) => l.dy > dernierOr && l.dy <= dernierOr + 8)
  const sombres = dalle == null ? [] : dessous.filter((l) => l.moy < seuil * dalle)
  const plusSombre = dessous.length ? Math.min(...dessous.map((l) => l.moy)) : null
  return {
    lignes, orTrouve: or.length > 0, epaisseurOr: or.length, premierOr, dernierOr, dalle,
    sombres, epaisseurSombre: sombres.length, plusSombre,
    contraste: dalle && plusSombre != null ? Math.round((plusSombre / dalle) * 100) / 100 : null,
    resume() {
      const l = lignes.filter((x) => x.dy >= -4 && x.dy <= Math.max(12, dernierOr + 10)).map((x) => `${x.dy >= 0 ? '+' : ''}${x.dy}:${x.moy}${x.or ? 'o' : ''}`).join(' ')
      return `trait or ${or.length ? `${or.length} px (lignes ${premierOr} à ${dernierOr})` : 'non repéré'} ; dalle ≈ ${dalle ?? '?'} ; dessous le trait : ${sombres.length} ligne(s) sombre(s) (< ${Math.round(seuil * 100)} % de la dalle), plus sombre ${plusSombre ?? '?'}${dalle && plusSombre != null ? ` (${Math.round((plusSombre / dalle) * 100)} %)` : ''} ; profil moyenne RVB par ligne (dy:moy, o = or) ${l}`
    },
  }
}

/** Part (0 à 1) des pixels d'une boîte dont la moyenne RVB est inférieure à `seuil` × la médiane de la boîte (zones d'ombre). */
export function partSombre(png, b, { seuil = 0.6, pas = 3 } = {}) {
  const v = []
  for (let x = Math.max(0, Math.floor(b.x)); x < Math.min(png.w, Math.ceil(b.droite)); x += pas) {
    for (let y = Math.max(0, Math.floor(b.y)); y < Math.min(png.h, Math.ceil(b.bas)); y += pas) v.push(moy(png.pixel(x, y)))
  }
  if (!v.length) return null
  const m = mediane(v)
  return { part: v.filter((x) => x < seuil * m).length / v.length, mediane: Math.round(m), n: v.length }
}

/**
 * Bord haut d'un toit à l'écran : parmi les arêtes (quasi horizontales) des polygones projetés, la plus haute ; rend
 * `{ colonnes: [{x, y}], longueur, a, b }` (colonnes aux 20, 40, 60, 80 % de l'arête) ou null.
 */
export function bordHaut(polys, { minLongueur = 60, pentMax = 0.3 } = {}) {
  let meilleur = null
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i]
      const b = poly[(i + 1) % poly.length]
      const dx = Math.abs(b[0] - a[0])
      const dy = Math.abs(b[1] - a[1])
      if (dx < minLongueur || dy > pentMax * dx) continue
      const ym = (a[1] + b[1]) / 2
      if (!meilleur || ym < meilleur.ym) meilleur = { a, b, ym, longueur: dx }
    }
  }
  if (!meilleur) return null
  const { a, b } = meilleur
  const colonnes = [0.2, 0.4, 0.6, 0.8].map((t) => ({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t }))
  return { colonnes, longueur: Math.round(meilleur.longueur), a, b }
}

/** Texte à 1 décimale à la française, comme `dimsLabel` de la scène : « 1,3 × 1,3 m ». */
export const fmt1 = (n) => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const coteTexte = (o) => `${fmt1(o.lengthM)} × ${fmt1(o.widthM)} m`
export const nu = (s) => String(s ?? '').replace(/[\s\u202f\u00a0]+/g, ' ').trim()

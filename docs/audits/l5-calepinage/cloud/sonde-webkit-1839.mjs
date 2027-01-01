// ACAL1839 (L93G-26) — la maison est dans la toile, pas à l'écran : que montre WebKit, et quel geste la ramène ?
// Lecture seule : ouvre la vue client, mesure, photographie ; aucun enregistrement. À lancer depuis `frontend/` :
//   node ../docs/audits/l5-calepinage/cloud/sonde-webkit-1839.mjs <adresse de l'ERP> <session.json> <dossier> [ouvertures=12] [webkit|chromium] [sortie=.] [stable]
//   « stable » : une réaffectation de la toile À TAILLE ÉGALE est ignorée (c'est le correctif, joué sans attendre un nouveau paquet).
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium, webkit, devices } = createRequire(`${process.cwd()}/`)('@playwright/test')
const [base, session, dossier, n = '12', moteur = 'webkit', sortie = '.', stable = ''] = process.argv.slice(2)

// Dans la page, avant tout script : tailles de la toile, et une copie 2D juste après chaque image WebGL (dans la même tâche).
function semer(stable) {
  const s = (window.__sonde = { tailles: [], images: 0, miroir: null, attributs: null, elements: [] })
  const obtenir = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...r) {
    const gl = obtenir.call(this, type, ...r)
    if (/webgl/.test(type) && gl && this.classList.contains('maplibregl-canvas') !== false && !s.toile) {
      s.toile = this; s.gl = gl; s.attributs = { type, ...gl.getContextAttributes() }
      let prevu = false
      for (const nom of ['drawElements', 'drawArrays']) {
        const dessiner = gl[nom]
        gl[nom] = function (...a) {
          const rendu = dessiner.apply(gl, a)
          if (!prevu) { prevu = true; queueMicrotask(() => { prevu = false; s.images += 1; s.apres?.() }) }
          return rendu
        }
      }
    }
    return gl
  }
  for (const cote of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, cote)
    Object.defineProperty(HTMLCanvasElement.prototype, cote, { ...d, set(v) { const avant = d.get.call(this); if (stable && this === s.toile && avant === v) { s.ignorees = (s.ignorees ?? 0) + 1; return } if (this === s.toile) s.tailles.push([Math.round(performance.now()), cote, d.get.call(this), v]); d.set.call(this, v) } })
  }
}
// (a) (b) (c) : ce qui est au-dessus, les ancêtres qui changent la composition, les tailles.
function relever() {
  const s = window.__sonde; const c = document.querySelector('.maplibregl-canvas'); const r = c.getBoundingClientRect()
  const nom = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}.${String(e.getAttribute('class') ?? '').split(' ').slice(0, 3).join('.')}`
  const cles = ['display', 'position', 'zIndex', 'opacity', 'transform', 'filter', 'backdropFilter', 'mixBlendMode', 'isolation', 'overflow', 'borderRadius', 'willChange', 'contain', 'clipPath', 'maskImage', 'visibility', 'backgroundColor', 'backgroundImage']
  const neutre = new Set(['none', 'auto', 'normal', 'visible', 'static', '1', '0px', 'rgba(0, 0, 0, 0)', 'block'])
  const styles = (e) => { const k = getComputedStyle(e); return Object.fromEntries(cles.map((x) => [x, k[x]]).filter(([, v]) => v && !neutre.has(v))) }
  const chaine = []; for (let e = c; e; e = e.parentElement) chaine.push([nom(e), styles(e)])
  const points = [[0.5, 0.5], [0.35, 0.55], [0.65, 0.45]].map(([x, y]) => document.elementsFromPoint(r.left + r.width * x, r.top + r.height * y).slice(0, 8).map(nom))
  return { attributs: s.attributs, dpr: devicePixelRatio, boite: [r.left, r.top, r.width, r.height].map(Math.round), toile: [c.width, c.height], memeToile: c === s.toile, toiles: document.querySelectorAll('canvas').length,
    tampon: s.gl && [s.gl.drawingBufferWidth, s.gl.drawingBufferHeight], images: s.images, tailles: s.tailles, ignorees: s.ignorees ?? 0, points, chaine, journal: window.__calSceneGl?.journal, veille: window.__calSceneGl?.veille }
}
// Chaque essai rend de quoi le défaire ; un seul à la fois.
const ESSAIS = {
  rien: () => () => {},
  miroir2d: () => { const s = window.__sonde; const m = document.createElement('canvas'); m.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; s.toile.after(m)
    s.apres = () => { m.width = s.toile.width; m.height = s.toile.height; m.getContext('2d').drawImage(s.toile, 0, 0) }; return () => { s.apres = null; m.remove() } },
  reinserer: () => { const c = window.__sonde.toile; const [p, x] = [c.parentElement, c.nextSibling]; c.remove(); void document.body.offsetHeight; p.insertBefore(c, x); return () => {} },
  sansDecor: () => { const d = [...document.querySelectorAll('.cal-client-decor')]; d.forEach((e) => { e.style.display = 'none' }); return () => d.forEach((e) => { e.style.display = '' }) },
  sansIsolation: () => { const e = document.querySelector('.cal-coque-scene'); e.style.isolation = 'auto'; return () => { e.style.isolation = '' } },
  sansDecoupe: () => { const l = []; for (let e = window.__sonde.toile; e && e !== document.body; e = e.parentElement) { l.push([e, e.style.overflow, e.style.borderRadius]); e.style.overflow = 'visible'; e.style.borderRadius = '0' } return () => l.forEach(([e, o, b]) => { e.style.overflow = o; e.style.borderRadius = b }) },
  fondOpaque: () => { const c = window.__sonde.toile; c.style.background = '#fff'; return () => { c.style.background = '' } },
  coucheAPart: () => { const c = window.__sonde.toile; c.style.willChange = 'transform'; c.style.zIndex = '1'; return () => { c.style.willChange = ''; c.style.zIndex = '' } },
  tailleCss: () => { const e = window.__sonde.toile.closest('#rp9-map'); e.style.height = `${e.clientHeight - 2}px`; return () => { e.style.height = '' } },
}
const nav = await { webkit, chromium }[moteur].launch()
const lecteur = await (await nav.newContext()).newPage()
// Part des pixels « toit » de la photo de l'écran, dans la boîte de la scène.
const part = async (png, boite, dpr) => lecteur.evaluate(async ([b64, [x, y, l, h], k]) => {
  const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode()
  const c = document.createElement('canvas'); c.width = l * k; c.height = h * k
  const g = c.getContext('2d'); g.drawImage(i, -x * k, -y * k)
  const d = g.getImageData(0, 0, c.width, c.height).data; let v = 0
  for (let p = 0; p < d.length; p += 4) if (d[p] > 140 && d[p] - d[p + 1] > 40 && d[p + 1] - d[p + 2] > 10 && d[p + 2] < 130) v += 1
  return Math.round((1e4 * v) / (c.width * c.height)) / 100
}, [png.toString('base64'), boite, dpr])
const resultats = []
for (let i = 1; i <= Number(n); i++) {
  const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
  const c = await nav.newContext({ ...iphone, viewport: { width: 390, height: 844 }, baseURL: base, storageState: session })
  await c.addInitScript(semer, Boolean(stable))
  const p = await c.newPage()
  await p.goto(`/calepinage/${dossier}/client`)
  await p.waitForFunction(() => window.__calSceneGl?.veille?.vueLe > 0, null, { timeout: 90_000 }).catch(() => {})
  await p.waitForTimeout(6_000)
  const etat = await p.evaluate(relever).catch((e) => ({ erreur: String(e) }))
  const photo = async (nom) => { const png = await p.screenshot({ path: `${sortie}/sonde-${dossier}${stable}-${i}-${nom}.png` }); return etat.boite ? part(png, etat.boite, etat.dpr) : null }
  const ligne = { i, toitPct: await photo('ouverture'), etat, essais: {} }
  if (ligne.toitPct !== null && (ligne.toitPct < 0.5 || moteur === 'chromium')) {
    for (const [nom, essai] of Object.entries(ESSAIS)) {
      await p.evaluate(`window.__defaire = (${essai})()`)
      await p.waitForTimeout(3_000) // la veille redemande une image au plus toutes les 5 s ; un glissé en demande tout de suite
      await p.evaluate(() => { const o = window.__sonde.toile; const r = o.getBoundingClientRect(); const f = (t, x) => o.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1, clientX: r.left + x, clientY: r.top + 90 })); f('pointerdown', 100); f('pointermove', 104); f('pointerup', 104) })
      await p.waitForTimeout(3_500)
      ligne.essais[nom] = await photo(nom)
      await p.evaluate(() => window.__defaire())
    }
    ligne.apresDefait = await photo('defait')
  }
  resultats.push(ligne)
  console.log(JSON.stringify({ i, toitPct: ligne.toitPct, reallocations: (etat.tailles?.length ?? 0) / 2, essais: ligne.essais, apresDefait: ligne.apresDefait }))
  writeFileSync(`${sortie}/sonde-${dossier}${stable}.json`, JSON.stringify(resultats, null, 1))
  await c.close()
}
await nav.close()

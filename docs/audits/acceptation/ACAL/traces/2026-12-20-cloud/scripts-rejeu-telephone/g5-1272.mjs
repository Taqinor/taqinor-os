// ACAL1272 — boutons du tracé, puce d'aide, tap dans le bas de la carte. Deux passes (contextes et calepinages neufs),
// 390 × 664 et 820 × 1180 tactiles, en mode guidé (arrivée) puis en tracé (mode expert, comme la spec tactile).
import { pw, lancer, login, BASE, CAL, API, CAP, carteRefusee, sleep, writeJson, uniq, tel } from './lib.mjs'
const R = { t0: new Date().toISOString(), passes: {} }
const browser = await lancer()
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
async function calVide() {
  const lead = await (await api.post(`${API}/crm/leads/`, { data: { nom: uniq('B62-1272'), ville: 'Casablanca', telephone: tel(), type_installation: 'residentiel', facture_hiver: '800', gps_lat: '33.573100', gps_lng: '-7.589800' } })).json()
  const cal = await (await api.post(`${CAL}/calepinages/`, { data: { lead: lead.id, titre: uniq('B62-1272') } })).json()
  await api.get(`${CAL}/calepinages/${cal.id}/design-context/`)
  return cal.id
}
const lireEtat = (page) => page.evaluate(() => {
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), d: Math.round(r.right), b: Math.round(r.bottom), l: Math.round(r.width), h: Math.round(r.height) } }
  const carte = document.querySelector('#rp9-map'); const c = carte.getBoundingClientRect()
  const tiroir = document.querySelector('[data-testid="cal-panneau-etape"]')
  const basVisible = Math.min(c.bottom, innerHeight, tiroir ? tiroir.getBoundingClientRect().top : innerHeight)
  const dansCarte = (r) => r && r.x >= c.left - 0.5 && r.d <= c.right + 0.5 && r.y >= Math.max(c.top, 0) - 0.5 && r.b <= basVisible + 0.5
  const boutons = ['#rp9-finish', '#rp9-undo-point'].map((s) => { const el = document.querySelector(s); if (!el) return { s, absent: true }; const g = document.createRange(); g.selectNodeContents(el); const b = box(el); return { s, ...b, lignes: new Set([...g.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size, entierDansCarte: dansCarte(b), visible: getComputedStyle(el).display !== 'none' && b.h > 0, texte: el.innerText.trim() } })
  // puces d'aide posées SUR la carte : éléments textuels non-contrôles dont la boîte coupe la carte visible
  const puces = []
  for (const el of document.querySelectorAll('#rp9-map ~ *, #rp9-map *, .rp9-chip, [class*="puce"], [class*="bulle"], [class*="consigne"], [id*="hint"], [id*="etape"]')) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
    const t = (el.innerText || '').trim(); if (!/touchez|tracez|posez|coin/i.test(t) || t.length > 220) continue
    if (el.querySelector('button') && el.children.length > 3) continue
    const coupe = r.right > c.left && r.left < c.right && r.bottom > Math.max(c.top, 0) && r.top < basVisible
    if (coupe) puces.push({ id: el.id, cls: String(el.className).slice(0, 80), ...box(el), texte: t.slice(0, 120) })
  }
  // garde la plus petite boîte par texte
  const parTexte = {}; for (const p of puces) if (!parTexte[p.texte] || parTexte[p.texte].l * parTexte[p.texte].h > p.l * p.h) parTexte[p.texte] = p
  // recouvrement bouton ↔ puce
  const chev = []; for (const p of Object.values(parTexte)) for (const b of boutons) if (!b.absent && b.x < p.d && b.d > p.x && b.y < p.b && b.b > p.y) chev.push({ puce: p.texte.slice(0, 40), bouton: b.s, surface: (Math.min(b.d, p.d) - Math.max(b.x, p.x)) * (Math.min(b.b, p.b) - Math.max(b.y, p.y)) })
  return { carte: { ...box(carte) }, basVisible: Math.round(basVisible), tiroir: box(tiroir), boutons, puces: Object.values(parTexte), chevauchements: chev, mode: document.querySelector('.cal-coque')?.getAttribute('data-expert') }
})
const canvasB64 = async (page) => (await page.locator('#rp9-map canvas').first().screenshot({ animations: 'disabled' })).toString('base64')
async function tapPris(page, x, y) {
  const avant = await canvasB64(page); const cible = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.tagName + '.' + String(e.className).slice(0, 50)) : null }, [x, y])
  await page.touchscreen.tap(x, y)
  for (let i = 0; i < 20; i++) { await sleep(200); if ((await canvasB64(page)) !== avant) return { x, y, cible, pris: true } }
  return { x, y, cible, pris: false }
}
for (const passe of [1, 2]) {
  R.passes[passe] = {}
  for (const [nom, viewport] of [['390x664', { width: 390, height: 664 }], ['820x1180', { width: 820, height: 1180 }]]) {
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
    await carteRefusee(ctx)
    await ctx.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {} })
    await login(ctx.request)
    const page = await ctx.newPage(); const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e).slice(0, 160)))
    const id = await calVide(); const r = { id }
    // 1) arrivée en mode guidé (le vrai premier écran du commercial)
    await page.goto(`${BASE}/calepinage/${id}`)
    await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120_000 }); await sleep(3000)
    r.guideArrivee = await lireEtat(page)
    r.guideTextes = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().top < innerHeight).map((b) => b.innerText.trim()).filter(Boolean).slice(0, 30))
    await page.screenshot({ path: `${CAP}/ACAL1272-c0-guide-${nom}-p${passe}.png` })
    // 2) tracé (expert : la barre de tracé est servie directement) — premier coin dans la zone libre
    await page.goto(`${BASE}/calepinage/${id}?mode=expert`)
    await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120_000 }); await sleep(3000)
    await page.locator('#rp9-map canvas').first().scrollIntoViewIfNeeded(); await sleep(800)
    const e0 = await lireEtat(page)
    const libre = await page.evaluate(() => { const cv = document.querySelector('#rp9-map canvas'); const b = cv.getBoundingClientRect(); for (let y = Math.max(b.top, 0) + 30; y < Math.min(b.bottom, innerHeight) - 30; y += 8) for (let x = b.left + 40; x < b.right - 80; x += 8) if (document.elementFromPoint(x, y) === cv && document.elementFromPoint(x + 16, y + 16) === cv && document.elementFromPoint(x - 16, y - 16) === cv) return [x, y]; return null })
    r.coin1 = libre ? await tapPris(page, libre[0], libre[1]) : 'aucune zone libre'
    await sleep(1500)
    if (libre) r.coin2 = await tapPris(page, libre[0] + 60, libre[1] + 6)
    await sleep(1500)
    r.trace = await lireEtat(page)
    await page.screenshot({ path: `${CAP}/ACAL1272-c1-trace-${nom}-p${passe}.png` })
    // 3) un tap dans le bas de la carte visible (12 px au-dessus du bas, colonne libre au doigt la plus proche du centre)
    const bas = await page.evaluate(() => { const cv = document.querySelector('#rp9-map canvas'); const b = cv.getBoundingClientRect(); const t = document.querySelector('[data-testid="cal-panneau-etape"]'); const fond = Math.min(b.bottom, innerHeight, t ? t.getBoundingClientRect().top : innerHeight); const y = Math.round(fond - 14); const xs = []; for (let x = b.left + 20; x < b.right - 20; x += 4) xs.push(x); xs.sort((a, c) => Math.abs(a - innerWidth / 2) - Math.abs(c - innerWidth / 2)); for (const x of xs) if (document.elementFromPoint(x, y) === cv && document.elementFromPoint(x, y - 10) === cv) return { x, y, fond: Math.round(fond) }; return { x: null, y, fond: Math.round(fond), sous: document.elementFromPoint(innerWidth / 2, y)?.className } })
    r.basCarte = bas
    if (bas.x) r.coinBas = await tapPris(page, bas.x, bas.y)
    await sleep(1200)
    r.apresBas = await lireEtat(page)
    await page.screenshot({ path: `${CAP}/ACAL1272-c2-coin-bas-${nom}-p${passe}.png` })
    r.erreurs = erreurs
    R.passes[passe][nom] = r; writeJson('g5-1272.json', R)
    await ctx.close()
  }
}
await browser.close(); console.log('fini')

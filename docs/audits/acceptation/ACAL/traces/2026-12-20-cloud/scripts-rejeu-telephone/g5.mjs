// G5 — ACAL1807 / ACAL1809 / ACAL1906 / ACAL1810 joués dans le vrai navigateur. usage : node g5.mjs <passe> [parties=1807,1809,1906,1810]
import { pw, lancer, login, BASE, CAL, CAP, carteRefusee, sleep, writeJson, nouveauCalepinage, documentDuBanc, scriptCapteurs, mesure } from './lib.mjs'
const [P = '1', parties = '1807,1809,1906,1810'] = process.argv.slice(2)
const R = { passe: P, t: {}, erreurs: [], ecritures: [], m: {} }
const t0 = Date.now(); const T = (k) => { R.t[k] = Date.now() - t0 }
const browser = await lancer()
const api = await pw.request.newContext({ baseURL: BASE }); await login(api)
const iphone = pw.devices['iPhone 13']
const sauver = () => writeJson(`g5-p${P}.json`, R)

async function contexte(opts, avecCapteurs = false) {
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1 })
  await carteRefusee(ctx)
  await ctx.addInitScript(() => { try { localStorage.setItem('taqinor-pwa-install-dismissed', '1'); localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {} })
  if (avecCapteurs) await ctx.addInitScript(scriptCapteurs)
  await login(ctx.request)
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error' && !/403/.test(m.text())) R.erreurs.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => R.erreurs.push('pageerror ' + String(e).slice(0, 200)))
  page.on('request', (q) => { if (q.method() !== 'GET' && q.url().includes('/api/')) R.ecritures.push({ t: Date.now() - t0, m: q.method(), u: q.url().replace(BASE, '') }) })
  return { ctx, page }
}
const tel = (h = 844) => ({ ...iphone, viewport: { width: 390, height: h } })
const shot = (page, n, o = {}) => page.screenshot({ path: `${CAP}/${n}-p${P}.png`, ...o })

// ── ACAL1807 : toit plat 12,4 × 8,6, 4 panneaux ; 390 × 664 puis 390 × 844
if (parties.includes('1807')) {
  const { calId } = await nouveauCalepinage(api, { titre: `g5-1807-p${P}`, doc: documentDuBanc({ variante: 'plat', nPanneaux: 4 }) })
  R.m.cal1807 = calId; R.m['1807'] = {}
  for (const h of [664, 844]) {
    const { ctx, page } = await contexte(tel(h))
    await page.goto(`${BASE}/calepinage/${calId}`)
    const tiroir = page.getByTestId('cal-panneau-etape')
    await tiroir.waitFor({ timeout: 30_000 }); await sleep(3000)
    const res = {}
    for (const etape of ['toit', 'panneaux']) {
      await page.getByTestId(`cal-etape-${etape}`).tap(); await sleep(2500)
      res[etape] = await page.evaluate(() => {
        const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) } }
        const carte = document.getElementById('rp9-map'); const t = document.querySelector('[data-testid="cal-panneau-etape"]')
        const c = carte.getBoundingClientRect(), tr = t.getBoundingClientRect()
        const haut = Math.max(c.top, 0)
        // ce qui couvre la carte visible : grille 5 × 5
        const couvrants = []
        for (let i = 1; i <= 5; i++) for (let k = 1; k <= 5; k++) {
          const x = c.left + (c.width * k) / 6, y = haut + ((tr.top - haut) * i) / 6
          const el = document.elementFromPoint(x, y)
          if (el && !el.closest('#rp9-map, .rp9-map-wrap')) couvrants.push({ x: Math.round(x), y: Math.round(y), quoi: (el.getAttribute('data-testid') || el.className?.baseVal || el.className || el.tagName).toString().slice(0, 60), texte: (el.innerText || '').trim().slice(0, 40) })
        }
        const resume = document.querySelector('[data-testid="cal-tiroir-resume"]')
        let lignesResume = null
        if (resume) { const rg = document.createRange(); rg.selectNodeContents(resume); lignesResume = new Set([...rg.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size }
        const pied = document.querySelector('.cal-panneau-etape-pied button, .cal-panneau-etape-pied a')
        const rang = document.querySelector('.cal-panneau-etape-rang'), titre = document.querySelector('[data-testid="cal-panneau-etape-titre"]')
        const poignees = [...document.querySelectorAll('.cal-tiroir-poignee')].map((p) => ({ ...box(p), aria: p.getAttribute('aria-label'), visible: p.getBoundingClientRect().height > 0 }))
        const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom <= innerHeight + 0.5 && r.top >= -0.5 }
        return {
          deplie: t.getAttribute('data-deplie'), carte: box(carte), tiroir: box(t), carteVisible: Math.round(tr.top - haut), couvrants,
          resume: resume ? { ...box(resume), texte: resume.innerText.trim().slice(0, 120), lignes: lignesResume, deborde: resume.scrollWidth > resume.clientWidth + 1 } : null,
          rang: rang ? { texte: rang.innerText, visible: vis(rang) } : null, titre: titre ? { texte: titre.innerText, visible: vis(titre) } : null,
          pied: pied ? { ...box(pied), texte: pied.innerText.trim(), bg: getComputedStyle(pied).backgroundColor, visible: vis(pied) } : null,
          poignees, module: box(document.getElementById('cal-pan-module')), defH: document.documentElement.scrollWidth - innerWidth,
        }
      })
      await shot(page, `ACAL1807-c1-${etape}-${h}`)
    }
    // poignée : réduit ↔ pleine hauteur
    const poignee = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
    await poignee.tap(); await sleep(1200)
    res.apresPoignee = await page.evaluate(() => { const t = document.querySelector('[data-testid="cal-panneau-etape"]'); const r = t.getBoundingClientRect(); const m = document.getElementById('cal-pan-module'); const mr = m?.getBoundingClientRect(); return { deplie: t.getAttribute('data-deplie'), y: Math.round(r.y), h: Math.round(r.height), module: mr ? { y: Math.round(mr.y), h: Math.round(mr.height), l: Math.round(mr.width) } : null } })
    await shot(page, `ACAL1807-c4-deplie-${h}`)
    await poignee.tap(); await sleep(1200)
    res.apresPoignee2 = await page.evaluate(() => { const t = document.querySelector('[data-testid="cal-panneau-etape"]'); const r = t.getBoundingClientRect(); return { deplie: t.getAttribute('data-deplie'), y: Math.round(r.y), h: Math.round(r.height) } })
    R.m['1807'][h] = res; T(`1807_${h}`); sauver()
    await ctx.close()
  }
}

// ── ACAL1809 : téléphone 390 × 844 tactile, tablette 1180 × 820 tactile, bureau 1440 × 900 souris
if (parties.includes('1809')) {
  const { calId } = await nouveauCalepinage(api, { titre: `g5-1809-p${P}`, doc: documentDuBanc({ variante: 'defaut', nPanneaux: 4 }) })
  R.m.cal1809 = calId; R.m['1809'] = {}
  const formats = { tel: tel(844), tablette: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, userAgent: pw.devices['iPad Pro 11 landscape']?.userAgent }, bureau: { viewport: { width: 1440, height: 900 } } }
  for (const [nom, opts] of Object.entries(formats)) {
    const { ctx, page } = await contexte(opts)
    await page.goto(`${BASE}/calepinage/${calId}`); await page.getByTestId('cal-panneau-etape').waitFor({ timeout: 30_000 }); await sleep(3000)
    const etapeP = page.getByTestId('cal-etape-panneaux')
    if (nom === 'bureau') await etapeP.click(); else await etapeP.tap()
    await sleep(2500)
    const r = await page.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x), y: Math.round(q.y), l: Math.round(q.width), h: Math.round(q.height), texte: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40), aria: e.getAttribute('aria-label'), visible: q.height > 0 && q.bottom <= innerHeight } }
      const premierEcran = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=slider], [role=radio], [role=tab]')].filter((e) => { const q = e.getBoundingClientRect(); const s = getComputedStyle(e); return q.width > 0 && q.height > 0 && q.top < innerHeight && q.bottom > 0 && q.left < innerWidth && s.visibility !== 'hidden' }).length
      return { coarse: matchMedia('(pointer: coarse)').matches, hover: matchMedia('(hover: hover)').matches, releve: box('[data-testid="cal-barre-releve"]'), montrer: box('[data-testid="cal-barre-montrer-client"]'), premierEcran }
    })
    await shot(page, `ACAL1809-c1-${nom}`)
    // Avancé : ses liens restent
    const avance = page.getByTestId('cal-etape-avance').or(page.getByRole('button', { name: /^Avancé/ })).first()
    r.avanceTrouve = await avance.count()
    if (r.avanceTrouve) {
      if (nom === 'bureau') await avance.click(); else await avance.tap()
      await sleep(1500)
      r.avanceLiens = await page.evaluate(() => { const f = document.querySelector('[data-testid="cal-feuille-avance"], .cal-feuille-avance, [role=dialog]'); const racine = f || document.body; return { feuille: !!f, liens: [...racine.querySelectorAll('a, button')].map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim()).filter(Boolean).slice(0, 40) } })
      await shot(page, `ACAL1809-c4-avance-${nom}`)
      await page.keyboard.press('Escape'); await sleep(800)
    }
    // l'entrée ouvre l'écran
    const entree = r.releve?.l ? page.getByTestId('cal-barre-releve') : page.getByTestId('cal-barre-montrer-client')
    if (await entree.count()) {
      const tAvant = Date.now()
      if (nom === 'bureau') await entree.click(); else await entree.tap()
      await page.waitForURL(/\/(releve|client)$/, { timeout: 20_000 }).catch(() => {})
      r.urlApres = page.url().replace(BASE, ''); r.msOuverture = Date.now() - tAvant
      await sleep(2500); await shot(page, `ACAL1809-c2-ouvert-${nom}`)
    }
    R.m['1809'][nom] = r; T(`1809_${nom}`); sauver()
    await ctx.close()
  }
}

// ── ACAL1906 : zone du curseur ≥ 44 px (étape Panneaux et vue client) à 390 × 844, trait 6 px
if (parties.includes('1906')) {
  const { calId } = await nouveauCalepinage(api, { titre: `g5-1906-p${P}`, doc: documentDuBanc({ variante: 'defaut', nPanneaux: 4 }) })
  R.m.cal1906 = calId; R.m['1906'] = {}
  const sonde = (sel) => (s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().height > 0)
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const q = el.getBoundingClientRect(); const cs = getComputedStyle(el)
    let touche = 0; const ys = []
    for (let y = Math.floor(q.top - 30); y <= Math.ceil(q.bottom + 30); y++) { const e = document.elementFromPoint(q.left + q.width / 2, y); if (e === el) { touche++; ys.push(y) } }
    return { x: Math.round(q.x), y: Math.round(q.y), l: Math.round(q.width), h: Math.round(q.height), zoneDoigtPx: touche, de: ys[0], a: ys[ys.length - 1], padding: cs.paddingTop + ' / ' + cs.paddingBottom, marge: cs.marginTop, traitPx: Math.round(q.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)), bgClip: cs.backgroundClip }
  }
  const { ctx, page } = await contexte(tel(844))
  await page.goto(`${BASE}/calepinage/${calId}`); await page.getByTestId('cal-panneau-etape').waitFor({ timeout: 30_000 }); await sleep(3000)
  await page.getByTestId('cal-etape-panneaux').tap(); await sleep(2500)
  R.m['1906'].atelierReduit = await page.evaluate(sonde(), '.cal-pan-heure')
  if (!R.m['1906'].atelierReduit) { await page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }).tap(); await sleep(1500); R.m['1906'].atelierDeplie = await page.evaluate(sonde(), '.cal-pan-heure') }
  await shot(page, 'ACAL1906-c1-atelier')
  await page.goto(`${BASE}/calepinage/${calId}/client`); await page.locator('canvas').first().waitFor({ timeout: 60_000 }); await sleep(5000)
  R.m['1906'].client = await page.evaluate(sonde(), '.cal-client-soleil .cal-pan-heure')
  await shot(page, 'ACAL1906-c2-client')
  // un toucher au bord haut de la zone (hors trait) déplace bien le curseur
  const zc = R.m['1906'].client
  if (zc) {
    const avant = await page.locator('.cal-client-soleil .cal-pan-heure').inputValue()
    await page.touchscreen.tap(zc.x + zc.l - 4, zc.de + 2); await sleep(600)
    R.m['1906'].toucherBordHaut = { avant, apres: await page.locator('.cal-client-soleil .cal-pan-heure').inputValue(), y: zc.de + 2 }
  }
  T('1906'); sauver(); await ctx.close()
}

// ── ACAL1810 : relevé hors ligne → gardé ; retour réseau → envoyé une fois ; page fermée hors ligne → part à la réouverture
if (parties.includes('1810')) {
  R.m['1810'] = {}
  const releves = async (id) => { const r = await api.get(`${BASE}${CAL}/calepinages/${id}/releve/`); return r.ok() ? (await r.json()).releves || [] : `HTTP ${r.status()}` }
  const saisir = async (page) => {
    await page.getByTestId('releve-longueur').fill('12,4'); await page.getByTestId('releve-largeur').fill('8,6')
    await page.evaluate(() => { window.__capteur = { alpha: 20, beta: 22, gamma: 0 } })
    await page.getByTestId('releve-pente-bouton').tap(); await sleep(1200)
    await page.locator('[data-testid="releve-orientation"] button').first().tap(); await sleep(1200)
    await page.evaluate(() => { window.__capteur = null })
    const prec = page.getByTestId('releve-precision'); if (await prec.count()) await prec.fill('10')
    return page.evaluate(() => ({ pente: document.querySelector('[data-testid="releve-pente"]')?.innerText.replace(/\s+/g, ' ').slice(0, 80), orientation: document.querySelector('[data-testid="releve-orientation"]')?.innerText.replace(/\s+/g, ' ').slice(0, 120) }))
  }
  const enVue = (page) => page.evaluate(() => { const m = document.querySelector('[data-testid="releve-message"]'); const p = document.querySelector('.cal-tel-pied'); if (!m) return null; const r = m.getBoundingClientRect(); return { texte: m.innerText.trim(), haut: Math.round(r.top), bas: Math.round(r.bottom), hautPied: p ? Math.round(p.getBoundingClientRect().top) : null, enVue: r.top >= 0 && r.bottom <= (p ? p.getBoundingClientRect().top + 0.5 : innerHeight) } })
  const postsReleve = (id) => R.ecritures.filter((e) => e.u.includes(`/calepinages/${id}/releve`) && e.m !== 'GET').length

  // A — page ouverte : hors ligne, Terminer, retour du réseau, 6 s sans geste
  {
    const { calId } = await nouveauCalepinage(api, { titre: `g5-1810a-p${P}`, doc: documentDuBanc({ variante: 'releve', nPanneaux: 4 }) })
    const { ctx, page } = await contexte(tel(844), true)
    await page.goto(`${BASE}/calepinage/${calId}/releve`); await page.getByTestId('releve-terminer').waitFor({ timeout: 30_000 }); await sleep(1500)
    const A = { calId, saisi: await saisir(page) }
    A.sw = await page.evaluate(() => ({ api: 'serviceWorker' in navigator, controle: !!navigator.serviceWorker?.controller }))
    await ctx.setOffline(true); await sleep(500)
    await page.getByTestId('releve-terminer').tap(); await sleep(1500)
    A.garde = await enVue(page); A.urlGarde = page.url().replace(BASE, '')
    await shot(page, 'ACAL1810-c1-garde')
    A.idb = await page.evaluate(async () => (await indexedDB.databases?.())?.map((d) => d.name) || null)
    A.getHorsLigne = (await releves(calId)).length
    await ctx.setOffline(false); const tOn = Date.now()
    let vu = null
    for (let i = 0; i < 30; i++) { await sleep(500); const m = await enVue(page); if (m && /envoy/i.test(m.texte)) { vu = { ...m, ms: Date.now() - tOn }; break } }
    A.envoye = vu; A.urlApres = page.url().replace(BASE, '')
    await shot(page, 'ACAL1810-c2-envoye')
    await sleep(Math.max(0, 6000 - (Date.now() - tOn)))
    const lus = await releves(calId); A.getApres6s = Array.isArray(lus) ? lus.length : lus; A.dernier = Array.isArray(lus) ? lus[lus.length - 1] : null
    await sleep(4000); A.getApres10s = (await releves(calId)).length; A.posts = postsReleve(calId)
    R.m['1810'].A = A; sauver(); await ctx.close()
  }
  // B — hors ligne : Terminer, rechargement hors ligne, page fermée, réseau rétabli SANS page, puis réouverture
  {
    const { calId } = await nouveauCalepinage(api, { titre: `g5-1810b-p${P}`, doc: documentDuBanc({ variante: 'releve', nPanneaux: 4 }) })
    const { ctx, page } = await contexte(tel(844), true)
    await page.goto(`${BASE}/calepinage/${calId}/releve`); await page.getByTestId('releve-terminer').waitFor({ timeout: 30_000 }); await sleep(1500)
    const B = { calId, saisi: await saisir(page) }
    await ctx.setOffline(true); await sleep(500)
    await page.getByTestId('releve-terminer').tap(); await sleep(1500)
    B.garde = await enVue(page)
    try { await page.reload({ timeout: 10_000 }); B.rechargeHorsLigne = 'ok'; await sleep(2000); B.apresRecharge = await enVue(page); await shot(page, 'ACAL1810-c3-recharge-horsligne') } catch (e) { B.rechargeHorsLigne = String(e).split('\n')[0].slice(0, 140); await shot(page, 'ACAL1810-c3-recharge-horsligne') }
    await page.close()
    await ctx.setOffline(false); await sleep(6000)
    B.getSansPage = (await releves(calId)).length
    const page2 = await ctx.newPage()
    page2.on('request', (q) => { if (q.method() !== 'GET' && q.url().includes('/api/')) R.ecritures.push({ t: Date.now() - t0, m: q.method(), u: q.url().replace(BASE, '') }) })
    const tR = Date.now()
    await page2.goto(`${BASE}/calepinage/${calId}/releve`); await page2.getByTestId('releve-terminer').waitFor({ timeout: 30_000 })
    let vu = null
    for (let i = 0; i < 24; i++) { await sleep(500); const m = await enVue(page2); if (m) { vu = { ...m, ms: Date.now() - tR }; if (/envoy/i.test(m.texte)) break } }
    B.reouvert = vu; await sleep(6000)
    B.getReouvert = (await releves(calId)).length
    await shot(page2, 'ACAL1810-c4-reouvert')
    await page2.reload(); await page2.getByTestId('releve-terminer').waitFor({ timeout: 30_000 }); await sleep(6000)
    B.getApresSecondeOuverture = (await releves(calId)).length; B.posts = postsReleve(calId)
    R.m['1810'].B = B; sauver(); await ctx.close()
  }
  T('1810')
}
sauver()
await browser.close()
console.log('fini', JSON.stringify(R.t))

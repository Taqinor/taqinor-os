// Finale L5 visites — lot A : K5 (parcours ×3), K13 (6 coutures), K9 (axe). Mesure seule.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const require = createRequire('C:/dev/taqinor-os/frontend/package.json')
const { chromium } = require('playwright')
const AxeBuilder = require('@axe-core/playwright').default

const BASE = 'http://127.0.0.1:4061'
const API = '/api/django'
const V = `${API}/visites/visites`
const MDP = process.env.MDP_REVUE || /'MDP_REVUE', '([^']+)'/.exec(readFileSync('C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/instr/semer.py', 'utf8'))[1]
const SHOTS = 'C:/dev/taqinor-os/logs/nightly-qa/playwright'
mkdirSync(SHOTS, { recursive: true })
const MODE = process.argv[2] || 'k5'
const RUN = process.argv[3] || '1'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')
const HEURE = '10:00', DUREE = '45'
const iso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const log = []
const note = (k, ok, detail = '') => { log.push({ k, ok, detail }); console.log(`${ok ? 'OK ' : 'KO '} ${k} ${detail}`) }
const T = 30_000

const INIT = () => {
  try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch {}
  try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch {}
}
async function fermerFenetres(page) {
  for (const n of ['Plus tard', 'Passer', 'Commencer', 'Fermer la visite guidée']) {
    const b = page.getByRole('button', { name: n, exact: true })
    if (await b.first().isVisible().catch(() => false)) await b.first().click().catch(() => {})
  }
}
async function contexte(browser, user, mobile) {
  const ctx = await browser.newContext(mobile ? {
    baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { latitude: 33.5731, longitude: -7.5898, accuracy: 15 }, locale: 'fr-FR',
  } : { baseURL: BASE, viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', locale: 'fr-FR' })
  await ctx.addInitScript(INIT)
  if (mobile) await ctx.addInitScript(() => { try { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = undefined } catch {} })
  const page = await ctx.newPage()
  page.setDefaultTimeout(T)
  const erreurs = []
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) erreurs.push(`${r.status()} ${r.url()}`) })
  page.on('pageerror', (e) => erreurs.push(`pageerror ${e.message}`))
  for (let i = 0; i < 6; i++) {
    await page.goto('/login')
    await page.getByPlaceholder('Entrez votre identifiant').fill(user)
    await page.locator('input[type="password"]').fill(MDP)
    await page.getByRole('button', { name: 'Se connecter →' }).click()
    try { await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 }); break } catch { await page.waitForTimeout(10_000) }
  }
  await fermerFenetres(page)
  return { ctx, page, erreurs }
}
const jget = async (req, url) => { const r = await req.get(url, { timeout: T }); if (!r.ok()) throw new Error(`GET ${url} ${r.status()} ${(await r.text()).slice(0, 200)}`); return r.json() }
const jpost = async (req, url, data, m = 'post') => { const r = await req[m](url, { data, timeout: T }); if (!r.ok()) throw new Error(`${m} ${url} ${r.status()} ${(await r.text()).slice(0, 300)}`); return r.json() }
const liste = (x) => Array.isArray(x) ? x : (x.results || [])
async function etape(nom, fn, page) {
  const t0 = Date.now()
  try { const r = await fn(); note(nom, true, `${Date.now() - t0} ms${r ? ' ' + r : ''}`); return true } catch (e) {
    note(nom, false, String(e.message).split('\n')[0].slice(0, 300))
    if (page) await page.screenshot({ path: `${SHOTS}/finale-A-${MODE}${RUN}-${nom.replace(/[^\w]+/g, '_')}.png`, fullPage: false }).catch(() => {})
    return false
  }
}
const PRIX = /\b(MAD|DH|TTC|HT)\b/

async function k5(browser) {
  const B = await contexte(browser, 'rv_b1f', false)
  const Tc = await contexte(browser, 'rv_t1f', true)
  const req = B.page.request
  const page = B.page
  const p = Tc.page
  const nom = `FINA ${Date.now().toString(36)}`
  let lead, devis, id, chantier, liens
  const ok = []
  ok.push(await etape('decor', async () => {
    const tel = `06${String(Date.now()).slice(-8)}`
    lead = await jpost(req, `${API}/crm/leads/`, { nom, ville: 'Casablanca', telephone: tel, type_installation: 'residentiel', facture_hiver: '800', gps_lat: '33.573100', gps_lng: '-7.589800' })
    const prods = liste(await jget(req, `${API}/stock/produits/?page_size=100`))
    const prod = prods.find((x) => parseFloat(x.prix_vente) > 0)
    devis = await jpost(req, `${API}/ventes/devis/`, { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' })
    await jpost(req, `${API}/ventes/devis/${devis.id}/replace-lines/`, { lignes: [{ produit: prod.id, designation: prod.nom, quantite: '1.00', prix_unitaire: '20000.00', remise: '0.00', taux_tva: '20.00', type_ligne: 'produit', ordre: 0 }] })
    devis = await jget(req, `${API}/ventes/devis/${devis.id}/`)
    return `lead ${lead.id} devis ${devis.reference} gps=${lead.gps_lat},${lead.gps_lng}`
  }, page))
  ok.push(await etape('1-planifier-depuis-lead', async () => {
    await page.goto(`/crm/leads/${lead.id}`); await fermerFenetres(page)
    const tete = page.locator('section.lw-section[data-nav-id="visite"] .lw-section-head')
    await tete.waitFor()
    if ((await tete.getAttribute('aria-expanded')) === 'false') await tete.click()
    await page.getByRole('button', { name: 'Planifier la visite technique' }).click()
    const f = page.getByRole('dialog', { name: 'Planifier la visite technique' })
    await f.waitFor()
    await f.getByLabel('Date prévue').fill(iso())
    await f.getByLabel('Heure de début').fill(HEURE)
    await f.getByLabel('Durée (minutes)').fill(DUREE)
    const sel = f.getByLabel('Technicien', { exact: true })
    const tt = Date.now(); while ((await sel.locator('option').count()) < 2 && Date.now() - tt < 15000) await page.waitForTimeout(300)
    const opts = await sel.locator('option').allTextContents()
    const choix = opts.find((o) => /rv_t1f|Karim/i.test(o))
    if (!choix) throw new Error(`technicien rv_t1f absent des options : ${opts.join(' | ').slice(0, 200)}`)
    await sel.selectOption({ label: choix })
    await f.getByRole('button', { name: 'Planifier la visite', exact: true }).click()
    await f.waitFor({ state: 'hidden' })
    const res = liste(await jget(req, `${V}/resume/?lead=${lead.id}`))
    if (res.length !== 1) throw new Error(`résumé du lead : ${res.length} visite(s)`)
    id = res[0].id
    if (res[0].heure_debut !== HEURE || Number(res[0].duree_minutes) !== Number(DUREE)) throw new Error(`créneau servi ${res[0].heure_debut} ${res[0].duree_minutes}`)
    return `visite ${id}, assigné « ${choix.trim()} »`
  }, page))
  if (!id) return { ok: false, log, erreurs: [...B.erreurs, ...Tc.erreurs] }
  const carteAvant = await etape('K13-carte-visite-active', async () => {
    const geo = page.waitForResponse((r) => r.url().includes('/reporting/geo/') && r.request().method() === 'GET')
    await page.goto('/carte'); await fermerFenetres(page)
    const pts = (await (await geo).json()).points || []
    const pt = pts.find((x) => x.id === `visite-terrain-${id}`)
    if (!pt) throw new Error(`visite planifiée ${id} absente de la carte`)
    await page.goto(pt.detail_path); await page.getByTestId('visite-entete').waitFor()
    return `/carte → ${pt.detail_path}`
  }, page)
  ok.push(await etape('2-ma-journee-en-route-arrive', async () => {
    await p.goto('/visites'); await fermerFenetres(p)
    await p.getByRole('heading', { name: 'Ma journée' }).waitFor()
    const carte = p.getByTestId(`journee-visite-${id}`)
    await carte.waitFor()
    const txt = await carte.innerText()
    if (!txt.includes(HEURE)) throw new Error(`créneau absent de la carte : ${txt.slice(0, 120)}`)
    await carte.getByRole('button', { name: 'En route', exact: true }).click()
    await carte.getByRole('button', { name: 'Arrivé', exact: true }).click()
    await carte.getByText(/Arrivé à \d{2}:\d{2}/).waitFor()
    const body = await p.locator('body').innerText()
    if (PRIX.test(body)) throw new Error(`prix visible au technicien : ${body.match(PRIX)[0]}`)
    const ouvrir = carte.getByRole('button', { name: /^(Ouvrir la visite|Reprendre la visite en cours)/ }).first()
    await ouvrir.click()
    await p.waitForURL(new RegExp(`/visites/${id}$`))
  }, p))
  ok.push(await etape('3-photos-mesures-terminer', async () => {
    const v = await jget(req, `${V}/${id}/`)
    for (const bloc of v.checklist.filter((b) => b.slots.some((s) => s.requis))) {
      await p.getByRole('tab', { name: bloc.libelle, exact: true }).click()
      for (const slot of bloc.slots.filter((s) => s.requis)) {
        const tuile = p.getByTestId(`visite-slot-${slot.code}`)
        await tuile.getByRole('button', { name: 'Ajouter une photo' }).click()
        const n = Math.max(1, slot.min_photos || 1)
        await tuile.getByTestId('camera-file-fallback').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `${slot.code}-${i}.png`, mimeType: 'image/png', buffer: PNG })))
        await tuile.getByText('OK', { exact: true }).waitFor({ timeout: 60_000 })
        const fermer = tuile.getByRole('button', { name: 'Fermer', exact: true })
        if (await fermer.isVisible()) await fermer.click()
      }
    }
    for (const bloc of v.checklist) {
      const cat = bloc.code || bloc.categorie
      const zone = p.getByTestId(`visite-mesures-${cat}`)
      await p.getByRole('tab', { name: bloc.libelle, exact: true }).click()
      if (!(await zone.count())) continue
      for (const inp of await zone.locator('input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"]').all()) {
        if (await inp.isVisible() && !(await inp.inputValue())) await inp.fill('5')
      }
      for (const cb of await zone.getByRole('combobox').all()) {
        if (!(await cb.isVisible())) continue
        const txt = (await cb.innerText()).trim()
        if (txt && !/choisir|sélectionner|—/i.test(txt)) continue
        await cb.click(); await p.getByRole('option').first().click()
      }
      for (const sel of await zone.locator('select').all()) {
        if (await sel.isVisible() && !(await sel.inputValue())) {
          const vals = (await sel.locator('option').evaluateAll((os) => os.map((o) => o.value))).filter(Boolean)
          if (vals[0]) await sel.selectOption(vals[0])
        }
      }
      for (const g of await zone.getByRole('group').all()) {
        const oui = g.getByRole('button', { name: 'Oui', exact: true })
        if (await oui.count() && (await oui.getAttribute('aria-pressed')) !== 'true' && (await g.getByRole('button', { name: 'Non', exact: true }).getAttribute('aria-pressed')) !== 'true') await oui.click()
      }
      await zone.getByRole('button', { name: 'Enregistrer les mesures' }).click()
      await zone.getByText(/Mesures : Envoyé/).waitFor()
    }
    const t0 = Date.now()
    while (!(await jget(req, `${V}/${id}/`)).completude.complet) { if (Date.now() - t0 > 60_000) throw new Error('complétude jamais complète : ' + JSON.stringify((await jget(req, `${V}/${id}/`)).completude).slice(0, 600)); await p.waitForTimeout(1000) }
    await p.reload()
    const body = await p.locator('body').innerText()
    if (PRIX.test(body)) throw new Error(`prix visible au technicien : ${body.match(PRIX)[0]}`)
    await p.getByTestId('visite-barre-terminer').getByRole('button', { name: 'Vérifier et terminer' }).click()
    await p.getByRole('heading', { name: 'Vérifier avant de terminer' }).waitFor()
    await p.getByRole('button', { name: /^Terminer (la visite|sans qualification)$/ }).click()
    await p.getByText(/Visite terminée — envoyée au bureau d’études|Visite envoyée au bureau d’études/).first().waitFor()
    const s = (await jget(req, `${V}/${id}/`)).statut
    if (s !== 'terminee') throw new Error(`statut serveur ${s}`)
  }, p))
  ok.push(await etape('4-revue-valider', async () => {
    await page.goto('/visites/revue'); await fermerFenetres(page)
    await page.getByRole('button', { name: new RegExp(nom) }).first().click()
    const c = await page.getByTestId('visite-completude').innerText()
    if (!/100\s?%/.test(c)) throw new Error(`complétude ${c}`)
    await page.getByRole('button', { name: 'Valider (feu vert)' }).click()
    await page.getByText('Visite validée — feu vert calepinage.').first().waitFor()
    const s = (await jget(req, `${V}/${id}/`)).statut
    if (s !== 'validee') throw new Error(`statut serveur ${s}`)
  }, page))
  ok.push(await etape('5-devis-accepte-chantier', async () => {
    await jpost(req, `${API}/ventes/devis/${devis.id}/accepter/`, { nom })
    chantier = await jpost(req, `${API}/installations/chantiers/creer-depuis-devis/`, { devis: devis.id })
    liens = (await jget(req, `${V}/${id}/`)).liens
    if (!liens.client?.id) throw new Error('client non lié')
    if (liens.chantier?.id !== chantier.id) throw new Error(`chantier lié ${liens.chantier?.id} ≠ ${chantier.id}`)
    return `client ${liens.client.id} chantier ${chantier.id}`
  }, page))
  // Coutures K13
  const k13 = {}
  const ouvre = async (lien) => { await lien.click(); await page.waitForURL(new RegExp(`/visites/${id}$`)); await page.getByTestId('visite-entete').waitFor() }
  k13.lead = await etape('K13-lead', async () => {
    await page.goto(`/crm/leads/${lead.id}`); await fermerFenetres(page)
    await page.getByRole('tab', { name: 'Visite', exact: true }).click()
    const r = page.getByTestId('visite-carte-riche')
    const t = await r.innerText(); if (!t.includes('Validée')) throw new Error(`carte : ${t.slice(0, 100)}`)
    await r.getByRole('button', { name: 'Ouvrir la visite' }).click(); await page.waitForURL(new RegExp(`/visites/${id}$`))
    return `/crm/leads/${lead.id} → ${page.url()}`
  }, page)
  k13.client = await etape('K13-fiche-client', async () => {
    await page.goto(`/crm?id=${liens?.client?.id}`); await fermerFenetres(page)
    const bloc = page.getByRole('region', { name: 'Visites techniques' })
    await bloc.getByTestId('visite-resume-ligne').first().waitFor()
    await ouvre(bloc.getByRole('link', { name: 'Ouvrir' }).first())
    return `/crm?id=${liens?.client?.id} → ${page.url()}`
  }, page)
  k13.chantier = await etape('K13-chantier', async () => {
    await page.goto(`/chantiers?id=${chantier?.id}`); await fermerFenetres(page)
    await page.getByRole('dialog').first().waitFor()
    const bloc = page.getByRole('region', { name: 'Visite technique' })
    const feu = await bloc.getByTestId('visite-chantier-feu').innerText(); if (!/Feu vert/.test(feu)) throw new Error(`feu : ${feu}`)
    await ouvre(bloc.getByRole('link', { name: 'Ouvrir' }).first())
    return `/chantiers?id=${chantier?.id} → ${page.url()}`
  }, page)
  k13.calendrier = await etape('K13-calendrier', async () => {
    await page.goto('/calendrier'); await fermerFenetres(page)
    const entree = page.getByText(new RegExp(`Visite — ${nom}`)).first()
    let viaPlus = ''
    if (!(await entree.isVisible().catch(() => false))) {
      await page.waitForTimeout(1500)
      if (!(await entree.isVisible().catch(() => false))) {
        const plus = page.getByText(/^\+\d+$/).first()
        viaPlus = ` (cachée derrière « ${(await plus.innerText()).trim()} » du jour)`
        await plus.click()
      }
    }
    await page.getByText(new RegExp(`Visite — ${nom}`)).first().click()
    await page.waitForURL(new RegExp(`/visites/${id}$`))
    return `/calendrier → ${page.url()}${viaPlus}`
  }, page)
  k13.carteActive = carteAvant
  k13.carte = await etape('K13-carte-apres-validation', async () => {
    const geo = page.waitForResponse((r) => r.url().includes('/reporting/geo/') && r.request().method() === 'GET')
    await page.goto('/carte'); await fermerFenetres(page)
    const pts = (await (await geo).json()).points || []
    const pt = pts.find((x) => x.id === `visite-terrain-${id}`)
    const types = [...new Set(pts.map((x) => String(x.id).replace(/-\d+$/, '')))].join(',')
    if (!pt) throw new Error(`visite validée ${id} absente des points de la carte (${pts.length} points, types ${types})`)
    await page.goto(pt.detail_path); await page.getByTestId('visite-entete').waitFor()
    return `/carte → ${pt.detail_path} (par le lien servi, marqueur sans nom accessible)`
  }, page)
  k13.devis = await etape('K13-devis', async () => {
    await page.goto(`/ventes/devis?q=${encodeURIComponent(devis.reference)}`); await fermerFenetres(page)
    const btn = page.getByRole('button', { name: 'Visite technique', exact: true }).first()
    if (await btn.isVisible().catch(() => false)) await btn.click()
    await ouvre(page.getByRole('link', { name: /Visite technique : Validée/ }).first())
    return `/ventes/devis?q=${devis.reference} → ${page.url()}`
  }, page)
  const erreurs = [...B.erreurs, ...Tc.erreurs]
  await B.ctx.close(); await Tc.ctx.close()
  return { ok: ok.every(Boolean), k13, id, log, erreurs }
}

async function k9(browser) {
  const B = await contexte(browser, 'rv_b1f', false)
  const Tc = await contexte(browser, 'rv_t1f', true)
  const vis = liste(await jget(B.page.request, `${V}/?page_size=5`))
  const vid = vis[0]?.id
  const ecrans = ['/visites', `/visites/${vid}`, '/visites/revue', '/visites/toutes', '/visites/planifier', '/visites/tableau-de-bord']
  const out = []
  for (const [qui, ctx] of [['bureau 1440', B], ['technicien 390', Tc]]) {
    for (const u of ecrans) {
      const pg = ctx.page
      try {
        await pg.goto(u); await fermerFenetres(pg)
        await pg.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
        await pg.locator('main, #root').first().waitFor()
        const r = await new AxeBuilder({ page: pg }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        const v = r.violations.map((x) => `${x.id}(${x.impact},${x.nodes.length}) ${x.nodes[0]?.target?.join(' ')}`)
        out.push({ qui, u, url: pg.url(), n: r.violations.length, noeuds: r.violations.reduce((a, x) => a + x.nodes.length, 0), v })
        console.log(`${qui} ${u} → ${pg.url()} : ${r.violations.length} règle(s) ; ${v.join(' ; ')}`)
      } catch (e) { out.push({ qui, u, err: e.message.split('\n')[0] }); console.log(`${qui} ${u} ERREUR ${e.message.split('\n')[0]}`) }
    }
  }
  await B.ctx.close(); await Tc.ctx.close()
  return out
}

const browser = await chromium.launch()
let res
try { res = MODE === 'k9' ? await k9(browser) : await k5(browser) } finally { await browser.close() }
writeFileSync(`C:/Users/kasri/AppData/Local/Temp/claude/s/803726585535/scratchpad/finaleA/res-${MODE}-${RUN}.json`, JSON.stringify(res, null, 2))
console.log('FIN', MODE, RUN, MODE === 'k9' ? '' : `vert=${res.ok}`)

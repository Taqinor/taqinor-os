import { ouvrir, ECRAN } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire('C:/dev/taqinor-pile-chl5/nm2/')('playwright')
// Chromium 1254 attendu mais absent du poste : on prend le 1260 installé (même contournement que les autres lecteurs).
const EXE = 'C:/Users/kasri/AppData/Local/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-win64/chrome-headless-shell.exe'
const _l = chromium.launch.bind(chromium)
chromium.launch = (o = {}) => _l({ executablePath: EXE, ...o })
export const DIR = fileURLToPath(new URL('.', import.meta.url))
export const CAP = DIR + 'captures/'
export { ECRAN }
const STATE = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/notif-etat'
mkdirSync(STATE, { recursive: true })
export async function session(role, phone = false, wait = 3500) {
  const taille = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const opts = phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}
  const f = `${STATE}/${role}.json`
  let browser, context, page
  if (existsSync(f)) {
    browser = await chromium.launch()
    context = await browser.newContext({ viewport: taille, locale: 'fr-FR', storageState: f, ...opts })
    page = await context.newPage()
    await page.goto(ECRAN + '/'); await page.waitForTimeout(1500)
    if (page.url().includes('/login')) { await browser.close(); browser = null }
  }
  if (!browser) {
    ;({ browser, context, page } = await ouvrir(role, taille, opts))
    await context.storageState({ path: f })
  }
  const s = { browser, context, page, log: { console: [], net: [], api: [] } }
  page.on('console', (m) => { if (m.type() === 'error') s.log.console.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => s.log.console.push('PAGEERR ' + e.message.slice(0, 200)))
  page.on('response', (r) => {
    const u = r.url().replace(ECRAN, '')
    if (r.status() >= 400) s.log.net.push(`${r.status()} ${r.request().method()} ${u}`)
    if (/notification|attention|annonce|accueil/i.test(u) && u.includes('/api/')) s.log.api.push(`${r.status()} ${r.request().method()} ${u}`)
  })
  s.close = async () => { try { await context.storageState({ path: f }) } catch {} await browser.close() }
  await page.waitForTimeout(wait)
  return s
}
export const shot = (page, name, full = false) => page.screenshot({ path: CAP + name + '.png', fullPage: full })
export const dump = (name, data) => writeFileSync(DIR + name + '.json', JSON.stringify(data, null, 1))

export const BELL = 'button[aria-label^="Notifications"]'
// repère le panneau de la cloche (ouvert) et le marque data-probe
export async function panneau(page) {
  return page.evaluate(() => {
    document.querySelectorAll('[data-probe]').forEach((e) => e.removeAttribute('data-probe'))
    const all = [...document.querySelectorAll('div,section,aside')].filter((e) => /Échéances/.test(e.innerText || '') && /Financier/.test(e.innerText) && /Notifications/.test(e.innerText))
    const el = all[all.length - 1]
    let p = null
    for (const c of all) { const pos = getComputedStyle(c).position; if (pos === 'fixed' || pos === 'absolute') p = c }
    p = p || el
    if (!p) return null
    p.setAttribute('data-probe', 'panel')
    const sizes = new Set(), targets = []
    p.querySelectorAll('*').forEach((e) => { if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) sizes.add(getComputedStyle(e).fontSize) })
    p.querySelectorAll('button,a,[role=button],[role=tab]').forEach((e) => { const b = e.getBoundingClientRect(); targets.push({ t: (e.getAttribute('aria-label') || e.innerText || '').slice(0, 40), w: Math.round(b.width), h: Math.round(b.height) }) })
    const b = p.getBoundingClientRect()
    const sc = [p, ...p.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))
    return { cls: String(p.className), box: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], scroll: sc ? [sc.scrollHeight, sc.clientHeight] : null, text: p.innerText, sizes: [...sizes], targets }
  })
}
export async function onglet(page, nom) {
  await page.locator('[data-probe="panel"]').getByText(nom, { exact: false }).first().click({ timeout: 3000 }).catch(() => {})
  await page.waitForTimeout(700)
}

export async function get(page, path) {
  return page.evaluate(async (p) => { const r = await fetch('/api/django' + p, { credentials: 'include' }); let b = null; try { b = await r.json() } catch {} return { status: r.status, body: b } }, path)
}
export async function champs(page) {
  return page.evaluate(() => [...document.querySelectorAll('input,select,textarea,button,[role=combobox]')].filter((e) => e.offsetParent).map((e) => `${e.tagName.toLowerCase()}|${e.type || e.getAttribute('role') || ''}|${e.name || e.id || ''}|${e.getAttribute('aria-label') || e.placeholder || (e.labels && e.labels[0]?.innerText) || e.innerText?.slice(0, 40) || ''}`))
}

export async function liste(page) { const r = await get(page, '/notifications/notifications/?unread=0'); return r.body?.results || r.body || [] }
export async function guetter(rec, avant, t0, max = 70000) {
  // attend la nouvelle ligne (API, chaque seconde) puis le changement de la pastille à l'écran
  const res = { api_s: null, pastille_s: null, pastille_avant: rec.badge, nouvelles: [] }
  while (Date.now() - t0 < max) {
    if (res.api_s === null) {
      const n = (await liste(rec.page)).filter((x) => !avant.has(x.id))
      if (n.length) { res.api_s = (Date.now() - t0) / 1000; res.nouvelles = n.map((x) => ({ id: x.id, type: x.event_type, title: x.title, body: x.body, link: x.link, action: x.is_action, reason: x.reason_label })) }
    }
    const b = await rec.page.locator(BELL).first().getAttribute('aria-label').catch(() => null)
    if (b !== rec.badge) { res.pastille_s = (Date.now() - t0) / 1000; res.pastille_apres = b; break }
    if (res.api_s !== null && !res.nouvelles.some((x) => x.action)) { res.note = 'aucune action : la pastille ne doit pas bouger' ; if ((Date.now() - t0) / 1000 > res.api_s + 35) break }
    await rec.page.waitForTimeout(1000)
  }
  return res
}
export async function preparer(role, phone) {
  const s = await session(role, phone, 3000)
  s.badge = await s.page.locator(BELL).first().getAttribute('aria-label')
  s.avant = new Set((await liste(s.page)).map((x) => x.id))
  return s
}

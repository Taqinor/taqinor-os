import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e1lib'
const CAL = 31
const mes = (page) => page.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right) } }
  const sb = document.querySelector('aside.sidebar, .sidebar, nav.sidebar')
  const tog = document.querySelector('.sidebar-toggle')
  const hdr = document.querySelector('header, .header')
  const hr = document.querySelector('.header-right')
  const carte = document.querySelector('.rp9-host, #rp9-root, [data-testid=cal-rail-etapes]')
  const main = document.querySelector('main, .main-content, .layout-main')
  return { iw: innerWidth, sbCls: sb && sb.className, sb: r(sb), togLabel: tog && tog.getAttribute('aria-label'), ls: localStorage.getItem('taqinor.sidebar.collapsed'),
    header: r(hdr), headerRight: r(hr), main: r(main), carte: r(document.querySelector('.rp9-host')), mapEl: r(document.querySelector('#rp9-map, .rp9-map, .maplibregl-map')),
    ecart: document.documentElement.scrollWidth - innerWidth,
    headerTexts: hdr ? [...hdr.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => ({ t: e.textContent.trim().slice(0, 30), ...r(e) })) : [] }
})
async function ouvre(page, w, h) {
  await page.setViewportSize({ width: w, height: h })
  await page.goto(`/calepinage/${CAL}`)
  await page.getByTestId('cal-rail-etapes').waitFor({ timeout: 240000 })
  await page.waitForTimeout(3000)
}

const chevauche = (page) => page.evaluate(() => {
  const hdr = document.querySelector('header, .header'); if (!hdr) return null
  const els = [...hdr.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && (e.children.length === 0 || e.tagName === 'SVG' || e.tagName === 'svg') })
  const rs = els.map((e) => ({ e, b: e.getBoundingClientRect(), t: (e.textContent || '').trim().slice(0, 20), tag: e.tagName }))
  const hits = []
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], c = rs[j]; if (a.e.contains(c.e) || c.e.contains(a.e)) continue
    const ox = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left), oy = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top)
    if (ox > 2 && oy > 2) hits.push(`${a.tag}:${a.t} x ${c.tag}:${c.t} (${Math.round(ox)}x${Math.round(oy)})`)
  }
  return { n: els.length, hits: hits.slice(0, 15), debordeDroite: Math.round(Math.max(...rs.map((r) => r.b.right)) - innerWidth) }
})
async function liste(page, w, h) {
  await page.setViewportSize({ width: w, height: h })
  await page.goto('/calepinage'); await page.waitForTimeout(3500)
}
test('1276', async ({ page, context }) => {
  test.setTimeout(420_000)
  await carteRefusee(context); await amorcer(page)
  const out = {}
  await page.evaluate(() => localStorage.removeItem('taqinor.sidebar.collapsed'))
  // A. atelier a 820 : pas de menu ERP (plein ecran) ; largeur de la carte
  await ouvre(page, 820, 1180); out.atelier820 = await mes(page); out.atelier820.sbCount = await page.locator('.sidebar').count()
  // B. coque ERP /calepinage (liste)
  await liste(page, 820, 1180); out.liste820 = await mes(page); out.liste820.chev = await chevauche(page); await cap(page, 'ACAL1276-1-820-liste-replie')
  await page.locator('.sidebar-toggle').click(); await page.waitForTimeout(800)
  out.liste820ouvert = await mes(page); await cap(page, 'ACAL1276-2-820-ouvert-par-bouton')
  await page.reload(); await page.waitForTimeout(3500)
  out.liste820recharge = await mes(page); await cap(page, 'ACAL1276-3-820-recharge')
  await page.evaluate(() => localStorage.removeItem('taqinor.sidebar.collapsed'))
  await liste(page, 1180, 820); out.liste1180 = await mes(page); out.liste1180.chev = await chevauche(page); await cap(page, 'ACAL1276-4-1180')
  await page.evaluate(() => localStorage.removeItem('taqinor.sidebar.collapsed'))
  await liste(page, 1440, 900); out.liste1440 = await mes(page)
  await page.evaluate(() => localStorage.removeItem('taqinor.sidebar.collapsed'))
  ecrire('ACAL1276-mesures', out)
})

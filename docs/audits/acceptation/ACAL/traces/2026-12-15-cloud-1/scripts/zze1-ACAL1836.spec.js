import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, cap, OUT } from './_e1lib'
import { MES } from './zze1-lib2'
export const DUMP = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }
  const R = (e) => { const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height), r: c.borderTopLeftRadius, fond: c.backgroundColor, fs: c.fontSize, fw: c.fontWeight, ombre: c.boxShadow === 'none' ? '' : c.boxShadow.slice(0, 90) } }
  const o = {}
  o.texte = document.body.innerText.slice(0, 2500)
  o.url = location.pathname + location.search
  o.cartes = [...document.querySelectorAll('body *')].filter((e) => vis(e) && parseFloat(getComputedStyle(e).borderTopLeftRadius) >= 14 && e.getBoundingClientRect().width >= 150 && e.getBoundingClientRect().height >= 40).slice(0, 40).map((e) => ({ t: (e.innerText || '').replace(/\s+/g, ' ').slice(0, 50), ...R(e) }))
  o.boutons = [...document.querySelectorAll('button,a,[role=button],input,select,textarea,[role=tab],[role=slider]')].filter(vis).map((e) => ({ t: (e.innerText || e.getAttribute('aria-label') || e.placeholder || '').replace(/\s+/g, ' ').slice(0, 40), tag: e.tagName, ...R(e) }))
  o.aria = [...document.querySelectorAll('[aria-label]')].filter(vis).map((e) => e.getAttribute('aria-label')).filter((a) => /contrôle|tour|Soleil|photo|segment|pente|boussole/i.test(a)).slice(0, 20)
  o.data = [...document.querySelectorAll('[data-choisie],[data-tiroir],[data-testid*=poignee],[data-testid*=tiroir]')].map((e) => ({ a: [...e.attributes].map((x) => x.name + '=' + x.value).join(' ').slice(0, 120), vis: vis(e), ...R(e) }))
  o.canvas = [...document.querySelectorAll('canvas')].filter(vis).map(R)
  o.gros = [...document.querySelectorAll('body *')].filter((e) => vis(e) && parseFloat(getComputedStyle(e).fontSize) >= 40 && (e.innerText || '').length < 40 && e.children.length === 0).map((e) => ({ t: e.innerText, ...R(e) }))
  return o
}
async function ctxM(browser, context, baseURL, vp, mobile) {
  const sc = await context.storageState()
  const c = await browser.newContext({ storageState: sc, baseURL, viewport: vp, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 })
  await c.route(/tile|openstreetmap|arcgis|mapbox|esri|google/i, (r) => r.abort())
  return c
}
export async function journey(browser, context, baseURL, id, url, vp, mobile, nom, pre) {
  const c = await ctxM(browser, context, baseURL, vp, mobile); const p = await c.newPage(); const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
  p.on('response', (r) => { if (r.status() >= 500) errs.push('HTTP ' + r.status() + ' ' + r.url().slice(0, 80)) })
  await p.goto(url); await p.waitForTimeout(9000)
  if (pre) await pre(p)
  await p.evaluate(MES); const d = await p.evaluate(DUMP); d.errs = errs
  await p.screenshot({ path: OUT + '/captures/' + nom + '.png' })
  writeFileSync(OUT + '/' + nom + '.json', JSON.stringify(d, null, 1)); await c.close(); return d
}
test('p3b', async ({ browser, context, baseURL }) => {
  test.setTimeout(500000)
  await carteRefusee(context)
  await journey(browser, context, baseURL, 1834, '/calepinage/31?onglet=documents', { width: 1440, height: 900 }, false, 'ACAL1834-1-reel-documents')
  await journey(browser, context, baseURL, 1835, '/calepinage/31', { width: 1180, height: 820 }, true, 'ACAL1835-1-reel-tablette', async (p) => { const b = p.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }); if (await b.count()) { await b.first().tap().catch(() => b.first().click()); await p.waitForTimeout(3000) } })
  await journey(browser, context, baseURL, 1836, '/calepinage/31/releve', { width: 390, height: 844 }, true, 'ACAL1836-1-reel-releve')
  await journey(browser, context, baseURL, 1837, '/calepinage/31/client', { width: 390, height: 844 }, true, 'ACAL1837-1-reel-client-tel')
  await journey(browser, context, baseURL, 1838, '/calepinage/31/client', { width: 1440, height: 900 }, false, 'ACAL1838-1-reel-presentation')
})

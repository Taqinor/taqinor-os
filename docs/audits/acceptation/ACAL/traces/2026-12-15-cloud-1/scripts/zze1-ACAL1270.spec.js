import { test, expect } from '@playwright/test'
import { uniq, API_DJANGO, lireJson, telephoneMobileUnique } from './helpers'
import { OUT, cap, ecrire } from './_e1lib'
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
const mes = (page) => page.evaluate(() => {
  const bar = document.querySelector('.ldp-toolbar-actions'); if (!bar) return { bar: null }
  const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right) } }
  return { iw: innerWidth, ecart: document.documentElement.scrollWidth - innerWidth, flexWrap: getComputedStyle(bar).flexWrap, bar: r(bar),
    enfants: [...bar.children].map((el) => ({ t: el.textContent.trim().slice(0, 30), tag: el.tagName, ...r(el) })),
    ref: [...document.querySelectorAll('.ldp-ref')].map((el) => ({ t: el.textContent.trim(), ws: getComputedStyle(el).whiteSpace, ...r(el), lh: parseFloat(getComputedStyle(el).lineHeight) })) }
})
test('1270', async ({ page, request, context }) => {
  test.setTimeout(300_000)
  const out = {}
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('E1L1270'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800', facture_ete: '700' } }), 'lead')
  out.lead = lead.id
  const det = await lireJson(await request.get(`${API_DJANGO}/crm/leads/${lead.id}/`), 'det'); out.devis_auto = det.devis_auto
  const errs = []; page.on('pageerror', (e) => errs.push(e.message))
  await page.goto(`/crm/leads/${lead.id}`)
  const btn = page.getByRole('button', { name: 'Devis automatique' })
  await expect(btn).toBeVisible({ timeout: 60000 })
  out.btnEnabled = await btn.isEnabled()
  await cap(page, 'ACAL1270-0-fiche')
  await btn.tap()
  await page.locator('.ldp-toolbar-actions').waitFor({ timeout: 120000 })
  await page.locator('.ldp-pdf-area canvas').first().waitFor({ timeout: 90000 }).catch(() => {})
  await page.waitForTimeout(2000)
  out.tel = await mes(page)
  await page.locator('.ldp-toolbar-actions').scrollIntoViewIfNeeded()
  await cap(page, 'ACAL1270-1-tel-barre')
  // 1024
  await page.setViewportSize({ width: 1024, height: 768 }); await page.waitForTimeout(1500)
  out.bureau1024 = await mes(page)
  await page.locator('.ldp-toolbar-actions').scrollIntoViewIfNeeded()
  await cap(page, 'ACAL1270-2-1024-barre')
  out.errs = errs
  ecrire('ACAL1270-mesures', out)
})

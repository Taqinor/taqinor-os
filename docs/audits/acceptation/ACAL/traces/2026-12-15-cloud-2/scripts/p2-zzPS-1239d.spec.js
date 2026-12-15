import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL } from './_e2lib'
test('1239rd', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { rep: [] }
  page.on('response', async x => { if (/generer-devis/.test(x.url())) r.rep.push({ s: x.status(), m: x.request().method() }) })
  await ouvrir(page, 39, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(4000)
  r.conf_visible_electrique = await page.getByTestId('cal-devis-confirmation-taille').isVisible().catch(() => false)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(2000)
  r.conf_visible_resultats = await page.getByTestId('cal-devis-confirmation-taille').isVisible().catch(() => false)
  const c = page.getByTestId('cal-devis-confirmation-taille')
  if (await c.count()) { await c.scrollIntoViewIfNeeded(); await c.screenshot({ path: '/home/user/sortie/p2/captures/ACAL1239r_confirmation.png' }) }
  else { const g = page.getByTestId('cal-generer-devis'); r.gen = await g.count(); if (r.gen) { await g.scrollIntoViewIfNeeded(); await g.click(); await page.waitForTimeout(4000); r.conf2 = await c.isVisible().catch(() => false); if (r.conf2) await c.screenshot({ path: '/home/user/sortie/p2/captures/ACAL1239r_confirmation.png' }) } }
  await page.getByRole('button', { name: 'Confirmer et générer' }).first().click()
  await page.waitForTimeout(60000)
  await cap(page, 'ACAL1239r_apres_confirmer')
  const cal = await (await request.get(`${CAL}/calepinages/39/`)).json()
  r.devis = cal.devis
  ecrire('ACAL1239r_d', r)
})

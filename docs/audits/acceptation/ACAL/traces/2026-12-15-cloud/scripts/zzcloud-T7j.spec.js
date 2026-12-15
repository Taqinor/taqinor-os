import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise, capCadree } from './_t7lib'
test('T7j 1633', async ({ page, context }) => {
  test.setTimeout(300_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const tables = () => page.evaluate(() => [...document.querySelectorAll('table')].filter((t) => t.offsetParent).map((t) => ({ tete: [...t.querySelectorAll('thead th, tr:first-child th')].map((x) => x.innerText.trim()), lignes: t.querySelectorAll('tbody tr').length, avant: (t.closest('section,div')?.previousElementSibling?.innerText || '').slice(0, 60) })))
  const aller = async () => { await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500); await page.getByRole('tab', { name: 'Production', exact: true }).click(); await page.waitForTimeout(3500) }
  // (a) par le bouton d'en-tête
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(1000)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await aller(); r.urlA = page.url()
  const m = page.locator('table').filter({ hasText: /Mois/ }).first(); r.nTablesA = await page.locator('table').count()
  r.a = await tables(); if (await m.count()) await capCadree(page, m, 'T7_1633_A_entete').catch(async (e) => { r.capErr = String(e).slice(0, 80); await m.scrollIntoViewIfNeeded(); await cap(page, 'T7_1633_A_entete' + '_ecran') })
  // (b) par ?mode=expert avec préférence Guidé mémorisée
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(1500)
  r.err2 = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2500)
  r.entetePressed = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^(Guidé|Expert)$/.test(b.innerText.trim())).map((b) => ({ t: b.innerText.trim(), pressed: b.getAttribute('aria-pressed') || b.getAttribute('aria-selected') || b.getAttribute('data-state') })))
  await aller(); r.urlB = page.url(); r.b = await tables()
  const m2 = page.locator('table').filter({ hasText: /Mois/ }).first(); if (await m2.count()) await capCadree(page, m2, 'T7_1633_B_url').catch(async (e) => { r.capErr = String(e).slice(0, 80); await m2.scrollIntoViewIfNeeded(); await cap(page, 'T7_1633_B_url' + '_ecran') })
  reprise('ACAL1633-T6', 'reprise_t6ter', r); ecrire('T7j', r)
})

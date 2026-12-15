import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise, capCadree, relancer, attendreFin, corps } from './_t7lib'
test('T7b 1666 pointe zone + 1646', async ({ page }) => {
  test.setTimeout(590_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {}, posts: [] }
  page.on('request', (q) => { if (q.method() !== 'GET' && /calepinage/.test(q.url()) && q.postData()) r.posts.push({ url: q.url().replace(/^.*\/api/, ''), body: q.postData().slice(0, 900) }) })
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  // 1666 : zone du tableau en Pointe
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1200)
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2500)
  const tab = page.getByTestId('calx14-groupes'); r.e.tab1666 = await tab.innerText().catch(() => null)
  r.e.reservePointe = await page.getByText(/Réserve de secours déduite/).count()
  if (await tab.count()) { await tab.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -40); await page.waitForTimeout(500); await page.screenshot({ path: '/tmp/claude-0/s/266761517275/scratchpad/sortie/traces/captures/T7_1666_3_pointe_tableau_ecran.png' }) }
  // 1646 : charges à venir, Toit
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
  const hote = page.locator('[data-cons-charges]')
  r.e.hote = { n: await hote.count(), visible: await hote.isVisible().catch(() => null) }
  r.e.libelles = await page.evaluate(() => [...document.querySelectorAll('summary, h2, h3, button')].filter(e => e.offsetParent && /consommation|charge/i.test(e.innerText)).map(e => e.tagName + ':' + (e.id || e.dataset.testid || '') + ':' + e.innerText.trim().slice(0, 60)))
  await cap(page, 'T7_1646_0_toit')
  ecrire('T7b', r)
})

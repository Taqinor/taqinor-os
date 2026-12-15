import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1607e', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/stock'); await page.waitForTimeout(3000)
  const s = page.getByPlaceholder(/Rechercher/).first(); await s.fill('Démo PU'); await page.waitForTimeout(2500)
  r.rows = await page.getByText('Démo PU module').allInnerTexts()
  const row = page.getByText('Démo PU module').first(); await row.scrollIntoViewIfNeeded()
  r.rowBtns = await row.locator('xpath=ancestor::tr[1]').getByRole('button').evaluateAll(b=>b.map(x=>x.getAttribute('aria-label')+'|'+x.innerText+'|'+x.title))
  await cap(page, 'ACAL1607r_2b_ligne')
  await row.locator('xpath=ancestor::tr[1]').getByRole('button',{name:/Modifier/}).first().click().catch(async()=>{ await row.click() }); await page.waitForTimeout(2500)
  r.ids = await page.locator('[id^=pf-ft-]').evaluateAll(e=>e.map(x=>x.id))
  r.btns = await page.getByRole('button').allInnerTexts().then(a=>a.filter(x=>/odifier|iche|Enregistrer|Dupl/i.test(x)))
  await cap(page, 'ACAL1607r_2_apres_clic')
  ecrire('ACAL1607r_e', r)
})

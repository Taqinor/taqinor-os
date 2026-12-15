import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1531b', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 29, '?mode=expert'); await page.waitForTimeout(3000)
  const r={}
  for (const e of ['toit','panneaux','electrique','resultats']) {
    await page.getByTestId('cal-etape-'+e).click(); await page.waitForTimeout(1500)
    r[e]=await page.getByRole('tab').allInnerTexts()
    const t=page.getByRole('tab',{name:'Fixation',exact:true})
    if (await t.count()) { await t.first().click(); await page.waitForTimeout(3500); r.trouve=e; break }
  }
  await cap(page,'ACAL1531_2_onglet')
  r.txt=(await page.evaluate(()=>document.body.innerText)).split('\n').filter(l=>/Rail|serrage|fixation|Appliquer|Système|système|saisie/i.test(l))
  ecrire('ACAL1531b',r)
})

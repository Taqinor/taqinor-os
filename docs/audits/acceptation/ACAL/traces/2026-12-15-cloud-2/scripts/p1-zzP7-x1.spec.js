import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('x1', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2000)
  for (const n of ['Électrique','Résultats','Documents']) {
    await page.getByTestId('cal-rail-etapes').getByText(n,{exact:true}).click(); await page.waitForTimeout(3000)
    r[n] = await page.evaluate(()=>({tabs:[...document.querySelectorAll('[role=tab]')].map(e=>e.innerText),btns:[...document.querySelectorAll('button')].filter(e=>e.offsetParent).map(e=>(e.dataset.testid||'')+'|'+e.innerText.trim().slice(0,50)),txt:document.body.innerText.slice(0,3500)}))
    await cap(page,'x1_'+n)
  }
  ecrire('x1', r)
})

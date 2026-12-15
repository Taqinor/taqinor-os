import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
test('reg', async ({ page }) => {
  test.setTimeout(100_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(5000)
  const r = {}
  r.txt = await page.evaluate(() => document.body.innerText.slice(0, 3000))
  r.hits = await page.evaluate(() => [...document.querySelectorAll('label,div,span')].filter(e=>e.children.length<3 && /borne haute/i.test(e.innerText||'')).map(e=>e.tagName+'|'+e.innerText.slice(0,100)))
  r.inputs = await page.evaluate(() => [...document.querySelectorAll('input,select')].map(e=>(e.id||'')+'|'+(e.getAttribute('aria-label')||'')+'|'+(e.dataset.testid||'')).slice(0,60))
  await cap(page, 'ACAL1623_reg0'); ecrire('reg', r)
})

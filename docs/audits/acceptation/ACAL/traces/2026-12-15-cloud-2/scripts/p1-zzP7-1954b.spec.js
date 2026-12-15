import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1954b', async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync('/home/user/sortie/p1/P7-1954-id.txt','utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  for (const [n,tab] of [['Panneaux',null],['Électrique','cal-onglet-materiel-electrique'],['Électrique','cal-onglet-saisies-electriques'],['Électrique','cal-onglet-raccordement']]) {
    await page.getByTestId('cal-rail-etapes').getByText(n,{exact:true}).click(); await page.waitForTimeout(1500)
    if (tab) { await page.getByTestId(tab).click(); await page.waitForTimeout(2000) }
    r[n+'|'+tab] = await page.evaluate(()=>[...document.querySelectorAll('select')].filter(e=>e.offsetParent).map(e=>({al:e.getAttribute('aria-label'),id:e.id,lab:(e.labels&&e.labels[0]?.innerText)||'',opts:[...e.options].map(o=>o.text).slice(0,40)})))
  }
  ecrire('1954b', r)
})

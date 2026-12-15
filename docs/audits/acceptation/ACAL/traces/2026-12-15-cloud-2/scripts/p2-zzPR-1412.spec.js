import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e2lib'
test('1412r', async ({ page }) => {
  test.setTimeout(120_000)
  const r = {}
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/ventes/devis/${process.env.DEVID}`); await page.waitForTimeout(6000)
  r.url = page.url()
  r.texte = await page.evaluate(() => document.body.innerText)
  r.lignes = await page.evaluate(() => [...document.querySelectorAll('tr')].map(tr => [...tr.children].map(c => (c.querySelector('input')?.value ?? c.innerText).trim())).filter(x => /anneau/i.test(x.join(' '))))
  const l = page.locator('tr', { hasText: /Panneau/ }).first()
  await l.scrollIntoViewIfNeeded().catch(() => {})
  await cap(page, 'ACAL1412r_1_devis_ligne_panneaux')
  ecrire('ACAL1412r', r)
})

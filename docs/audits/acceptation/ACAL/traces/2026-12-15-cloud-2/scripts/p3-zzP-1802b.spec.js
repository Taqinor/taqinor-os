import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
for (const th of ['dark', 'light']) test('ACAL1802b ' + th, async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(t => localStorage.setItem('taqinor-theme', t), th)
  const r = { th }
  r.err = await ouvrir(page, 6, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  const p = page.getByRole('button', { name: 'Paysage', exact: true }); r.n = await p.count()
  await p.scrollIntoViewIfNeeded(); await p.click(); await page.waitForTimeout(1500)
  r.m = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^(Auto|Portrait|Paysage)/.test(b.innerText.trim())).map(b => { const s = getComputedStyle(b); return { t: b.innerText.trim(), pressed: b.getAttribute('aria-pressed'), bg: s.backgroundColor, c: s.color, sh: s.boxShadow, bd: s.border } }))
  await cap(page, `ACAL1802_${th}_4_paysage`)
  ecrire(`ACAL1802b_${th}`, r)
})

import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
for (const th of ['dark', 'light']) test('PT1802 ' + th, async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(t => localStorage.setItem('taqinor-theme', t), th)
  const r = { th }
  r.err = await ouvrir(page, process.env.CAL || '17', ''); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, `ACAL1802r_${th}_1_panneaux`)
  const mesure = () => page.evaluate(() => [...document.querySelectorAll('button,[role=radio],[role=tab]')].filter(b => /^(Auto|Portrait|Paysage|Au mieux|Mixte)/.test(b.innerText.trim()) && b.offsetParent).map(b => { const s = getComputedStyle(b); return { t: b.innerText.trim(), role: b.getAttribute('role'), pressed: b.getAttribute('aria-pressed'), checked: b.getAttribute('aria-checked'), bg: s.backgroundColor, c: s.color, sh: s.boxShadow, bd: s.border, par: b.parentElement?.getAttribute('data-testid') } }))
  r.avant = await mesure()
  const p = page.getByRole('button', { name: 'Paysage', exact: true }); r.n = await p.count()
  if (!r.n) { r.rad = await page.getByRole('radio', { name: 'Paysage' }).count() }
  const cible = r.n ? p.first() : page.getByRole('radio', { name: 'Paysage' }).first()
  await cible.scrollIntoViewIfNeeded(); await cible.click(); await page.waitForTimeout(3000)
  r.apres = await mesure()
  r.statuts = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].map(e => e.innerText.trim()).filter(Boolean))
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 2))
  await cap(page, `ACAL1802r_${th}_2_paysage`)
  ecrire(`ACAL1802r_${th}`, r)
})

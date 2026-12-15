import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('ACAL1515', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, +process.env.CALID); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1515_o1_entree')
  const t = page.getByRole('button', { name: 'Ensoleillement de chaque panneau' })
  r.avant = { n: await t.count(), pressed: await t.getAttribute('aria-pressed'), title: await t.getAttribute('title') }
  const mesure = () => page.evaluate(() => {
    const b = document.querySelector('.cal-pan-legende-titre'); const leg = b?.closest('.cal-pan-legende')
    const sai = [...document.querySelectorAll('button,[role=radio]')].filter(e => /^(Hiver|Été)$/.test(e.innerText.trim())).map(e => ({ t: e.innerText.trim(), pressed: e.getAttribute('aria-pressed'), checked: e.getAttribute('aria-checked'), cls: e.className }))
    const car = document.querySelector('[data-testid=cal-carte], .cal-carte, #rp9-canvas-wrap, canvas')?.getBoundingClientRect()
    const rl = leg?.getBoundingClientRect()
    return { legende: leg ? leg.innerText : null, legRect: rl && { l: rl.left, t: rl.top, w: rl.width, h: rl.height }, deg: document.querySelector('.cal-pan-degrade')?.style.background, saisons: sai, canvas: car && { l: car.left, t: car.top, w: car.width, h: car.height }, heat: document.getElementById('rp9-heatmap-toggle')?.getAttribute('aria-pressed') }
  })
  r.m0 = await mesure()
  if (r.avant.pressed !== 'true') { await t.click(); await page.waitForTimeout(2500) }
  r.m1 = await mesure(); await cap(page, 'ACAL1515_o2_allumee')
  await t.click(); await page.waitForTimeout(2000); r.mEteint = await mesure(); await cap(page, 'ACAL1515_o3_eteinte')
  await t.click(); await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /^Hiver$/ }).first().click(); await page.waitForTimeout(2500); r.hiver = await mesure(); await cap(page, 'ACAL1515_o4_hiver')
  await page.getByRole('button', { name: /^Été$/ }).first().click(); await page.waitForTimeout(2500); r.ete = await mesure(); await cap(page, 'ACAL1515_o5_ete')
  r.err2 = r.err
  ecrire('ACAL1515o', r)
})

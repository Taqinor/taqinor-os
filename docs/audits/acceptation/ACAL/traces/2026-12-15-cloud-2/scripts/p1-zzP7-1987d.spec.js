import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1987d', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [] }
  page.on('request', q => { const m = q.method(); if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') R.posts.push(Date.now() % 1e6 + ' ' + m + ' ' + q.url().slice(0, 120)) })
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2500)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first()
  if (await dep.count()) { await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1000) }
  await cap(page, 'ACAL1987d_1_avant')
  R.avant = await page.getByTestId('cal-coque').innerText()
  await page.getByRole('button',{name:'Panneau 1',exact:true}).click(); await page.waitForTimeout(800); const pl=page.locator('button').filter({hasText:/^\+$/}).last(); await pl.click(); await page.waitForTimeout(800); await pl.click(); await page.waitForTimeout(1500)
  await cap(page, 'ACAL1987d_2_glisse')
  R.glisse = await page.getByTestId('cal-coque').innerText()
  R.mark1 = R.posts.length; R.tactile = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map(e=>e.dataset.testid).filter(t=>/tactile|plan|slot|panneau/i.test(t)).slice(0,30))
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {})
  R.t0 = Date.now()
  await rail.getByText('Résultats', { exact: true }).click()
  R.suivi = []
  for (let i = 0; i < 25; i++) {
    const t = await page.evaluate(() => document.body.innerText)
    R.suivi.push(((Date.now() - R.t0) / 1000).toFixed(1) + 's|' + (/Simulation en cours/.test(t) ? 'ENCOURS' : 'non') + '|' + (t.match(/\d[\d  ]*kWh[^\n]*/) || [''])[0].slice(0, 60))
    if (i === 2) await cap(page, 'ACAL1987d_3_resultats_t')
    await page.waitForTimeout(2000)
  }
  await cap(page, 'ACAL1987d_4_resultats_fin')
  R.postsSave = R.posts.slice(R.mark1)
  // re-save sans geste
  R.mark2 = R.posts.length
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {})
  R.t1 = Date.now(); R.suivi2 = []
  for (let i = 0; i < 8; i++) { const t = await page.evaluate(() => document.body.innerText); R.suivi2.push(((Date.now() - R.t1) / 1000).toFixed(1) + 's|' + (/Simulation en cours/.test(t) ? 'ENCOURS' : 'non')); await page.waitForTimeout(1500) }
  await cap(page, 'ACAL1987d_5_resave')
  R.postsResave = R.posts.slice(R.mark2)
  R.statut = await page.getByTestId('cal-coque').innerText()
  ecrire('1987d', R)
})

import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2019', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [] }
  page.on('request', q => { const m = q.method(); if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') R.posts.push(m + ' ' + q.url().slice(0, 110)) })
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2500)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: /Déplacer les panneaux/ }).first().click(); await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Panneau 2', exact: true }).click(); await page.waitForTimeout(800)
  await page.locator('button').filter({ hasText: /^\+$/ }).last().click(); await page.waitForTimeout(1500)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click(); await page.waitForTimeout(3000)
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2000)
  R.avantClic = (await page.evaluate(() => document.body.innerText)).match(/Simulation p[ée]rim[ée]e|Production non calcul[ée]e|P50[^\n]*/g)
  R.posts.push('--clic--')
  const b = page.getByRole('button', { name: /Relancer la simulation|Recalculer/ }).first()
  R.bouton = await b.innerText(); await b.click()
  R.suivi = []; const t0 = Date.now()
  for (let i = 0; i < 40; i++) {
    const t = await page.evaluate(() => document.body.innerText)
    R.suivi.push(((Date.now() - t0) / 1000).toFixed(0) + 's|' + (/Simulation en cours|en cours/i.test(t) ? 'ENCOURS' : '-') + '|' + (t.match(/PRODUCTION ANNUELLE[^\n]*\n[^\n]*/i) || [''])[0].replace(/\n/g, ' ') + '|' + (/p[ée]rim[ée]e/i.test(t) ? 'PERIMEE' : 'ok'))
    if (i === 3) await cap(page, 'ACAL2019_1_apres_clic')
    if (!/p[ée]rim[ée]e|en cours/i.test(t) && i > 3) break
    await page.waitForTimeout(3000)
  }
  await cap(page, 'ACAL2019_2_resultats')
  R.prodRes = (await page.evaluate(() => document.body.innerText)).match(/PRODUCTION ANNUELLE[^\n]*\n[^\n]*|\d[\d  ]*kWh[^\n]{0,60}/gi)
  R.lien = await page.evaluate(() => [...document.querySelectorAll('a')].map(a => a.innerText.trim() + '>' + a.getAttribute('href')).filter(t => /lead|fiche|crm/i.test(t)))
  R.postsClic = R.posts
  ecrire('2019', R)
})

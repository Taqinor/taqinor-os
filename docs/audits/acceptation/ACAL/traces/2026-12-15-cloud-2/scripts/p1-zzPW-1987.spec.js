import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const RE = /Simulation en cours|imulation périmée|Production non calculée|PRODUCTION ANNUELLE[^\n]*\n?[^\n]*|kWh\/an produits[^\n]*|Relancer la simulation|Recalculer/gi
async function lire(page) { const t = await page.evaluate(() => document.body.innerText); return [...new Set((t.match(RE) || []).map(x => x.replace(/\n/g, ' ').slice(0, 90)))] }
async function deplacer(page) {
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  const dep = page.getByRole('button', { name: /Déplacer les panneaux/ }).first(); await dep.scrollIntoViewIfNeeded(); await dep.click(); await page.waitForTimeout(1000)
  await page.getByRole('button',{name:'Panneau 1',exact:true}).click(); await page.waitForTimeout(800)
  const pl=page.locator('button').filter({hasText:/^\+$/}).last(); await pl.click(); await page.waitForTimeout(800); await pl.click(); await page.waitForTimeout(1200)
}
const hdr = (page) => page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré à \d+:\d+|Modifications non enregistrées|Enregistrement[^\n]*/) || [''])[0])
test('1987', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [] }
  page.on('request', q => { const m = q.method(); if (m !== 'GET') R.posts.push(Date.now()%1e6 + ' ' + m + ' ' + q.url().slice(-60)) })
  const rail = page.getByTestId('cal-rail-etapes')
  // Protocole 1 : Résultats ouvert APRES la fin de l'enregistrement
  await ouvrir(page, 71, '?mode=expert'); await page.waitForTimeout(2000)
  await deplacer(page)
  const avant = await hdr(page)
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click()
  await page.waitForFunction((a) => { const m = document.body.innerText.match(/Enregistré à \d+:\d+/); return m && m[0] !== a }, avant, { timeout: 60000 }).catch(() => {})
  R.p1_entete = await hdr(page); R.p1_posts = R.posts.slice()
  await rail.getByText('Résultats', { exact: true }).click(); const t0 = Date.now()
  R.p1 = []
  for (let i = 0; i < 30; i++) { R.p1.push(((Date.now()-t0)/1000).toFixed(1) + 's | ' + (await lire(page)).join(' ; ')); if (i === 1) await cap(page, 'ACAL1987r_1_p1_t2s'); await page.waitForTimeout(2000) }
  await cap(page, 'ACAL1987r_2_p1_fin')
  // Protocole 2 : Résultats déjà ouvert pendant l'enregistrement
  await ouvrir(page, 70, '?mode=expert'); await page.waitForTimeout(2000)
  await deplacer(page)
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  R.p2_avant = (await lire(page)).join(' ; ')
  const mk = R.posts.length
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click(); const t1 = Date.now()
  R.p2 = []
  for (let i = 0; i < 30; i++) { R.p2.push(((Date.now()-t1)/1000).toFixed(1) + 's | ' + await hdr(page) + ' | ' + (await lire(page)).join(' ; ')); if (i === 1) await cap(page, 'ACAL1987r_3_p2_t2s'); await page.waitForTimeout(2000) }
  await cap(page, 'ACAL1987r_4_p2_fin')
  R.p2_posts = R.posts.slice(mk)
  ecrire('PW1987', R)
})

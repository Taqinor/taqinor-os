import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2020d', async ({ page }) => {
  test.setTimeout(200_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [] }
  page.on('request', q => { const m = q.method(); if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') R.posts.push(m + ' ' + q.url().slice(0, 110)) })
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  const b = page.getByRole('button', { name: /Affiner ma consommation/ }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(2500)
  const lire = async () => page.evaluate(() => { const t = document.body.innerText; return { total: (t.match(/CONSOMMATION[^\n]*\n[^\n]*kWh[^\n]*/i) || [''])[0], kwhj: (t.match(/[\d,  ]+ kWh\/j/g) || []).slice(0, 3), refus: document.querySelector('[data-cons-refus]')?.innerText, avert: document.querySelector('[data-cons-avertissements]')?.innerText, releve: (t.match(/[^\n]*relev[ée][^\n]*/gi) || []).slice(0, 6), mens: [...document.querySelectorAll('input[aria-label^="Facture de"]')].map(e => e.value).join('|'), horaire: [...document.querySelectorAll('input[aria-label^="Consommation à"]')].map(e => e.value).slice(0, 24).join('|'), lead: (t.match(/Conception du lead[^\n]*/) || [''])[0] }})
  R.avant = await lire()
  await page.locator('[data-cons-action=lead]').scrollIntoViewIfNeeded(); await page.locator('[data-cons-action=lead]').click(); await page.waitForTimeout(2000)
  R.reprise = await lire(); await cap(page, 'ACAL2020_2_reprise_lead')
  await page.locator('[data-cons-csv]').setInputFiles('/home/user/sortie/p1/releve_demo_8760.csv'); await page.waitForTimeout(3500)
  R.csv1 = await lire(); await cap(page, 'ACAL2020d_csv_8760')
  R.avantSave = R.posts.length
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(()=>{}); await page.waitForTimeout(4000)
  R.apresSave = await lire()
  await page.waitForTimeout(500); R.ajuste = await page.evaluate(() => document.body.innerText.match(/[^\n]*(kWh\/an — |relev[ée])[^\n]*/gi)); await cap(page,'ACAL2020d_apres_save'); R.fin = (await page.evaluate(() => document.body.innerText.match(/[^\n]*selon votre relev[^\n]*/gi)))
  ecrire('2020d', R)
})

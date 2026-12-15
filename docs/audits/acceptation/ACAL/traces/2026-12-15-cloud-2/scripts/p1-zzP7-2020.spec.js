import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('2020', async ({ page }) => {
  test.setTimeout(200_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [] }
  page.on('request', q => { const m = q.method(); if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') R.posts.push(m + ' ' + q.url().slice(0, 110)) })
  R.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2000)
  const b = page.getByRole('button', { name: /Affiner ma consommation/ }).first()
  R.bouton = await b.count()
  await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL2020_1_affiner')
  const t = await page.evaluate(() => document.body.innerText)
  const i = t.search(/Affiner|Consommation/); R.texte = (t.match(/[^\n]*(kWh|relev|appareil|CSV|courbe|facture)[^\n]*/gi) || []).slice(0, 40)
  R.champs = await page.evaluate(() => [...document.querySelectorAll('textarea,input,select')].filter(e => e.offsetParent).map(e => (e.tagName + '|' + (e.id || e.name || e.placeholder || e.getAttribute('aria-label') || '')).slice(0, 70)))
  R.btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => (e.innerText || '').trim().slice(0, 40)).filter(Boolean))
  ecrire('2020', R)
})

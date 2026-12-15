import { test } from '@playwright/test'
import { amorcer, cap, ecrire, CAL } from './_e2lib'
import { API_DJANGO, lireJson, uniq } from '../helpers'
test('2047', async ({ page, request }) => {
  test.setTimeout(300_000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { posts: [], erreurs: [] }
  page.on('console', (m) => { if (m.type() === 'error') R.erreurs.push(m.text().slice(0, 160)) })
  let n = 0
  await page.route(/\/calepinage\/calepinages\/depuis-modele\//, async (route) => {
    n++; const h = route.request().headers()
    R.posts.push({ n, cle: h['idempotency-key'] || null })
    if (n === 1) { try { await route.fetch() } catch {} ; await new Promise((r) => setTimeout(r, 1500)); await route.abort('failed') } else { await route.continue() }
  })
  await page.goto('/calepinage/nouveau'); await page.waitForTimeout(2500)
  await page.getByRole('tab', { name: 'Client' }).click(); await page.waitForTimeout(500)
  const nom = 'P4-2047 ' + Date.now().toString(36)
  await page.getByPlaceholder('Toiture — bâtiment principal').fill(nom)
  await page.getByLabel('Client rattaché au calepinage').click(); await page.keyboard.type('P4cli'); await page.waitForTimeout(2000)
  await cap(page, 'ACAL2047_1_choix_client')
  await page.getByText('P4cli', { exact: true }).last().click(); await page.waitForTimeout(800)
  R.clientTxt = await page.getByLabel('Client rattaché au calepinage').innerText().catch(() => null)
  await cap(page, 'ACAL2047_2_client_choisi')
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await page.waitForTimeout(6000)
  await cap(page, 'ACAL2047_3_apres_premier_envoi')
  R.url1 = page.url()
  R.alertes = await page.locator('[role=alert],[role=status]').allInnerTexts()
  const b = page.getByRole('button', { name: 'Créer le calepinage' })
  if (await b.count()) { R.deuxieme = true; await b.click(); await page.waitForTimeout(6000); await cap(page, 'ACAL2047_4_apres_second_envoi') }
  R.url2 = page.url(); R.alertes2 = await page.locator('[role=alert],[role=status]').allInnerTexts()
  R.nom = nom
  ecrire('ACAL2047', R)
})

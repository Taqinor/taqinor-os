import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('1958 avant simulation', async ({ page, context, request }) => {
  test.setTimeout(250_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1-1958', rect({ W: 12.4, H: 8.6, n: 16 }))
  const R = { id: c.id }
  const posts = []; page.on('request', (q) => { if (q.method() === 'POST' && /simuler/.test(q.url())) posts.push(q.url()) })
  await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats').click(); await page.waitForTimeout(4000)
  const b = page.getByTestId('cal-resultats-pied')
  R.btn = await b.getByRole('button').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [e.innerText, r.x, r.y, r.width, r.height] }))
  R.haut = (await page.locator('main, body').first().innerText()).slice(0, 700)
  await cap(page, 'ACAL1958-reprise-avant-simulation')
  await b.getByRole('button').first().click(); await page.waitForTimeout(3000)
  R.docs = await page.getByTestId('cal-pret-a-envoyer').count()
  R.posts = posts
  ecrire('ACAL1958b', R)
})

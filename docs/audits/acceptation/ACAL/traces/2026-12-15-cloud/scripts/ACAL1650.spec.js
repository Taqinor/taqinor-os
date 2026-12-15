import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1650', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const { id } = await creerCal(request, 'T4-1650', (ex) => { const d = rect({ W: 22, H: 30, n: 13 })(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, reseau: [] }
  page.on('response', async (rp) => { if (rp.status() >= 400 && /127\.0\.0\.1:8001|\/api\//.test(rp.url())) { let c = ''; try { c = (await rp.text()).slice(0, 1500) } catch {} ; r.reseau.push({ s: rp.status(), m: rp.request().method(), u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  const lire = () => page.evaluate(() => ({ rail: document.querySelector('[data-testid=cal-rail-etapes]')?.innerText.replace(/\n+/g, ' | '), coque: document.querySelector('[data-testid=cal-panneau-etape]')?.innerText.slice(0, 2500), manques: [...document.querySelectorAll('[data-testid*=manque], [data-testid*=incomplet]')].map(e => e.getAttribute('data-testid') + ' :: ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 1500)) }))
  r.avantResultats = await lire()
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.resultatsAvant = await lire(); await cap(page, 'ACAL1650_1_resultats_avant')
  const bt = page.getByRole('button', { name: /Lancer la simulation|Simuler|Calculer/ }).filter({ visible: true })
  r.boutons = await bt.evaluateAll(es => es.map(e => e.innerText.trim()))
  if (r.boutons.length) { await bt.first().click(); await page.waitForTimeout(6000) }
  r.resultatsApres = await lire(); await cap(page, 'ACAL1650_2_resultats_apres')
  r.refus = await page.evaluate(() => [...document.querySelectorAll('[role=alert], [role=status]')].map(e => e.getAttribute('data-testid') + ' :: ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 800)))
  r.liste = await page.evaluate(() => { const h=[...document.querySelectorAll('h1,h2,h3')].find(e=>/Pour un résultat complet/.test(e.innerText)); const c=h?.closest('section,div[class]')?.parentElement; return c ? c.innerText.replace(/\n+/g,' | ') : null })
  await page.getByText('Pour un résultat complet').first().scrollIntoViewIfNeeded(); await page.mouse.wheel(0,700); await page.waitForTimeout(800); await cap(page,'ACAL1650_2b_liste_bas')
  // rail en expert aussi
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  r.expert = await lire(); await cap(page, 'ACAL1650_3_expert')
  ecrire('ACAL1650', r)
})

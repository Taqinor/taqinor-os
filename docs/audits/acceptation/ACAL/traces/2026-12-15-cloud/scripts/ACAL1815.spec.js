import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } })
test('ACAL1815', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await page.addInitScript(() => {
    window.DeviceOrientationEvent = class extends Event { static requestPermission() { return Promise.resolve('granted') } }
    window.__viser = (c) => { const e = new Event('deviceorientation'); Object.assign(e, { webkitCompassHeading: c, beta: 90, gamma: 0, alpha: 0 }); window.dispatchEvent(e) }
  })
  await carteRefusee(page.context()); await amorcer(page)
  const r = { id, viewport: '390x664 Chromium mobile émulé (PAS WebKit)' }
  r.err = await ouvrir(page, id, '?onglet=horizon&mode=expert'); await page.waitForTimeout(2000)
  r.horizonVisible = await page.getByTestId('cal-horizon').isVisible().catch(() => false)
  await cap(page, 'ACAL1815_0_ouverture')
  await page.getByText('Relever au téléphone').click(); await page.waitForTimeout(500)
  await page.getByTestId('cal-horizon').getByTestId('horizon-tel-demarrer').click(); await page.waitForTimeout(500)
  await page.getByTestId('horizon-tel-precision').fill('10')
  const viser = page.getByTestId('horizon-tel-viser')
  for (let i = 0; i < 10; i++) { await page.evaluate((c) => window.__viser(c), i * 30); await viser.scrollIntoViewIfNeeded(); await viser.tap(); await page.waitForTimeout(250) }
  r.points = await page.getByTestId('cal-horizon-points').locator('li').count()
  await cap(page, 'ACAL1815_1_dix_visees')
  const bt = page.getByRole('button', { name: 'Enregistrer le profil' }); await bt.scrollIntoViewIfNeeded(); await bt.tap(); await page.waitForTimeout(2500)
  const msg = page.getByRole('status').filter({ hasText: 'Profil d’horizon enregistré' })
  r.messageVisible = await msg.count()
  const bx = async (l) => { const b = await l.first().boundingBox().catch(() => null); return b && [b.x, b.y, b.width, b.height].map(Math.round) }
  r.boutonEnregistrer = await bx(bt); r.message = await bx(msg)
  r.pastille = await bx(page.getByTestId('rp9-fond-chip')); r.pastilleVisible = await page.getByTestId('rp9-fond-chip').isVisible().catch(() => false)
  r.barre = await bx(page.getByTestId('cal-rail-etapes')); r.rail = await page.getByTestId('cal-rail-etapes').isVisible()
  r.champs = await page.getByTestId('cal-horizon').evaluate(h => [...h.querySelectorAll('input,select,textarea,button')].filter(e => e.offsetParent).map(e => { const b = e.getBoundingClientRect(); return (e.dataset.testid || e.id || e.innerText.trim().slice(0, 30) || e.tagName) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height) + '@y' + Math.round(b.y) }))
  r.defilementH = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await cap(page, 'ACAL1815_2_apres_enregistrement')
  await msg.first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(500); await cap(page, 'ACAL1815_3_message')
  r.pastilleApresDefil = await bx(page.getByTestId('rp9-fond-chip')); r.barreApres = await bx(page.getByTestId('cal-rail-etapes'))
  ecrire('ACAL1815', r)
})

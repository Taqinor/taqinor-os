import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire } from './_t1lib'
test('ACAL2068', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  // calepinage sans toit mais localisé à Marrakech (pin posé par l'API)
  const { id } = await creerCal(request, 'T1-2068', (d) => { d.zones = []; d.outline = []; d.activeAreaId = ''; d.pin = { lat: 31.63, lng: -8.0 }; d.exclusionZones = []; d.environment = []; d.measurements = []; d.result = { panels: 0, kwc: 0, annualKwh: 0 }; delete d.scene; delete d.poseSurfaces; delete d.optimisation; d.horizonProfile = null; return d })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert')
  const info = async () => page.evaluate(() => { const c = document.querySelector('#rp9-map canvas'); const b = c.getBoundingClientRect(); return { box: [b.left, b.top, b.width, b.height].map(Math.round), vw: innerWidth, status: document.querySelector('#rp9-status')?.textContent?.slice(0, 120) } })
  r.depart = await info(); await cap(page, 'ACAL2068_0_depart')
  await cap(page, 'ACAL2068_1_avant')
  await page.getByPlaceholder('Longueur (m)').first().fill('9')
  await page.getByPlaceholder('Largeur (m)').first().fill('7')
  await page.getByText('Créer le toit', { exact: true }).click(); await page.waitForTimeout(5000)
  await cap(page, 'ACAL2068_3_ferme')
  r.apres = await info()
  r.surface = await page.evaluate(() => (document.body.innerText.match(/Surface\s*:\s*[^\n]{0,20}/) || [''])[0])
  ecrire('ACAL2068', r)
})

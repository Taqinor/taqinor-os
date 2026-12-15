import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_e1lib'
const LAT = 31.63, LNG = -8.0
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const mk = (ex) => {
  const d = rect({ W: 12.4, H: 8.1, roofType: 'pitched', pitchDeg: 22, n: 8, id: 'z1' })(ex)
  const [lo, la] = coin(2.2, 1.6)
  d.zones[0].obstacles = [{ id: 'o1', centerLng: lo, centerLat: la, lengthM: 0.8, widthM: 0.8, heightM: 3, type: 'cheminee', provenance: 'RELEVE' }]
  return d
}
const slider = (page, h) => page.evaluate((h) => { const i = document.querySelector('input[aria-label="Heure du soleil"]'); if (!i) return 'ABSENT'; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, String(h)); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.value }, h)
test('p7i', async ({ page, context, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7i', mk); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(6000)
  R.legende = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Ensoleillement de chaque/.test(x.innerText)); const r = b && b.getBoundingClientRect(); return b ? { pressed: b.getAttribute('aria-pressed'), x: r.x, y: r.y, w: r.width, h: r.height, txt: b.parentElement.innerText.replace(/\n/g, ' | ') } : null })
  await cap(page, 'ACAL1408-1-plan-teintes')
  await page.screenshot({ path: OUT + '/captures/ACAL1408-2-zoom-cheminee.png', clip: { x: 300, y: 250, width: 640, height: 420 } })
  R.vue3d = await page.getByRole('button', { name: '3D', exact: true }).count()
  if (R.vue3d) {
    await page.getByRole('button', { name: '3D', exact: true }).first().click(); await page.waitForTimeout(6000)
    await cap(page, 'ACAL1408-3-3d-teintes')
    for (const h of [12, 16]) { R['h' + h] = await slider(page, h); await page.waitForTimeout(3500); await cap(page, `ACAL1820-${h}h-3d`) }
    R.quand = await page.evaluate(() => (document.querySelector('.cal-pan-curseur-tete')||{}).innerText)
  }
  await page.getByRole('button', { name: 'Plan', exact: true }).first().click().catch(() => {}); await page.waitForTimeout(3000)
  R.legendeApres = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Ensoleillement de chaque/.test(x.innerText)); return b ? b.getAttribute('aria-pressed') : null })
  ecrire('p7i', R)
})

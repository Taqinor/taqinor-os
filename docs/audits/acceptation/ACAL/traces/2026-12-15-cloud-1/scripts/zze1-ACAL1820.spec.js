import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, OUT } from './_e1lib'
const LAT = 31.63, LNG = -8.0
const coin = (x, y) => [LNG + x / (111320 * Math.cos(LAT * Math.PI / 180)), LAT + y / 111320]
const mk = (ex) => {
  const d = rect({ W: 12.4, H: 8.1, roofType: 'pitched', pitchDeg: 22, n: 0, id: 'z1' })(ex)
  const [lo, la] = coin(5, 2.5)
  d.zones[0].obstacles = [{ id: 'o1', centerLng: lo, centerLat: la, lengthM: 0.8, widthM: 0.8, heightM: 3, type: 'cheminee', provenance: 'RELEVE' }]
  return d
}
const hs = (page, h) => page.evaluate((h) => { const i = document.querySelector('input[aria-label="Heure du soleil"]'); if (!i) return 'ABSENT'; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, String(h)); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.value }, h)
test('p7k', async ({ page, context, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7k', mk); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-toit').click(); await page.waitForTimeout(3500)
  await page.getByRole('button', { name: '3D', exact: true }).first().click(); await page.waitForTimeout(6000)
  R.soleilCarte = await page.evaluate(() => { const e = [...document.querySelectorAll('*')].find(x => x.children.length < 6 && /^Soleil/.test((x.innerText || '').trim()) && x.getBoundingClientRect().y > 780); return e ? { t: e.innerText, tag: e.tagName, inputs: [...e.querySelectorAll('input,button')].length, parent: e.parentElement.innerHTML.slice(0, 400) } : null })
  await cap(page, 'ACAL1820-0-toit-3d')
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(6000)
  R.apresEtape3d = await page.evaluate(() => ({ plan: [...document.querySelectorAll('button')].filter(b => ['Plan','3D'].includes(b.innerText.trim())).map(b => [b.innerText.trim(), b.getAttribute('aria-pressed')]) }))
  for (const h of [12, 16]) { R['h' + h] = await hs(page, h); await page.waitForTimeout(4000); await cap(page, `ACAL1820-${h}h-3d-panneaux`) }
  ecrire('p7k', R)
})

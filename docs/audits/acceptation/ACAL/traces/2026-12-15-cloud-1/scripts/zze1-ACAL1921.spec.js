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
test('p7j', async ({ page, context, request }) => {
  test.setTimeout(550_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'P7j', mk); const R = { c }
  R.err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(3000)
  // 1921
  const champ = page.locator('#rp9-seuil-acces'); await champ.scrollIntoViewIfNeeded(); R.seuilAvant = await champ.inputValue()
  await champ.fill('98'); await champ.blur(); await page.waitForTimeout(500)
  R.seuilSaisi = await champ.inputValue(); R.note = await page.locator('#rp9-seuil-acces-note').innerText(); R.erreur = await page.locator('#rp9-seuil-acces-erreur').innerText()
  await cap(page, 'ACAL1921-1-saisi-98')
  await page.waitForTimeout(1500)
  R.statutAvantF5 = await page.locator('#rp9-status').innerText().catch(() => '')
  R.boutonEnreg = await page.getByRole('button', { name: /Enregistrer le calepinage/ }).count(); await page.getByRole('button', { name: /Enregistrer le calepinage/ }).first().click(); await page.waitForTimeout(6000); await cap(page, 'ACAL1921-1b-apres-enregistrer')
  R.statut2 = await page.evaluate(() => document.body.innerText.match(/Enregistré à \d+:\d+|Modifications non enregistrées/)?.[0])
  await page.reload(); await page.waitForTimeout(7000)
  const ch2 = page.locator('#rp9-seuil-acces'); await ch2.scrollIntoViewIfNeeded()
  R.seuilApresF5 = await ch2.inputValue(); R.noteApres = await page.locator('#rp9-seuil-acces-note').innerText()
  await cap(page, 'ACAL1921-2-apres-F5')
  // 1820 : 3D
  const v3 = page.getByRole('button', { name: 'Vue 3D' }); R.v3 = await v3.count()
  if (R.v3) {
    await v3.first().click(); await page.waitForTimeout(6000)
    R.heureAvant = await page.locator('#rp9-sun-hour').inputValue().catch(() => 'ABSENT')
    for (const h of [12, 16]) {
      await page.evaluate((h) => { const i = document.getElementById('rp9-sun-hour'); i.scrollIntoView({ block: 'center' }); const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, String(h)); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })) }, h)
      await page.waitForTimeout(3500); R['val' + h] = await page.locator('#rp9-sun-hour-value').innerText()
      await page.evaluate(() => window.scrollTo(0, 0))
      await cap(page, `ACAL1820-${h}h-3d`)
    }
  }
  ecrire('p7j', R)
})

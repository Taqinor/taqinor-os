import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
const M = 111320
const TYPES = ['cheminee', 'climatiseur', 'lanterneau', 'ventilation']
const PROVS = ['RELEVE', 'DEVINE', 'PLAN', 'DECLARE_CLIENT', 'RELEVE']
function mk() {
  const base = rect({ W: 12, H: 8, n: 0, neededPanels: 0 })
  return (ex) => {
    const d = base(ex); delete d.poseSurfaces
    const z1 = d.zones[0]; const lat = 31.63, lng = -8.0
    const dg = (m) => m / (M * Math.cos(lat * Math.PI / 180)), dl = (m) => m / M
    const obs = (zone, off, k0, n) => Array.from({ length: n }, (_, i) => {
      const k = k0 + i
      const o = { id: `o${k}`, centerLng: lng + dg(1.5 + (i % 5) * 2), centerLat: lat + off + dl(1.5 + Math.floor(i / 5) * 2), lengthM: 0.6 + (k % 3) * 0.2, widthM: 0.5 + (k % 2) * 0.3, type: TYPES[k % 4], provenance: PROVS[k % 5] }
      if (k % 4 !== 0) o.heightM = 0.5 + (k % 5) * 0.3
      return o
    })
    z1.obstacles = obs(z1, 0, 0, 15)
    const z2 = JSON.parse(JSON.stringify(z1)); const off = dl(20)
    z2.id = 'z2'; z2.label = 'Pan Nord'; z2.vertices = z1.vertices.map(([a, b]) => [a, b + off])
    z2.obstacles = obs(z2, off, 15, 15)
    d.zones = [z1, z2]
    return d
  }
}
test('533', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const out = {}
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await creerCal(request, 'E1c533', mk()); out.c = c
  const err = await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(1500)
  out.bloc = await page.locator('#rp9-objets-site').count()
  out.visible = await page.locator('#rp9-objets-site').isVisible().catch(() => false)
  const sum = page.locator('#rp9-objets-site > summary')
  await sum.scrollIntoViewIfNeeded().catch(() => {})
  out.resume = await sum.innerText().catch(() => null)
  await cap(page, 'ACAL533-1-replie')
  await sum.click().catch((e) => { out.sumErr = e.message.slice(0, 100) }); await page.waitForTimeout(800)
  const lignes = () => page.locator('#rp9-objets-site [data-objet]')
  out.n = await lignes().count()
  out.premieres = await lignes().evaluateAll((els) => els.slice(0, 12).map((e) => e.innerText))
  out.dernieres = await lignes().evaluateAll((els) => els.slice(-4).map((e) => e.innerText))
  out.tailles = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#rp9-objets-site [data-objet]')]
    const h = b.map((e) => e.getBoundingClientRect().height), f = b.map((e) => parseFloat(getComputedStyle(e).fontSize))
    const lab = [...document.querySelectorAll('#rp9-objets-site label, #rp9-objets-site select, #rp9-objets-site summary')].map((e) => ({ t: e.tagName, h: Math.round(e.getBoundingClientRect().height), fs: parseFloat(getComputedStyle(e).fontSize) }))
    return { minH: Math.min(...h), maxH: Math.max(...h), minFs: Math.min(...f), maxFs: Math.max(...f), lab }
  })
  await page.locator('#rp9-objets-site').scrollIntoViewIfNeeded(); await cap(page, 'ACAL533-2-ouvert')
  out.optType = await page.locator('#rp9-objets-type option').allInnerTexts()
  out.optProv = await page.locator('#rp9-objets-prov option').allInnerTexts()
  await page.locator('#rp9-objets-prov').selectOption('DEVINE'); await page.waitForTimeout(500)
  out.nDevine = await lignes().count(); out.devine = await lignes().evaluateAll((els) => els.slice(0, 3).map((e) => e.innerText))
  await page.locator('#rp9-objets-type').selectOption('cheminee'); await page.waitForTimeout(500)
  out.nDevineCheminee = await lignes().count()
  await cap(page, 'ACAL533-3-filtre')
  await page.locator('#rp9-objets-prov').selectOption(''); await page.locator('#rp9-objets-type').selectOption(''); await page.waitForTimeout(500)
  // clic sur une ligne d'un autre pan
  const autre = page.locator('#rp9-objets-site [data-pan=z2]').first()
  out.autreTxt = await autre.innerText()
  await autre.click(); await page.waitForTimeout(1500)
  out.apresClic = await page.evaluate(() => ({ edit: document.getElementById('rp9-obs-edit') ? { vis: !!document.getElementById('rp9-obs-edit').offsetParent, txt: document.getElementById('rp9-obs-edit').innerText.slice(0, 300) } : null, actif: [...document.querySelectorAll('[aria-selected=true],[aria-pressed=true]')].map((e) => (e.innerText || '').slice(0, 30)).slice(0, 6) }))
  await cap(page, 'ACAL533-4-clic-autre-pan')
  out.err = err
  ecrire('ACAL533-mesures', out)
})

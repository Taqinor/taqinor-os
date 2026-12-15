import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
const mesure = (page) => page.evaluate(() => {
  const de = document.documentElement
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
  const nom = (el) => (el.id || el.getAttribute('data-testid') || (el.getAttribute('aria-label')) || el.textContent.trim().slice(0, 24) || el.className.toString().slice(0, 30))
  const hote = [...document.querySelectorAll('.rp9-host button, .rp9-host .rp9-chip')].filter(vis)
  const tous = [...document.querySelectorAll('button, a[href], [role=tab]')].filter(vis)
  const f = (l, k) => l.filter((el) => el.getBoundingClientRect().height < 44).map((el) => `${nom(el)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`).slice(0, 25)
  return { ecart: de.scrollWidth - innerWidth, iw: innerWidth, nHote: hote.length, nChips: document.querySelectorAll('.rp9-chip').length, hotePetits: f(hote), tousPetits: f(tous), nTous: tous.length }
})
test('423 atelier à 390', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page)
  const out = {}
  const c = await creerCal(request, 'E1c423', rect({ W: 12, H: 8, n: 6 }))
  out.c = c
  const err = []; page.on('pageerror', (e) => err.push(e.message))
  await page.goto(`/devis-design/${c.lead}`)
  await page.waitForTimeout(8000)
  out.devisDesign = { url: page.url(), ...(await mesure(page)) }
  await cap(page, 'ACAL423-1-devis-design-390')
  await page.goto(`/calepinage/${c.id}`)
  await page.getByTestId('cal-rail-etapes').waitFor({ timeout: 200000 })
  await page.waitForTimeout(4000)
  out.atelier = { url: page.url(), ...(await mesure(page)) }
  await cap(page, 'ACAL423-2-atelier-guide-390')
  // toucher chaque étape du rail et chaque bouton de la barre
  const taps = []
  for (const cle of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
    try { await page.getByTestId(`cal-etape-${cle}`).tap({ timeout: 5000 }); await page.waitForTimeout(800); taps.push(cle + ' ok ' + (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth))) } catch (e) { taps.push(cle + ' ERR ' + e.message.slice(0, 80)) }
  }
  out.taps = taps; out.err = err
  await cap(page, 'ACAL423-3-apres-etapes')
  ecrire('ACAL423-mesures', out)
})

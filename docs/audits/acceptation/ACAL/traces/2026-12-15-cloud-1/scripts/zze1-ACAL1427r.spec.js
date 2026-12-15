import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
import { API_DJANGO } from './helpers'
test('1427r croquis lisible clair/sombre', async ({ page, context, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const CAL = 60, FICHE = 88, o = {}
  o.orig = (await (await request.get(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`)).json()).ond_n_mppt
  o.patch = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`, { data: { ond_n_mppt: null } })).status()
  try {
    for (const theme of ['clair', 'sombre']) {
      await page.addInitScript((t) => { try { localStorage.setItem('taqinor-theme', t === 'sombre' ? 'dark' : 'light') } catch {} }, theme)
      await ouvrir(page, CAL, '?mode=expert'); await page.waitForTimeout(1500)
      await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
      await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3500)
      const cr = page.getByTestId('acal1028-croquis')
      o[theme] = { n: await cr.count() }
      if (o[theme].n) {
        await cr.scrollIntoViewIfNeeded()
        o[theme].box = await cr.boundingBox()
        o[theme].labels = await cr.evaluate(el => [...el.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim()).map(e => ({ t: e.textContent.trim(), fs: getComputedStyle(e).fontSize, op: getComputedStyle(e).opacity, h: Math.round(e.getBoundingClientRect().height) })))
        o[theme].dark = await page.evaluate(() => document.documentElement.className + '|' + document.documentElement.dataset.theme)
      }
      await cap(page, `ACAL1427-reprise-${theme}`)
    }
  } finally {
    o.restaure = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`, { data: { ond_n_mppt: o.orig } })).status()
    o.verif = (await (await request.get(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`)).json()).ond_n_mppt
  }
  ecrire('ACAL1427r-mesures', o)
})

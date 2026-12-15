import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
import { API_DJANGO } from './helpers'
const CALAPI = `${API_DJANGO}/calepinage/calepinages`
test('1028r fiche incomplète (onduleur désigné explicitement)', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const o = {}
  const c = await creerCal(request, 'E1r1028', rect({ W: 22, H: 30, n: 13, neededPanels: 13 }))
  o.cal = c.id
  const FICHE = 88, PROD = 18
  const f0 = await (await request.get(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`)).json()
  o.orig = f0.ond_n_mppt
  let rp = await request.post(`${CALAPI}/${c.id}/entree-electrique/`, { data: { onduleur_produit: PROD } })
  o.designe = rp.status(); o.designeCorps = (await rp.text()).slice(0, 200)
  try {
    for (const phase of ['complete', 'incomplete']) {
      if (phase === 'incomplete') o.patch = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`, { data: { ond_n_mppt: null } })).status()
      await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
      await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
      await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3500)
      o[phase] = { croquis: await page.getByTestId('acal1028-croquis').count(), legende: await page.getByTestId('acal1028-legende').allInnerTexts(), manquantes: await page.getByTestId('cal195-manquantes').allInnerTexts(), vue: await page.getByTestId('csch-vue').count() }
      const cr = page.getByTestId('acal1028-croquis')
      if (await cr.count()) { await cr.scrollIntoViewIfNeeded(); o[phase].box = await cr.boundingBox() }
      await cap(page, `ACAL1028-reprise-${phase}`)
    }
  } finally {
    o.restaure = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`, { data: { ond_n_mppt: o.orig } })).status()
    o.verif = (await (await request.get(`${API_DJANGO}/stock/fiches-techniques/${FICHE}/`)).json()).ond_n_mppt
  }
  ecrire('ACAL1028r-mesures', o)
})

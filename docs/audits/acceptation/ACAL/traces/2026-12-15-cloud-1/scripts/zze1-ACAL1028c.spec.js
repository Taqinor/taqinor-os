import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
import { API_DJANGO } from './helpers'
test('ACAL1028c fiche onduleur incomplete puis completee', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const o = {}
  const r = await request.get(`${API_DJANGO}/stock/fiches-techniques/?search=150kW`)
  o.ficheStatut = r.status()
  const lst = await r.json(); const liste = lst.results || lst
  o.onduleurs = liste.filter((x) => x.type_fiche === 'onduleur').map((x) => ({ id: x.id, p: x.produit, nom: x.produit_nom || x.designation || x.nom, n: x.ond_n_mppt }))
  const f = liste.find((x) => x.type_fiche === 'onduleur' && x.ond_n_mppt != null && /150\s?kW/i.test(JSON.stringify(x)))
  o.fiche = f ? { id: f.id, ond_n_mppt: f.ond_n_mppt, produit: f.produit } : null
  o.nbFiches = liste.length
  if (!f) { ecrire('ACAL1028c-mesures', o); return }
  const orig = f.ond_n_mppt
  const c = await creerCal(request, 'E1c1028c', rect({ W: 22, H: 30, n: 13, neededPanels: 13 }))
  try {
    o.patch = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${f.id}/`, { data: { ond_n_mppt: null } })).status()
    for (const theme of ['clair', 'sombre']) {
      await page.addInitScript((t) => { try { localStorage.setItem('taqinor-theme', t === 'sombre' ? 'dark' : 'light') } catch {} }, theme)
      await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
      await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
      await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3500)
      o[theme] = {
        croquis: await page.getByTestId('acal1028-croquis').count(),
        legende: await page.getByTestId('acal1028-legende').allInnerTexts(),
        manquantes: await page.getByTestId('cal195-manquantes').allInnerTexts(),
        vue: await page.getByTestId('csch-vue').count(),
        exporter: await page.getByRole('button', { name: /Exporter en PNG/ }).count(),
      }
      const cr = page.getByTestId('acal1028-croquis')
      if (await cr.count()) { await cr.scrollIntoViewIfNeeded(); o[theme].box = await cr.boundingBox() }
      await cap(page, `ACAL1028-${theme}-3-fiche-incomplete`)
    }
  } finally {
    o.restaure = (await request.patch(`${API_DJANGO}/stock/fiches-techniques/${f.id}/`, { data: { ond_n_mppt: orig } })).status()
  }
  await page.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'light') } catch {} })
  await ouvrir(page, c.id, '?mode=expert'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Schéma unifilaire', exact: true }).click(); await page.waitForTimeout(3500)
  o.apres = { croquis: await page.getByTestId('acal1028-croquis').count(), vue: await page.getByTestId('csch-vue').count(), manquantes: await page.getByTestId('cal195-manquantes').count() }
  await cap(page, 'ACAL1028-4-fiche-completee')
  ecrire('ACAL1028c-mesures', o)
})

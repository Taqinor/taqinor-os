import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
test('1501r', async ({ page, request }) => {
  test.setTimeout(400_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 10, H: 7, n: 6, roofType: 'flat', pitchDeg: 0 })
  const a = await creerCal(request, 'PR1501', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: '1200', facture_ete: '1200' })
  r.cal = a
  const lire = async (k) => { r[k] = { reco: await page.locator('#rp9-reco-prod').innerText().catch(() => null), puce: await page.evaluate(() => document.querySelector('[data-testid=cal-sur-carte-resume]')?.innerText ?? null), t: new Date().toISOString() } }
  const panneaux = async () => { await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000) }
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2000)
  // cheminée
  await page.getByRole('button', { name: /Ajouter/ }).last().click(); await page.waitForTimeout(500)
  await page.mouse.move(540, 450); await page.mouse.down(); await page.mouse.move(552, 458, { steps: 5 }); await page.mouse.move(566, 470, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(1000)
  await page.locator('#rp9-obs-type').selectOption({ label: 'Cheminée' })
  const h = page.locator('#rp9-obs-height'); await h.fill('3'); await h.blur(); await page.waitForTimeout(1000)
  const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
  const w = page.waitForResponse((x) => x.request().method() !== 'GET' && /\/layout\/$/.test(new URL(x.url()).pathname), { timeout: 60000 }); await bouton.click(); r.save = (await w).status()
  await panneaux(); await lire('s0_apres_enreg'); await cap(page, 'ACAL1501r_1_apres_enreg')
  // attendre « Simulation à jour » SANS recharger : revenir sur Panneaux toutes les 5 s (changement d'étape, pas de rechargement)
  r.suivi = []
  for (let i = 0; i < 14; i++) {
    await page.waitForTimeout(5000)
    const p = await page.evaluate(() => document.querySelector('[data-testid=cal-sur-carte-resume]')?.innerText ?? null)
    r.suivi.push({ dt: 5 * (i + 1), puce: p, reco: await page.locator('#rp9-reco-prod').innerText().catch(() => null) })
    if (p && /première année|a jour|à jour/i.test(p) && !/en cours/i.test(p)) break
  }
  await lire('s1_sans_recharge'); await cap(page, 'ACAL1501r_2_sans_recharge')
  await page.locator('[data-testid=cal-sur-carte-resume]').screenshot({ path: '/home/user/sortie/p2/captures/ACAL1501r_2_puce_sans_recharge.png' }).catch(() => {})
  await ouvrir(page, a.id, ''); await page.waitForTimeout(1500); await panneaux(); await lire('s2_recharge'); await cap(page, 'ACAL1501r_3_recharge')
  await page.locator('[data-testid=cal-sur-carte-resume]').screenshot({ path: '/home/user/sortie/p2/captures/ACAL1501r_3_puce_recharge.png' }).catch(() => {})
  await page.waitForTimeout(15000); await lire('s3_t15'); await cap(page, 'ACAL1501r_4_t15')
  // Résultats : ombres proches
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  r.ombres = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /Ombres proches|non compté|aucun obstacle/i.test(l)))
  const o = page.getByText(/non compté/).first(); if (await o.count()) { await o.scrollIntoViewIfNeeded(); await o.click().catch(() => {}); await page.waitForTimeout(800); r.ombresDeplie = await page.evaluate(() => document.body.innerText.split('\n').filter(l => /Ombres proches|non compté|obstacle|motif/i.test(l))); await cap(page, 'ACAL1501r_5_ombres') }
  ecrire('ACAL1501r', r)
})

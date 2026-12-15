import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrireReprise, CAL } from './_t1lib'
const pct = (t) => [...new Set((t.match(/[≈~]\s?\d+\s?%/g) || []))]
test('T4bis 1707', async ({ page, request }) => {
  test.setTimeout(450_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T4b-1707', { facture_hiver: '900', facture_ete: '900' })
  const r = { id, lead, etat_depart: 'lead+calepinage créés par API (GPS Casablanca, facture 900/900) ; toit « Créer le toit » 12x8, carte « Couvrir la facture » : par l\'écran' }
  const txt = () => page.evaluate(() => document.body.innerText)
  r.err = await ouvrir(page, id, ''); await page.waitForTimeout(8000)
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  await page.locator('#cal-toit-longueur').fill('12'); await page.locator('#cal-toit-largeur').fill('8')
  await page.locator('.cal-toit-creer').click(); await page.waitForTimeout(5000)
  await cap(page, 'T4b1707_0_toit_cree')
  await page.getByTestId('cal-action-etape-suivante').click(); await page.waitForTimeout(15000)
  const rail = page.getByTestId('cal-rail-etapes')
    const carte = page.getByTestId('cal-panneaux-option-facture')
  r.carteAvantClic = (await carte.innerText().catch(() => null))
  await cap(page, 'T4b1707_1_panneaux')
  await carte.click(); await page.waitForTimeout(4000)
  r.carteApresClic = await carte.innerText().catch(() => null)
  r.entete1 = (await txt()).match(/(\d+|Aucun) panneaux?[^\n]*/g)?.slice(0, 3)
  r.pct1 = pct(await txt()); await cap(page, 'T4b1707_2_facture_choisie')
  await rail.getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(3000)
  r.avant = { header: (await txt()).match(/(\d+|Aucun) panneaux?[^\n]*/g)?.slice(0, 3), pct: pct(await txt()) }
  await cap(page, 'T4b1707_3_toit_avant')
  await page.getByRole('button', { name: '2 pans', exact: true }).click(); await page.waitForTimeout(4000)
  r.apres2pans = { header: (await txt()).match(/(\d+|Aucun) panneaux?[^\n]*/g)?.slice(0, 3), pct: pct(await txt()) }
  await cap(page, 'T4b1707_4_apres_2pans')
  await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
  r.panneauxApres2pans = { carte: await carte.innerText().catch(() => null), pose: (await txt()).match(/Pose actuelle[^\n]*/g), pct: pct(await txt()) }
  await cap(page, 'T4b1707_5_panneaux_apres_2pans')
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(4000)
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(6000)
  await rail.getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
  r.rouvert = { entete: (await txt()).match(/(\d+|Aucun) panneaux?[^\n]*/g)?.slice(0, 3), carte: await carte.innerText().catch(() => null), pose: (await txt()).match(/Pose actuelle[^\n]*/g), pct: pct(await txt()) }
  await cap(page, 'T4b1707_6_rouvert')
  const j = await (await request.get(`${CAL}/calepinages/${id}/design-context/`)).json()
  r.designContext = { cible: j.cible, facture: j.facture, conceptionClesRacine: Object.keys(j).slice(0, 40), conception: JSON.stringify(j.conception ?? j.design ?? null).slice(0, 700) }
  const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
  r.docEnregistre = { panneaux: l.roof_layout?.zones?.map(z => z.geometry?.count ?? z.geometry?.panels?.length), zones: l.roof_layout?.zones?.length, result: l.roof_layout?.result }
  r.bandeauApresCalcul = (await txt()).match(/Calcul de la conception[^\n]*/g)
  ecrireReprise('ACAL1707', r)
})

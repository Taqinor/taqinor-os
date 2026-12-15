import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const rempli = (page, cle, v) => page.locator('#cal-pompage-' + cle).fill(String(v))
const calc = async (page) => { await page.getByTestId('cal-pompage-calculer').click(); await page.waitForTimeout(4000) }
const vue = async (page, sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400) }
const boxes = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 90), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }), sel)
test('p7b', async ({ page, context }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?mode=expert&onglet=pompage'); await page.waitForTimeout(2500)
  await rempli(page, 'niveau_statique_m', 20); await rempli(page, 'hmt_saisie', 40); await rempli(page, 'besoin_m3_jour', 30); await rempli(page, 'debit_souhaite_m3h', 10); await rempli(page, 'volume_reservoir_m3', 30)
  await calc(page)
  R.sansHeures = await page.getByTestId('cal-pompage-comparaison').innerText().catch(() => 'ABSENT')
  R.refus = await page.getByTestId('cal-pompage-refus').innerText().catch(() => null)
  R.bandeau = await page.getByTestId('cal-pompage-bandeau').innerText().catch(() => null)
  await vue(page, '[data-testid=cal-pompage-comparaison]').catch(() => {}); await cap(page, 'ACAL815-1-sans-heures')
  await rempli(page, 'heures_demande_h', 2); await calc(page)
  R.avecHeures = await page.getByTestId('cal-pompage-comparaison').innerText().catch(() => 'ABSENT')
  await vue(page, '[data-testid=cal-pompage-comparaison]').catch(() => {}); await cap(page, 'ACAL815-2-avec-heures-bureau')
  R.cartes = await boxes(page, '[data-testid=cal-pompage-comparaison] > div')
  R.champHeures = await boxes(page, '#cal-pompage-heures_demande_h')
  R.panneauL = await boxes(page, '[data-testid=cal-panneau-etape], [data-testid=cal-pompage-panel]')
  // pompes
  const ajout = page.getByRole('button', { name: 'Ajouter une pompe' })
  for (let i = 1; i <= 4; i++) { await ajout.click(); await page.getByLabel(`Nom de la pompe ${i}`).fill('P' + i); await page.getByLabel(`kW de plaque de la pompe ${i}`).fill('1.1') }
  await vue(page, '[data-testid=cal-pompage-calculer]')
  R.boutons = await boxes(page, 'fieldset button, fieldset input[aria-label^="kW"]')
  await calc(page); R.pompes0 = await page.getByTestId('cal-pompage-pompes').innerText().catch(() => 'ABSENT'); R.variateur = await page.getByTestId('cal-pompage-variateur').innerText().catch(() => 'ABSENT')
  await page.getByRole('button', { name: 'À tour de rôle' }).click(); await calc(page); R.pompesTour = await page.getByTestId('cal-pompage-pompes').innerText().catch(() => 'ABSENT')
  await vue(page, '[data-testid=cal-pompage-pompes]').catch(() => {}); await cap(page, 'ACAL821-1-tour-de-role')
  await page.getByRole('button', { name: 'Ensemble' }).click(); await calc(page); R.pompesEns4 = await page.getByTestId('cal-pompage-pompes').innerText().catch(() => 'ABSENT')
  await vue(page, '[data-testid=cal-pompage-pompes]').catch(() => {}); await cap(page, 'ACAL821-2-ensemble-4')
  for (let i = 5; i <= 6; i++) { await ajout.click(); await page.getByLabel(`Nom de la pompe ${i}`).fill('P' + i); await page.getByLabel(`kW de plaque de la pompe ${i}`).fill('1.1') }
  await calc(page); R.pompesEns6 = await page.getByTestId('cal-pompage-pompes').innerText().catch(() => 'ABSENT')
  await vue(page, '[data-testid=cal-pompage-pompes]').catch(() => {}); await cap(page, 'ACAL821-3-ensemble-6')
  // kW vide: capter le corps POST
  let corps = null
  page.on('request', (rq) => { if (/pompage\/$/.test(rq.url()) && rq.method() === 'POST') corps = rq.postData() })
  await page.getByLabel('kW de plaque de la pompe 6').fill(''); await calc(page); R.corpsKwVide = corps; R.pompesKwVide = await page.getByTestId('cal-pompage-pompes').innerText().catch(() => 'ABSENT')
  await vue(page, '[data-testid=cal-pompage-pompes]').catch(() => {}); await cap(page, 'ACAL821-4-kw-vide')
  // mode non choisi: recharger
  // téléphone
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1500)
  await vue(page, '[data-testid=cal-pompage-comparaison]').catch(() => {}); await cap(page, 'ACAL815-3-telephone')
  R.cartesTel = await boxes(page, '[data-testid=cal-pompage-comparaison] > div'); R.champTel = await boxes(page, '#cal-pompage-heures_demande_h')
  ecrire('p7b', R)
})

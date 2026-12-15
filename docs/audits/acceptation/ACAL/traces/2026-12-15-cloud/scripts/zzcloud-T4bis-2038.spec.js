import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrireReprise, CAL } from './_t1lib'
test('T4bis 2038', async ({ page, request }) => {
  test.setTimeout(480_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T4b-2038', { facture_hiver: '900', facture_ete: '900' })
  const r = { id, lead, etat_depart: 'lead + calepinage neuf (sans toit) par API ; toit créé à l\'écran (Créer le toit 12x8), pose = carte Couvrir la facture (cal-panneaux-option-facture), Enregistrer = cal-enregistrer-calepinage', posts: [] }
  page.on('response', (rp) => { const m = rp.request().method(); if (m !== 'GET' && /layout|simul|brouillon/.test(rp.url())) r.posts.push({ t: Date.now() - r.t0, s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, '') }) })
  const txt = () => page.evaluate(() => document.body.innerText)
  const lire = async () => page.evaluate(() => ({ etat: document.querySelector('[data-testid=cal-etat-enregistrement]')?.innerText || null, entete: document.querySelector('[data-testid=cal-barre-projet]')?.innerText.replace(/\n+/g, ' | ') ?? null, brouillon: (document.body.innerText.match(/[^\n]*(rouillon)[^\n]*/g) || []), autrePoste: /autre poste/i.test(document.body.innerText), simulation: (document.body.innerText.match(/[^\n]*(imulation en cours|Simulation)[^\n]*/g) || []).slice(0, 4) }))
  r.err = await ouvrir(page, id, ''); await page.waitForTimeout(6000)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  await page.locator('#cal-toit-longueur').fill('12'); await page.locator('#cal-toit-largeur').fill('8')
  await page.locator('.cal-toit-creer').click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-action-etape-suivante').click(); await page.waitForTimeout(12000)
  await page.getByTestId('cal-panneaux-option-facture').click().catch((e) => { r.factureClicErr = String(e).slice(0, 200) }); await page.waitForTimeout(3000)
  r.avantEnreg = await lire(); r.carte = await page.getByTestId('cal-panneaux-option-facture').innerText().catch(() => null)
  await cap(page, 'T4b2038_1_avant_enregistrer')
  r.t0 = Date.now()
  await page.getByTestId('cal-enregistrer-calepinage').click()
  await page.waitForTimeout(3000); r.t3s = await lire(); await cap(page, 'T4b2038_2_apres_3s')
  await page.waitForTimeout(13000); r.t16s = await lire(); await cap(page, 'T4b2038_3_apres_16s')
  const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
  r.doc = { zones: l.roof_layout?.zones?.length, panneaux: l.roof_layout?.zones?.map(z => z.geometry?.count), result: l.roof_layout?.result }
  await page.goto(`/calepinage/${id}`); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(8000)
  r.rouvert = await lire(); await cap(page, 'T4b2038_4_rouvert')
  ecrireReprise('ACAL2038', r)
})

import { test } from '@playwright/test'
import { amorcer, ecrire, ouvrir, carteRefusee, creerCal, rect } from './_e2lib'
const S = async (page, nom) => page.screenshot({ path: `/home/user/sortie/p1/captures/${nom}.png` })
test('1295b+1297', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const cal = await creerCal(request, 'P1-pan2', (ex) => { const d = rect({ W: 14, H: 9, n: 0 })(ex); delete d.poseSurfaces; return d })
  R.cal = cal
  await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
  const sub = () => page.evaluate(() => document.querySelector('[data-testid=cal-projet-sous-titre]')?.innerText)
  R.titre0 = await sub(); await S(page, 'ACAL1295_6_vide')
  R.carteFacture0 = await page.getByTestId('cal-panneaux-option-facture').innerText()
  await page.getByTestId('cal-panneaux-option-max').click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-panneaux-sens-pose').getByText('Paysage', { exact: true }).click(); await page.waitForTimeout(3500)
  R.avantSave = { titre: await sub(), max: await page.getByTestId('cal-panneaux-option-max').innerText(), fact: await page.getByTestId('cal-panneaux-option-facture').innerText() }
  await page.getByRole('button', { name: 'Enregistrer le calepinage' }).click(); await page.waitForTimeout(5000)
  R.apresSave = await page.evaluate(() => document.body.innerText.slice(0, 200))
  await ouvrir(page, cal.id, '?mode=guide'); await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(4000)
  await S(page, 'ACAL1295_7_rouvert_apres_enregistrer')
  R.apresReload = { titre: await sub(), panneau: await page.getByTestId('cal-panneau-etape').innerText(), orient: await page.evaluate(() => [...document.querySelectorAll('[data-orient]')].map((e) => e.getAttribute('data-orient') + ':' + e.getAttribute('aria-pressed'))) }
  // ---- 1297
  R.soleil = {}
  const hr = () => page.evaluate(() => ({ hour: document.getElementById('rp9-sun-hour')?.value, txt: document.querySelector('[data-testid=cal-carte-soleil]')?.innerText, play: document.getElementById('rp9-sun-play-day') ? (document.getElementById('rp9-sun-play-day').innerText || document.getElementById('rp9-sun-play-day').getAttribute('aria-label')) : null }))
  R.soleil.avant = await hr(); await S(page, 'ACAL1297_1_avant')
  const play = page.getByRole('button', { name: /Lire la journée/ })
  R.soleil.nPlay = await play.count()
  if (R.soleil.nPlay) { await play.first().click(); const t = []; for (let i = 0; i < 5; i++) { await page.waitForTimeout(1200); t.push(await hr()) } R.soleil.serie = t; await S(page, 'ACAL1297_2_lecture'); await play.first().click().catch(() => {}) }
  const hiver = page.getByRole('button', { name: 'Hiver', exact: true }); const ete = page.getByRole('button', { name: 'Été', exact: true })
  await ete.click(); await page.waitForTimeout(1500); R.soleil.ete = await hr(); R.soleil.eteSaison = await page.evaluate(() => [...document.querySelectorAll('[data-sun-season]')].map((e) => e.getAttribute('data-sun-season') + ':' + e.getAttribute('aria-pressed'))); await S(page, 'ACAL1297_3_ete')
  await hiver.click(); await page.waitForTimeout(1500); R.soleil.hiver = await hr(); await S(page, 'ACAL1297_4_hiver')
  R.legende = await page.evaluate(() => { const l = document.querySelector('[data-testid=cal-carte-soleil]'); return null })
  R.pastille = await page.evaluate(() => document.querySelector('[data-testid=cal-sur-carte-resume]')?.innerText)
  ecrire('ACAL1295b', R)
})

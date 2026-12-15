import { test } from '@playwright/test'
import { amorcer, cap, ecrire, ouvrir, carteRefusee, creerCal, rect } from './_e2lib'
const S = async (page, nom) => page.screenshot({ path: `/home/user/sortie/p1/captures/${nom}.png` })
test('1295', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const cal = await creerCal(request, 'P1-pan', (ex) => rect({ W: 14, H: 9, n: 0 })(ex))
  R.cal = cal
  R.err = await ouvrir(page, cal.id, '?mode=guide'); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  await S(page, 'ACAL1295_1_panneaux')
  R.panneauTexte = await page.getByTestId('cal-panneau-etape').innerText().catch(() => null)
  R.nCartes = { f: await page.getByTestId('cal-panneaux-option-facture').count(), m: await page.getByTestId('cal-panneaux-option-max').count(), s: await page.getByTestId('cal-panneaux-sens-pose').count() }
  for (const k of ['facture', 'max', 'sens-pose']) { const e = page.getByTestId('cal-panneaux-' + (k === 'sens-pose' ? k : 'option-' + k)); R['txt_' + k] = await e.innerText().catch(() => null) }
  R.need0 = await page.evaluate(() => document.getElementById('rp9-need-input')?.value ?? null)
  const nb = () => page.evaluate(() => document.querySelector('[data-testid=cal-projet-sous-titre]')?.innerText)
  R.titre0 = await nb()
  // maquette
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html'); await p2.waitForTimeout(2500); await S(p2, 'ACAL1295_5_maquette_Panneaux'); await p2.close()
  // clic Le plus
  const posts = []; page.on('request', (q) => { if (q.method() !== 'GET') posts.push(q.method() + ' ' + q.url().replace(/^.*\/api/, '')) })
  await page.getByTestId('cal-panneaux-option-max').click(); await page.waitForTimeout(4000)
  await S(page, 'ACAL1295_2_apres_le_plus'); R.titre1 = await nb(); R.need1 = await page.evaluate(() => document.getElementById('rp9-need-input')?.value ?? null)
  R.txtMax1 = await page.getByTestId('cal-panneaux-option-max').innerText().catch(() => null)
  // Paysage
  const sens = page.getByTestId('cal-panneaux-sens-pose')
  await sens.getByText('Paysage', { exact: true }).click(); await page.waitForTimeout(3500)
  await S(page, 'ACAL1295_3_paysage'); R.titre2 = await nb()
  R.orient = await page.evaluate(() => [...document.querySelectorAll('[data-orient]')].map((e) => ({ o: e.getAttribute('data-orient'), cls: e.className, pressed: e.getAttribute('aria-pressed'), on: e.classList.contains('active') || e.classList.contains('on') })))
  R.segSens = await sens.evaluate((el) => [...el.querySelectorAll('button,[role=radio]')].map((b) => ({ t: b.innerText, p: b.getAttribute('aria-pressed') || b.getAttribute('aria-checked') })))
  await page.waitForTimeout(3000)
  R.posts = posts
  // recharger
  R.err2 = await ouvrir(page, cal.id, '?mode=guide'); await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3500)
  await S(page, 'ACAL1295_4_rouvert'); R.titre3 = await nb(); R.need3 = await page.evaluate(() => document.getElementById('rp9-need-input')?.value ?? null)
  R.segSens3 = await page.getByTestId('cal-panneaux-sens-pose').evaluate((el) => [...el.querySelectorAll('button,[role=radio]')].map((b) => ({ t: b.innerText, p: b.getAttribute('aria-pressed') || b.getAttribute('aria-checked'), c: b.className }))).catch(() => null)
  // lead facture lu en base
  ecrire('ACAL1295', R)
})

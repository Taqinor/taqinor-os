import { test } from '@playwright/test'
import { amorcer, cap, ecrire, ouvrir, carteRefusee, creerCal, rect } from './_e2lib'
test('1290', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  const R = {}
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const mk = (ex) => { const d = rect({ W: 12, H: 8, n: 0, pitchDeg: 22, pitch: undefined })(ex); delete d.zones[0].pitchSource; return d }
  const A = await creerCal(request, 'P1-pente-A', mk); const B = await creerCal(request, 'P1-pente-B', mk)
  R.A = A; R.B = B
  const err = await ouvrir(page, A.id, '?mode=guide'); await page.waitForTimeout(1500)
  R.mode = await page.evaluate(() => document.body.innerText.slice(0, 400))
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(1500)
  await cap(page, 'ACAL1290_1_toit')
  const carte = page.getByTestId('cal-toit-pente-carte')
  R.carte0 = { n: await carte.count(), txt: await carte.innerText().catch(() => null) }
  if (await carte.count()) { await carte.screenshot({ path: '/home/user/sortie/p1/captures/ACAL1290_2_carte.png' }); R.style = await carte.evaluate((el) => { const c = el.querySelector('.cal-toit-pente-cadre'); const v = el.querySelector('.cal-toit-pente-valeur'); const b = el.querySelector('[data-testid=cal-toit-pente-confirmer]'); const j = el.querySelector('[data-testid=cal-toit-pente-inconnue]'); const s = (e) => e && { bg: getComputedStyle(e).backgroundColor, bd: getComputedStyle(e).borderColor, fs: getComputedStyle(e).fontSize, c: getComputedStyle(e).color } ; return { cadre: s(c), val: s(v), conf: s(b), inc: s(j) } }) }
  const posts = []; page.on('request', (q) => { if (q.method() !== 'GET') posts.push(q.method() + ' ' + q.url().replace(/^.*\/api/, '') + ' ' + (q.postData() || '').slice(0, 300)) })
  await page.getByTestId('cal-toit-pente-confirmer').click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1290_3_apres_confirmer'); R.apresConfirmer = await page.getByTestId('cal-toit-pente-carte').innerText().catch(() => null)
  R.postsConfirmer = [...posts]
  await page.reload(); await page.waitForTimeout(500)
  await ouvrir(page, A.id, '?mode=guide'); await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1290_4_A_rouvert'); R.rouvertA = await page.getByTestId('cal-toit-pente-carte').innerText().catch(() => null)
  // B : je ne la connais pas
  await ouvrir(page, B.id, '?mode=guide'); await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2000)
  posts.length = 0
  await page.getByTestId('cal-toit-pente-inconnue').click(); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1290_5_B_inconnue'); R.apresInconnue = await page.getByTestId('cal-toit-pente-carte').innerText().catch(() => null); R.postsInconnue = [...posts]
  await ouvrir(page, B.id, '?mode=guide'); await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(2000)
  await cap(page, 'ACAL1290_6_B_rouvert'); R.rouvertB = await page.getByTestId('cal-toit-pente-carte').innerText().catch(() => null)
  // maquette
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Main.dc.html'); await p2.waitForTimeout(2500); await cap(p2, 'ACAL1290_7_maquette_Main')
  R.err = err
  ecrire('ACAL1290', R)
})

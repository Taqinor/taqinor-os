import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_e2lib'
const mk = () => { const f = rect({ W: 17, H: 10, n: 0, neededPanels: 5, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; return d } }
const lire = (page) => page.evaluate(() => {
  const t = document.querySelector('[data-testid=cal-coque]')?.innerText || ''
  return { entete: (t.match(/[^\n]*\d+\s+panneaux?[^\n]*/g) || []).slice(0, 6), kwc: t.match(/[\d,.]+\s*kWc/g), ecart: (t.match(/[^\n]*(cible|posés)[^\n]*/g) || []).slice(0, 6),
    posesExpert: [...document.querySelectorAll('#rp9-placed, #rp9-need-note, #rp9-need-input')].map((e) => (e.value ?? e.textContent).trim().slice(0, 160)),
    enreg: [...document.querySelectorAll('[data-testid=cal-enregistrer-calepinage] button')].map((b) => b.innerText.trim() + (b.disabled ? ' [désactivé]' : '')) }
})
async function remplir(page) {
  if (!(await page.locator('#rp9-layout-fill').isVisible())) { await page.getByText('Déplacer les panneaux').first().scrollIntoViewIfNeeded().catch(() => {}); await page.getByText('Déplacer les panneaux').first().click(); await page.waitForTimeout(800) }
  await page.getByText('Remplir automatiquement').first().scrollIntoViewIfNeeded().catch(() => {})
  await page.getByText('Remplir automatiquement').first().click({ force: true }); await page.waitForTimeout(3000)
}
test('1900', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = { pas: {} }
  const a = await creerCal(request, 'P4-1900', mk()); R.cal = a
  const doc = async () => { const l = await (await request.get(`${CAL}/calepinages/${a.id}/layout/`)).json(); const z = l.roof_layout?.zones?.[0]; return { emp: l.empreinte_document, n: z?.geometry?.panels?.length, count: z?.geometry?.count, need: z?.neededPanels, res: l.roof_layout?.result, pts: JSON.stringify((z?.geometry?.panels||[]).map(p=>[p.cx,p.cy])).slice(0,300) } }
  R.initial = await doc()
  const posts = []; page.on('request', (q) => { if (q.method() !== 'GET') posts.push(q.method() + ' ' + q.url().replace(/^.*\/api/, '')) })
  R.err = await ouvrir(page, a.id, '?mode=expert'); await page.waitForTimeout(1500)
  R.pas.ouverture = await lire(page); await cap(page, 'ACAL1900_1_ouverture_cible5')
  await remplir(page); R.pas.apresRemplir = await lire(page); await cap(page, 'ACAL1900_2_apres_remplir')
  await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click(); await page.waitForTimeout(3500)
  R.pas.apresEnreg = await lire(page); R.serveur1 = await doc()
  posts.length = 0
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(5000)
  R.pas.rechargeExpert = await lire(page); await cap(page, 'ACAL1900_3_recharge_expert'); R.postsAuChargement = [...posts]
  R.serveur2 = await doc()
  // Guidé
  R.err2 = await ouvrir(page, a.id, '?mode=guide'); await page.waitForTimeout(2500)
  R.pas.rechargeGuide = await lire(page); await cap(page, 'ACAL1900_4_recharge_guide_toit')
  const rail = page.getByTestId('cal-rail-etapes')
  for (const n of ['Panneaux', 'Résultats']) { const e = rail.getByText(n, { exact: true }); if (await e.count()) { await e.click(); await page.waitForTimeout(2500); R.pas['guide_' + n] = await lire(page); R.pas['guide_' + n + '_txt'] = (await page.getByTestId('cal-panneau-etape').innerText().catch(() => '')).slice(0, 1200); await cap(page, 'ACAL1900_5_guide_' + n) } }
  // Enregistrer sans geste
  posts.length = 0
  const b = page.getByTestId('cal-enregistrer-calepinage').getByRole('button')
  R.btnCount = await b.count()
  if (R.btnCount) { R.btnDisabled = await b.first().isDisabled(); if (!R.btnDisabled) { await b.first().click(); await page.waitForTimeout(3500) } }
  R.postsEnreg = [...posts]; R.pas.apresEnregSansGeste = await lire(page); await cap(page, 'ACAL1900_6_enreg_sans_geste')
  R.serveur3 = await doc()
  ecrire('ACAL1900', R)
})

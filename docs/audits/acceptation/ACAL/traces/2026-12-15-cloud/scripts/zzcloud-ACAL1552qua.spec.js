import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const mk = (W, H) => { const f = rect({ W, H, n: 0, neededPanels: 5, roofType: 'flat', pitchDeg: 5, pitch: { mode: 'plat' } }); return (ex) => { const d = f(ex); delete d.scene; delete d.poseSurfaces; delete d.optimisation; delete d.setbacksM; return d } }
const entete = (page) => page.getByTestId('cal-coque').innerText().then((t) => (t.match(/(\d+|Aucun) panneaux?( posés?)?[^\n]*/g) || []).slice(0, 2).join(' | ') + ' || ' + (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
test('ACAL1552qua', async ({ page, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { rejeu_rerender: { pas: {} } }; const R = r.rejeu_rerender
  const b = await creerCal(request, 'T3bis-1552b', mk(20, 12)); R.cal = b
  const errs = await ouvrir(page, b.id, '?mode=expert')
  const tilt = page.locator('#rp9-tilt-range'); await tilt.scrollIntoViewIfNeeded().catch(() => {}); await tilt.fill('5'); await page.waitForTimeout(1500)
  R.inclinaison = await page.locator('#rp9-tilt-value').textContent()
  const posts = []; page.on('request', (q) => { if (q.method() === 'POST' && /moteur\/calculer/.test(q.url())) posts.push(q.postData()) })
  for (const m of ['0.36', '0.3']) {
    for (const i of ['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet']) { await page.locator(i).scrollIntoViewIfNeeded().catch(() => {}); await page.locator(i).fill(m); await page.locator(i).press('Tab'); await page.waitForTimeout(500) }
    R.pas['retraits_' + m] = await Promise.all(['#rp9-setback-lateral', '#rp9-setback-extremity', '#rp9-setback-parapet'].map((i) => page.locator(i).inputValue()))
    // état avant : bouton local
    R.pas['entete_avant_' + m] = await entete(page)
    // carte du moteur
    const rail = page.getByTestId('cal-rail-etapes'); for (const n of ['Toit','Résultats']) { await rail.getByText(n, { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200) }
    const btn = page.getByTestId('cal-remplissage-lancer'); await btn.scrollIntoViewIfNeeded(); await btn.click()
    await page.getByTestId('cal-remplissage-regime').or(page.getByTestId('cal-remplissage-refus')).or(page.getByTestId('cal-remplissage-sans-preuve')).first().waitFor({ timeout: 60000 }).catch(() => {})
    await page.waitForTimeout(1000)
    R.pas['carte_texte_' + m] = await page.getByTestId('cal-remplissage').innerText()
    R.pas['carte_regime_' + m] = await page.getByTestId('cal-remplissage-regime').innerText().catch(() => null)
    await page.getByTestId('cal-remplissage').scrollIntoViewIfNeeded()
    await cap(page, 'ACAL1552qua_carte_' + m.replace('.', ''))
    if (m === '0.36') {
      const ap = page.getByTestId('cal-remplissage-appliquer'); if (await ap.count()) { await ap.click(); await page.waitForTimeout(3000) }
      R.pas.entete_apres_appliquer_036 = await entete(page); await cap(page, 'ACAL1552qua_appliquer_036')
      await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(3000)
      await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(5000)
      R.pas.apres_rechargement_036 = await entete(page); await cap(page, 'ACAL1552qua_recharge_036')
    }
  }
  // l'autre bouton au même état (0.30)
  const loc = page.locator('#rp9-layout-fill'); if (!(await loc.isVisible())) { await page.getByText('Déplacer les panneaux').first().click().catch(() => {}); await page.waitForTimeout(800) }
  R.pas.deux_boutons = await page.evaluate(() => ({ locaux: [...document.querySelectorAll('#rp9-layout-fill')].map(e => e.innerText), moteur: [...document.querySelectorAll('[data-testid=cal-remplissage-lancer]')].map(e => e.innerText) }))
  await page.getByText('Remplir automatiquement').first().click({ force: true }).catch(() => {}); await page.waitForTimeout(3500)
  R.pas.local_030 = await entete(page); await cap(page, 'ACAL1552qua_local_030')
  R.posts = posts; R.errs = errs
  ecrire('ACAL1552qua', r)
})

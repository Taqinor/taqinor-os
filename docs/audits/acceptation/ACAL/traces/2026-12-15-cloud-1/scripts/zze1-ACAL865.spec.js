import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const MES = (s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); return { t: (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\n/g, ' | ').slice(0, 70), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })
test('p7d', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  R.err = await ouvrir(page, 50, '?mode=guide'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL865-1-electrique')
  R.panneauTexte = (await page.getByTestId('cal-panneau-etape').innerText()).slice(0, 2500)
  R.synthese = await page.getByTestId('cal-electrique-synthese').innerText().catch(() => 'ABSENT')
  R.comptes = await page.evaluate(() => (document.body.innerText.match(/\d+ points? à régler|Prêt à envoyer[^\n]*/g) || []))
  R.pret = await page.evaluate(MES, '[data-testid^="cal-pret"]')
  R.regler = await page.evaluate(MES, '[data-testid=cal-panneau-etape] button')
  R.details = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cal-panneau-etape] details')].map((d) => ({ open: d.open, t: d.innerText.slice(0, 120) })))
  R.testids = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="cal-pret"],[data-testid^="cal-electrique"]')].map((e) => e.getAttribute('data-testid')))
  await page.getByTestId('cal-panneau-etape').evaluate((e) => { const c = e.querySelector('.cal-panneau-etape-corps') || e; c.scrollTop = 0 })
  // clic sur le premier Régler
  const rg = page.getByRole('button', { name: /^Régler/ }).first()
  if (await rg.count()) { await rg.click(); await page.waitForTimeout(2500); R.apresRegler = { url: page.url(), actif: await page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.getAttribute('aria-label') || document.activeElement.name || document.activeElement.tagName)), etape: (await page.getByTestId('cal-panneau-etape').innerText()).slice(0, 200) }; await cap(page, 'ACAL865-2-apres-regler') }
  // maquette
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html'); await p2.waitForTimeout(2000)
  await p2.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL865-3-maquette.png' })
  R.maqTexte = (await p2.evaluate(() => document.body.innerText)).slice(0, 1800)
  ecrire('ACAL865', R)
})

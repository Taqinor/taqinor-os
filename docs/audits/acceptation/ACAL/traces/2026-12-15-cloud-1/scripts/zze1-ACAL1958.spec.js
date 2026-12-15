import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('ACAL1958', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  for (const id of [50, 51]) {
    R['err' + id] = await ouvrir(page, id, '?mode=guide'); await page.waitForTimeout(2000)
    await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
    await cap(page, 'ACAL1958-' + id + '-resultats')
    R['m' + id] = await page.evaluate(() => {
      const p = document.querySelector('[data-testid=cal-resultats-pied]'); if (!p) return null
      const bs = [...p.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.trim().slice(0, 50), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), dis: b.disabled } })
      const r = p.getBoundingClientRect()
      return { pied: { y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, bs, vh: innerHeight }
    })
    const b = page.getByTestId('cal-resultats-pied').getByRole('button').first()
    if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(2500); R['apres' + id] = await page.evaluate(() => document.querySelector('[data-testid=cal-pret-a-envoyer]') ? 'documents' : (location.search + ' ' + document.body.innerText.slice(0, 80))); await cap(page, 'ACAL1958-' + id + '-apres-clic') }
  }
  ecrire('ACAL1958', R)
})

import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1958r2', async ({ page, context }) => {
  test.setTimeout(240_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 31); await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(6000)
  const r = {}
  r.texte = (await page.getByTestId('cal-coque').innerText()).slice(0, 3000)
  r.btn = await page.evaluate(() => { const p = document.querySelector('[data-testid=cal-resultats-pied]'); return [...(p?.querySelectorAll('button,a') || [])].map(b => { const x = b.getBoundingClientRect(); return [b.innerText.trim(), Math.round(x.width), Math.round(x.height), b.disabled] }) })
  await cap(page, 'ACAL1958r2-31-incomplet')
  ecrire('ACAL1958r2-incomplet', r)
})

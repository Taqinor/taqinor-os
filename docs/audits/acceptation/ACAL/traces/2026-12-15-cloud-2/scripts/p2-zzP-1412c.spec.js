import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1412c', async ({ page }) => {
  test.setTimeout(300_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  r.err = await ouvrir(page, 10, '?mode=expert&onglet=documents'); await page.waitForTimeout(3000)
  const rep = page.waitForResponse((x) => x.request().method() === 'POST' && /devis/.test(x.url()), { timeout: 90000 }).catch(() => null)
  await page.getByTestId('cal-generer-devis').click()
  const x = await rep; r.post = x ? { url: x.url(), status: x.status(), body: (await x.text()).slice(0, 600) } : null
  await page.waitForTimeout(5000)
  await cap(page, 'ACAL1412_6_apres_generer')
  const rep2 = page.waitForResponse((x) => x.request().method() === 'POST' && /generer-devis/.test(x.url()), { timeout: 90000 }).catch(() => null)
  await page.getByRole('button', { name: /Confirmer et générer/ }).click(); const y = await rep2; r.post2 = y ? { status: y.status(), body: (await y.text()).slice(0, 700) } : null
  await page.waitForTimeout(5000); await cap(page, 'ACAL1412_7_devis_genere'); r.texte2 = await page.evaluate(() => document.querySelector('[data-testid=cal-bouton-devis]')?.innerText ?? null); r.lien2 = await page.evaluate(() => document.querySelector('[data-testid=cal-devis-lie-lien]')?.getAttribute('href') ?? null)
  r.texte = await page.evaluate(() => document.querySelector('[data-testid=cal-bouton-devis]')?.innerText ?? null)
  r.lien = await page.evaluate(() => document.querySelector('[data-testid=cal-devis-lie-lien]')?.getAttribute('href') ?? null)
  ecrire('ACAL1412c', r)
})

import { test } from '@playwright/test'
import { amorcer, carteRefusee, creerCal, cap, ecrire } from './_e1lib'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
test('423 état des boutons', async ({ page, context, request }) => {
  test.setTimeout(200_000)
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1c423c', null)
  await page.goto(`/devis-design/${c.lead}`)
  await page.locator('.rp9-host').first().waitFor({ timeout: 60000 }); await page.waitForTimeout(5000)
  const r = await page.evaluate(() => [...document.querySelectorAll('.rp9-host button, .rp9-host .rp9-chip')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => { const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.x + b.width / 2, Math.min(b.y + b.height / 2, innerHeight - 1)); return { t: e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20), dis: e.disabled || e.getAttribute('aria-disabled'), y: Math.round(b.y), couvertPar: t && t !== e && !e.contains(t) ? (t.id || t.className.toString().slice(0, 30)) : null } }))
  ecrire('ACAL423-etat', r)
})

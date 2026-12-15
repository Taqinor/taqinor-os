import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
const CLE = 'mismatch_fabricant_pct'
test('restaure', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  // restaurer
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  const lig = page.getByTestId(`calx69-ligne-${CLE}`); await lig.scrollIntoViewIfNeeded()
  await lig.locator(`[data-testid=calx69-valeur-${CLE}] input, [data-testid=calx69-valeur-${CLE}] select`).first().fill('2')
  await lig.locator(`[data-testid=calx69-source-${CLE}] select`).selectOption('texte')
  await lig.locator(`[data-testid=calx69-reference-${CLE}] input`).fill('Profil de départ — PVsyst, Array mismatch losses : « PVsyst considers a maximum default value of 2%, for classic strings length » — https://www.pvsyst.com/help/project-design/array-and-system-losses/array-mismatch-losses/index.html — lu le 2026-11-20 — valeur publiée, non mesurée')
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  R.restaure = await page.getByTestId('calx69-message').innerText().catch(() => null)
  R.err = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  ecrire('zze1-restaure', R)
})

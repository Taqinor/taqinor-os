import { test } from '@playwright/test'
import { amorcer, cap, ecrire } from './_e1lib'
test('T6 prep reglages', async ({ page }) => {
  test.setTimeout(250_000)
  await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  await page.goto('/calepinage/reglages/demarrage-rapide'); await page.waitForTimeout(3500)
  const ap = page.getByTestId('acal405-appliquer')
  r.boutonAvant = await ap.innerText().catch(() => null)
  if (await ap.count() && await ap.isEnabled()) { await ap.click(); await page.waitForTimeout(3500) }
  r.apres = await page.evaluate(() => document.body.innerText.slice(0, 600))
  await cap(page, 'zze1p4_T6prep_1_profil_depart')
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  for (const [cle, val] of [['mode_meteo', 'pluriannuel'], ['fenetre_annees', '2020-2020']]) {
    const lig = page.getByTestId('calx69-ligne-' + cle); await lig.scrollIntoViewIfNeeded()
    const champ = lig.locator('[data-testid=calx69-valeur-' + cle + '] input, [data-testid=calx69-valeur-' + cle + '] select').first()
    r[cle + '_champ'] = await champ.evaluate((e) => e.tagName + ':' + e.type + ':' + (e.value || '') + ':' + [...(e.options || [])].map(o => o.value).join('/'))
    if ((await champ.evaluate((e) => e.tagName)) === 'SELECT') await champ.selectOption(val); else await champ.fill(val)
    await lig.locator('[data-testid=calx69-source-' + cle + '] select').selectOption({ index: 1 })
    await lig.locator('[data-testid=calx69-reference-' + cle + '] input').fill('démonstration faux PVGIS')
    r[cle + '_apres'] = await lig.innerText()
  }
  await cap(page, 'zze1p4_T6prep_1_reglages_saisis')
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  r.message = await page.getByTestId('calx69-message').innerText().catch(() => null)
  r.erreurGenerale = await page.getByTestId('calx69-erreur-generale').innerText().catch(() => null)
  r.erreursChamps = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  await cap(page, 'zze1p4_T6prep_1_reglages_enregistres')
  ecrire('zze1p4_T6prep1', r)
})

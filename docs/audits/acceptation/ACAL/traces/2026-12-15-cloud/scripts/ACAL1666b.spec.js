import { test } from '@playwright/test'
import { cap, ecrire, ouvrir } from './_t1lib'
import { ouvrirBatterie, ouvrirOnglet } from './_t3lib'
test('ACAL1666b', async ({ page, request }) => {
  test.setTimeout(300_000)
  const { cal, posts } = await ouvrirBatterie(page, request, 'T3-1666b')
  const r = { cal }
  const f = (id, v) => page.locator('#' + id).fill(v)
  const st = page.locator('#acal167-strategie'); await st.scrollIntoViewIfNeeded()
  const opts = await page.locator('#acal167-strategie option').allInnerTexts()
  await st.selectOption({ label: opts.find((s) => /secours/i.test(s)) })
  await page.getByTestId('acal788-ajouter').click(); await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1'); await f('acal788-duree', '4')
  await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(2500)
  await st.selectOption({ label: opts.find((s) => /pointe/i.test(s)) }); await f('acal167-seuil_effacement_kw', '1.2')
  await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(2500)
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  await ouvrirOnglet(page, 1440)
  r.stratApresReload = await page.locator('#acal167-strategie').inputValue(); r.seuil = await page.locator('#acal167-seuil_effacement_kw').inputValue()
  await page.locator('#acal167-strategie').selectOption({ label: opts.find((s) => /secours/i.test(s)) }); await page.waitForTimeout(500)
  r.appareilsApresReload = await page.locator('[data-testid=acal788-appareil] input').evaluateAll((l) => l.map((i) => i.value))
  await page.getByTestId('acal788-secours').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1666_4_apres_rechargement_retour_secours')
  ecrire('ACAL1666b', r)
})

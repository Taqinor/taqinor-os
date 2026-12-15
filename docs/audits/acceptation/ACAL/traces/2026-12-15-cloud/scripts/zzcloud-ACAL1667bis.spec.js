import { test } from '@playwright/test'
import { cap, ecrire } from './_t1lib'
import { ouvrirBatterie } from './_t3lib'
test('ACAL1667bis', async ({ page, request }) => {
  test.setTimeout(400_000)
  const { cal, err } = await ouvrirBatterie(page, request, 'T3bis-1667', 1440, 1500)
  const R = { cal, err, cas: {} }
  const f = (id, v) => page.locator('#' + id).fill(v)
  const act = page.locator('#acal167-actif'); await act.scrollIntoViewIfNeeded()
  if ((await act.getAttribute('aria-checked')) !== 'true' && (await act.getAttribute('data-state')) !== 'checked') await act.click()
  await f('acal167-jours', '2'); await f('acal791-veille_pct', '30'); await f('acal791-entretien_pct', '20'); await f('acal791-arret_pct', '10')
  const g = page.locator('#acal803-actif'); await g.scrollIntoViewIfNeeded(); if (!(await g.isChecked())) await g.check()
  await f('acal803-puissance_kw', '5'); await f('acal803-soc_arret_pct', '80')
  const hm = page.locator('#acal803-heures_max_par_jour'); if (await hm.count()) await hm.fill('8')
  for (const [nom, dem] of [['40_ge_veille', '40'], ['20_lt_veille', '20']]) {
    await f('acal803-soc_demarrage_pct', dem)
    await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
    // cadrer : champ veille en haut du cadre, avertissements en bas
    await page.locator('#acal791-veille_pct').evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400)
    R.cas[nom] = await page.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), val: e.value ?? e.innerText } }
      return { veille: r('#acal791-veille_pct'), demarrage: r('#acal803-soc_demarrage_pct'), enregistrer: r('[data-testid=acal167-enregistrer]'), message: r('[data-testid=acal167-message]'), avert: [...document.querySelectorAll('[data-testid=acal167-avertissements]')].map((e) => ({ t: e.innerText, top: Math.round(e.getBoundingClientRect().top), bottom: Math.round(e.getBoundingClientRect().bottom) })), vh: innerHeight }
    })
    await cap(page, 'ACAL1667bis_' + nom)
  }
  ecrire('ACAL1667bis', { reprise_t3bis: R })
})

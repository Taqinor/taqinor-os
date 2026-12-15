import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise } from './_t7lib'
test('T7h 1939', async ({ page, context }) => {
  test.setTimeout(300_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3500)
  const mesure = () => page.evaluate(() => { const z = document.querySelector('[data-zone="avance"]'); const b = z?.getBoundingClientRect(); const sc = [...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 40), top: e.scrollTop })).slice(0, 4); return { zone: !!z, top: b?.top, bas: b?.bottom, h: innerHeight, vue: b ? b.top < innerHeight && b.bottom > 0 : null, ouvert: z?.open ?? null, scrolls: sc } })
  r.avant = await mesure(); await cap(page, 'T7_1939_1_avant')
  const btn = page.getByRole('button', { name: 'Voir les étapes' }); r.nBtn = await btn.count()
  r.phraseCompte = await page.getByText(/pertes? pas encore comptées?/).filter({ visible: true }).first().innerText().catch(() => null)
  await btn.first().scrollIntoViewIfNeeded(); await cap(page, 'T7_1939_2_bouton')
  await btn.first().click(); await page.waitForTimeout(2500)
  r.apres = await mesure(); await cap(page, 'T7_1939_3_apres_clic')
  reprise('ACAL1939-T6', 'reprise_t6ter', r); ecrire('T7h', r)
})

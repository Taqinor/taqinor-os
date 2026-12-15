import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
import { reprise } from './_t7lib'
test('ACAL1532b', async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500)
  r.seuilAvant = await page.locator('#rp9-seuil-acces').inputValue()
  await page.locator('#rp9-seuil-acces').fill('99'); await page.locator('#rp9-seuil-acces').press('Tab'); await page.waitForTimeout(4000)
  r.entete99 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  r.acces99 = await page.locator('#rp9-solar-access').innerText().then(t => t.split('\n').slice(0, 2).join(' | ')).catch(() => null)
  r.bouton = await page.getByRole('button', { name: 'Enregistrer le calepinage' }).count()
  await cap(page, 'ACAL1532_3_seuil99')
  if (r.bouton) { await page.getByRole('button', { name: 'Enregistrer le calepinage' }).first().click(); await page.waitForTimeout(4000) }
  await ouvrir(page, id); await page.waitForTimeout(2500)
  await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(3500)
  r.guide99 = await page.getByTestId('cal-panneau-etape').innerText().then(t => t.replace(/\n+/g, ' | ').slice(0, 900))
  r.ombre = await page.evaluate(() => document.body.innerText.match(/[^\n]*(à l.ombre|ombre de la cheminée)[^\n]*/g))
  await cap(page, 'ACAL1532_4_guide_seuil99')
  reprise('ACAL1532', 'seuil99', r)
})

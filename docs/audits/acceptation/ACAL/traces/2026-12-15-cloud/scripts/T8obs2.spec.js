import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('T8 obs2', async ({ page }) => {
  test.setTimeout(300_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500)
  const ob = page.locator('#rp9-obstacle'); await ob.scrollIntoViewIfNeeded(); await ob.click(); await page.waitForTimeout(500)
  const map = await page.locator('#rp9-map').boundingBox()
  await page.mouse.click(map.x + map.width / 2 - 20, map.y + map.height / 2 - 20); await page.waitForTimeout(1500)
  await page.locator('#rp9-obs-provenance').selectOption({ label: 'Relevé sur place' }); await page.waitForTimeout(500)
  await page.locator('#rp9-obs-height').fill('3'); await page.locator('#rp9-obs-height').press('Tab'); await page.waitForTimeout(3000)
  r.type = await page.locator('#rp9-obs-type').inputValue()
  r.access = await page.locator('#rp9-solar-access').innerText().catch(() => null)
  r.avantSeuil = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/[^\n]*(ombre|Ombre|Retirer|Garder)[^\n]*/g) || []).slice(0, 12))
  await cap(page, 'T8obs2_1_hauteur')
  await page.locator('#rp9-seuil-acces').fill('95'); await page.locator('#rp9-seuil-acces').press('Tab'); await page.waitForTimeout(4000)
  r.access2 = await page.locator('#rp9-solar-access').innerText().catch(() => null)
  r.apresSeuil = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/[^\n]*(ombre|Ombre|Retirer|Garder)[^\n]*/g) || []).slice(0, 12))
  r.entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  await cap(page, 'T8obs2_2_seuil')
  r.ids = await page.evaluate(() => [...document.querySelectorAll('[id*=shade],[id*=solar],[data-testid*=ombre]')].filter(e=>e.offsetParent).map(e => e.tagName + '#' + e.id + '|' + (e.dataset.testid||'') + '|' + (e.innerText||'').slice(0, 80)))
  await page.getByRole('button', { name: 'Enregistrer le calepinage' }).first().click(); await page.waitForTimeout(3500)
  r.statut = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  ecrire('T8obs2', r)
})

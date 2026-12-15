import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL1532', async ({ page }) => {
  test.setTimeout(400_000)
  const id = readFileSync(OUT + '/T8-cal-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const lireGuide = async (tag) => {
    await ouvrir(page, id); await page.waitForTimeout(2500)
    await page.getByTestId('cal-etape-panneaux').click(); await page.waitForTimeout(3500)
    r['guide_' + tag] = await page.getByTestId('cal-panneau-etape').innerText().then(t => t.replace(/\n+/g, ' | ').slice(0, 1800)).catch(() => null)
    r['alerte_' + tag] = await page.evaluate(() => [...document.querySelectorAll('[data-testid*=ombre],[data-testid*=ombrag],[role=alert]')].filter(e => e.offsetParent).map(e => (e.dataset.testid || '') + ' :: ' + e.innerText.replace(/\n+/g, ' | ').slice(0, 300)))
    await cap(page, 'ACAL1532_' + tag)
  }
  // l'obstacle (cheminée, relevé sur place, 3 m) a été posé et enregistré par l'écran à l'exécution précédente
  await lireGuide('1_sans_seuil')
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.locator('#rp9-seuil-acces').fill('95'); await page.locator('#rp9-seuil-acces').press('Tab'); await page.waitForTimeout(4000)
  r.avecSeuil = { entete: await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0]) }
  r.boutonEnregistrerVisible = await page.getByRole('button', { name: 'Enregistrer le calepinage' }).count()
  r.coqueApresSeuil = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  await cap(page, 'ACAL1532_1b_seuil_expert')
  if (r.boutonEnregistrerVisible) { await page.getByRole('button', { name: 'Enregistrer le calepinage' }).first().click(); await page.waitForTimeout(4000) }
  r.statut2 = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
  await lireGuide('2_seuil95')
  ecrire('ACAL1532', r)
})

import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
import { attendreFin } from './_t7lib'
test('ACAL2034', async ({ page }) => {
  test.setTimeout(580_000)
  const id = readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  const rail = (n) => page.getByTestId('cal-rail-etapes').getByText(n, { exact: true }).click()
  const grep = (t) => (t.match(/[^\n]*(ombr|Ombr|Année 1|année 1|kWh)[^\n]*/g) || []).map(s => s.slice(0, 260)).slice(0, 25)
  const enregistrer = async () => { const b = page.getByRole('button', { name: 'Enregistrer le calepinage' }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(4000) } return page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0]) }
  const poser = async (x, y) => {
    await rail('Panneaux'); await page.waitForTimeout(1200)
    const ob = page.locator('#rp9-obstacle'); await ob.scrollIntoViewIfNeeded(); await ob.click(); await page.waitForTimeout(500)
    await page.mouse.click(x, y); await page.waitForTimeout(1500)
    await page.locator('#rp9-obs-type').selectOption({ label: 'Cheminée' })
    await page.locator('#rp9-obs-provenance').selectOption({ label: 'Relevé sur place' })
    await page.locator('#rp9-obs-height').fill('8'); await page.locator('#rp9-obs-height').press('Tab'); await page.waitForTimeout(3000)
  }
  const simuler = async (tag) => {
    await rail('Résultats'); await page.waitForTimeout(1500)
    await page.getByTestId('cal-onglet-production').click().catch(() => {}); await page.waitForTimeout(1500)
    const b = page.getByRole('button', { name: /Relancer la simulation|Recalculer|Lancer la simulation/ }).first()
    r[tag + '_bouton'] = await b.innerText().catch(() => null)
    await b.click().catch(() => {}); await attendreFin(page)
    const el = page.locator('[data-testid=cal-panneau-etape]'); const t = await el.innerText()
    r[tag + '_resultats'] = grep(t); r[tag + '_brut'] = t.replace(/\n+/g, ' | ').slice(0, 2500)
    await cap(page, 'ACAL2034_' + tag + '_resultats')
  }
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  // A : obstacle haut au nord-est, loin des 4 panneaux (haut-gauche)
  await poser(622, 565)
  r.A_entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  r.A_acces = await page.locator('#rp9-solar-access').innerText().then(t => t.split('\n').slice(0, 2).join(' | ')).catch(() => null)
  await cap(page, 'ACAL2034_A0_pose')
  r.A_statut = await enregistrer()
  await simuler('A')
  // recharge : chiffres relus
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await rail('Résultats'); await page.waitForTimeout(2000); await page.getByTestId('cal-onglet-production').click().catch(() => {}); await page.waitForTimeout(1500)
  r.A_relu = grep(await page.locator('[data-testid=cal-panneau-etape]').innerText())
  // B : on retire l'obstacle (sélection puis suppression) et on le pose devant (au sud) des panneaux
  await rail('Panneaux'); await page.waitForTimeout(1200)
  await page.mouse.click(622, 565); await page.waitForTimeout(1200)
  r.B_supprimable = await page.locator('#rp9-obs-delete').isVisible().catch(() => false)
  if (r.B_supprimable) { await page.locator('#rp9-obs-delete').click(); await page.waitForTimeout(1500) }
  await poser(520, 625)
  r.B_entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/\d+ panneaux · [^\n]*/) || [''])[0])
  r.B_acces = await page.locator('#rp9-solar-access').innerText().then(t => t.split('\n').slice(0, 2).join(' | ')).catch(() => null)
  await cap(page, 'ACAL2034_B0_pose')
  r.B_statut = await enregistrer()
  await simuler('B')
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await rail('Résultats'); await page.waitForTimeout(2000); await page.getByTestId('cal-onglet-production').click().catch(() => {}); await page.waitForTimeout(1500)
  r.B_relu = grep(await page.locator('[data-testid=cal-panneau-etape]').innerText())
  ecrire('ACAL2034', r)
})

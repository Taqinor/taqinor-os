import { test } from '@playwright/test'
import { cap, ecrire } from './_t1lib'
import { ouvrirBatterie, ouvrirOnglet, mesurer } from './_t3lib'
test('ACAL1644', async ({ page, request }) => {
  test.setTimeout(500_000)
  const { cal, posts, err } = await ouvrirBatterie(page, request, 'T3-1644')
  const r = { cal, err, posts }
  const f = (id, v) => page.locator('#' + id).fill(v)
  const dispo = await page.locator('#acal167-strategie').count(); r.strategieSelect = dispo
  await page.locator('#acal167-strategie').scrollIntoViewIfNeeded()
  r.strategies = await page.locator('#acal167-strategie option').allInnerTexts()
  await cap(page, 'ACAL1644_0_onglet_batterie')
  await page.locator('#acal167-strategie').selectOption({ label: r.strategies.find((s) => /secours/i.test(s)) }); await page.waitForTimeout(500)
  await page.getByTestId('acal788-ajouter').click(); await page.getByTestId('acal788-ajouter').click()
  await f('acal788-0-nom', 'Frigo'); await f('acal788-0-puissance_continue_kw', '0.15'); await f('acal788-0-puissance_pointe_kw', '0.6'); await f('acal788-0-quantite', '1')
  await f('acal788-1-nom', 'Lumières'); await f('acal788-1-puissance_continue_kw', '0.2'); await f('acal788-1-puissance_pointe_kw', '0.2'); await f('acal788-1-quantite', '5')
  await f('acal788-duree', '4')
  r.mesureSecours1440 = await mesurer(page)
  await page.getByTestId('acal788-secours').scrollIntoViewIfNeeded(); await cap(page, 'ACAL1644_1_secours_1440')
  // -1 sur la puissance de l'appareil 1
  await f('acal788-0-puissance_continue_kw', '-1')
  await page.getByTestId('acal167-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
  r.refusMoins1 = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=acal167-bandeau],[data-testid$=-erreur],[role=alert]')].map((e) => ({ id: e.getAttribute('data-testid'), t: e.innerText.slice(0, 250) })))
  r.toast = await page.locator('[role=status], [data-sonner-toast], .toast').allInnerTexts()
  await page.getByTestId('acal788-0-puissance_continue_kw-erreur').scrollIntoViewIfNeeded().catch(() => {}); await cap(page, 'ACAL1644_2_refus_moins1')
  await f('acal788-0-puissance_continue_kw', '0.15')
  // Décalage horaire 10 -> 14 à 80 %
  await page.locator('#acal167-strategie').scrollIntoViewIfNeeded()
  await page.locator('#acal167-strategie').selectOption({ label: r.strategies.find((s) => /calage/i.test(s)) }); await page.waitForTimeout(600)
  await page.getByTestId('acal792-ajouter-charge').click()
  await f('acal792-charge-0-debut', '10'); await f('acal792-charge-0-fin', '14'); await f('acal792-charge-0-soc', '80')
  r.mesureFenetre1440 = await mesurer(page)
  await page.getByTestId('acal792-fenetres').scrollIntoViewIfNeeded(); await cap(page, 'ACAL1644_3_fenetre_1440')
  // refus nommé : deuxième fenêtre de charge qui chevauche
  await page.getByTestId('acal792-ajouter-charge').click()
  await f('acal792-charge-1-debut', '12'); await f('acal792-charge-1-fin', '16'); await f('acal792-charge-1-soc', '80')
  await page.getByTestId('acal167-enregistrer').click(); await page.waitForTimeout(3000)
  r.refusFenetre = await page.evaluate(() => [...document.querySelectorAll('[role=alert]')].map((e) => e.innerText.slice(0, 250)))
  await cap(page, 'ACAL1644_4_refus_fenetre')
  r.posts = posts.filter((p) => p.m !== 'GET').map((p) => ({ url: p.url, body: (p.body || '').slice(0, 900) }))
  // hors réseau : cases
  await page.locator('#acal167-actif').scrollIntoViewIfNeeded()
  r.caseHorsReseau = await page.evaluate(() => { const c = document.querySelector('#acal167-actif'); const r = c.getBoundingClientRect(); const l = c.closest('label')?.getBoundingClientRect(); return { cb: { w: r.width, h: r.height }, label: l && { w: l.width, h: l.height } } })
  await page.locator('#acal167-actif').click(); await page.waitForTimeout(600)
  r.mesureHR = await mesurer(page)
  await page.locator('#acal803-actif').scrollIntoViewIfNeeded().catch(() => {})
  r.caseGroupe = await page.evaluate(() => { const c = document.querySelector('#acal803-actif'); if (!c) return null; const r = c.getBoundingClientRect(); const l = c.closest('label')?.getBoundingClientRect(); return { cb: { w: r.width, h: r.height }, label: l && { w: l.width, h: l.height } } })
  await cap(page, 'ACAL1644_5_hors_reseau_1440')
  ecrire('ACAL1644', r)
})

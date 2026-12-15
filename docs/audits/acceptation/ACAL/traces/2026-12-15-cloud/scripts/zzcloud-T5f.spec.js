import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
const COPIE = Number(process.env.COPIE || 189)
test('T5f', async ({ page, context }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { copie: COPIE }
  r.err = await ouvrir(page, COPIE)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  const annonce = page.getByText(/est un hybride : le devis sera/).first()
  r.annonceVisible = await annonce.count()
  await annonce.scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
  r.annonceTexte = await annonce.evaluate(e => e.closest('[data-testid]')?.dataset.testid + ' :: ' + e.innerText.slice(0, 400))
  await cap(page, 'ACAL2053_2_annonce_avant_generer')
  r.boutonsDevis = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="cal-generer-devis"],[data-testid*="devis"]')].filter(e => e.offsetParent).map(e => e.dataset.testid + ':' + e.innerText.trim().slice(0, 50)))
  r.libelleOption = await page.evaluate(() => [...document.querySelectorAll('button,label,[role=radio]')].filter(e => e.offsetParent && /avec batterie|sans batterie/i.test(e.innerText)).map(e => e.innerText.trim().slice(0, 80)))
  // générer
  await page.getByTestId('cal-generer-devis').scrollIntoViewIfNeeded(); await cap(page, 'ACAL2053_3_bouton_generer')
  await page.getByTestId('cal-generer-devis').click(); await page.waitForTimeout(8000)
  const lien = page.locator('a[href^="/ventes/devis/"]').first()
  const href = await lien.getAttribute('href'); r.devisHref = href
  await page.goto(href); await page.waitForTimeout(4000)
  r.devisTexte = await page.evaluate(() => document.body.innerText.match(/.{0,100}(batterie|Batterie).{0,120}/g)?.slice(0, 8) ?? null)
  await cap(page, 'ACAL2053_4_devis_genere')
  // rouvrir la copie
  await page.goto(`/calepinage/${COPIE}`); await page.waitForTimeout(6000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  r.annonceApresGeneration = await page.getByText(/est un hybride : le devis sera/).count()
  r.bandeauxDevis = await page.evaluate(() => document.body.innerText.match(/.{0,100}(avec batterie).{0,120}/gi)?.slice(0, 5) ?? null)
  await cap(page, 'ACAL2053_5_rouverte')
  ecrire('ACAL2053', r)
})

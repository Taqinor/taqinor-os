import { test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
const RE = /1,35|1,50|Passer outre|capacité publiée|Non jugé|Rapport de puissance|ratio|fourchette|fiche ne publie|dc_max/i
const lignes = (t) => [...new Set(t.split('\n').map(s => s.trim()).filter(l => RE.test(l)))].slice(0, 25)
test('1954d', async ({ page }) => {
  test.setTimeout(580_000)
  const id = readFileSync('/home/user/sortie/p1/P7-1954-id.txt','utf8').trim()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }; r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(1500)
  const rail = (n) => page.getByTestId('cal-rail-etapes').getByText(n, { exact: true })
  const cas = [['A_deye20hyb', 'Onduleur hybride Deye 20kW Triphasé (Deye) · En stock'], ['B_deye15hyb', 'Onduleur hybride Deye 15kW Triphasé (Deye) · En stock']]
  for (const [k, lib] of cas) {
    await rail('Électrique').click(); await page.waitForTimeout(1200)
    await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(1200)
    const s = page.locator('#acal149-champ-onduleur_produit'); await s.scrollIntoViewIfNeeded()
    await s.selectOption({ label: lib }); await page.waitForTimeout(1500)
    await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); r[k] = {}; const t0 = Date.now()
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(4000); if (!/Calcul de la conception du lead en cours/.test(await page.evaluate(() => document.body.innerText))) break }
    r[k].attenteS = Math.round((Date.now() - t0) / 1000)
    await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(3000)
    r[k].entete = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/(\d+|Aucun) panneaux?[^\n]*/g) || []).slice(0, 1))
    Object.assign(r[k], { statut: await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0]) })
    for (const [t, tn] of [['verdict-electrique', 'verdict'], ['raccordement', 'racc']]) {
      await rail('Électrique').click(); await page.waitForTimeout(800)
      await page.getByTestId('cal-onglet-' + t).click(); await page.waitForTimeout(2500)
      r[k][tn] = lignes(await page.evaluate(() => document.body.innerText))
      await cap(page, 'ACAL1954d_' + k + '_' + tn)
    }
    await rail('Documents').click(); await page.waitForTimeout(1200)
    await page.getByTestId('cal-onglet-documents').click().catch(() => {}); await page.waitForTimeout(3500)
    r[k].pret = lignes(await page.evaluate(() => (document.body.innerText.match(/Prêt à envoyer[\s\S]{0,2500}/) || [''])[0]))
    await page.getByText('Prêt à envoyer').first().scrollIntoViewIfNeeded().catch(() => {})
    await cap(page, 'ACAL1954d_' + k + '_pret')
  }
  ecrire('1954d', r)
})

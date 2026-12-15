import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('doc1', async ({ page }) => {
  test.setTimeout(200_000)
  const r = {}
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, '15', '?mode=expert'); await page.waitForTimeout(2000)
  const cartes = async (t) => page.evaluate(() => { const o = {}; document.querySelectorAll('[data-testid^="cal-doc-"]').forEach(e => { const id = e.getAttribute('data-testid'); if (/rapport|note_calcul/i.test(id)) o[id] = (e.disabled === undefined ? '' : 'disabled=' + e.disabled + ' ') + (e.closest('li,article,section')?.innerText || e.innerText).slice(0, 350) }); return o })
  if (process.env.MODIF) {
    await page.getByTestId('cal-rail-etapes').getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
    await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(2000)
    await page.locator('#acal149-champ-onduleur_produit').selectOption({ label: 'Onduleur hybride Deye 5kW Monophasé (Deye) · En stock' }); await page.waitForTimeout(2000)
    await page.getByTestId('acal149-enregistrer').click(); await page.waitForTimeout(3000)
    await page.getByTestId('cal-enregistrer-calepinage').getByRole('button').first().click().catch(() => {}); await page.waitForTimeout(2500)
  }
  await page.getByTestId('cal-rail-etapes').getByRole('button', { name: /Documents/ }).click(); await page.waitForTimeout(4000)
  r.cartes = await cartes()
  r.txt = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(Rapport d.étude|simulation périmée|Note de calcul)[^\n]*/g) || []))
  await page.getByTestId('cal-panneau-etape-corps').first().evaluate(e => e.scrollTo(0, 99999)).catch(() => {})
  await cap(page, process.env.TAG || 'ACAL1702_docs')
  ecrire(process.env.TAG || 'doc1', r)
})

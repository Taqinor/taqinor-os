import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
const ph = process.env.PHASE || 'avant'
test('1702b '+ph, async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, '18', '?mode=expert'); await page.waitForTimeout(2000)
  const rail = page.getByTestId('cal-rail-etapes')
  if (ph === 'avant') {
    await rail.getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(2500)
    await page.getByTestId('cal-onglet-materiel-electrique').click(); await page.waitForTimeout(2000)
    const sel = page.locator('#acal149-champ-onduleur_produit')
    r.cur = await sel.inputValue()
    await sel.selectOption(r.cur === '16' ? '26' : '16'); await page.waitForTimeout(2000)
    await cap(page, 'ACAL1702r_b_materiel_change')
    await page.getByTestId('acal149-enregistrer').click(); await page.waitForTimeout(3500)
    r.msg = await page.locator('[data-testid^=acal149-]').evaluateAll(e=>e.map(x=>x.getAttribute('data-testid')+': '+x.innerText.slice(0,120)).filter(x=>/message|erreur|enregistr/i.test(x)))
    r.head = await page.locator('header').first().innerText().catch(()=>null)
  }
  const docs = async (tag) => {
    await rail.getByRole('button', { name: /Documents/ }).click(); await page.waitForTimeout(4000)
    const c = page.getByTestId('cal-doc-sortie-rapport_etude')
    await c.scrollIntoViewIfNeeded()
    await c.screenshot({ path: OUT + `/captures/ACAL1702r_c_${tag}_carte_rapport.png` })
    r[tag] = { carte: await c.innerText(), disabled: await page.getByTestId('cal-doc-bouton-rapport_etude').isDisabled() }
    const n = page.getByTestId('cal-doc-sorties-carte-note_calcul_pdf')
    if (await n.count()) { await n.scrollIntoViewIfNeeded(); await n.screenshot({ path: OUT + `/captures/ACAL1702r_c_${tag}_carte_note.png` }) }
    await cap(page, `ACAL1702r_c_${tag}_page`)
  }
  await docs('avant')
  await rail.getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1702r_c_resultats_avant_relance')
  const rec = page.getByRole('button', { name: /Relancer la simulation/ }); r.btn = await rec.count()
  r.resTxt = (await page.locator('body').innerText()).split('\n').filter(l => /périmée|à refaire|Relancer/i.test(l))
  if (r.btn) { await rec.first().click(); await page.waitForTimeout(100000) }
  await cap(page, 'ACAL1702r_c_resultats_apres_relance')
  await docs('apres')
  if (!r.apres.disabled) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 150000 }), page.getByTestId('cal-doc-bouton-rapport_etude').click()])
    await dl.saveAs(OUT + '/ACAL1702r_rapport.pdf'); r.pdf = dl.suggestedFilename()
  }
  ecrire('ACAL1702r_c', r)
})

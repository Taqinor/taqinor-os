import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_t1lib'
import { id161, reprise, capCadree, attendreFin, corps } from './_t7lib'
test('T7d 1634', async ({ page }) => {
  test.setTimeout(500_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, e: {}, etat: "état préparé par le shell : FicheTechnique stock pk=86 (Jinko 710W) degradation_annuelle_pct=0.45, degradation_annee1_pct=1.0 (valeurs d'origine NULL/NULL, remises ensuite)" }
  await page.goto('/calepinage/reglages'); await page.waitForTimeout(4000)
  for (const [cle, val] of [['modele_degradation', 'lineaire'], ['annees_exploitation', '25']]) {
    const lig = page.getByTestId('calx69-ligne-' + cle); r.e[cle + '_ligne'] = await lig.count()
    await lig.scrollIntoViewIfNeeded()
    const champ = lig.locator('[data-testid=calx69-valeur-' + cle + '] input, [data-testid=calx69-valeur-' + cle + '] select').first()
    r.e[cle + '_champ'] = await champ.evaluate((e) => e.tagName + ':' + e.type + ':' + (e.value || '') + ':' + [...(e.options || [])].map(o => o.value).join('/'))
    if ((await champ.evaluate((e) => e.tagName)) === 'SELECT') await champ.selectOption(val); else await champ.fill(val)
    await lig.locator('[data-testid=calx69-source-' + cle + '] select').selectOption({ index: 1 })
    await lig.locator('[data-testid=calx69-reference-' + cle + '] input').fill('démonstration')
    await capCadree(page, lig, 'T7_1634_1_reglage_' + cle)
  }
  await page.getByTestId('calx69-enregistrer').scrollIntoViewIfNeeded(); await page.getByTestId('calx69-enregistrer').click(); await page.waitForTimeout(3500)
  r.e.message = await page.getByTestId('calx69-message').innerText().catch(() => null)
  r.e.erreurs = await page.locator('[data-testid^=calx69-erreur-]').allInnerTexts()
  await cap(page, 'T7_1634_2_enregistre')
  r.err = await ouvrir(page, id, '?onglet=production&mode=expert'); await page.waitForTimeout(3500)
  const b = page.getByRole('button', { name: /^(Recalculer|Relancer)/ }).first(); r.e.bouton = await b.count()
  await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page)
  const l = page.getByTestId('acal710-ligne'); r.e.ligne = await l.innerText().catch(() => null)
  r.e.derniere = await page.getByTestId('acal710-derniere').allInnerTexts()
  r.e.motif = await page.getByTestId('acal710-motif').allInnerTexts()
  await capCadree(page, l, 'T7_1634_3_ligne')
  reprise('ACAL1634-T6', 'reprise_t7', r); ecrire('T7d', r)
})

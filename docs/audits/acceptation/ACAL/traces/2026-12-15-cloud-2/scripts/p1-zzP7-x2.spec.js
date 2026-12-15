import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('x2', async ({ page }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}
  r.err = await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(2000)
  for (const [n,tab] of [['Électrique','cal-onglet-equipements-electriques'],['Électrique','cal-onglet-verdict-electrique'],['Résultats','cal-onglet-consommation-mesuree'],['Documents','cal-onglet-documents']]) {
    await page.getByTestId('cal-rail-etapes').getByText(n,{exact:true}).click(); await page.waitForTimeout(1500)
    await page.getByTestId(tab).click(); await page.waitForTimeout(2500)
    r[tab] = await page.evaluate(()=>{const t=document.body.innerText; const i=t.search(/Équipements électriques|Verdict électrique|Production\n|Consommation|Prêt à envoyer/); return {pan:(document.querySelector('[data-testid=cal-panneau-etape]')?.innerText||'').slice(0,3000), pret:(t.match(/Prêt à envoyer[\s\S]{0,1500}/)||[''])[0]}})
    await cap(page,'x2_'+tab)
  }
  ecrire('x2', r)
})

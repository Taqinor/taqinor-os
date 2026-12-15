import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire } from './_e2lib'
import { ouvrirOnglet } from './_t3lib'
test('1531a', async ({ page, request }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 12, H: 8, n: 8, neededPanels: 8, roofType:'pitched', pitchDeg:20 })
  const cal = await creerCal(request, 'P5-1531', (ex) => { const d = f(ex); delete d.poseSurfaces
    d.modules=[{id:'produit-32',pmaxWc:710,source:'fiche produit',libelle:'Panneau Jinko 710W',produitId:32,largeurMm:1303,longueurMm:2384,epaisseurMm:35,poidsKg:37.9}]
    for (const z of d.zones||[]) if (z.geometry) z.geometry.moduleId='produit-32'
    return d }, { facture_hiver: '900', facture_ete: '600' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(3000)
  const o = await ouvrirOnglet(page, 'Fixation').catch(e=>String(e).slice(0,200))
  await page.waitForTimeout(3000)
  await cap(page,'ACAL1531_1_fixation')
  const txt=(await page.evaluate(()=>document.body.innerText)).split('\n').filter(l=>/Rail|serrage|fixation|Appliquer|Système|système/i.test(l))
  ecrire('ACAL1531a',{cal,err,o,txt})
})

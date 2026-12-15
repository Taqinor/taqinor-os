import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1342a', async ({ page }) => {
  test.setTimeout(300_000)
  const r={}; const errs=[]; page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,150))})
  page.on('response',s=>{ if(/controle|pret|readiness|verif/i.test(s.url())) (r.reqs??=[]).push([s.url().slice(-80),s.status()]) })
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const id of [26,2]) {
    await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(3000)
    await page.getByTestId('cal-etape-electrique').click(); await page.waitForTimeout(3000)
    await cap(page,`ACAL1342_${id}_1_electrique`)
    const t=Date.now()
    await page.getByTestId('cal-etape-documents').click()
    await page.getByText('Prêt à envoyer ?').first().waitFor({timeout:60000})
    r['liste_ms_'+id]=Date.now()-t
    await page.waitForTimeout(500)
    r['lenteur_'+id]=await page.getByText('prend plus de temps que prévu').count()
    r['texte_'+id]=(await page.getByTestId('cal-documents-synthese').innerText().catch(()=>'')).slice(0,100)
    await cap(page,`ACAL1342_${id}_2_documents`)
  }
  r.errs=errs; ecrire('ACAL1342a', r)
})

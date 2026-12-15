import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1322b', async ({ page }) => {
  test.setTimeout(600_000)
  const errs=[]; page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))})
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const r={}
  // remettre rapport
  const t0=Date.now()
  await page.getByTestId('cal-doc-remettre-rapport_etude').scrollIntoViewIfNeeded()
  await page.getByTestId('cal-doc-remettre-rapport_etude').click()
  await page.waitForTimeout(8000)
  r.remettre_ms=Date.now()-t0
  r.apres_remise=await page.getByTestId('cal-doc-sortie-rapport_etude').innerText()
  await cap(page,'ACAL1322_2_rapport_remis')
  // pack
  const b=page.getByTestId('cal-doc-bouton-pack_technique'); await b.scrollIntoViewIfNeeded()
  const t1=Date.now()
  const dl=page.waitForEvent('download',{timeout:240000}).catch(e=>null)
  await b.click()
  await page.waitForTimeout(1500); await cap(page,'ACAL1322_3_pendant')
  const d=await dl; r.pack_ms=Date.now()-t1
  if(d){ r.fichier=d.suggestedFilename(); await d.saveAs('/home/user/sortie/p2/ACAL1322_pack.pdf') }
  await page.waitForTimeout(1000)
  r.toasts=await page.evaluate(()=>[...document.querySelectorAll('[role=status],[role=alert],[class*=toast]')].map(e=>e.innerText.slice(0,200)))
  await cap(page,'ACAL1322_4_apres')
  r.carte=await page.getByTestId('cal-doc-sorties-carte-pack_technique').innerText()
  r.errs=errs
  ecrire('ACAL1322b', r)
})

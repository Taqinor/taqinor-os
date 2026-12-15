import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e2lib'
test('1322c', async ({ page }) => {
  test.setTimeout(500_000)
  const r={reqs:[]}; const st={}
  page.on('request',q=>{ if(/pack|dossier|ged/i.test(q.url())) st[q.url()+q.method()]=Date.now() })
  page.on('response',s=>{ const q=s.request(); const k=q.url()+q.method(); if(st[k]) r.reqs.push([q.method(),q.url().slice(-90),s.status(),Date.now()-st[k]]) })
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 2, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const b=page.getByTestId('cal-doc-bouton-pack_technique'); await b.scrollIntoViewIfNeeded()
  const t1=Date.now(); await b.click()
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid=cal-doc-bouton-pack_technique]');return e&&!e.disabled&&!e.querySelector('[class*=spin]')&&/Composer/.test(e.innerText)&&!e.getAttribute('aria-busy')},null,{timeout:200000}).catch(()=>{})
  r.bouton_libre_ms=Date.now()-t1
  await page.waitForTimeout(2000)
  r.toasts=await page.evaluate(()=>[...document.querySelectorAll('[role=status],[role=alert]')].map(e=>e.innerText.slice(0,200)).filter(x=>x))
  await cap(page,'ACAL1322_5_replay')
  ecrire('ACAL1322c', r)
})

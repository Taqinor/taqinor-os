import { test } from '@playwright/test'
import { carteRefusee, amorcer, cap, ecrire } from './_e2lib'
test('1343a', async ({ page }) => {
  test.setTimeout(200_000)
  const r={reqs:[]}; const st={}; const errs=[]
  page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,150))})
  page.on('requestfinished',async q=>{ if(q.url().includes('/calepinage/calepinages')){ const t=q.timing(); (r.reqs??=[]).push([q.url().slice(-80),Math.round(t.responseEnd)]) } })
  page.on('request',q=>{ if(/calepinages\/?\?.*page_size|page_size=300/.test(q.url())) st[q.url()]=Date.now() })
  page.on('response',async s=>{ const u=s.url(); if(st[u]){ let n=null; try{const j=await s.json(); n=Array.isArray(j)?j.length:(j.count??j.results?.length)}catch{} r.reqs.push([u.slice(-70),s.status(),Date.now()-st[u],n]) } })
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const t=Date.now()
  await page.goto('http://localhost:4174/calepinage')
  await page.waitForLoadState('networkidle')
  r.reseau_inactif_ms=Date.now()-t
  await page.waitForTimeout(1500)
  await cap(page,'ACAL1343_1_liste')
  r.texte=(await page.locator('main').innerText()).slice(0,1500)
  r.lignes=await page.locator('tbody tr, [data-testid*=ligne], [data-testid*=carte-cal]').count()
  r.errs=errs; ecrire('ACAL1343a', r)
})

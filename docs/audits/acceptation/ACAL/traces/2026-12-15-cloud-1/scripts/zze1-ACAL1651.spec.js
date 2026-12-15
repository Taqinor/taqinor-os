import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT } from './_e1lib'
test('1651', async ({ page, context, request }) => {
  test.setTimeout(450_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await carteRefusee(context); await amorcer(page)
  const c = await creerCal(request, 'E1-1651', null)
  const R = { id: c.id, etapes: [], reseau: [], console: [] }
  await ouvrir(page, c.id, '?mode=guide'); await page.waitForTimeout(2500)
  page.on('response', (r) => { const u = r.url(); if (/127\.0\.0\.1:8001|localhost:4174\/api|\/calepinage\//.test(u) && !/maptiler/.test(u)) R.reseau.push([r.request().method(), r.status(), u.replace(/^.*\/api/, '').slice(0, 110)]) })
  page.on('console', (m) => { if (m.type() === 'error') R.console.push(m.text().slice(0, 200) + ' @' + (m.location().url || '').slice(0, 90)) })
  const etat = async (nom) => { R.etapes.push({ nom, texte: (await page.locator('[data-testid=cal-panneau-etape]').innerText().catch(() => '')).slice(0, 600), statut: await page.locator('#rp9-status').innerText().catch(() => '') }); await cap(page, `ACAL1651-${nom}`) }
  await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(3000)
  await etat('1-toit-neuf')
  await page.getByRole('button', { name: /^2 pans$/ }).first().click().catch(() => {}); await page.waitForTimeout(2500)
  await etat('2-forme')
  const ins=page.locator('[data-testid=cal-panneau-etape] input:visible')
  const n=await ins.count(); R.nInputs=n
  await ins.nth(0).fill('12'); await ins.nth(1).fill('8')
  await page.getByRole('button',{name:/Créer le toit/}).click(); await page.waitForTimeout(2500)
  await etat('3-toit-cree')
  await page.getByRole('button',{name:/Poser les panneaux/}).click(); await page.waitForTimeout(3000)
  await etat('4-panneaux')
  const ap=page.getByRole('button',{name:/Remplir|Poser .*automatique|Placer/}).first()
  R.autoBtn=await ap.count()
  if(R.autoBtn) { await ap.click(); await page.waitForTimeout(3000) }
  await etat('5-panneaux-poses')
  R.reseau.length=0; R.console.length=0
  await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(4000)
  R.etatEnreg=await page.getByTestId('cal-etat-enregistrement').innerText().catch(()=>'')
  R.reseauEnreg=[...R.reseau]; R.consoleEnreg=[...R.console]
  await cap(page,'ACAL1651-6-apres-enregistrer')
  await page.getByTestId('cal-rail-etapes').getByText('Résultats').click(); await page.waitForTimeout(3000)
  await etat('7-resultats')
  const b=page.getByTestId('cal-resultats-pied'); R.pied=await b.innerText().catch(()=>'')
  R.btn=await b.getByRole('button').evaluateAll(l=>l.map(e=>{const r=e.getBoundingClientRect();return [e.innerText,r.width,r.height]})).catch(()=>[])
  R.simuler=R.reseau.filter(x=>/simuler/.test(x[2]))
  R.err4=R.reseau.filter(x=>x[1]>=400)
  writeFileSync(`${OUT}/ACAL1651.json`, JSON.stringify(R, null, 2))
})

import { test } from '@playwright/test'
import { writeFileSync, readFileSync } from 'fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, rect, CAL, OUT } from './_t1lib'
test('ACAL1330 bis', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const { id } = await creerCal(request, 'T2b-1330', ((f) => (ex) => { const d = f(ex); delete d.poseSurfaces; return d })(rect({ W: 22, H: 30, n: 60 })))
  const reqs = []
  page.on('response', async (res) => { const rq = res.request(); const u = rq.url(); if (!/calepinage|roof|layout/i.test(u)) return; let corps = ''; if (res.status() >= 400 || rq.method() !== 'GET') { try { corps = (await res.text()).slice(0, 300) } catch {} } reqs.push({ t: Date.now(), m: rq.method(), s: res.status(), u: u.replace(/^https?:\/\/[^/]+/, ''), corps }) })
  const doc = async () => { const l = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json(); return { n: l.roof_layout?.zones?.[0]?.geometry?.panels?.length, ver: l.empreinte_document } }
  const r = { id, theme: 'clair' }
  r.avant = await doc()
  await page.setViewportSize({ width: 1440, height: 900 })
  const mark = () => reqs.length
  r.err = await ouvrir(page, id); await page.waitForTimeout(3000)
  r.ouvertureReqs = reqs.slice(); const m1 = reqs.length
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3500)
  r.rechargementReqs = reqs.slice(m1)
  r.ecrituresSansGeste = reqs.filter(x => x.m !== 'GET')
  r.apresOuverture = await doc()
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1330bis_1_expert_panneaux')
  r.entete = await page.evaluate(() => document.querySelector('header,[data-testid=cal-barre-projet]')?.innerText)
  const bar = () => page.locator('[data-testid=cal-barre-projet]').innerText()
  r.enteteAvant = await bar()
  const moins = page.getByRole('button', { name: 'Un de moins' }).first()
  await moins.scrollIntoViewIfNeeded(); await cap(page, 'ACAL1330bis_2_avant_un_de_moins')
  const m2 = reqs.length
  await moins.click(); await page.waitForTimeout(1500)
  r.enteteApresClic = await bar()
  r.reqsApresClic = reqs.slice(m2).filter(x => x.m !== 'GET')
  r.docApresClic = await doc()
  await cap(page, 'ACAL1330bis_3_apres_un_de_moins')
  const en = page.getByTestId('cal-enregistrer-calepinage')
  r.boutonEnregistrer = { n: await en.count(), txt: await en.first().innerText().catch(() => null), dis: await en.first().isDisabled().catch(() => null) }
  if (r.boutonEnregistrer.n) { await en.first().click(); await page.waitForTimeout(3000) }
  r.enteteApresEnreg = await bar()
  r.reqsEcriture = reqs.slice(m2).filter(x => x.m !== 'GET')
  r.docApresEnreg = await doc()
  await cap(page, 'ACAL1330bis_4_apres_enregistrer')
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  r.enteteRouvert = await bar(); r.docRouvert = await doc()
  const prev = (() => { try { return JSON.parse(readFileSync(`${OUT}/ACAL1330.json`, 'utf8')) } catch { return {} } })()
  prev.reprise = { theme: 'clair', ...r }
  writeFileSync(`${OUT}/ACAL1330.json`, JSON.stringify(prev, null, 2))
})

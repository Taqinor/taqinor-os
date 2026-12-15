import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
const snip = (t, re, n = 300) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 80), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL1638', async ({ page, context }) => {
  test.setTimeout(400_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, req: [] }
  page.on('response', async (rp) => { const m = rp.request().method(); if (m !== 'GET' && /devis/.test(rp.url())) { let c = ''; try { c = (await rp.text()).slice(0, 300) } catch {} r.req.push({ s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  const ecrire = () => fs.writeFileSync(OUT + '/ACAL1638.json', JSON.stringify(r, null, 1))
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  const t0 = await T(page); r.avant = snip(t0, /Le devis annonce/, 300); r.avantDevisMot = snip(t0, /devis/i, 200)
  await cap(page, 'ACAL1638_1_sans_devis'); ecrire()
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(5000)
  await page.getByTestId('cal-generer-devis').click(); await page.waitForTimeout(8000)
  await cap(page, 'ACAL1638_2_apres_clic'); r.apresClic = (await T(page)).slice(0, 400)
  const l = page.locator('a[href^="/ventes/devis/"]').first()
  if (await l.count()) r.devisId = (await l.getAttribute('href')).match(/devis\/(\d+)/)[1]
  ecrire()
  r.err2 = await ouvrir(page, id)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  const t1 = await T(page); r.apres = snip(t1, /Le devis annonce/, 400); r.apresDevis = snip(t1, /Devis liés?|DEVIS/, 200)
  await cap(page, 'ACAL1638_3_guide_avec_devis')
  await page.getByTestId('cal-etape-resultats').scrollIntoViewIfNeeded()
  r.tout = t1.replace(/\s+/g, ' ').slice(0, 2500)
  ecrire()
})

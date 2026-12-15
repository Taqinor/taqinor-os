import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
const snip = (t, re, n = 400) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 100), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL2035d', async ({ page, context }) => {
  test.setTimeout(300_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, req: [] }; const ecrire = () => fs.writeFileSync(OUT + '/ACAL2035d.json', JSON.stringify(r, null, 1))
  page.on('response', async (rp) => { const m = rp.request().method(); if (m !== 'GET') { let c = ''; try { c = (await rp.text()).slice(0, 300) } catch {} r.req.push({ s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  const b = page.getByRole('button', { name: /Réviser le devis/ }).first()
  await b.scrollIntoViewIfNeeded(); await cap(page, 'ACAL2035_9_avant_reviser')
  await b.click(); await page.waitForTimeout(6000)
  await cap(page, 'ACAL2035_10_apres_reviser'); r.url = page.url()
  const t = await T(page); r.apres = t.replace(/\s+/g, ' ').slice(0, 1200); ecrire()
  await page.goto('/ventes/devis/16'); await page.waitForTimeout(4000)
  const t16 = await T(page); r.d16 = { statut: snip(t16, /DEV-202612-0011/, 120), ttc: t16.match(/Total TTC\s*([\d\s  ,]+MAD)/)?.[1], panneaux: snip(t16, /Panneau Jinko/, 80) }
  await cap(page, 'ACAL2035_11_devis_envoye_relu')
  await page.goto('/ventes/devis'); await page.waitForTimeout(4000)
  r.liste = (await T(page)).replace(/\s+/g, ' ').match(/DEV-2026120012.{0,200}|(DEV-202612-001[0-9].{0,120}){1,4}/g)
  r.liste2 = (await T(page)).replace(/\s+/g, ' ').slice(0, 1500)
  ecrire()
})

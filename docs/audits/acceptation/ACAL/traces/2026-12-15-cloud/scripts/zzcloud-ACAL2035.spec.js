import { test } from '@playwright/test'
import fs from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, OUT } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
const snip = (t, re, n = 300) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 100), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL2035', async ({ page, context }) => {
  test.setTimeout(500_000)
  const id = fs.readFileSync(OUT + '/T8-cal2-id.txt', 'utf8').trim()
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, req: [] }
  const ecrire = () => fs.writeFileSync(OUT + '/ACAL2035.json', JSON.stringify(r, null, 1))
  page.on('response', async (rp) => { const m = rp.request().method(); if (m !== 'GET') { let c = ''; try { c = (await rp.text()).slice(0, 300) } catch {} r.req.push({ s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  // trouver le devis lié depuis les Documents
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const lien = page.locator('a[href^="/ventes/devis/"]').first()
  r.lienN = await lien.count()
  if (r.lienN) r.devisId = (await lien.getAttribute('href')).match(/devis\/(\d+)/)[1]
  r.boutonsDoc = await page.getByRole('button').evaluateAll(es => es.map(e => (e.dataset.testid || '') + '|' + e.innerText.replace(/\n/g, ' ').slice(0, 60)).filter(x => /tude|PDF|Réviser|Télécharger|rapport|proposition/i.test(x)))
  r.liensDoc = await page.locator('a').evaluateAll(es => es.map(e => e.innerText.replace(/\n/g, ' ').slice(0, 60) + '|' + e.getAttribute('href')).filter(x => /tude|PDF|Réviser|rapport|proposal|proposition/i.test(x)))
  await cap(page, 'ACAL2035_1_documents'); ecrire()
  // envoi par les ventes
  await page.goto(`/ventes/devis/${r.devisId}`); await page.waitForTimeout(5000)
  r.venteAvant = snip(await T(page), /Brouillon|Envoy/, 100)
  await page.getByRole('button', { name: 'Envoyer', exact: true }).first().click(); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: /Ouvrir WhatsApp/ }).click({ force: true }).catch((e) => { r.waErr = String(e).slice(0, 200) }); await page.waitForTimeout(4000)
  for (const p2 of context.pages()) if (p2 !== page) await p2.close().catch(() => {})
  await page.reload(); await page.waitForTimeout(4000)
  const tv = await T(page); r.venteApres = snip(tv, /Envoy/, 150)
  r.ttc = tv.match(/Total TTC\s*([\d\s  ,]+MAD)/)?.[1]; r.versionTxt = snip(tv, /[Vv]ersion/, 120)
  r.boutonsVente = await page.getByRole('button').evaluateAll(es => es.map(e => e.innerText.replace(/\n/g, ' ').slice(0, 40)).filter(Boolean))
  await cap(page, 'ACAL2035_2_devis_envoye'); ecrire()
  // Résultats guidé et Expert : lignes deux chiffres
  await ouvrir(page, id)
  await page.getByTestId('cal-etape-resultats').click(); await page.waitForTimeout(3000)
  const tr = await T(page)
  r.resultatsGuide = { devis: snip(tr, /devis lié|Le devis/i, 500), reviser: snip(tr, /Réviser/, 200) }
  await cap(page, 'ACAL2035_3_resultats_guide')
  await page.getByTestId('cal-etape-documents').click(); await page.waitForTimeout(3000)
  const td = await T(page)
  r.docsApres = { reviser: snip(td, /Réviser/, 300), etude: snip(td, /étude technique|Rapport d.étude/i, 300), seul: snip(td, /Un seul chiffre/, 300), retenue: snip(td, /Production retenue/, 300) }
  r.boutonsDoc2 = await page.getByRole('button').evaluateAll(es => es.map(e => (e.dataset.testid || '') + '|' + e.innerText.replace(/\n/g, ' ').slice(0, 60)).filter(x => /tude|PDF|Réviser|Télécharger|rapport|proposition|Resynchro/i.test(x)))
  await cap(page, 'ACAL2035_4_documents_apres_envoi'); ecrire()
})

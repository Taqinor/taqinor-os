import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, CAL } from './_t1lib'
const T = async (page) => page.evaluate(() => document.body.innerText)
const snip = (t, re, n = 300) => { const m = t.match(re); return m ? t.slice(Math.max(0, m.index - 60), m.index + n).replace(/\s+/g, ' ') : null }
test('ACAL1320', async ({ page, context, request }) => {
  test.setTimeout(500_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCal(request, 'T5-1320', (ex) => { const d = rect({ W: 12, H: 8, n: 3, neededPanels: 3 })(ex); delete d.poseSurfaces; delete d.scene; delete d.optimisation; d.result = { panels: 3, kwc: 2.16, annualKwh: 4000 }; return d }, { facture_hiver: '900', facture_ete: '900' })
  const r = { id, lead, req: [], etapes: {} }
  page.on('response', async (rp) => { const m = rp.request().method(); if (m !== 'GET') { let c = ''; try { c = (await rp.text()).slice(0, 700) } catch {} r.req.push({ s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  r.err = await ouvrir(page, id)
  await page.getByTestId('cal-generer-devis-haut').click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-generer-devis').click(); await page.waitForTimeout(7000)
  const devisId = (await page.locator('a[href^="/ventes/devis/"]').first().getAttribute('href')).match(/devis\/(\d+)/)[1]; r.devisId = devisId
  await cap(page, 'ACAL1320_1_devis_genere')
  // envoi par l'écran des ventes
  await page.goto(`/ventes/devis/${devisId}`); await page.waitForTimeout(5000)
  r.venteAvant = snip(await T(page), /Brouillon|Envoy/, 80)
  const avant = await page.evaluate(() => document.body.innerText.match(/Total TTC\s*([\d\s  ,]+MAD)/)?.[1])
  r.ttcAvant = avant
  await page.getByRole('button', { name: 'Envoyer', exact: true }).first().click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1320_2_envoyer_dialogue')
  r.dialogue = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] input, [role=dialog] textarea, [role=dialog] select')].map(e => e.tagName + '|' + (e.dataset.testid||'') + '|' + (e.innerText||e.placeholder||e.value||'').slice(0,40)))
  r.dialogueTxt = (await page.evaluate(() => document.querySelector('[role=dialog]')?.innerText ?? null))
  r.dialogueBoite = await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); const b = [...d.querySelectorAll('button')].map(e => { const q = e.getBoundingClientRect(); return [e.innerText.trim() || e.getAttribute('aria-label'), Math.round(q.left), Math.round(q.right)] }); const q = d.getBoundingClientRect(); return { dialog: [Math.round(q.left), Math.round(q.right), Math.round(q.top)], scrollW: d.scrollWidth, clientW: d.clientWidth, b } })
  const wa = page.getByRole('button', { name: /Ouvrir WhatsApp/ })
  await wa.click({ force: true }).catch((e) => { r.waErr = String(e).slice(0, 200) }); await page.waitForTimeout(4000)
  for (const p2 of context.pages()) if (p2 !== page) await p2.close().catch(() => {})
  await page.reload(); await page.waitForTimeout(4000)
  r.venteApresEnvoi = snip(await T(page), /Client :/, 200)
  await cap(page, 'ACAL1320_3_devis_envoye')
  // retour à l'atelier : un panneau de moins (Expert > Panneaux > « Un de moins »)
  r.err2 = await ouvrir(page, id)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).first().click(); await page.waitForTimeout(2500)
  r.unDeMoins = await page.getByRole('button', { name: /Un de moins/ }).count()
  await page.getByRole('button', { name: /Un de moins/ }).first().click(); await page.waitForTimeout(2500)
  r.entete = snip(await T(page), /panneaux? ·/, 40)
  await cap(page, 'ACAL1320_4_un_de_moins')
  await page.getByRole('button', { name: /Enregistrer le calepinage/ }).click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(3000)
  const t = await T(page)
  r.libelleAvant = { boutons: await page.getByRole('button', { name: /Resynchroniser/ }).evaluateAll(es => es.map(e => (e.dataset.testid||'')+'|'+e.innerText)), phrase: snip(t, /Devis envoy/, 400), jamais: snip(t, /ne sera pas modifié/, 120), liaison: snip(t, /Devis lié/, 200) }
  await cap(page, 'ACAL1320_5_documents_avant_resync')
  ecrire('ACAL1320', r)
  await page.getByTestId('cal-resynchroniser-devis').click(); await page.waitForTimeout(4000)
  await cap(page, 'ACAL1320_6_apres_clic')
  const t2 = await T(page)
  r.apresClic = { dialogue: await page.evaluate(() => document.querySelector('[role=dialog]')?.innerText ?? null), texte: snip(t2, /change|corrig|Aucun changement|refus/i, 500), boutons: await page.getByRole('button').evaluateAll(es => es.map(e => (e.dataset.testid||'')+'|'+e.innerText.replace(/\n/g,' ').slice(0,60)).filter(x => /onfirm|ppliquer|Resynchro|Annuler|corrig/i.test(x))) }
  const conf = page.getByTestId('cal-devis-resync-confirmer')
  await conf.scrollIntoViewIfNeeded(); await page.waitForTimeout(800)
  r.apercuConfirm = await page.evaluate(() => { const b = document.querySelector('[data-testid=cal-devis-resync-confirmer]'); let n = b; for (let k = 0; k < 4 && n.parentElement; k++) { n = n.parentElement; if (n.innerText.length > 150) break } return n.innerText })
  r.banniere199 = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[data-testid*=bandeau],[data-testid*=alerte]')].map(e => (e.dataset.testid||'')+'|'+e.innerText.replace(/\n+/g,' | ').slice(0,300)))
  await cap(page, 'ACAL1320_7_apercu_confirmation')
  await conf.click(); await page.waitForTimeout(6000)
  await cap(page, 'ACAL1320_8_apres_confirmation')
  const t3 = await T(page)
  r.apresConfirmer = { texte: snip(t3, /corrigé|Devis DEV-/, 500), boutons: await page.getByRole('button', { name: /Resynchroniser|Corriger/ }).evaluateAll(es => es.map(e => e.innerText)) }
  r.reqFin = r.req.slice(-4).map(x => [x.s, x.m, x.u, x.c.slice(0, 400)])
  // rouvrir le devis par l'écran des ventes
  await page.goto(`/ventes/devis/${devisId}`); await page.waitForTimeout(5000)
  const tv = await T(page)
  r.devisRouvert = { statut: snip(tv, /Client :/, 120), ttc: tv.match(/Total TTC\s*([\d\s\u202f\u00a0,]+MAD)/)?.[1], lignes: (tv.match(/\n(CALX109[^\n]*|[^\n]*Module[^\n]*)\t(\d+)/g) || []), historique: snip(tv, /corrigé après envoi/i, 300) }
  await cap(page, 'ACAL1320_9_devis_rouvert')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.getByText(/corrigé après envoi/i).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(800)
  await cap(page, 'ACAL1320_10_devis_historique')
  ecrire('ACAL1320', r)
})

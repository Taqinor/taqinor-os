import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCalVide, ouvrir, cap, ecrireReprise, CAL } from './_t1lib'
import { API_DJANGO } from '../helpers'
test('T4bis 1957', async ({ page, request }) => {
  test.setTimeout(480_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const { id, lead } = await creerCalVide(request, 'T4b-1957', { facture_hiver: '1500', facture_ete: '1500' })
  const r = { id, lead, etat_depart: 'lead + calepinage vide par API ; toit 14x8 « Créer le toit », « Le plus de panneaux » puis retrait au clic (cal-panneaux-retirer-un) jusqu\'à 30 ; onduleur choisi dans la liste « Onduleur » à l\'écran', req: [] }
  page.on('response', async (rp) => { const m = rp.request().method(); if (m !== 'GET' && /generer-devis|devis/.test(rp.url())) { let c = ''; try { c = (await rp.text()).slice(0, 700) } catch {} r.req.push({ s: rp.status(), m, u: rp.url().replace(/^https?:\/\/[^/]+/, ''), c }) } })
  const txt = () => page.evaluate(() => document.body.innerText)
  const banniere = () => page.evaluate(() => ({ cible: document.querySelector('[data-testid=acal-cible-estimee]')?.innerText.replace(/\n+/g, ' | ') ?? null, haut: document.querySelector('[data-testid=cal-generer-devis-haut]')?.innerText ?? null, sousTitre: document.querySelector('[data-testid=cal-projet-sous-titre]')?.innerText ?? null, statuts: [...document.querySelectorAll('[role=status],[role=alert]')].map(e => e.innerText.replace(/\n+/g, ' | ').slice(0, 300)).filter(Boolean), videDansPage: /cible de calepinage est vide|Aucune ligne de panneau/.test(document.body.innerText) }))
  r.err = await ouvrir(page, id, ''); await page.waitForTimeout(6000)
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Toit', { exact: true }).first().click(); await page.waitForTimeout(2500)
  await page.locator('#cal-toit-longueur').fill('14'); await page.locator('#cal-toit-largeur').fill('8')
  await page.locator('.cal-toit-creer').click(); await page.waitForTimeout(5000)
  await page.getByTestId('cal-action-etape-suivante').click(); await page.waitForTimeout(12000)
  await page.getByTestId('cal-panneaux-option-max').click().catch(() => {}); await page.waitForTimeout(3000)
  const n = async () => Number(((await txt()).match(/(\d+) panneaux? ·/) || [])[1])
  r.nMax = await n()
  for (let i = 0; i < 12 && (await n()) > 30; i++) { await page.getByTestId('cal-panneaux-retirer-un').click(); await page.waitForTimeout(900) }
  r.nPose = await n(); r.entete = (await txt()).match(/(\d+) panneaux? ·[^\n]*/)?.[0]
  await cap(page, 'T4b1957_1_30_panneaux')
  await rail.getByText('Électrique', { exact: true }).click(); await page.waitForTimeout(3000)
  const dd = page.getByRole('combobox', { name: 'Onduleur', exact: true }).first()
  r.options = await dd.evaluate(e => [...e.options].map(o => o.text))
  const h = r.options.find(t => /Huawei 20kW/.test(t)); r.ondChoisi = h
  await dd.selectOption({ label: h }); await page.waitForTimeout(3500)
  await cap(page, 'T4b1957_2_onduleur_designe')
  r.avant = await banniere()
  const btn = page.getByTestId('cal-generer-devis-haut'); r.boutonTestid = 'cal-generer-devis-haut'; r.boutonLibelle = await btn.innerText()
  await btn.click(); await page.waitForTimeout(4000)
  const bas = page.getByTestId('cal-generer-devis'); await bas.scrollIntoViewIfNeeded(); r.boutonBasTestid = 'cal-generer-devis'; r.boutonBasLibelle = await bas.innerText(); r.basActif = await bas.isEnabled()
  await cap(page, 'T4b1957_2b_documents_avant_clic')
  await bas.click(); await page.waitForTimeout(12000)
  r.apres = await banniere(); await cap(page, 'T4b1957_3_apres_generer')
  r.boutonsApres = await page.getByTestId('cal-bouton-devis').first().innerText().catch(() => null)
  r.carteDevisCree = (await txt()).match(/Devis [A-Z]+-[\d-]+[^\n]*/g)
  await rail.getByText('Panneaux', { exact: true }).click().catch(() => {}); await page.waitForTimeout(3000)
  r.apresPanneaux = await banniere(); await cap(page, 'T4b1957_4_panneaux_apres')
  const j = await (await request.get(`${CAL}/calepinages/${id}/design-context/`)).json()
  r.ctxCible = j.cible; r.ctxAvert = j.avertissements; r.ctxClesRacine = Object.keys(j)
  const lien = await (await request.get(`${CAL}/calepinages/${id}/`)).json().catch(() => ({}))
  r.devisId = lien.devis ?? lien.devis_id ?? lien.devis_lie ?? null; r.calKeys = Object.keys(lien).filter(k => /devis/i.test(k))
  const devisId = r.devisId?.id ?? r.devisId
  if (devisId) { const d = await (await request.get(`${API_DJANGO}/ventes/devis/${devisId}/`)).json(); r.devis = { numero: d.numero, lignes: (d.lignes || []).map(l => ({ d: (l.designation || l.description || '').slice(0, 60), q: l.quantite })) } }
  await page.reload(); await page.waitForFunction(() => window.__taqinorRoofBooted, null, { timeout: 120000 }); await page.waitForTimeout(7000)
  r.apresRecharge = await banniere(); await cap(page, 'T4b1957_5_recharge')
  ecrireReprise('ACAL1957', r)
})

import { test, expect } from '@playwright/test'
import { API_DJANGO, lireJson } from './helpers'
import { amorcer, carteRefusee, creerCal, ouvrir, cap, ecrire, rect } from './_e1lib'
test('ACAL1275', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const bas = rect({ W: 12, H: 8, n: 6 })
  const lu = await lireJson(await request.get(`${API_DJANGO}/calepinage/calepinages/13/entree-electrique/`), 'ee').catch(() => null)
  const mod = (lu?.candidats?.modules || []).find((x) => x.fiche_complete)
  const mk = (ex) => { const d = bas(ex); d.poseSurfaces = []; d.buildings = []; if (mod) { d.modules = [{ ...d.modules[0], id: `produit-${mod.id}`, produitId: mod.id, libelle: mod.libelle, source: 'catalogue' }]; d.zones[0].geometry.moduleId = d.modules[0].id; d.zones[0].geometry.moduleChoisi = true } return d }
  const c = await creerCal(request, 'E1x1275', mk, { facture_hiver: null, facture_ete: null })
  const err = await ouvrir(page, c.id, '?onglet=documents')
  const sortie = { c }
  await cap(page, 'ACAL1275-1-documents-390')
  const btn = page.getByTestId('cal-generer-devis')
  sortie.btnVisible = await btn.isVisible().catch(() => false)
  sortie.reponses = []
  page.on('response', async (r) => { if (/devis|layout/.test(r.url()) && r.request().method() !== 'GET') { let b = ''; try { b = (await r.text()).slice(0, 500) } catch {} sortie.reponses.push({ m: r.request().method(), u: r.url().replace(/.*django/, ''), s: r.status(), b }) } })
  const vus = []
  await btn.click()
  for (let i = 0; i < 24; i++) { vus.push((await page.evaluate(() => document.body.innerText)).includes('Aucun changement')); await page.waitForTimeout(500) }
  sortie.aucunChangementApresGenerer = vus.some(Boolean)
  const q = page.getByTestId('cal-devis-confirmation-taille')
  sortie.questionVisible = await q.isVisible().catch(() => false)
  if (sortie.questionVisible) {
    await q.scrollIntoViewIfNeeded()
    sortie.question = (await q.innerText())
    sortie.boite = await q.boundingBox()
    sortie.debordH = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
    sortie.btnConfirmer = await q.getByRole('button', { name: /Confirmer et générer/ }).boundingBox().catch(() => null)
  }
  for (const t of ['cal-devis-refus','cal-devis-bloquants','cal-devis-confirmation-taille']) { const l = page.getByTestId(t); sortie['tid_'+t] = (await l.count()) ? (await l.first().innerText()).slice(0,500) : null }
  sortie.boutonsEnreg = await page.evaluate(() => [...document.querySelectorAll('button,[role=button]')].filter(b=>/nregistr/i.test((b.innerText||'')+(b.getAttribute('aria-label')||''))).map(b=>({t:b.innerText.slice(0,40),a:b.getAttribute('aria-label'),vis:b.getBoundingClientRect().width>0, id:b.getAttribute('data-testid')})))
  sortie.texteGen = (await page.evaluate(() => document.body.innerText)).slice(-1200)
  await cap(page, 'ACAL1275-2-apres-generer-390')
  // Enregistrer (bouton visible seulement au bureau : on agrandit la fenêtre, même conception inchangée)
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(1500)
  const enr = page.getByRole('button', { name: /Enregistrer le calepinage/ }).first()
  sortie.enrVisible = await enr.isVisible().catch(() => false)
  if (sortie.enrVisible) { await enr.click(); const v3 = []; for (let i = 0; i < 10; i++) { v3.push((await page.evaluate(() => document.body.innerText)).includes('Aucun changement')); if (v3[v3.length-1]) { await cap(page, 'ACAL1275-3-enregistrer-aucun-changement'); break } await page.waitForTimeout(300) } sortie.toastEnr = v3.some(Boolean); if (!sortie.toastEnr) await cap(page, 'ACAL1275-3-enregistrer-sans-toast') }
  ecrire('ACAL1275', { ...sortie, err })
})

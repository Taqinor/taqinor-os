import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect, controles } from './_t1lib'
test('ACAL1193', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13 })
  const { id } = await creerCal(request, 'T4-1193', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id); await page.waitForTimeout(1500)
  const r = { id, err }
  const mesure = () => page.evaluate(() => {
    const vis = (el) => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
    const pan = document.querySelector('[data-testid=cal-panneau-etape]')
    const ctl = pan ? [...pan.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')].filter(vis) : []
    const onglets = [...document.querySelectorAll('[role=tab]')].filter(vis).map(e => e.innerText.trim())
    const rail = document.querySelector('[data-testid=cal-rail-etapes]')
    const ecr = document.querySelector('[data-testid=cal-etape-documents-ecran]')
    const ctlEcran = ecr ? [...ecr.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')].filter(vis).map(e => (e.tagName + ':' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40))) : null
    const tabsTous = [...document.querySelectorAll('[role=tab]')].map(e => ({ t: e.innerText.trim(), vis: vis(e) }))
    const SEL = 'button, a[href], input, select, textarea, [role=tab]'
    const reg = [document.querySelector('[data-testid=cal-panneau-etape]'), document.querySelector('[data-testid=cal-onglet-panneau]')].filter(Boolean)
    const U = new Set(); for (const g of reg) for (const el of g.querySelectorAll(SEL)) if (vis(el)) U.add(el)
    const railEl = document.querySelector('[data-testid=cal-rail-onglets]')
    const mesureDepot = { onglets: railEl ? [...railEl.querySelectorAll('[role=tab]')].filter(vis).length : 0, controles_panneau: U.size }
    return { mesureDepot, ctlEcran, nbCtlEcran: ctlEcran && ctlEcran.length, tabsTous, url: location.pathname + location.search, onglets, nbControlesPanneau: ctl.length, panneauPresent: !!pan, titrePanneau: pan?.innerText.slice(0, 200), railOnglets: [...document.querySelectorAll('[data-testid^=cal-onglet], [data-testid^=cal-rail-onglet]')].filter(vis).map(e => e.getAttribute('data-testid') + ':' + e.innerText.trim()) }
  })
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  r.guideDocuments = await mesure(); await cap(page, 'ACAL1193_1_guide_documents')
  r.guideCoque = await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.getAttribute('data-testid')).slice(0, 80))
  await page.getByTestId('cal-rail-avance').click(); await page.waitForTimeout(2000)
  r.guideAvance = await mesure(); await cap(page, 'ACAL1193_1b_guide_avance')
  await page.keyboard.press('Escape'); await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  r.expertDocuments = await mesure(); await cap(page, 'ACAL1193_2_expert_documents')
  for (const o of ['dossiers', 'approbation']) {
    const t = page.locator('[role=tab]').filter({ hasText: o === 'dossiers' ? /Dossiers/ : /Approbation/ }).filter({ visible: true }).first()
    r['expert_' + o + '_onglet'] = await t.count()
    if (await t.count()) { await t.click(); await page.waitForTimeout(2000); r['expert_' + o] = await mesure(); await cap(page, `ACAL1193_3_expert_${o}`) }
  }
  // retour guidé + lien ?onglet=approbation
  await page.getByRole('button', { name: 'Guidé', exact: true }).click(); await page.waitForTimeout(2000)
  r.retourGuide = await mesure(); await cap(page, 'ACAL1193_3b_retour_guide')
  await page.goto(`/calepinage/${id}?onglet=approbation`); await page.waitForFunction(() => window.__taqinorRoofBooted === true, null, { timeout: 120000 }); await page.waitForTimeout(3000)
  r.lienApprobation = await mesure(); r.lienApprobation.approbationTitre = await page.locator('[data-testid=cal-onglet-approbation], [role=tabpanel]').evaluateAll(es => es.map(e => (e.getAttribute('data-testid')||e.id)+':'+e.innerText.slice(0,150))); r.lienApprobation.texte = (await page.locator('[data-testid=cal-coque]').innerText()).slice(0, 1200); await cap(page, 'ACAL1193_4_lien_approbation')
  ecrire('ACAL1193', r)
})

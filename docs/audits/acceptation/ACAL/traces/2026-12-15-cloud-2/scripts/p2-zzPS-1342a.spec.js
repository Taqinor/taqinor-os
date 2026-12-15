import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, rect, cap, ecrire, OUT } from './_e2lib'
test('1342r', async ({ page, request }) => {
  test.setTimeout(400_000)
  const r = { reqs: [] }; const st = {}
  page.on('request', q => { if (/pret-a-envoyer/.test(q.url())) st[q.url()] = Date.now() })
  page.on('response', s => { if (st[s.url()]) r.reqs.push({ u: s.url().slice(-60), s: s.status(), ms: Date.now() - st[s.url()] }) })
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const f = rect({ W: 12, H: 8, n: 8, neededPanels: 8, roofType: 'pitched', pitchDeg: 20 })
  const cal = await creerCal(request, 'PS-1342', (ex) => { const d = f(ex); delete d.poseSurfaces; return d }, { facture_hiver: null, facture_ete: null, type_installation: '' })
  r.cal = cal
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-etape-electrique').click()
  const te = Date.now()
  await page.waitForTimeout(3000); r.electrique_visible = await page.getByTestId('cal-etape-electrique').isVisible()
  await cap(page, 'ACAL1342r_1_electrique')
  const t = Date.now()
  await page.getByTestId('cal-etape-documents').click()
  await page.getByText('Prêt à envoyer ?').first().waitFor({ timeout: 60000 })
  r.liste_ms = Date.now() - t
  await page.waitForTimeout(800)
  r.lenteur = await page.getByText('prend plus de temps que prévu').count()
  r.synthese = await page.getByTestId('cal-documents-synthese').innerText().catch(() => null)
  await page.getByTestId('cal-documents-expert').screenshot({ path: `${OUT}/captures/ACAL1342r_2_pret_a_envoyer.png` }).catch(() => {})
  await cap(page, 'ACAL1342r_3_documents')
  r.err = err.filter(e => !/403/.test(e))
  ecrire('ACAL1342r', r)
})

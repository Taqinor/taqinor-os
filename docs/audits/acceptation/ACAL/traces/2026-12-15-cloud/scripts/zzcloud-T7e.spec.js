import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL, OUT } from './_t1lib'
import { id161, reprise, capCadree, attendreFin, corps } from './_t7lib'
const STAGE = process.env.T7E_STAGE || '1'
test('T7e 1674 ' + STAGE, async ({ page, request }) => {
  test.setTimeout(500_000)
  const id = id161()
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, stage: STAGE, e: {}, posts: [] }
  page.on('request', (q) => { if (q.method() !== 'GET' && /calepinage/.test(q.url()) && q.postData() && !/roof-image/.test(q.url())) r.posts.push({ url: q.url().replace(/^.*\/api/, ''), len: q.postData().length }) })
  const lireBandes = async () => {
    const lu = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json()
    const doc = lu.roof_layout || lu.layout || lu
    const zs = doc.zones || []
    return zs.map((z) => ({ id: z.id, bandes: z.geometry?.solarAccess?.bandes ? { n: z.geometry.solarAccess.bandes.length, premiere: z.geometry.solarAccess.bandes[0] } : null, sa: !!z.geometry?.solarAccess, cles: Object.keys(z.geometry?.solarAccess || {}) }))
  }
  if (STAGE === '1') {
    r.e.bandesAvant = await lireBandes()
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click(); await page.waitForTimeout(2500)
    const tilt = page.locator('#rp9-tilt-range'); r.e.tiltAvant = await tilt.inputValue(); await tilt.scrollIntoViewIfNeeded(); await tilt.fill('20'); await page.waitForTimeout(2500); r.e.tiltApres = await tilt.inputValue()
    // obstacle dessiné à l'écran (l'accès solaire par bande n'existe qu'avec au moins une obstruction)
    const ob = page.locator('#rp9-obstacle'); r.e.obstacleBtn = await ob.count()
    if (r.e.obstacleBtn) { await ob.scrollIntoViewIfNeeded(); await ob.click(); const bb = await page.locator('#rp9-map').boundingBox(); const x = bb.x + bb.width * 0.5, y = bb.y + bb.height * 0.5
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y + 20, { steps: 6 }); await page.mouse.move(x + 60, y + 40, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(1500)
      r.e.obstacleSelectionne = await page.locator('#rp9-obs-delete').isVisible(); await cap(page, 'T7_1674_0_obstacle'); await ob.click().catch(()=>{}) }
    await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
    // geste d'écran : re-choisir le module (atelier récrit l'accès solaire) puis Enregistrer
    const sel = page.locator('#rp9-pan-module-select'); r.e.moduleChoisi = await sel.locator('option:checked').innerText()
    await sel.selectOption({ label: 'Panneau Jinko 710W' }); await page.waitForTimeout(3000)
    await cap(page, 'T7_1674_1_panneaux')
    r.e.statutAvant = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
    await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(4000)
    r.e.statutApres = await page.getByTestId('cal-coque').innerText().then(t => (t.match(/Enregistré[^\n]*|Modifications non enregistrées/) || [''])[0])
    r.e.bandesApres = await lireBandes()
    await cap(page, 'T7_1674_2_enregistre')
  } else {
    r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
    r.e.bandesDocument = await lireBandes()
  }
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(1500)
  await page.getByRole('tab', { name: 'Production', exact: true }).click(); await page.waitForTimeout(3500)
  const b = page.getByRole('button', { name: /^(Recalculer|Relancer)/ }).first(); r.e.bouton = await b.count()
  await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page)
  await cap(page, 'T7_1674_3_apres_simuler_s' + STAGE)
  const res = await (await request.get(`${CAL}/calepinages/${id}/resultat/`)).json()
  writeFileSync(`${OUT}/ACAL1674-resultat-t7-s${STAGE}.json`, JSON.stringify(res, null, 2))
  const casc = res.cascade || res.resultat?.cascade || {}
  const etapes = casc.etapes || []
  const d = etapes.find((x) => x.code === 'diodes' || x.cle === 'diodes' || /diodes/i.test(x.libelle || '')) || null
  r.e.diodes = d && { code: d.code || d.cle, libelle: d.libelle, perte_pct: d.perte_pct, perte_kwh: d.perte_kwh, omise: d.omise, motif: d.motif_omission, entree: d.entree && { granularite: d.entree.granularite, n: d.entree.sous_chaines_par_module } }
  const ar = casc.a_renseigner || {}
  r.e.compte = { etapes: etapes.length, omises: etapes.filter((x) => x.motif_omission).length, etapes_a_compter: ar.etapes_a_compter, etapes_comptees: ar.etapes_comptees, non_localisables: (ar.non_localisables || []).map((x) => x.code || x.cle || x), diodesDansARenseigner: JSON.stringify(ar).includes('diodes') }
  r.e.cles = Object.keys(res).slice(0, 20)
  reprise('ACAL1674-T6', 'reprise_t7_s' + STAGE, r); ecrire('T7e' + STAGE, r)
})

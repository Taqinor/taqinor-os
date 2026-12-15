import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, CAL, OUT } from './_t1lib'
import { id161, reprise, attendreFin } from './_t7lib'
test('T7i 1959', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  const id = id161(); await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id, posts: [] }
  page.on('request', (q) => { if (q.method() !== 'GET' && /calepinage/.test(q.url()) && q.postData() && !/roof-image/.test(q.url())) r.posts.push({ url: q.url().replace(/^.*\/api/, ''), len: q.postData().length }) })
  const lire = async (nom) => { const res = await (await request.get(`${CAL}/calepinages/${id}/resultat/`)).json(); const c = res.cascade || res.resultat?.cascade || {}; const out = {}
    for (const e of c.etapes || []) if (['lid', 'vieillissement', 'iam', 'bifacial', 'diodes', 'mismatch_ombrage', 'mppt', 'ohmique_dc', 'onduleur', 'thermique'].includes(e.etape)) out[e.etape] = { omise: e.motif_omission || null, source: e.source, perte_pct: e.perte_pct, entree: e.entree && JSON.stringify(e.entree).slice(0, 380) }
    writeFileSync(`${OUT}/ACAL1959-resultat-${nom}.json`, JSON.stringify(res, null, 2)); return out }
  r.avant = await lire('avant')
  r.err = await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  const sel = page.locator('#rp9-pan-module-select'); r.selCount = await sel.count()
  r.options = await sel.locator('option').allInnerTexts(); r.moduleAvant = await sel.locator('option:checked').innerText()
  await sel.scrollIntoViewIfNeeded(); await cap(page, 'T7_1959_1_avant')
  await sel.selectOption({ label: r.options.find((o) => /Canadian/.test(o)) }); await page.waitForTimeout(3500)
  r.moduleApres = await sel.locator('option:checked').innerText(); r.entete = await page.getByTestId('cal-coque').innerText().then((t) => t.slice(0, 200)); await cap(page, 'T7_1959_2_pose_canadian')
  await page.getByTestId('cal-enregistrer-calepinage').click(); await page.waitForTimeout(4000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByRole('tab', { name: 'Production', exact: true }).click().catch(() => {}); await page.waitForTimeout(3000)
  const b = page.getByRole('button', { name: /^(Recalculer|Relancer)/ }).first(); r.bouton = await b.count()
  if (r.bouton) { await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page); await page.waitForTimeout(2500) }
  await cap(page, 'T7_1959_3_resultat')
  r.apres = await lire('apres')
  const lu = await (await request.get(`${CAL}/calepinages/${id}/layout/`)).json(); const doc = lu.roof_layout || lu.layout || lu
  r.docModules = JSON.stringify(doc.modules || doc.module || null).slice(0, 500)
  reprise('ACAL1959-T6', 'reprise_t7', r); ecrire('T7i', r)
})

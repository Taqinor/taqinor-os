import { test } from '@playwright/test'
import { writeFileSync } from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('ACAL1621', async ({ page }) => {
  test.setTimeout(500_000)
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = {}; const posts = []
  page.on('request', q => { if (q.method() === 'POST' && /image|document/i.test(q.url())) { const b = q.postData() || ''; posts.push({ url: q.url(), len: b.length }); try { const j = JSON.parse(b); if (j.fichier) { writeFileSync(`${OUT}/captures/ACAL1621_depose.png`, Buffer.from(j.fichier.split(',')[1], 'base64')); posts[posts.length-1].genre = j.genre } } catch (e) {} } })
  page.on('response', async s => { if (/images?/i.test(s.url()) && s.request().method() === 'POST') posts.push({ rep: s.status(), corps: (await s.text().catch(() => '')).slice(0, 300) }) })
  r.err = await ouvrir(page, +process.env.CALID, '?mode=expert'); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1621_1_avant_panneaux')
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  await cap(page, 'ACAL1621_2_documents')
  const b = page.getByTestId('cal-doc-bouton-joindre-ombrage')
  r.bouton = { n: await b.count(), dis: await b.isDisabled().catch(() => null) }
  await b.click(); await page.waitForTimeout(9000)
  r.conf = await page.getByTestId('cal-doc-images-confirmation').innerText().catch(() => null)
  r.liste = await page.getByTestId('cal-doc-images-jointes').innerText().catch(() => null)
  r.erreur = await page.locator('[role=alert]').allInnerTexts()
  await cap(page, 'ACAL1621_3_apres_clic')
  r.posts = posts
  // vue 3D après : retour à Panneaux
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(3000)
  await cap(page, 'ACAL1621_4_vue_apres')
  r.heat = await page.locator('#rp9-heatmap-toggle').getAttribute('aria-pressed').catch(() => null)
  // rouvrir
  await ouvrir(page, +process.env.CALID, '?mode=expert'); await page.waitForTimeout(3000)
  await page.getByTestId('cal-rail-etapes').getByText('Documents', { exact: true }).click(); await page.waitForTimeout(2500)
  r.liste2 = await page.getByTestId('cal-doc-images-jointes').innerText().catch(() => null)
  const ids = await page.locator('[data-testid^=cal-doc-image-ombrage-]').evaluateAll(e => e.map(x => x.getAttribute('data-testid')))
  r.ids = ids
  await cap(page, 'ACAL1621_5_rouvert')
  if (ids.length) { const id = ids[ids.length-1].split('-').pop(); const rep = await page.request.get(`/api/django/records/attachments/${id}/download/`); r.dl = { s: rep.status(), n: (await rep.body()).length }; writeFileSync(`${OUT}/captures/ACAL1621_rouvert.png`, await rep.body()) }
  ecrire('ACAL1621', r)
})

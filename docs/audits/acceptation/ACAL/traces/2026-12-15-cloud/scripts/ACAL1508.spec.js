import { test } from '@playwright/test'
import { writeFileSync } from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL1508', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const r = { cal: 188 }
  r.err = await ouvrir(page, 188, '?onglet=schema'); await page.waitForTimeout(3000)
  r.url = page.url()
  await cap(page, 'ACAL1508_1_ecran_schema')
  const pdfB = page.getByRole('button', { name: 'Télécharger (PDF)' }); const dxfB = page.getByRole('button', { name: 'DXF', exact: true })
  r.boutons = { pdf: await pdfB.count(), dxf: await dxfB.count() }
  r.pied = await page.evaluate(() => { const p = document.querySelector('.csch-pied'); const rc = p?.getBoundingClientRect(); const pl = document.querySelector('[class*=csch]'); return { pied: rc && { x: rc.x, y: rc.y, w: rc.width, h: rc.height, bas: rc.bottom }, W: innerWidth, H: innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight } })
  // cadre pointillé : éléments au trait pointillé coupés ?
  r.coupes = await page.evaluate(() => [...document.querySelectorAll('svg *')].filter(e => /dash/.test(e.getAttribute('stroke-dasharray') ? 'dash' : '')).slice(0, 5).map(e => { const b = e.getBoundingClientRect(); const c = e.closest('svg').getBoundingClientRect(); return { b: [b.x, b.y, b.right, b.bottom].map(Math.round), svg: [c.x, c.y, c.right, c.bottom].map(Math.round) } }))
  r.textesSchema = await page.evaluate(() => document.body.innerText.match(/.{0,50}(onduleur|Onduleur|coffret|Coffret).{0,60}/g)?.slice(0, 12))
  for (const [cle, b, nom] of [['pdf', pdfB, 'schema-unifilaire.pdf'], ['dxf', dxfB, 'schema-unifilaire.dxf']]) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), b.click()]).catch(e => { r[cle] = { erreur: String(e).slice(0, 200) }; return [null] })
    if (dl) { const chemin = `${OUT}/ACAL1508_${nom}`; await dl.saveAs(chemin); r[cle] = { nomPropose: dl.suggestedFilename(), chemin } }
    await page.waitForTimeout(1500)
  }
  r.alertes = await page.getByRole('alert').allInnerTexts()
  await cap(page, 'ACAL1508_2_apres_telechargements')
  ecrire('ACAL1508', r)
})

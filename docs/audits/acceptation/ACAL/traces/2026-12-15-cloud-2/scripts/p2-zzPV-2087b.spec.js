import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { amorcer, cap, ecrire } from './_e2lib'
test('2087 pdf', async ({ page }) => {
  test.setTimeout(300_000)
  await amorcer(page)
  const R = { v: {}, resp: [] }
  let nom = ''
  page.on('response', async (r) => { if (/proposal|\.pdf|blob/i.test(r.url()) && r.request().method() !== 'OPTIONS') { try { const b = await r.body(); R.resp.push({ nom, url: r.url().replace(/^https?:\/\/[^/]+/, ''), st: r.status(), ct: r.headers()['content-type'], n: b.length }); if (b.slice(0, 4).toString() === '%PDF') writeFileSync(`/home/user/sortie/p2/ACAL2087r_devis15_${nom}.pdf`, b) } catch {} } })
  for (const [n, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    nom = n
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/ventes/devis/15'); await page.waitForTimeout(4000)
    await page.getByRole('button', { name: 'Aperçu du PDF' }).click(); await page.waitForTimeout(12000)
    await cap(page, `ACAL2087r_apercu_${n}`)
    R.v[n] = { dialog: (await page.locator('[role=dialog]').allInnerTexts()).map(t => t.slice(0, 400)), iframes: await page.locator('iframe').evaluateAll(a => a.map(x => x.src.slice(0, 120))) }
    await page.keyboard.press('Escape'); await page.waitForTimeout(500)
    // téléchargement par le bouton PDF de la ligne
    const btn = page.getByRole('button', { name: 'PDF', exact: true }).first()
    try { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]); await dl.saveAs(`/home/user/sortie/p2/ACAL2087r_devis15_dl_${n}.pdf`); R.v[n].dl = dl.suggestedFilename() } catch (e) { R.v[n].dlErr = e.message.slice(0, 120); await cap(page, `ACAL2087r_pdfbtn_${n}`) }
  }
  ecrire('ACAL2087r_b', R)
})

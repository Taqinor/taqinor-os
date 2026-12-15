import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, OUT } from './_e1lib'
test('p3d', async ({ browser, context, baseURL }) => {
  test.setTimeout(200000)
  await carteRefusee(context)
  const c = await browser.newContext({ storageState: await context.storageState(), baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const p = await c.newPage()
  await p.goto('/calepinage/31/releve'); await p.waitForTimeout(6000)
  const gl = await p.evaluate(() => { const k = document.createElement('canvas'); return !!(k.getContext('webgl2') || k.getContext('webgl')) })
  await p.getByText('Voir en 3D').first().click(); await p.waitForTimeout(9000)
  const d = { gl, url: p.url(), texte: (await p.evaluate(() => document.body.innerText)).slice(0, 700), retour: await p.getByText(/Retour au relevé/).count() }
  await p.screenshot({ path: OUT + '/captures/ACAL1837-4-reel-voir-en-3d-depuis-releve.png' })
  writeFileSync(OUT + '/zze1-p3d.json', JSON.stringify(d, null, 1)); await c.close()
})

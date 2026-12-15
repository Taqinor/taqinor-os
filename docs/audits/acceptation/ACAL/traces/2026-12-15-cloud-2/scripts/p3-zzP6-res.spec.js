import { test } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_e2lib'
test('res', async ({ page }) => {
  test.setTimeout(200_000)
  const id = process.env.CAL || readFileSync(OUT + '/P6-sim-id.txt', 'utf8').trim()
  const tag = process.env.TAG || 'res'
  await carteRefusee(page.context()); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  let corps = null
  page.on('response', async (x) => { if (/calepinages\/\d+\/resultat\/$/.test(x.url()) && x.request().method()==='GET') { try { corps = await x.json() } catch {} } })
  await ouvrir(page, id, '?mode=expert'); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(4000)
  writeFileSync(`${OUT}/${tag}_resultat.json`, JSON.stringify(corps, null, 1))
  const s = JSON.stringify(corps)
  const txt = await page.evaluate(() => document.body.innerText); const hits = txt.match(/[^\n]*vraisemblable[^\n]*/g) || []; const per = txt.match(/[^\n]*simulation périmée[^\n]*/g) || []; await cap(page, `${tag}_ecran`); if (hits.length) { await page.getByText(/vraisemblable/).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await cap(page, `${tag}_phrase`) }
  const o = { hitsEcran: hits, perEcran: per, manque: (txt.match(/Ce qui manque encore[\s\S]*?Base pvgis/)||[''])[0], taille: s.length, thermique: (s.match(/.{0,200}thermique.{0,300}/g) || []).slice(0, 4), avert: corps?.avertissements || corps?.production?.avertissements }
  ecrire(tag, o)
})

import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { OUT } from './_e1lib'
import { MES } from './zze1-lib2'
import { DUMP } from './zze1-p3b.spec'
const L = [['Documents', 'ACAL1834', 1440, 900], ['Tablette', 'ACAL1835', 1180, 820], ['Telephone', 'ACAL1836', 390, 844], ['TelephoneClient', 'ACAL1837', 390, 844], ['Presentation', 'ACAL1838', 1440, 900]]
test('maq', async ({ browser }) => {
  for (const [f, id, w, h] of L) {
    const c = await browser.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); await p.route(/^https?:/, (r) => r.abort())
    await p.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/' + f + '.dc.html'); await p.waitForTimeout(1500)
    await p.evaluate(MES); const d = await p.evaluate(DUMP)
    await p.screenshot({ path: OUT + '/captures/' + id + '-maquette.png' }); writeFileSync(OUT + '/' + id + '-maq.json', JSON.stringify(d, null, 1)); await c.close()
  }
})

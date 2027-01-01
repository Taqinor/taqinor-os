import { writeFileSync } from 'node:fs'
import { chromium, ECRAN, ROOT } from './outils.mjs'
const S = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/ged-etat/dir.json'
const b = await chromium.launch({ executablePath: undefined, channel: 'msedge' })
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR', storageState: S }); const p = await c.newPage()
const cons = []; p.on('console', (m) => cons.push(m.type() + ' ' + m.text().slice(0, 300)))
p.on('response', async (r) => { if (r.url().includes('/apercu')) { const h = await r.allHeaders(); console.log(r.status(), r.url().split('5261')[1], h['content-type'], h['content-disposition'], h['x-frame-options'], h['content-security-policy']) } })
await p.goto(ECRAN + '/ged'); await p.waitForLoadState('networkidle').catch(()=>{})
await p.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await p.waitForTimeout(1500)
await p.locator('tr', { hasText: 'essai-l5-etape0-com.pdf' }).first().getByRole('button', { name: /aperçu/i }).click()
await p.waitForTimeout(5000)
await p.screenshot({ path: ROOT + '/captures/bur-dir-apercu-4-pdf-chrome-complet.png' })
const [np] = await Promise.all([c.waitForEvent('page', { timeout: 8000 }).catch(() => null), p.getByRole('dialog').getByRole('button', { name: /ouvrir dans un onglet/i }).or(p.getByRole('dialog').getByRole('link', { name: /ouvrir dans un onglet/i })).first().click()])
if (np) { await np.waitForTimeout(4000); await np.screenshot({ path: ROOT + '/captures/bur-dir-apercu-5-pdf-onglet.png' }); console.log('onglet', np.url().split('5261')[1]) } else console.log('pas de nouvel onglet')
console.log(cons.filter((x) => /frame|sandbox|refus|block/i.test(x)))
writeFileSync(ROOT + '/json/18-pdf.json', JSON.stringify(cons, null, 1))
await c.storageState({ path: S }); await b.close()

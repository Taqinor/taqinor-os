import { session, go, texte, ECRAN, chromium, vp, ROOT } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const s = await session('com'); const { page, log, shot, context } = s
await go(page, '/ged')
await page.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await page.waitForTimeout(1200)
const n = await page.getByRole('button', { name: /lien de dépôt/i }).count(); console.log('com bouton lien de depot', n)
await page.getByRole('button', { name: /lien de dépôt/i }).first().click(); await page.waitForTimeout(700)
await shot('depotlien-2-toast')
console.log((await page.locator('body').innerText()).split('\n').filter((l) => /dépôt|copi|refus|permission/i.test(l)))
console.log(log.net)
const api = await context.request.get(ECRAN + '/api/django/ged/depots-publics/'); const j = await api.json(); console.log(api.status(), (j.results || []).map((x) => [x.id, x.created_by_nom, x.expires_at, x.quota_fichiers]), j.detail || '')
const url = '/ged/depot/' + (j.results?.[0]?.token || '')
await s.done('39-depot-lien-com')
const b = await chromium.launch(); const c = await b.newContext({ viewport: vp('tel'), isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const p = await c.newPage()
await p.goto(ECRAN + url); await p.waitForTimeout(2500); await p.screenshot({ path: `${ROOT}/captures/tel-public-depot-valide-1.png` })
console.log((await p.locator('body').innerText()).replace(/\n/g,' / ').slice(0,600))
console.log(await p.locator('input').evaluateAll((a) => a.map((i) => [i.type, i.accept, i.placeholder])))
await p.locator('input[type=file]').setInputFiles(`${D}/essai-l5-etape0-pjlead.png`); await p.waitForTimeout(800)
const btn = p.getByRole('button', { name: /déposer|envoyer|téléverser/i })
if (await btn.count()) { await btn.first().click() }
await p.waitForTimeout(2500); await p.screenshot({ path: `${ROOT}/captures/tel-public-depot-valide-2-envoye.png` })
console.log((await p.locator('body').innerText()).replace(/\n/g,' / ').slice(0,600))
// format refuse
await p.goto(ECRAN + url); await p.waitForTimeout(2000)
await p.locator('input[type=file]').setInputFiles({ name: 'essai-l5-etape0.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('essai') }); await p.waitForTimeout(500)
if (await btn.count()) await btn.first().click().catch(()=>{})
await p.waitForTimeout(2500); await p.screenshot({ path: `${ROOT}/captures/tel-public-depot-valide-3-docx.png` })
console.log((await p.locator('body').innerText()).replace(/\n/g,' / ').slice(0,600))
await b.close()

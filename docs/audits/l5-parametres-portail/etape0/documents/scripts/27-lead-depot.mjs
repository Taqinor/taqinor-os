import { session, go, texte, measure, ECRAN } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const view = process.argv[2] || 'bur', file = process.argv[3]
const s = await session('com', view); const { page, log, shot, context } = s
await go(page, '/crm/leads?mesLeads=true')
await page.getByText('essai-l5-etape0-lead').first().click(); await page.waitForTimeout(3000)
await shot('lead-3-fiche')
let tab = page.getByRole('tab', { name: /pièces/i })
if (!(await tab.count())) tab = page.getByRole('button', { name: /^pièces/i })
console.log('tabs pieces', await tab.count())
await tab.first().scrollIntoViewIfNeeded().catch(()=>{}); await tab.first().click({ timeout: 8000 }); await page.waitForTimeout(1200)
await shot('lead-4-pieces')
const input = page.locator('input[type=file]')
console.log('inputs', await input.count())
const t = Date.now()
await input.last().setInputFiles(`${D}/${file}`); await page.waitForTimeout(3500)
await shot('lead-5-depose')
log.m.after = await measure(page)
const panel = await texte(page, 6000, 'body'); const i = panel.indexOf('pièce(s)'); console.log(panel.slice(Math.max(0,i-300), i+600).replace(/\n/g,' / '))
const r = await context.request.get(ECRAN + '/api/django/records/attachments/?model=crm.lead&id=2402'); console.log(r.status(), (await r.text()).slice(0,500))
console.log(log.net, log.console, log.api)
await s.done(`27-lead-${view}`)

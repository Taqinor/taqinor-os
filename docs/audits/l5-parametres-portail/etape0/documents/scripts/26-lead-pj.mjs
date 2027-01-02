import { session, go, texte, measure } from './outils.mjs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
const role = 'com', view = process.argv[2] || 'bur'
const s = await session(role, view); const { page, log, shot } = s
await go(page, '/crm/leads?mesLeads=true')
await page.getByText('essai-l5-etape0-lead').first().click(); await page.waitForTimeout(3000)
console.log(page.url()); await shot('lead-3-fiche')
const tabs = await page.evaluate(() => [...document.querySelectorAll('[role=tab], button')].map(e=>{const r=e.getBoundingClientRect(); return (e.innerText||e.getAttribute('aria-label')||e.title||'').trim().slice(0,30)+`@${Math.round(r.x)},${Math.round(r.y)}`}).filter(t=>!t.startsWith('@')))
console.log(tabs.join(' | '))
await s.done(`26-lead-${view}`)

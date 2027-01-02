import { session, go, texte, measure } from './outils.mjs'
const role = process.argv[2] || 'com', view = process.argv[3] || 'bur'
const s = await session(role, view); const { page, log, shot } = s
await go(page, '/crm/leads?mesLeads=true')
await page.getByRole('button', { name: /nouveau lead/i }).first().click(); await page.waitForTimeout(1500)
await shot('lead-1-nouveau')
console.log(page.url()); console.log((await texte(page, 1500, '[role=dialog], main')).replace(/\n/g, ' / '))
console.log(await page.evaluate(() => [...document.querySelectorAll('[role=dialog] input, [role=dialog] select, main input, main select')].map((e) => (e.name || e.id || '') + ':' + (e.placeholder || e.getAttribute('aria-label') || '') + (e.required ? '*' : '')).slice(0, 40).join(' | ')))
await s.done('24-lead-explore')

import { session, go, texte } from './outils.mjs'
const s = await session('com', 'tel'); const { page, log, shot } = s
await go(page, '/crm/leads?mesLeads=true')
await page.getByText('essai-l5-etape0-lead').first().click(); await page.waitForTimeout(3000)
await page.getByRole('button', { name: /note$/i }).last().click(); await page.waitForTimeout(1500)
await shot('lead-7-note')
console.log(await page.evaluate(() => [...document.querySelectorAll('button[aria-label]')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.y>0 && r.y<844}).map(e=>e.getAttribute('aria-label'))))
await s.done('30-lead-tel-note')

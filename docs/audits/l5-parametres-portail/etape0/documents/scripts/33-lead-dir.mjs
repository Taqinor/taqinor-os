import { session, go, texte } from './outils.mjs'
const s = await session('dir'); const { page, log, shot } = s
await go(page, '/crm/leads?lead=2402', 1500)
console.log(page.url())
if (!(await page.getByText('Lead — essai-l5-etape0-lead').count())) { await go(page, '/crm/leads/2402', 2000); console.log('via /crm/leads/2402', page.url()) }
if (!(await page.getByText('Lead — essai-l5-etape0-lead').count())) { await go(page, '/crm/leads'); await page.getByText('essai-l5-etape0-lead').first().click(); await page.waitForTimeout(2500) }
const tab = page.getByRole('tab', { name: /pièces/i }).or(page.getByRole('button', { name: /^pièces/i })).first()
await tab.click(); await page.waitForTimeout(1200)
await shot('lien-8-lead-pieces')
const t = await page.locator('body').innerText(); console.log('Zorglubex sur la fiche:', t.includes('Zorglubex'), 'numero 2402 visible:', t.includes('2402'), page.url())
await s.done('33-lead-dir')

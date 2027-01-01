import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
const api = async (u) => { const j = await (await context.request.get(ECRAN + '/api/django/' + u)).json(); return j.results || j }
const confirmer = async () => { const d = page.getByRole('alertdialog'); if (await d.count()) { const t = (await d.innerText()).replace(/\n/g, ' '); await d.getByRole('button').filter({ hasNotText: /annuler/i }).last().click(); await page.waitForTimeout(1000); return t } return 'sans confirmation' }
await go(page, '/crm/leads?lead=2402', 3000)
await page.getByRole('tab', { name: /pièces/i }).first().click().catch(async () => page.getByRole('button', { name: /^pièces/i }).first().click()); await page.waitForTimeout(1500)
for (let i = 0; i < 5; i++) { const b = page.getByRole('button', { name: /^Supprimer essai-l5/ }); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(600); console.log(await confirmer()) }
console.log('pièces restantes', (await api('records/attachments/?model=crm.lead&id=2402')).length)
await page.locator('[role=dialog] button[aria-label*="ction" i], [role=dialog] button:has-text("⋯")').first().click().catch(async () => page.getByRole('dialog').getByRole('button', { name: /^(⋯|…)$|plus/i }).first().click())
await page.waitForTimeout(1000); await shot('nettoyage-5-menu-lead')
console.log((await page.getByRole('menuitem').allInnerTexts()).join(' | '))
await s.done('56-nettoyage-lead')

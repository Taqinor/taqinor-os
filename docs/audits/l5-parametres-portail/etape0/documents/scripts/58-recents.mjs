import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
await go(page, '/ged', 2000)
const b = page.getByText('essai-l5-etape0-com.pdf', { exact: true })
console.log('recents', await b.count())
if (await b.count()) { await b.first().click(); await page.waitForTimeout(3000); await shot('corbeille-4-recent-supprime'); console.log((await page.getByRole('dialog').allInnerTexts()).join(' / ').replace(/\n/g, ' ').slice(0, 250)); console.log(log.net.slice(-3)) }
await go(page, '/crm/leads?lead=2402', 3000)
const d = page.getByRole('dialog')
await d.getByRole('button', { name: /^(⋯|…|\.\.\.)$|plus d|actions/i }).first().click().catch(async () => d.locator('button').filter({ hasText: '⋯' }).first().click()); await page.waitForTimeout(800)
await page.getByRole('menuitem', { name: /archiver/i }).click(); await page.waitForTimeout(800)
const a = page.getByRole('alertdialog'); if (await a.count()) { console.log((await a.innerText()).replace(/\n/g, ' ')); await a.getByRole('button').filter({ hasNotText: /annuler/i }).last().click(); await page.waitForTimeout(1200) }
const l = await context.request.get(ECRAN + '/api/django/crm/leads/2402/'); console.log(l.status(), (await l.text()).match(/"(is_archived|archive|archived_at)":[^,}]*/g))
await s.done('58-recents')

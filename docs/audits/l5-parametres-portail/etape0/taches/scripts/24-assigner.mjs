import { session } from './lib.mjs'
import { fin } from './common.mjs'
const vue = process.argv[2] || 'desk'
const s = await session('rev_directeur', vue); const { page } = s
await s.goto('/crm/leads/2398'); await s.settle(1200)
await s.shot('assigner', 'lead')
s.log.btns = await page.evaluate(() => [...document.querySelectorAll('button,[role=tab],summary,a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && /activit|planifi|tâche|suivi|relance|assign/i.test(e.innerText || e.getAttribute('aria-label') || '') }).map((e) => (e.innerText || e.getAttribute('aria-label')).trim().slice(0, 60)))
const b = page.getByRole('button', { name: /Planifier|Nouvelle activité|Ajouter une activité/i }).locator('visible=true')
s.log.n = await b.count()
if (await b.count()) { await b.first().click(); await page.waitForTimeout(1200); await s.shot('assigner', 'formulaire'); s.log.form = await page.evaluate(() => [...document.querySelectorAll('[role=dialog] input,[role=dialog] select,[role=dialog] textarea,[role=dialog] button, form input, form select, form textarea')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => `${e.tagName}:${e.getAttribute('aria-label') || e.name || e.placeholder || e.innerText?.trim().slice(0, 30)}:${e.tagName === 'SELECT' ? [...e.options].map((o) => o.text).join('/').slice(0, 300) : e.type}`)) }
s.log.txt = (await s.text()).slice(0, 2500)
fin(s, '24-assigner-' + vue); await s.browser.close()

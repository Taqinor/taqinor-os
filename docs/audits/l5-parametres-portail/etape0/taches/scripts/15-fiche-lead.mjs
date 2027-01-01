import { session } from './lib.mjs'
import { fin } from './common.mjs'
const role = process.argv[2] || 'rev_directeur', vue = process.argv[3] || 'tel'
const s = await session(role, vue)
const { page } = s
await s.goto('/crm/leads'); await s.shot('fiche-lead', 'liste'); s.log.liste = (await s.text()).slice(0, 1200)
await page.locator(':text-is("Idrissi Mehdi"):visible').first().tap(); await s.settle(2000); await s.shot('fiche-lead','fiche'); s.log.url = page.url(); s.log.fiche = (await s.text()).slice(0,2500)
s.log.btnTaches = await page.evaluate(() => [...document.querySelectorAll('button,a')].filter((b) => /t.che|activit|planifier|rappel|relance/i.test((b.getAttribute('aria-label')||'')+' '+b.innerText+' '+(b.title||''))).map((b) => { const r=b.getBoundingClientRect(); return { n: b.getAttribute('aria-label') || b.innerText || b.title, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y) } }))
s.log.liens = await page.evaluate(() => [...document.querySelectorAll('a[href*="/crm/leads/"]')].slice(0, 5).map((a) => a.getAttribute('href') + ' ' + a.innerText.slice(0, 40)))
fin(s, '15-lead-' + role + '-' + vue)
await s.browser.close()

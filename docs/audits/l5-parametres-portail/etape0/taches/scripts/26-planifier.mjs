import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/crm/leads/2398'); await s.settle(1200)
const t0 = Date.now()
await page.getByRole('tab', { name: 'Activités', exact: true }).first().click(); await s.settle(800)
await page.getByRole('button', { name: /Planifier une activité/ }).first().click(); await page.waitForTimeout(1200); await s.shot('planif', 'formulaire')
s.log.form = await page.evaluate(() => [...document.querySelectorAll('input,select,textarea,button,label')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.x > 900 }).map((e) => `${e.tagName}:${(e.getAttribute('aria-label') || e.name || e.placeholder || e.innerText?.trim() || e.type || '').slice(0, 40)}${e.tagName === 'SELECT' ? ':' + [...e.options].map((o) => o.text).join('/').slice(0, 300) : ''}${e.tagName === 'INPUT' ? ':' + e.value : ''}`))
fin(s, '26-planifier'); await s.browser.close()

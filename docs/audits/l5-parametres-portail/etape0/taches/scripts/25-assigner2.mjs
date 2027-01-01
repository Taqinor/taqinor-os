import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/crm/leads/2398'); await s.settle(1200)
const champs = () => page.evaluate(() => [...document.querySelectorAll('input,select,textarea,button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.x > 100 }).map((e) => `${e.tagName}:${(e.getAttribute('aria-label') || e.name || e.placeholder || e.innerText?.trim() || e.type || '').slice(0, 30)}${e.tagName === 'SELECT' ? ':' + [...e.options].map((o) => o.text).join('/').slice(0, 200) : ''}`))
const pl = page.getByText('Planifier', { exact: true }).locator('visible=true').first()
s.log.pl = await pl.count(); await pl.click(); await s.settle(1200); await s.shot('assigner', 'planifier'); s.log.f1 = await champs()
await page.getByRole('button', { name: 'Annuler', exact: true }).locator('visible=true').first().click(); await page.waitForTimeout(800); await page.getByRole('tab', { name: 'Activités', exact: true }).first().click(); await s.settle(1500); await s.shot('assigner', 'onglet-activites'); s.log.f2 = await champs()
fin(s, '25-assigner2'); await s.browser.close()

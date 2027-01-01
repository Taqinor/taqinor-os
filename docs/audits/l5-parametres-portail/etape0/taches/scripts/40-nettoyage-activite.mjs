import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
await s.goto('/crm/leads/2398'); await s.settle(1500)
const an = page.getByRole('button', { name: 'Annuler', exact: true }).locator('visible=true')
if (await an.count()) await an.first().click().catch(() => {})
await page.getByRole('tab', { name: 'Activités' }).click(); await s.settle(1200); await s.shot('netd', 'avant')
s.log.texte = (await s.text()).slice(-900)
const x = page.getByText('✕', { exact: true }).locator('visible=true').last()
s.log.n = await x.count()
s.log.geo = await x.evaluate((e) => { const r = e.getBoundingClientRect(); const top = document.elementFromPoint(Math.min(r.x + r.width / 2, innerWidth - 1), r.y + r.height / 2); let c = e; while (c && !(c.scrollWidth > c.clientWidth + 2 && getComputedStyle(c).overflowX !== 'visible')) c = c.parentElement; const cr = c?.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), y: Math.round(r.y), coupeur: c ? String(c.className).slice(0, 60) : null, droiteCoupeur: cr ? Math.round(cr.right) : null, dessus: top === e || e.contains(top) } })
await x.scrollIntoViewIfNeeded(); await s.shot('netd', 'croix'); await x.click(); await page.waitForTimeout(900); await s.shot('netd', 'apres-croix')
const conf = page.getByRole('button', { name: /^(Supprimer|Confirmer|Oui)/ }).locator('visible=true').last()
if (await conf.count()) await conf.click()
await s.settle(1200); await s.shot('netd', 'fin'); s.log.fin = (await s.text()).slice(-200)
fin(s, '40-netd'); await s.browser.close()

import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const role = process.argv[2], vue = process.argv[3] || 'tel'
const s = await session(role, vue)
const { page } = s
const tap = async (l) => (vue === 'tel' ? l.tap() : l.click())
const defiler = (y) => page.evaluate((y) => { [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).forEach((e) => { e.scrollTop = y }) }, y)
await s.goto('/activites')
s.log.cols = await page.evaluate(() => [...document.querySelectorAll('table')].map((t) => { let p = t.parentElement; while (p && p.scrollWidth <= p.clientWidth + 1) p = p.parentElement; return { tableW: Math.round(t.getBoundingClientRect().width), scroll: !!p, actions: [...t.querySelectorAll('button')].slice(0, 3).map((b) => ({ n: b.innerText || b.getAttribute('aria-label'), x: Math.round(b.getBoundingClientRect().x), w: Math.round(b.getBoundingClientRect().width) })) } }))
await defiler(900); await page.waitForTimeout(500); await s.shot('afaire', 'bas-de-page'); await defiler(0)
const champ = page.getByPlaceholder(/tâche personnelle/)
const t0 = Date.now()
await tap(champ); await page.keyboard.type('essai-l5-etape0-afaire-' + role.replace('rev_', ''))
await s.shot('afaire', 'saisie')
await tap(page.getByRole('button', { name: 'Ajouter', exact: true }).first()); await s.settle(1200); await s.shot('afaire', 'ajoutee'); s.log.ms = Date.now() - t0; s.log.apres = (await s.text()).slice(-1400)
const mine = page.getByText('essai-l5-etape0-afaire-' + role.replace('rev_', ''), { exact: false }).locator('visible=true')
s.log.visible = await mine.count()
if (await mine.count()) { await mine.first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await s.shot('afaire', 'ma-ligne'); s.log.ligne = await mine.first().evaluate((e) => { let l = e.closest('tr,li,[class*=row],[class*=item]') || e.parentElement; return { html: l.tagName, t: l.innerText, b: [...l.querySelectorAll('button,a,input')].map((b) => { const r = b.getBoundingClientRect(); return { n: b.getAttribute('aria-label') || b.innerText || b.type, x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) } }) } }) }
fin(s, '21-afaire-' + role + '-' + vue)
await s.browser.close()

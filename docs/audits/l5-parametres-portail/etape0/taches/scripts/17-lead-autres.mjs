import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const vue = process.argv[2] || 'tel'
const s = await session('rev_directeur', vue)
const { page } = s
const btn = () => page.evaluate(() => [...document.querySelectorAll('[aria-label="Tâches liées à cette fiche"]')].map((e) => { const r = e.getBoundingClientRect(); const c = r.width ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null; return { w: r.width, libre: !!c && (e === c || e.contains(c)) } }))
// 1) route de détail
await s.goto('/crm/leads/2398'); s.log.detail = { url: page.url(), btn: await btn() }; await s.shot('lead-autres', 'route-detail')
// 2) fermer la fiche ouverte par le lien direct
await s.goto('/crm/leads?lead=2398')
const x = page.getByRole('button', { name: /^Fermer/ }).locator('visible=true').first()
if (await x.count()) { await x.click(); await s.settle(1200) }
s.log.apresFermer = { url: page.url(), btn: await btn() }
// 3) le « ⋯ » de la fiche
await s.goto('/crm/leads?lead=2398')
const m = page.locator('[role=dialog] button:visible', { hasText: /^⋯$/ }).first()
s.log.menuPresent = await m.count()
if (await m.count()) { await m.click(); await page.waitForTimeout(700); s.log.menu = await page.evaluate(() => [...document.querySelectorAll('[role=menu]')].map((d) => d.innerText).join(' / ')); await s.shot('lead-autres', 'menu-fiche'); await page.keyboard.press('Escape') }
// 4) palette / raccourci au clavier (bureau)
if (vue === 'desk') {
  await s.goto('/crm/leads?lead=2398')
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
  await s.goto('/crm/leads?lead=2398')
  await page.keyboard.press('c'); await page.keyboard.press('t'); await s.settle(900); await s.shot('lead-autres', 'raccourci-ct'); s.log.ct = await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map((d) => d.innerText.slice(0, 200).replace(/\n+/g, ' | ')))
  await s.goto('/crm/leads?lead=2398')
  await page.keyboard.press('Control+k'); await page.waitForTimeout(700); await page.keyboard.type('nouvelle tâche'); await page.waitForTimeout(800); await s.shot('lead-autres', 'palette'); s.log.palette = await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map((d) => d.innerText.slice(0, 300).replace(/\n+/g, ' | ')))
}
fin(s, '17-lead-autres-' + vue)
await s.browser.close()

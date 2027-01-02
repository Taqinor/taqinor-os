import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
const etat = () => page.evaluate(() => ({ scroll: [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).map((e) => ({ c: e.tagName + '.' + String(e.className).slice(0, 40), top: Math.round(e.scrollTop), h: e.scrollHeight, ch: e.clientHeight })), doc: Math.round(document.scrollingElement.scrollTop), vues: [...document.querySelectorAll('button,[role=tab],[role=radio],label,a')].filter((e) => /^(Jour|Semaine|Mois|À venir)$/.test(e.innerText?.trim())).map((e) => ({ t: e.innerText, tag: e.tagName, role: e.getAttribute('role'), y: Math.round(e.getBoundingClientRect().y), w: Math.round(e.getBoundingClientRect().width) })), h1: [...document.querySelectorAll('h1,h2')].map((e) => ({ t: e.innerText, y: Math.round(e.getBoundingClientRect().y) })) }))
// arrivée par le menu, comme un utilisateur
await s.goto('/taches/aujourdhui')
await page.getByRole('link', { name: 'Agenda', exact: true }).locator('visible=true').first().click(); await s.settle(1500)
s.log.arrivee = await etat(); await s.shot('agb', 'arrivee-menu')
await page.mouse.move(600, 500); await page.mouse.wheel(0, -2000); await page.waitForTimeout(900); await s.shot('agb', 'remonte'); s.log.haut = await etat()
const sem = page.getByText('Semaine', { exact: true }).locator('visible=true').first()
s.log.nSem = await sem.count()
if (await sem.count()) {
  await sem.click(); await s.settle(1200); await s.shot('agb', 'semaine'); s.log.semaine = await etat()
  const t = page.getByText('essai-l5-etape0-lead rappeler').locator('visible=true').first()
  s.log.nT = await t.count()
  if (await t.count()) {
    const b = await t.boundingBox(); const cible = page.getByText(/^mer\.? ?6/i).locator('visible=true').first()
    s.log.nCible = await cible.count()
    if (await cible.count()) { const c = await cible.boundingBox(); await page.mouse.move(b.x + 20, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 60, b.y + 10, { steps: 5 }); await page.mouse.move(c.x + 30, c.y + 60, { steps: 15 }); await page.mouse.up(); await s.settle(1500); await s.shot('agb', 'glisse'); s.log.apresGlisse = (await s.text()).slice(0, 1200) }
  }
}
fin(s, '32-agb'); await s.browser.close()

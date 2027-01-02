import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const g = gestes(page, await s.context.newCDPSession(page))
await s.goto('/taches/aujourdhui')
await page.locator('.fab, [class*=fab]').first().tap(); await page.waitForTimeout(600)
const phrases = ['essai-l5-etape0-recur chaque vendredi', 'essai-l5-etape0-retard pour le 28/12/2026', 'essai-l5-etape0-hier hier']
for (const [i, p] of phrases.entries()) {
  await page.keyboard.type(p, { delay: 8 }); await page.waitForTimeout(900)
  await s.shot('recur', 'puces ' + i); s.log['puces' + i] = await g.sheet()
  await page.getByRole('button', { name: /^Ajouter$/ }).first().tap(); await s.settle(500)
  s.log['apres' + i] = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].map((e) => e.innerText).join(' / '))
}
await page.getByRole('button', { name: 'Fermer' }).first().tap(); await page.waitForTimeout(600)
await s.goto('/taches/aujourdhui')
await s.shot('recur', 'aujourdhui', true); s.log.auj = (await s.text()).slice(0, 900)
const r = page.getByRole('checkbox', { name: /essai-l5-etape0-recur/ })
if (await r.count()) { await r.first().tap(); await page.waitForTimeout(1200); await s.shot('recur', 'coche-recurrente'); s.log.coche = (await s.text()).slice(0, 900) }
await page.waitForTimeout(8500)
await s.goto('/taches/agenda')
await page.getByText('À venir', { exact: true }).tap(); await s.settle(700)
await s.shot('recur', 'avenir', true); s.log.avenir = (await s.text()).slice(0, 1600)
await s.goto('/taches/aujourdhui')
await s.shot('recur', 'aujourdhui-apres', true); s.log.auj2 = (await s.text()).slice(0, 900)
fin(s, '08-recur')
await s.browser.close()

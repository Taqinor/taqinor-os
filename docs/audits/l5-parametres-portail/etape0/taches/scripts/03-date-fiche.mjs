import { session } from './lib.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
await s.goto('/taches/aujourdhui')
const dlg = () => page.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText)
await page.locator('.fab, [class*=fab]').first().tap(); await page.waitForTimeout(600)
const phrases = ['essai-l5-etape0-date demain 10h', 'essai-l5-etape0-echeance avant vendredi', 'essai-l5-etape0-semaine lundi prochain !!']
for (const [i, p] of phrases.entries()) {
  await page.keyboard.type(p, { delay: 8 }); await page.waitForTimeout(900)
  await s.shot('date', 'puces ' + p); s.log['puces' + i] = await dlg()
  await page.getByRole('button', { name: /^Ajouter$/ }).first().tap(); await s.settle(500)
  await s.shot('date', 'apres ' + p)
  s.log['apres' + i] = (await s.text()).slice(0, 900)
}
await page.getByRole('button', { name: 'Fermer' }).first().tap(); await page.waitForTimeout(500)
await page.getByText('essai-l5-etape0-titre', { exact: true }).tap(); await page.waitForTimeout(900)
await s.shot('date', 'fiche')
s.log.fiche = await dlg()
s.log.ficheBtns = await page.evaluate(() => [...(document.querySelector('[role=dialog]') || document.body).querySelectorAll('button,input,textarea,a')].map((b) => (b.getAttribute('aria-label') || b.innerText || b.placeholder || b.type).trim()))
const plus = page.getByRole('dialog').getByRole('button', { name: /^Plus/ })
if (await plus.count()) { await plus.first().tap(); await page.waitForTimeout(700); await s.shot('date', 'fiche-plus'); s.log.fichePlus = await dlg() }
s.save('03-date')
const { console: c, net, api, steps, ...r } = s.log
console.log(JSON.stringify(r, null, 1)); console.log(api, net, c)
await s.browser.close()

import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const g = gestes(page, await s.context.newCDPSession(page))
await s.goto('/taches/aujourdhui')
for (const [i, mode] of ['fermer', 'entree'].entries()) {
  await g.longPress(page.getByText('essai-l5-etape0-echeance', { exact: true }))
  await page.getByText('Choisir un jour').first().tap(); await page.waitForTimeout(700)
  await page.getByText('Calendrier…').tap(); await page.waitForTimeout(700)
  const inp = page.getByRole('dialog').locator('input[type=date]')
  await inp.fill('2027-01-08'); await page.waitForTimeout(800)
  s.log['bas' + mode] = await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); return [...d.querySelectorAll('button')].map((b) => b.innerText || b.getAttribute('aria-label')) })
  if (mode === 'fermer') await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).tap()
  else await inp.press('Enter')
  await s.settle(900)
  await s.shot('calendrier', mode); s.log['apres' + mode] = (await s.text()).slice(0, 700)
  if (!(await page.getByText('essai-l5-etape0-echeance', { exact: true }).count())) break
}
fin(s, '07-calendrier')
await s.browser.close()

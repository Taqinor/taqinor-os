import { session } from './lib.mjs'
import { fin } from './common.mjs'
const vis = (l) => l.locator('visible=true')
for (const vue of ['tel', 'desk']) {
  const s = await session('rev_directeur', vue); const { page } = s
  await s.goto('/taches/aujourdhui')
  if (vue === 'tel') await vis(page.getByRole('button', { name: /Ajouter/ })).last().tap()
  else { await page.mouse.click(700, 850); await page.keyboard.press('n') }
  await page.waitForTimeout(800)
  let i = 0
  for (const phrase of ['essai-l5-etape0-puce demain 10h', 'essai-l5-etape0-puce lundi prochain', 'essai-l5-etape0-puce demain']) {
    const champ = vis(page.locator('textarea')).last()
    await champ.fill(''); await champ.pressSequentially(phrase, { delay: 40 }); await page.waitForTimeout(2500)
    await s.shot('puce', phrase)
    s.log['txt' + (i++)] = await page.evaluate(() => { const t = [...document.querySelectorAll('textarea')].filter((e) => e.getBoundingClientRect().width).pop(); let n = t; for (let k = 0; k < 4; k++) n = n.parentElement; return t.value + ' => ' + n.innerText.replace(/\n+/g, ' | ').slice(0, 300) })
  }
  fin(s, '44-' + vue); await s.browser.close()
}

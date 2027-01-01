import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const g = gestes(page, await s.context.newCDPSession(page))
await s.goto('/taches/aujourdhui')
const more = page.getByRole('button', { name: /^(Autres|Plus d|Menu|Plus$|Options|Autres écrans)/ })
s.log.entete = await page.evaluate(() => [...document.querySelectorAll('header button, header a, [class*=tch] header button')].map((b) => b.getAttribute('aria-label') || b.innerText))
await page.mouse.click(368, 44); await page.waitForTimeout(700)
await s.shot('recherche', 'menu-trois-points'); s.log.menu = await g.sheet(); 
await page.keyboard.press('Escape'); await page.waitForTimeout(500)
await page.getByRole('button', { name: /Recherche|Chercher/ }).first().tap().catch(async () => { await page.getByRole('link', { name: /Recherche|Chercher/ }).first().tap() }); await s.settle(700)
s.log.urlRech = page.url()
await s.shot('recherche', 'recherche-vide', true); s.log.vide = (await s.text()).slice(0, 900)
s.log.champs = await page.evaluate(() => [...document.querySelectorAll('input,select,button')].filter((e) => e.getBoundingClientRect().width).map((e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim()).filter(Boolean))
await page.locator('input:visible').first().fill('essai-l5-etape0-recur'); await s.settle(900)
await s.shot('recherche', 'mot-recur', true); s.log.mot = (await s.text()).slice(0, 900)
await page.locator('input:visible').first().fill('zzzz-introuvable'); await s.settle(900)
await s.shot('recherche', 'rien'); s.log.rien = (await s.text()).slice(0, 500)
await page.locator('input:visible').first().fill(''); await s.settle(600)
for (const nom of [/^Faites/, /(En retard|Retard|Échéance dépassée|Dépassées)/, /^Filtres/]) {
  const b = page.getByRole('button', { name: nom }).first()
  if (await b.count()) { await b.tap(); await s.settle(900); await s.shot('recherche', 'filtre ' + nom, true); s.log['f ' + nom] = { t: (await s.text()).slice(0, 900), sheet: await g.sheet() }; await page.keyboard.press('Escape'); await page.waitForTimeout(400) }
  else s.log['f ' + nom] = 'absent'
}
fin(s, '09-recherche')
await s.browser.close()

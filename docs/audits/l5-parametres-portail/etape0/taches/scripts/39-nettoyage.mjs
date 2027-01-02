import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
const liste = async () => {
  await s.goto('/taches/recherche'); await s.settle(800)
  const champ = page.getByPlaceholder('Chercher dans mes tâches'); await champ.fill('essai-l5'); await s.settle(1500)
}
await liste(); await s.shot('netc', 'avant', true); s.log.avant = (await s.text()).slice(-1500)
s.log.tours = []
for (let i = 0; i < 15; i++) {
  const l = page.locator('main').getByText(/essai-l5-etape0-/).locator('visible=true')
  const n = await l.count(); if (!n) break
  const nom = await l.first().innerText(); await l.first().click(); await s.settle(900)
  // le ⋯ de la fiche : celui qui est le plus à droite
  const xs = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => ({ x: b.getBoundingClientRect().x, y: b.getBoundingClientRect().y, n: b.getAttribute('aria-label') || b.innerText })).filter((b) => b.x > 1300 && b.y > 60 && b.y < 160))
  if (i === 0) s.log.xs = xs
  const cible = xs.sort((a, b) => b.x - a.x)[0]
  await page.mouse.click(cible.x + 12, cible.y + 12); await page.waitForTimeout(600)
  if (i === 0) await s.shot('netc', 'menu')
  const sup = page.getByText(/^Supprimer/).locator('visible=true').last()
  if (!(await sup.count())) { s.log.tours.push({ nom, sup: 'absent', menu: (await s.text()).slice(-400) }); await s.shot('netc', 'sans-supprimer'); break }
  await sup.click(); await page.waitForTimeout(700)
  const conf = page.getByRole('button', { name: /^Supprimer «/ }).locator('visible=true').last()
  if (await conf.count()) { if (i === 0) await s.shot('netc', 'confirmer'); await conf.click() }
  await s.settle(1200)
  if (i === 0) await s.shot('netc', 'apres-suppr')
  s.log.tours.push({ n, nom, reste: (await s.text()).slice(-250) })
  await liste()
}
await s.shot('netc', 'fin', true); s.log.fin = (await s.text()).slice(-700)
await s.goto('/taches/supprimees'); await s.settle(1200); await s.shot('netc', 'supprimees', true); s.log.corbeille = (await s.text()).slice(-1500)
fin(s, '39-net3'); await s.browser.close()

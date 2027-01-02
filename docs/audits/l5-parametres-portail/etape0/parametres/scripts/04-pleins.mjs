// Contenu entier de chaque onglet : la fenêtre est agrandie à la hauteur réelle du panneau défilant.
import { session } from './lib.mjs'
const s = await session('rev_directeur', 'bur'); const p = s.page
await s.aller('/parametres', 1500)
const barre = p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const noms = (await barre.locator('button').allInnerTexts()).map((n) => n.trim())
const H = {}
for (let i = 0; i < noms.length; i++) {
  await p.setViewportSize({ width: 1440, height: 900 })
  await barre.locator('button', { hasText: noms[i] }).first().click()
  await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(700)
  const h = await p.evaluate(() => { let max = 900; for (const e of document.querySelectorAll('*')) { const c = getComputedStyle(e); if (/(auto|scroll)/.test(c.overflowY) && e.clientHeight > 500 && e.scrollHeight > e.clientHeight) max = Math.max(max, e.scrollHeight - e.clientHeight + 900) } return max })
  H[noms[i]] = { hauteur: h, i: i + 1 }
  await p.setViewportSize({ width: 1440, height: Math.min(h, 7000) }); await p.waitForTimeout(500)
  await p.screenshot({ path: `../captures/bur-dir-plein-${i + 1}.png` })
  H[noms[i]].texte = await p.evaluate(() => (document.querySelector('main') || document.body).innerText.split('Exports planifiés').slice(1).join('Exports planifiés').slice(0, 9000))
}
s.log.mesures = H
await s.fin('04-pleins')
console.log(Object.entries(H).map(([k, v]) => `${v.i} ${k} ${v.hauteur}`).join('\n'))

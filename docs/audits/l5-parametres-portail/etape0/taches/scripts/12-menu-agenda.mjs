import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const g = gestes(page, cdp)
await s.goto('/taches/aujourdhui')
// 1) reporter depuis la fiche puis regarder la liste
await page.getByText('essai-l5-etape0-retard', { exact: true }).tap(); await s.settle(900)
await page.getByRole('button', { name: /^Reporter à/ }).first().tap(); await s.settle(900)
await page.getByRole('button', { name: /^Fermer/ }).first().tap(); await s.settle(900)
await s.shot('apres-report', 'liste'); s.log.liste = (await s.text()).slice(0, 900)
const ann = page.getByRole('button', { name: 'Annuler' })
s.log.annulerApresFermeture = await ann.count()
if (await ann.count()) { await ann.first().tap(); await s.settle(1200) }
s.log.apresAnnul = (await s.text()).slice(0, 700)
// 2) le tiroir du menu
await s.goto('/taches/aujourdhui')
await page.getByRole('button', { name: /menu|navigation/i }).first().tap(); await page.waitForTimeout(900)
await s.shot('tiroir', 'menu'); s.log.tiroir = (await s.text()).slice(-900)
// 3) agenda : déplacer un élément au téléphone
await s.goto('/taches/agenda'); await s.shot('agenda', 'arrivee')
s.log.agenda = (await s.text()).slice(-800)
await page.getByText('Semaine', { exact: true }).tap(); await s.settle(900); await s.shot('agenda', 'semaine', true)
s.log.semaine = (await s.text()).slice(-1200)
const it = page.getByText('essai-l5-etape0-semaine', { exact: true })
s.log.itemSemaine = await it.count()
if (await it.count()) {
  await g.longPress(it.first()); await s.shot('agenda', 'appui-long'); s.log.al = await g.sheet()
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
}
const pl = page.locator('button:visible', { hasText: 'Planifier ma semaine' }).first()
if (await pl.count()) { await pl.tap(); await s.settle(1200); await s.shot('agenda', 'planifier'); s.log.planifier = (await s.text()).slice(-1200); s.log.planBtns = await g.btns() }
fin(s, '12-menu-agenda')
await s.browser.close()

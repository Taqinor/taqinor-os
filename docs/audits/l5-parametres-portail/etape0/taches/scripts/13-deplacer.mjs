import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const g = gestes(page, cdp)
const tail = async (n = 900) => (await s.text()).slice(-n)
await s.goto('/taches/agenda')
await page.getByText('Semaine', { exact: true }).tap(); await s.settle(700)
await page.locator('button:visible', { hasText: 'Planifier ma semaine' }).first().tap(); await s.settle(900); await s.shot('deplacer', 'planificateur'); console.log((await s.text()).slice(-900))
await page.locator(':text-is("essai-l5-etape0-retard"):visible').first().tap({ timeout: 6000 }); await page.waitForTimeout(600); await s.shot('deplacer', 'tache-choisie')
await page.getByText('mer. 6', { exact: false }).locator('visible=true').first().tap(); await s.settle(1200); await s.shot('deplacer', 'posee'); s.log.posee = await tail()
const ann = page.getByRole('button', { name: 'Annuler' })
if (await ann.count()) { await ann.first().tap(); await s.settle(1000); s.log.annule = 1 }
// toucher un jour pour voir ce qu'il contient
await page.getByText('lun. 4', { exact: false }).locator('visible=true').first().tap(); await s.settle(900); await s.shot('deplacer', 'jour-lun4'); s.log.lun4 = await tail()
// déplacer un élément déjà posé : semaine suivante, appui long
await s.goto('/taches/agenda')
await page.getByText('Semaine', { exact: true }).tap(); await s.settle(500)
await page.getByRole('button', { name: /suivant/i }).first().tap(); await s.settle(900); await s.shot('deplacer', 'semaine-suivante')
const it = page.locator(':text-is("essai-l5-etape0-semaine"):visible')
s.log.item = await it.count()
if (await it.count()) { await g.longPress(it.first()); await s.shot('deplacer', 'appui-long'); s.log.al = await g.sheet() }
// routes secondaires : que propose « Plus d'actions » sur chaque onglet
for (const p of ['/taches/a-trier', '/taches/projets', '/taches/agenda']) {
  await s.goto(p)
  const m = page.getByRole('button', { name: "Plus d'actions" })
  if (await m.count()) { await m.first().tap(); await page.waitForTimeout(700); s.log['actions ' + p] = await g.sheet(); await s.shot('deplacer', 'actions' + p.split('/').pop()) } else s.log['actions ' + p] = 'absent'
}
fin(s, '13-deplacer')
await s.browser.close()

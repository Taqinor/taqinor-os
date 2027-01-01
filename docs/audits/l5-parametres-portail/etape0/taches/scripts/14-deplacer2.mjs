import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const g = gestes(page, cdp)
const tail = async (n = 700) => (await s.text()).slice(-n)
await s.goto('/taches/agenda')
await page.getByText('Semaine', { exact: true }).tap(); await s.settle(700)
await page.locator('button:visible', { hasText: 'Planifier ma semaine' }).first().tap(); await s.settle(900)
await page.locator('button:visible', { hasText: 'essai-l5-etape0-retard' }).first().tap(); await page.waitForTimeout(700)
s.log.boutonsJour = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /mer\. 6/.test((b.getAttribute('aria-label') || '') + b.innerText)).map((b) => { const r = b.getBoundingClientRect(); return { n: b.getAttribute('aria-label') || b.innerText, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.y), c: b.className } }))
const day = page.getByRole('button', { name: /mer\. 6/ }).locator('visible=true').first()
await day.tap(); await s.settle(1500); await s.shot('planifier', 'apres-toucher-mer6'); s.log.apres1 = await tail()
s.log.postsApres1 = [...s.log.api].filter((a) => /planifier|reordonner/.test(a))
const ann = page.getByRole('button', { name: 'Annuler' })
if (await ann.count()) { await ann.first().tap(); await s.settle(1200); s.log.annule = 'oui' } else s.log.annule = 'pas de bouton Annuler'
// semaine : toucher puis appui long sur une tâche déjà posée
await s.goto('/taches/agenda')
await page.getByText('Semaine', { exact: true }).tap(); await s.settle(500)
await page.getByRole('button', { name: /suivant/i }).first().tap(); await s.settle(900)
await page.locator(':text-is("essai-l5-etape0-semaine"):visible').first().tap(); await s.settle(900); await s.shot('semaine-geste', 'toucher'); s.log.toucher = await tail(500); s.log.toucherDialog = (await g.sheet()).slice(0, 200)
// vue Jour : appui long
const it = page.locator(':text-is("essai-l5-etape0-semaine"):visible').first()
if (await it.count()) { await g.longPress(it); await s.shot('semaine-geste', 'jour-appui-long'); s.log.jourAL = await g.sheet() }
fin(s, '14-deplacer2')
await s.browser.close()

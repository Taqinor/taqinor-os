import { session } from './lib.mjs'
import { fin } from './common.mjs'
const defiler = (page, y) => page.evaluate((y) => { [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).forEach((e) => { e.scrollTop = y }) }, y)
const pos = (page) => page.evaluate(() => [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).map((e) => ({ t: e.tagName + '.' + String(e.className).slice(0, 30), top: Math.round(e.scrollTop), h: e.scrollHeight })))
// 1. commercial : « Fait » sur une activité en bas de page
let s = await session('rev_commercial', 'tel'); let { page } = s
await s.goto('/activites')
const nom = 'essai-l5-etape0-afaire-commercial-2'
await page.getByPlaceholder(/tâche personnelle/).tap(); await page.keyboard.type(nom)
await page.getByRole('button', { name: 'Ajouter', exact: true }).first().tap(); await s.settle(1500)
const ligne = page.locator('tr', { hasText: nom }).filter({ has: page.locator('button') }).first()
await ligne.getByRole('button', { name: 'Fait' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(600)
s.log.avant = await pos(page); await s.shot('fait', 'avant')
await ligne.getByRole('button', { name: 'Fait' }).tap(); await page.waitForTimeout(350); await s.shot('fait', '350ms')
await s.settle(2000); s.log.apresPos = await pos(page); await s.shot('fait', 'apres')
s.log.toasts = await page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert],[data-sonner-toast],[class*=toast]')].map((e) => e.innerText).filter(Boolean))
fin(s, '23-fait-commercial'); await s.browser.close()
// 2. technicien : bas de page
s = await session('rev_technicien', 'tel'); page = s.page
await s.goto('/activites'); await s.settle(1500)
s.log.txt = await s.text()
await s.shot('tech', 'haut')
await page.getByText('Vos activités planifiées', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {})
await page.waitForTimeout(500); await s.shot('tech', 'mes-activites')
await defiler(page, 99999); await page.waitForTimeout(500); await s.shot('tech', 'tout-en-bas')
fin(s, '23-tech'); await s.browser.close()

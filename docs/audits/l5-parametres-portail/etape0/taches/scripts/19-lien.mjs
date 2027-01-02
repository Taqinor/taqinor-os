import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const vue = process.argv[2] || 'tel'
const s = await session('rev_directeur', vue)
const { page } = s
const g = gestes(page, null)
const act = async (l) => (vue === 'tel' ? l.tap() : l.click())
const ouvrirRech = async () => { await s.goto('/taches/recherche'); await page.getByPlaceholder('Chercher dans mes tâches').fill('essai-l5-etape0-lead'); await s.settle(1000) }
await ouvrirRech()
await act(page.getByText('essai-l5-etape0-lead', { exact: false }).locator('visible=true').first()); await s.settle(900)
await s.shot('lien', 'fiche'); await act(page.getByText('Répéter, durée', { exact: false }).locator('visible=true').first()); await page.waitForTimeout(700); await s.shot('lien', 'fiche-plus', true)
s.log.plus = await page.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog], aside, [class*=fiche]')].map((e) => e.innerText).join(' | '); return d.replace(/\n+/g, ' | ').slice(0, 1200) })
s.log.mentionLead = await page.evaluate(() => [...document.querySelectorAll('[role=dialog], [class*=fiche]')].some((e) => /Idrissi|Lié à/i.test(e.innerText)))
await ouvrirRech()
const lien = page.getByText('Mehdi Idrissi', { exact: false }).locator('visible=true').first()
await lien.tap({ force: true }); await s.settle(1800); await s.shot('lien', 'apres-toucher-lien'); s.log.apresLien = { url: page.url(), t: (await s.text()).slice(-200) }
fin(s, '19-lien-' + vue)
await s.browser.close()

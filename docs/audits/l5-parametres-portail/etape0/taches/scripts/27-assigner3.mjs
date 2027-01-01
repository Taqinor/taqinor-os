import { session } from './lib.mjs'
import { fin } from './common.mjs'
let s = await session('rev_directeur', 'desk'); let { page } = s
await s.goto('/crm/leads/2398'); await s.settle(1200)
const t0 = Date.now()
await page.getByRole('tab', { name: 'Activités', exact: true }).first().click(); await s.settle(600)
await page.getByRole('button', { name: /Planifier une activité/ }).first().click(); await page.waitForTimeout(900)
await page.getByRole('button', { name: /Non assigné/ }).locator('visible=true').last().click(); await page.waitForTimeout(900); await s.shot('assign', 'liste-personnes')
s.log.liste = await page.evaluate(() => [...document.querySelectorAll('[role=option],[role=menuitem],[role=listbox] *,[data-radix-popper-content-wrapper] button')].map((e) => e.innerText?.trim()).filter(Boolean).slice(0, 40))
await page.getByText('rev_commercial', { exact: false }).locator('visible=true').last().click(); await page.waitForTimeout(500)
await page.getByPlaceholder('ex: Appeler pour la visite').fill('essai-l5-etape0-assign')
await s.shot('assign', 'avant-creer')
await page.getByRole('button', { name: 'Créer', exact: true }).first().click(); await s.settle(1500); s.log.ms = Date.now() - t0; await s.shot('assign', 'apres-creer')
s.log.apres = (await s.text()).match(/activité\(s\) ouverte.{0,300}/)?.[0]
fin(s, '27-assigner3'); await s.browser.close()
s = await session('rev_commercial', 'tel'); page = s.page
await s.goto('/apps'); await s.shot('recu', 'apps')
await page.getByRole('button', { name: /^Notifications/ }).first().tap(); await s.settle(900); await s.shot('recu', 'cloche'); s.log.cloche = (await s.text()).slice(-900)
await s.goto('/activites'); await s.settle(1000)
const l = page.getByText('essai-l5-etape0-assign').locator('visible=true').first()
s.log.n = await page.getByText('essai-l5-etape0-assign').count()
if (await l.count()) { await l.scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await s.shot('recu', 'activites') }
s.log.txt = (await s.text()).slice(-1500)
await s.goto('/calendrier'); await s.settle(1000); await s.shot('recu', 'calendrier')
fin(s, '27-recu'); await s.browser.close()

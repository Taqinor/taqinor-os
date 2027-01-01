import { session } from './lib.mjs'
import { gestes, fin } from './common.mjs'
const s = await session('rev_directeur', 'tel')
const { page } = s
const cdp = await s.context.newCDPSession(page)
const g = gestes(page, cdp)
await s.goto('/crm/leads/2398')
const t0 = Date.now()
await page.getByRole('button', { name: 'Tâches liées à cette fiche' }).tap(); await page.waitForTimeout(700); await s.shot('lead-creer', 'liste-liee'); s.log.pop = await g.sheet()
await page.getByText('Nouvelle tâche liée').tap(); await s.settle(700); await s.shot('lead-creer', 'saisie'); s.log.saisie = await g.sheet()
await page.keyboard.type('essai-l5-etape0-lead rappeler demain'); await page.waitForTimeout(600); await s.shot('lead-creer', 'saisie-remplie'); s.log.saisieR = await g.sheet()
await page.getByRole('button', { name: 'Ajouter', exact: true }).tap(); await s.settle(1200); await s.shot('lead-creer', 'ajoutee'); s.log.apres = (await s.text()).slice(-400)
s.log.ms = Date.now() - t0
await page.keyboard.press('Escape'); await page.waitForTimeout(600)
await s.goto('/crm/leads/2398')
await page.getByRole('button', { name: 'Tâches liées à cette fiche' }).tap(); await page.waitForTimeout(900); await s.shot('lead-creer', 'relu-sur-la-fiche'); s.log.pop2 = await g.sheet()
// retrouver dans les tâches
await s.goto('/taches/agenda')
await s.goto('/taches/recherche')
await page.getByPlaceholder('Chercher dans mes tâches').fill('essai-l5-etape0-lead'); await s.settle(1000); await s.shot('lead-creer', 'recherche'); s.log.rech = (await s.text()).slice(-400)
await page.getByText('essai-l5-etape0-lead', { exact: false }).locator('visible=true').first().tap(); await s.settle(1000); await s.shot('lead-creer', 'fiche-tache'); s.log.fiche = await g.sheet()
fin(s, '18-lead-creer')
await s.browser.close()

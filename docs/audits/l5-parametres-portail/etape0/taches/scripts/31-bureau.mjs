import { session } from './lib.mjs'
import { fin } from './common.mjs'
const s = await session('rev_directeur', 'desk'); const { page } = s
const dump = async (k, n = 900) => { s.log[k] = (await s.text()).slice(0, n) }
await s.goto('/apps'); await s.shot('bur', 'apps')
await page.getByText('Tâches', { exact: true }).locator('visible=true').first().click(); await s.settle(1200); await s.shot('bur', 'aujourdhui'); await dump('aujourdhui', 1500)
// capture clavier
await page.mouse.click(700, 850)
await page.keyboard.press('n'); await page.waitForTimeout(700); s.log.n = await page.evaluate(() => document.activeElement?.tagName + ' ' + (document.activeElement?.placeholder || ''))
await s.shot('bur', 'touche-n')
const t0 = Date.now()
if (!/TEXTAREA|INPUT/.test(s.log.n)) { await page.getByRole('button', { name: /Ajouter une tâche|Nouvelle tâche|Ajouter/ }).locator('visible=true').first().click(); await page.waitForTimeout(700) }
await page.keyboard.type('essai-l5-etape0-bureau demain 10h'); await s.shot('bur', 'saisie'); await page.keyboard.press('Enter'); await s.settle(900); await s.shot('bur', 'ajoutee'); s.log.msAjout = Date.now() - t0; await dump('ajoutee', 1500)
await page.keyboard.press('Escape')
// fiche en panneau : tache liee au lead
await page.getByText('essai-l5-etape0-retard', { exact: true }).locator('visible=true').first().click(); await s.settle(900); await s.shot('bur', 'fiche-panneau'); await dump('fiche', 1800)
await page.keyboard.press('Escape'); await page.waitForTimeout(500)
// recherche
await s.goto('/taches/recherche'); await page.getByPlaceholder('Chercher dans mes tâches').fill('lead'); await s.settle(1200); await s.shot('bur', 'recherche'); await dump('recherche', 900)
await page.getByText('essai-l5-etape0-lead rappeler').locator('visible=true').first().click(); await s.settle(900); await s.shot('bur', 'fiche-lead'); await dump('ficheLead', 2000)
await page.keyboard.press('Escape')
await s.goto('/taches/agenda'); await s.settle(900); await s.shot('bur', 'agenda-jour'); await dump('agJour', 900)
await page.getByRole('button', { name: 'Semaine', exact: true }).or(page.getByRole('tab', { name: 'Semaine' })).first().click(); await s.settle(900); await s.shot('bur', 'agenda-semaine'); await dump('agSem', 1200)
fin(s, '31-bureau'); await s.browser.close()

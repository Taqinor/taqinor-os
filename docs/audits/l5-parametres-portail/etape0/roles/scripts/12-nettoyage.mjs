// Nettoyage : désactiver MON compte d'essai (menu ⋮, un clic), puis supprimer MON rôle d'essai.
import { session, fermer, ecouter, nouveauJournal, photo, ecrire, aller } from './lib.mjs'
const NOM = 'essai-l5-etape0'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
const ligne = () => page.locator('tbody tr').filter({ has: page.getByText(NOM, { exact: true }) }).first()
const msgs = () => page.$$eval('[role=dialog], [role=alertdialog], [data-sonner-toast], [role=status], [role=alert]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean))
await aller(page, '/admin/users')
await ligne().hover(); await ligne().locator('button').last().click(); await page.waitForTimeout(400)
await page.locator('[role=menu] [role=menuitem]').filter({ hasText: /^\s*Désactiver/ }).click(); await page.waitForTimeout(2500)
J.mesures.desactiver = { messages: await msgs(), ligne: await ligne().innerText() }
await ligne().scrollIntoViewIfNeeded(); await photo(page, 'bur-dir-essai-compte-desactive-5')
await ligne().hover(); await ligne().locator('button').last().click(); await page.waitForTimeout(400)
J.mesures.menuInactif = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => x.innerText.trim())); await page.keyboard.press('Escape')
await aller(page, '/admin/roles')
J.mesures.roleAvant = await ligne().innerText()
await ligne().hover(); await ligne().locator('button').last().click(); await page.waitForTimeout(400)
await page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Supprimer' }).click(); await page.waitForTimeout(900)
const d = page.locator('[role=dialog], [role=alertdialog]')
J.mesures.roleDialogue = (await d.count()) ? await d.first().innerText() : null
await photo(page, 'bur-dir-essai-role-suppr-6')
if (J.mesures.roleDialogue) { if (!J.mesures.roleDialogue.includes(NOM)) throw new Error('mauvaise cible'); await d.getByRole('button', { name: 'Supprimer' }).click() }
await page.waitForTimeout(2000)
J.mesures.roleRetour = await msgs(); J.mesures.roleReste = await ligne().count()
J.mesures.nbRoles = await page.locator('tbody tr').count()
await aller(page, '/admin/users')
J.mesures.comptesEssai = await page.$$eval('tbody tr', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter((t) => /essai-l5/.test(t)))
await fermer(s); ecrire('12-nettoyage', J)
console.log(JSON.stringify(J.mesures, null, 1), J.reseau)

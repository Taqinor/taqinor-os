// Admin Ventes (lit les comptes, sans users_gerer) : que lui propose l'écran ? Un seul essai de création (compte d'essai).
import { randomBytes } from 'node:crypto'
import { session, fermer, ecouter, nouveauJournal, photo, texte, ecrire, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_adminventes'); const { page } = s
ecouter(page, J)
await aller(page, '/admin/users')
J.mesures.url = page.url()
const lignes = () => page.$$eval('tbody tr', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')))
J.mesures.lignesAvant = (await lignes()).filter((l) => /rev_technicien |rev_responsable |essai/.test(l))
await photo(page, 'bur-adminventes-users-1')
const ligne = (nom) => page.locator('tbody tr').filter({ has: page.getByText(nom, { exact: true }) }).first()
await ligne('rev_technicien').hover(); await ligne('rev_technicien').locator('button').last().click(); await page.waitForTimeout(400)
J.mesures.menu = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => x.innerText.trim()))
await photo(page, 'bur-adminventes-users-menu-2'); await page.keyboard.press('Escape')
J.mesures.boutonNouveau = await page.getByRole('button', { name: /Nouvel utilisateur/ }).count()
if (J.mesures.boutonNouveau) {
  await page.getByRole('button', { name: /Nouvel utilisateur/ }).click(); await page.waitForTimeout(900)
  const champ = (t) => page.locator(`main input[type=${t}]`)
  await page.getByLabel(/Nom d'utilisateur/).fill('essai-l5-etape0')
  await champ('password').first().fill('Es!' + randomBytes(12).toString('base64url') + '9a')
  await page.getByRole('button', { name: 'Créer', exact: true }).click(); await page.waitForTimeout(2500)
  J.mesures.apresCreer = await texte(page, 'main', 900)
  J.mesures.alertes = await page.$$eval('[role=alert], [data-sonner-toast], [role=status]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ')).filter(Boolean))
  await photo(page, 'bur-adminventes-users-creer-refus-3')
}
await fermer(s)
ecrire('09-adminventes', J)
console.log(JSON.stringify(J.mesures, null, 1), [...new Set(J.reseau)])

// Directeur : chemin vers la sécurité de son compte ; porteurs d'un rôle ; onglet Équipe (regarder seulement).
import { session, fermer, ecouter, nouveauJournal, photo, ecrire, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
await page.route('**/api/**', (r) => { const m = r.request().method(); return ['GET', 'HEAD', 'OPTIONS'].includes(m) || /refresh/.test(r.request().url()) ? r.continue() : r.abort() })
const main = async () => (await page.locator('main').first().innerText()).replace(/\n+/g, ' · ')
await aller(page, '/parametres')
const onglet = page.locator('main').getByText('Sécurité du compte', { exact: true }).first()
J.mesures.ongletSecurite = await onglet.count() ? await onglet.boundingBox() : null
J.mesures.entrees = (await main()).slice(0, 2500)
const champ = page.getByPlaceholder(/Rechercher un réglage/).first()
for (const mot of ['mot de passe', 'double authentification', 'session']) {
  await champ.fill(mot); await page.waitForTimeout(700)
  J.mesures['recherche ' + mot] = (await main()).slice(0, 500)
  await photo(page, `bur-dir-recherche-reglage-${mot.split(' ')[0]}`)
}
await aller(page, '/admin/roles')
J.mesures.lignesRoles = (await page.locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).filter((x) => /Technicien /.test(x))
const b = page.getByRole('button', { name: /1\d utilisateurs/ }).first()
await b.click(); await page.waitForTimeout(1200)
const t = page.getByText(/Utilisateurs — Technicien/i).first()
J.mesures.porteurs = { lien: await b.boundingBox(), liste: (await t.count()) ? await t.boundingBox() : null }
await photo(page, 'bur-dir-roles-porteurs-apres-clic')
await aller(page, '/parametres')
const eq = page.locator('main').getByText(/^Équipe|Organisation/).first()
J.mesures.ongletEquipe = (await eq.count()) ? await eq.innerText() : null
if (await eq.count()) { await eq.click(); await page.waitForTimeout(2500); J.mesures.equipe = (await main()).split('Exports planifiés').pop().slice(0, 1500); J.mesures.equipeUrl = page.url().split('/').pop(); await photo(page, 'bur-dir-equipe-1') }
await fermer(s); ecrire('15-chemins', J)
console.log(JSON.stringify({ ...J.mesures, entrees: J.mesures.entrees.slice(0, 1800) }, null, 1))

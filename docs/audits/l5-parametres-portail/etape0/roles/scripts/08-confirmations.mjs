// Confirmations Désactiver / Supprimer : lues puis ANNULÉES ; toute écriture est coupée avant de partir.
import { session, fermer, ecouter, nouveauJournal, photo, texte, ecrire, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_responsable'); const { page } = s
ecouter(page, J)
const coupees = []
await page.route('**/api/**', (r) => { const m = r.request().method(); if (['GET', 'HEAD', 'OPTIONS'].includes(m) || /refresh/.test(r.request().url())) return r.continue(); coupees.push(`${m} ${new URL(r.request().url()).pathname}`); return r.abort() })
await aller(page, '/parametres?onglet=securite_compte')
J.mesures.champsMdp = await page.$$eval('main input[type=password]', (e) => e.map((x) => ({ longueurValeur: x.value.length, indication: x.placeholder, auto: x.getAttribute('autocomplete') })))
const ligne = (nom) => page.locator('tbody tr').filter({ has: page.getByText(nom, { exact: true }) }).first()
for (const [nom, action] of [['rev_technicien', 'Désactiver'], ['rev_technicien', 'Supprimer'], ['rev_responsable', 'Désactiver']]) {
  await aller(page, '/admin/users')
  await ligne(nom).hover(); await ligne(nom).locator('button').last().click(); await page.waitForTimeout(400)
  const avant = coupees.length
  await page.locator('[role=menu] [role=menuitem]').filter({ hasText: action }).click(); await page.waitForTimeout(900)
  const d = page.locator('[role=dialog], [role=alertdialog]')
  const k = `${action} ${nom}`
  J.mesures[k] = { dialogue: (await d.count()) ? await d.first().innerText() : null, ecrituresParties: coupees.slice(avant) }
  await photo(page, `bur-resp-users-confirm-${action}-${nom}`)
  const a = d.getByRole('button', { name: 'Annuler' }); if (await a.count()) await a.first().click()
}
await fermer(s)
J.mesures.coupees = coupees
ecrire('08-confirmations', J); console.log(JSON.stringify(J.mesures, null, 1))

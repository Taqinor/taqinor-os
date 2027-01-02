// Onglet Sécurité du compte (sans toucher 2FA ni sessions) ; écran Utilisateurs en lecture ; éditeur de rôle vu par un non-admin.
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme, aller, ECRAN } from './lib.mjs'
const [profil, code] = process.argv.slice(2)
const J = nouveauJournal()
const s = await session(profil); const { page } = s
ecouter(page, J)
// Garde : tout ce qui écrit sur les comptes, rôles ou la sécurité est coupé.
await page.route('**/api/django/{users,roles,auth/2fa,auth/sessions,auth/change-password,parametres}**/**', (r) => r.request().method() === 'GET' ? r.continue() : r.abort())
const glisser = (y) => page.evaluate((y) => { const x = document.querySelector('main'); if (x) x.scrollTop = y; return x ? x.scrollHeight : 0 }, y)
await aller(page, '/parametres?onglet=securite_compte')
J.mesures.securite = (await texte(page, 'main', 20000))
J.mesures.nbRevoquer = await page.getByRole('button', { name: 'Révoquer' }).count()
const H = await glisser(0); J.mesures.securiteHauteur = H
await photo(page, `bur-${code}-securite-1`)
await glisser(H); await page.waitForTimeout(400); await photo(page, `bur-${code}-securite-bas-2`)
J.mesures.securiteFin = (await texte(page, 'main', 60000)).slice(-1200)
await aller(page, '/admin/users')
J.mesures.usersTexte = await texte(page, 'main', 6000)
const ligne = (nom) => page.locator('tbody tr').filter({ has: page.getByText(nom, { exact: true }) }).first()
for (const nom of ['demo_admin', 'rev_directeur', 'rev_technicien', profil]) {
  await ligne(nom).hover(); await ligne(nom).locator('button').last().click(); await page.waitForTimeout(400)
  J.mesures['menu ' + nom] = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => `${x.innerText.trim()}${x.getAttribute('aria-disabled') ? ' (grisé)' : ''}`))
  await photo(page, `bur-${code}-users-menu-${nom}`)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
}
await page.getByRole('button', { name: /Nouvel utilisateur/ }).click(); await page.waitForTimeout(1200)
const zone = async () => (await page.locator('[role=dialog]').count()) ? '[role=dialog]' : 'main'
const champs = async () => page.$$eval(`${await zone()} input, ${await zone()} select, ${await zone()} textarea, ${await zone()} [role=combobox], ${await zone()} [role=switch]`, (e) => e.filter((x) => x.getBoundingClientRect().width > 0).map((x) => `${x.tagName}|${x.type || x.getAttribute('role') || ''}|${(x.labels?.[0]?.innerText || x.getAttribute('aria-label') || x.placeholder || x.innerText || '').replace(/\s+/g, ' ').slice(0, 60)}|requis:${x.required}|auto:${x.getAttribute('autocomplete')}`))
J.mesures.nouvelZone = await zone()
J.mesures.nouvelChamps = await champs()
J.mesures.nouvelTexte = (await texte(page, await zone(), 3000))
await photo(page, `bur-${code}-users-nouveau-1`)
const rs = page.locator(`${await zone()} select`)
J.mesures.selects = await rs.evaluateAll((e) => e.map((x) => [...x.options].map((o) => o.text)))
const combo = page.locator(`${await zone()} [role=combobox]`)
for (let i = 0; i < Math.min(await combo.count(), 3); i++) { await combo.nth(i).click(); await page.waitForTimeout(500); J.mesures['combo' + i] = await page.$$eval('[role=option]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' '))); await photo(page, `bur-${code}-users-nouveau-combo-${i}`); await page.keyboard.press('Escape'); await page.waitForTimeout(300) }
await aller(page, '/admin/users')
await ligne('rev_technicien').hover(); await ligne('rev_technicien').locator('button').last().click(); await page.waitForTimeout(400)
const mod = page.locator('[role=menu] [role=menuitem]').filter({ hasText: /Modifier/ })
if (await mod.count()) { await mod.first().click(); await page.waitForTimeout(1200); J.mesures.modifierChamps = await champs(); J.mesures.modifierTexte = await texte(page, await zone(), 3000); await photo(page, `bur-${code}-users-modifier-1`); await page.keyboard.press('Escape') }
await aller(page, '/admin/roles')
for (const nom of ['Commercial', 'Directeur']) {
  await aller(page, '/admin/roles')
  await ligne(nom).hover()
  const b = ligne(nom).getByRole('button', { name: 'Modifier' })
  J.mesures['modifier visible ' + nom] = await b.count()
  if (!(await b.count())) continue
  await b.click(); await page.waitForTimeout(1500)
  J.mesures['editeur ' + nom] = await page.evaluate(() => { const c = [...document.querySelectorAll('main button[role=checkbox]')]; return { cases: c.length, desactivees: c.filter((x) => x.disabled).length, tete: document.querySelector('main').innerText.slice(0, 400), bouton: [...document.querySelectorAll('main button')].filter((x) => /Mettre à jour|Enregistrer/.test(x.innerText)).map((x) => x.innerText + (x.disabled ? ' (grisé)' : ' (actif)')) } })
  await photo(page, `bur-${code}-roles-editeur-${nom}`)
}
await fermer(s)
ecrire(`07-securite-users-${code}`, J)
const m = J.mesures
console.log('SECURITE', m.securiteHauteur, 'revoquer', m.nbRevoquer, '\n', m.securiteFin.replace(/\n+/g, ' · ').slice(-700))
for (const k of Object.keys(m).filter((k) => /^menu |^combo|^modifier visible|^editeur|selects|Champs|Zone/.test(k))) console.log(k, JSON.stringify(m[k]))
console.log('NOUVEAU', m.nouvelTexte.replace(/\n+/g, ' · ')); console.log('MODIFIER', (m.modifierTexte || '').replace(/\n+/g, ' · '))
console.log([...new Set(J.reseau)], J.notes)

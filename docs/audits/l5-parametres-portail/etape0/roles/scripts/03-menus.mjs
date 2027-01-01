// Menu du compte, et menus latéraux des applications qui portent le module (Paramètres, Administration avancée).
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme, aller, ECRAN } from './lib.mjs'
const profil = process.argv[2], vue = process.argv[3] || 'bur', code = process.argv[4]
const J = nouveauJournal()
const s = await session(profil, vue); const { page } = s
ecouter(page, J)
await aller(page, '/apps')
J.mesures.apps = await page.$$eval('button[aria-label^="Ajouter "]', (e) => e.map((b) => b.getAttribute('aria-label').replace('Ajouter ', '').replace(' aux favoris', '')))
J.mesures.appsBrut = (await texte(page, 'main', 2000)).replace(/\n+/g, ' · ')
await photo(page, `${vue}-${code}-apps-1`, true)
if (vue === 'tel') { J.mesures.appsMesure = await mesurer(page) }
await page.locator('button[aria-label*="Menu utilisateur"]').first().click({ timeout: 5000 }).catch((e) => J.notes.push('menu compte: ' + e.message.slice(0, 100)))
await page.waitForTimeout(600)
J.mesures.menuCompte = await page.$$eval('[role=menu] [role=menuitem], [role=menu] a, [role=menu] button', (els) => els.map((e) => `${e.innerText.replace(/\s+/g, ' ').trim()}|${e.getAttribute('href') || ''}|h${Math.round(e.getBoundingClientRect().height)}`))
J.mesures.menuCompteTexte = (await texte(page, '[role=menu]')).replace(/\n+/g, ' · ')
await photo(page, `${vue}-${code}-menu-compte-2`)
await page.keyboard.press('Escape')
const entrees = async () => page.$$eval('aside a[href], nav a[href]', (els) => [...new Set(els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => `${e.innerText.replace(/\s+/g, ' ').trim()}|${e.getAttribute('href')}`))])
for (const chemin of process.argv.slice(5)) {
  J.mesures[chemin + ' ms'] = await aller(page, chemin)
  J.mesures[chemin] = { url: page.url().replace(ECRAN, ''), menu: await entrees(), mesure: await mesurer(page) }
  await photo(page, `${vue}-${code}-menu-${chemin.replace(/\W+/g, '-').replace(/^-/, '')}`)
}
await fermer(s)
ecrire(`03-menus-${code}-${vue}`, J)
console.log(JSON.stringify(J.mesures, null, 0), '\n', [...new Set(J.reseau)].join('\n'))

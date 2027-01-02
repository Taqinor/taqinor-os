// Écran Rôles (directeur) : menu de ligne, éditeur d'un rôle système en LECTURE (jamais enregistrer), porteurs.
import { session, fermer, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme, aller, ECRAN } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
// Garde : aucune écriture de rôle ne doit partir de ce script.
await page.route('**/api/django/roles/**', (r) => r.request().method() === 'GET' ? r.continue() : r.abort())
await aller(page, '/admin/roles')
const ligne = (nom) => page.locator('tbody tr').filter({ has: page.getByText(nom, { exact: true }) }).first()
for (const nom of ['Commercial', 'Directeur']) {
  await ligne(nom).locator('button').last().click(); await page.waitForTimeout(400)
  J.mesures['menu ' + nom] = await page.$$eval('[role=menu] [role=menuitem]', (e) => e.map((x) => x.innerText.trim()))
  await photo(page, `bur-dir-roles-menu-${nom}`)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
}
// porteurs
await page.getByRole('button', { name: /11 utilisateurs/ }).click().catch((e) => J.notes.push(e.message.slice(0, 80))); await page.waitForTimeout(500)
J.mesures.porteurs = (await texte(page, 'tbody', 3000)).replace(/\n+/g, ' · ')
await photo(page, 'bur-dir-roles-porteurs')
await aller(page, '/admin/roles')
const lireEditeur = () => page.evaluate(() => {
  const main = document.querySelector('main')
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const cases = [...main.querySelectorAll('input[type=checkbox], [role=checkbox], [role=switch]')].filter(vis).map((c) => {
    const lab = c.closest('label') || (c.id && main.querySelector(`label[for="${CSS.escape(c.id)}"]`)) || c.parentElement
    return { texte: (lab?.innerText || c.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), coche: c.getAttribute('aria-checked') ? c.getAttribute('aria-checked') === 'true' : c.checked, tag: c.tagName, y: Math.round(c.getBoundingClientRect().top + window.scrollY + (main.scrollTop || 0)), h: Math.round((c.closest('label') || c).getBoundingClientRect().height), desactive: c.disabled === true }
  })
  const sc = [document.scrollingElement, ...document.querySelectorAll('main, main *')].filter((x) => x.scrollHeight > x.clientHeight + 40 && (x === document.scrollingElement || /(auto|scroll)/.test(getComputedStyle(x).overflowY))).map((x) => ({ tag: x.tagName, cls: String(x.className).slice(0, 40), h: x.scrollHeight, vu: x.clientHeight }))
  return { cases, defilement: sc, texte: main.innerText }
})
const glisser = (y) => page.evaluate((y) => { const x = [document.scrollingElement, ...document.querySelectorAll('main, main *')].find((n) => n.scrollHeight > n.clientHeight + 40 && (n === document.scrollingElement || /(auto|scroll)/.test(getComputedStyle(n).overflowY))); if (x) x.scrollTop = y; return x ? x.scrollHeight : 0 }, y)
for (const nom of ['Commercial', 'Technicien', 'Directeur']) {
  await aller(page, '/admin/roles')
  await ligne(nom).locator('button').last().click(); await page.waitForTimeout(400)
  const t = Date.now()
  await page.locator('[role=menu] [role=menuitem]').filter({ hasText: 'Modifier' }).click()
  await page.getByText('Modifier : ' + nom).waitFor(); await page.waitForTimeout(900)
  J.mesures['ouvrir éditeur ms ' + nom] = Date.now() - t
  J.mesures['editeur ' + nom] = await lireEditeur()
  J.mesures['editeur mesure ' + nom] = await mesurer(page)
  const H = await glisser(0)
  let i = 1
  for (let y = 0; y < H && i <= (nom === 'Commercial' ? 12 : 1); y += 800, i++) { await glisser(y); await page.waitForTimeout(200); await photo(page, `bur-dir-roles-editeur-${nom}-${i}`) }
  J.mesures['pages ' + nom] = H / 900
}
await aller(page, '/admin/roles')
await page.getByRole('button', { name: /Nouveau rôle/ }).click(); await page.waitForTimeout(1200)
J.mesures.nouveau = await texte(page, 'main', 14000)
J.mesures.nouveauControles = await page.$$eval('main input:not([type=checkbox]), main select, main [role=combobox], main button:not([role=checkbox])', (e) => e.map((x) => `${x.tagName}|${x.type || ''}|${(x.getAttribute('aria-label') || x.innerText || x.placeholder || '').slice(0, 50)}`))
await photo(page, 'bur-dir-roles-nouveau-1')
await fermer(s)
ecrire('04-roles', J)
const m = J.mesures
console.log(m['menu Commercial'], m['menu Directeur'], '\n', m.porteurs.slice(0, 900))
for (const n of ['Commercial', 'Technicien', 'Directeur']) { const e = m['editeur ' + n]; console.log(n, m['ouvrir éditeur ms ' + n], 'cases', e.cases.length, 'cochées', e.cases.filter((c) => c.coche).length, 'désactivées', e.cases.filter((c) => c.desactive).length, JSON.stringify(e.defilement), m['pages ' + n], JSON.stringify(m['editeur mesure ' + n])) }
const t = m['editeur Commercial'].texte
console.log(t.slice(t.indexOf('UX — VUES')))
console.log(m.nouveauControles, J.notes, [...new Set(J.reseau)])

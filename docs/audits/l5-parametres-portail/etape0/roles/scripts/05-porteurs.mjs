// Rejeu : « 11 utilisateurs » (voir les porteurs) ; bas de l'éditeur ; Annuler ; recherche d'un droit.
import { session, fermer, ecouter, nouveauJournal, photo, texte, ecrire, calme, aller } from './lib.mjs'
const J = nouveauJournal()
const s = await session('rev_directeur'); const { page } = s
ecouter(page, J)
await page.route('**/api/django/roles/**', (r) => r.request().method() === 'GET' ? r.continue() : r.abort())
await aller(page, '/admin/roles')
for (const re of [/11 utilisateurs/, /2 utilisateurs/]) {
  const avant = (await texte(page, 'body', 20000))
  await page.getByRole('button', { name: re }).first().click(); await page.waitForTimeout(1500)
  const apres = await texte(page, 'body', 20000)
  J.mesures[String(re)] = { expanded: await page.getByRole('button', { name: re }).first().getAttribute('aria-expanded'), nouveau: apres.split('\n').filter((l) => !avant.includes(l)).join(' · ').slice(0, 600), demo_tech_visible: /demo_tech|rev_tech/.test(apres) }
  await photo(page, `bur-dir-roles-porteurs-${J.mesures[String(re)] && (String(re).match(/\d+/)[0])}`, true)
  await page.getByRole('button', { name: re }).first().click(); await page.waitForTimeout(400)
}
await page.locator('tbody tr').filter({ has: page.getByText('Commercial', { exact: true }) }).first().hover()
await page.locator('tbody tr').filter({ has: page.getByText('Commercial', { exact: true }) }).first().getByRole('button', { name: 'Modifier' }).click()
await page.getByText('Modifier : Commercial').waitFor(); await page.waitForTimeout(600)
J.mesures.champsRecherche = await page.$$eval('main input[type=text], main input[type=search]', (e) => e.map((x) => x.placeholder || x.getAttribute('aria-label')))
await page.getByRole('button', { name: 'Annuler' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300)
await photo(page, 'bur-dir-roles-editeur-pied')
J.mesures.piedTexte = (await texte(page, 'main', 20000)).split('Applications visibles')[1]?.split('Annuler')[0].slice(0, 200)
// Décocher une case puis Annuler : demande-t-on confirmation ?
let dialogues = []
page.on('dialog', async (d) => { dialogues.push(d.message()); await d.dismiss() })
await page.getByRole('checkbox').first().click(); await page.waitForTimeout(200)
await page.getByRole('button', { name: 'Annuler' }).click(); await page.waitForTimeout(800)
J.mesures.annuler = { dialogues, dialogue: await page.locator('[role=dialog],[role=alertdialog]').count(), editeurEncoreLa: await page.getByText('Modifier : Commercial').count() }
await fermer(s)
ecrire('05-porteurs', J)
console.log(JSON.stringify(J, null, 1))

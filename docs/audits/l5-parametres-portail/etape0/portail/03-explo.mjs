import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
await page.goto(BASE + '/crm'); await calme(page)
await cap(page, 'bureau-directeur-client-1')
j.etapes.clients = { texte: await texte(page, 900, 'main'), boutons: await page.locator('main button').allTextContents() }
const b = page.getByRole('button', { name: /nouveau client|ajouter.*client|\+ client/i }).first()
if (await b.count()) { await b.click(); await calme(page); await cap(page, 'bureau-directeur-client-2'); j.etapes.form = await texte(page, 1500, '[role=dialog]') ; j.etapes.champs = await page.locator('[role=dialog] input, [role=dialog] select, [role=dialog] textarea, [role=dialog] [role=combobox]').evaluateAll((els) => els.map((e) => (e.name || e.id || e.placeholder || e.type || e.textContent) + (e.required ? '*' : ''))) }
await page.keyboard.press('Escape')
await page.goto(BASE + '/admin/users'); await calme(page)
await cap(page, 'bureau-directeur-users-1')
j.etapes.users = await texte(page, 3000, 'main')
ecrire('03-explo.json', j)
console.log(JSON.stringify(j.etapes, null, 1)); console.log(JSON.stringify(j.reseau))
await browser.close()

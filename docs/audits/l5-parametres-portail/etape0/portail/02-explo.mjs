import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
const liens = () => page.evaluate(() => [...document.querySelectorAll('aside a, nav a, main a')].map((e) => e.textContent.trim() + ' → ' + e.getAttribute('href')))
for (const app of ['TIERS','CRM','PARAMÈTRES']) {
  await page.goto(BASE + '/apps'); await calme(page)
  await page.getByText(app, { exact: true }).first().click(); await calme(page)
  j.etapes[app] = { url: page.url().replace(BASE,''), liens: await liens() }
  await cap(page, `bureau-directeur-explo-${app.normalize('NFD').replace(/[^A-Za-z]/g,'').toLowerCase()}-1`)
}
ecrire('02-explo.json', j)
console.log(JSON.stringify(j.etapes))
await browser.close()

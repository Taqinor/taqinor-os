// Écran de connexion, bureau et téléphone. UN essai faux par vue, sur un identifiant inventé.
import { chromium, ECRAN, BUREAU, TEL, TELOPT, ecouter, nouveauJournal, photo, mesurer, texte, ecrire, calme } from './lib.mjs'
const J = nouveauJournal()
const browser = await chromium.launch()
for (const [vue, taille, opt] of [['bur', BUREAU, {}], ['tel', TEL, TELOPT]]) {
  const context = await browser.newContext({ viewport: taille, locale: 'fr-FR', ...opt })
  const page = await context.newPage(); ecouter(page, J)
  const t0 = Date.now()
  await page.goto(ECRAN + '/login'); await page.locator('input[type=password]').waitFor()
  J.mesures[vue + '-chargement-ms'] = Date.now() - t0
  await calme(page)
  await photo(page, `${vue}-anonyme-connexion-1`, true)
  J.mesures[vue] = await mesurer(page)
  J.mesures[vue + '-texte'] = await texte(page)
  J.mesures[vue + '-champs'] = await page.$$eval('input,button,a', (els) => els.map((e) => ({ tag: e.tagName, type: e.type, name: e.name, id: e.id, auto: e.getAttribute('autocomplete'), cap: e.getAttribute('autocapitalize'), spell: e.getAttribute('spellcheck'), inputmode: e.getAttribute('inputmode'), ph: e.placeholder, label: e.labels?.[0]?.innerText || e.getAttribute('aria-label') || e.innerText, h: Math.round(e.getBoundingClientRect().height), police: getComputedStyle(e).fontSize, href: e.getAttribute('href') })))
  J.mesures[vue + '-focus-initial'] = await page.evaluate(() => document.activeElement?.tagName + ' ' + (document.activeElement?.name || document.activeElement?.id || ''))
  const ordre = []
  for (let i = 0; i < 7; i++) { await page.keyboard.press('Tab'); ordre.push(await page.evaluate(() => { const a = document.activeElement; return a.tagName + ':' + (a.getAttribute('aria-label') || a.name || a.innerText || '').slice(0, 40) })) }
  J.mesures[vue + '-ordre-tab'] = ordre
  // envoi à vide
  await page.locator('button[type=submit]').click(); await page.waitForTimeout(500)
  await photo(page, `${vue}-anonyme-connexion-vide-2`)
  J.mesures[vue + '-vide'] = await page.$$eval('input', (els) => els.map((e) => e.validationMessage))
  // un essai faux, identifiant inventé
  const champ = page.locator('input:not([type=password]):not([type=checkbox])').first()
  await champ.fill('essai-l5-inconnu')
  await page.locator('input[type=password]').fill('faux-volontaire')
  const t1 = Date.now()
  await page.keyboard.press('Enter'); await calme(page, 900)
  J.mesures[vue + '-erreur-ms'] = Date.now() - t1
  await photo(page, `${vue}-anonyme-connexion-erreur-3`, true)
  J.mesures[vue + '-apres-erreur'] = await texte(page)
  J.mesures[vue + '-apres-erreur-valeurs'] = await page.$$eval('input', (els) => els.map((e) => ({ type: e.type, longueur: e.value.length })))
  // voir le mot de passe
  const oeil = page.locator('button[aria-label*="mot de passe" i]').first()
  if (await oeil.count()) { await oeil.click(); await photo(page, `${vue}-anonyme-connexion-voir-4`) }
  if (vue === 'bur') {
    for (const chemin of ['/admin/roles', '/mot-de-passe', '/register', '/mot-de-passe-oublie']) {
      await page.goto(ECRAN + chemin); await calme(page)
      J.mesures['anonyme ' + chemin] = { url: page.url().replace(ECRAN, ''), texte: await texte(page, 'body', 500) }
      await photo(page, `bur-anonyme-adresse-${chemin.replace(/\W+/g, '-')}`)
    }
  }
  await context.close()
}
await browser.close()
ecrire('01-connexion', J)

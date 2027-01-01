import { rmSync } from 'node:fs'
import { journal, calme, cap, mesure, texte, ecrire, BASE } from './outils.mjs'
import { EMAIL, ETAT, tirer, poserMotDePasse, navigateurClient } from './client.mjs'
const j = journal(); const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
rmSync(ETAT, { force: true })
const p1 = tirer(), p2 = tirer()
await poserMotDePasse(p1)
const { browser, context, page } = await navigateurClient(j, true)
try {
  await page.goto(BASE + '/portail/client'); await calme(page)
  await cap(page, 'tel-client-premiere-1')
  log('connexion', { ...(await mesure(page)), texte: await texte(page) })
  await page.locator('input').first().fill(EMAIL); await page.locator('input[type=password]').first().fill(p1)
  let t = Date.now()
  await page.locator('button[type=submit]').click(); await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 }); await calme(page)
  log('apresConnexion', { ms: Date.now() - t, ...(await mesure(page)), texte: await texte(page) })
  await cap(page, 'tel-client-premiere-2', true)
  const pw = page.locator('input[type=password]')
  if (await pw.count() >= 3) {
    await pw.nth(0).fill(p1); await pw.nth(1).fill(p2); await pw.nth(2).fill(p2)
    t = Date.now()
    await page.getByRole('button', { name: 'Valider mon mot de passe' }).click(); await calme(page, 1200)
    await cap(page, 'tel-client-premiere-3')
    log('apresChangement', { ms: Date.now() - t, url: page.url().replace(BASE, ''), texte: await texte(page) })
    const suite = page.locator('main a, main button').filter({ hasText: /continuer|accueil|espace|tableau/i })
    if (await suite.count()) { await suite.first().click(); await calme(page); await cap(page, 'tel-client-premiere-4', true); log('accueil', { url: page.url().replace(BASE, ''), texte: await texte(page) }) }
  }
  await context.storageState({ path: ETAT })
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'tel-client-premiere-erreur') }
ecrire('07-premiere.json', j); console.log('reseau', JSON.stringify(j.reseau))
await browser.close()

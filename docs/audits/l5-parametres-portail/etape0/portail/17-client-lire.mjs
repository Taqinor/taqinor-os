import { brancher, journal, calme, cap, ecrire, mesure, texte, BASE } from './outils.mjs'
import { ETAT, EMAIL, tirer, poserMotDePasse, navigateurClient } from './client.mjs'
const j = journal()
let { browser, context, page } = await navigateurClient(j, true)
await page.goto(BASE + '/portail/client'); await calme(page, 1200)
if (!(await page.locator('nav a[href^="/portail/client"]').count())) {
  await browser.close()
  console.log('session expirée, reconnexion')
  const mdp = tirer(), mdp2 = tirer()
  await poserMotDePasse(mdp)
  ;({ browser, context, page } = await navigateurClient(j, true))
  await context.clearCookies()
  await page.goto(BASE + '/login'); await calme(page)
  await page.locator('input:not([type=password])').first().fill(EMAIL); await page.locator('input[type=password]').fill(mdp)
  await page.getByRole('button', { name: 'Se connecter' }).click(); await calme(page, 1500)
  if (page.url().includes('mot-de-passe')) {
    const c = page.locator('main input[type=password], input[type=password]')
    await c.nth(0).fill(mdp); await c.nth(1).fill(mdp2); await c.nth(2).fill(mdp2)
    await page.getByRole('button', { name: 'Valider mon mot de passe' }).click(); await calme(page, 2500)
  }
  await context.storageState({ path: ETAT })
}
await browser.close()
const routes = ['', '/devis', '/factures', '/livraisons', '/chantiers', '/documents', '/sav', '/equipe', '/contrats', '/consommation', '/mes-donnees', '/mot-de-passe'].map((x) => '/portail/client' + x)
for (const tel of [true, false]) {
  const n = await navigateurClient(j, tel)
  for (const r of routes) {
    const nom = (r.replace('/portail/client', '').replace(/\//g, '') || 'accueil')
    const t0 = Date.now()
    await n.page.goto(BASE + r); try { await n.page.waitForLoadState('networkidle', { timeout: 8000 }) } catch {}
    const ms = Date.now() - t0
    await n.page.waitForTimeout(500)
    await cap(n.page, `${tel ? 'tel' : 'bureau'}-client-${nom}-10`, !tel)
    const m = await mesure(n.page)
    j.etapes[(tel ? 'tel ' : 'bureau ') + nom] = { ms, url: m.url, titres: m.titre, tailles: m.taillesTexte, cibles: m.cibles, sous44: m.ciblesSous44, hauteur: m.hauteurPage, texte: await texte(n.page, 2000, 'main') }
    if (!tel) console.log('=== ' + nom, ms, 'ms\n' + j.etapes['bureau ' + nom].texte)
  }
  await n.context.storageState({ path: ETAT })
  await n.browser.close()
}
ecrire('17-client-lire.json', j)
console.log(JSON.stringify(j.reseau)); console.log(JSON.stringify(j.console.slice(0, 12)))

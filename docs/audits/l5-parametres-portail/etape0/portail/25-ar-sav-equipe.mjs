import { journal, calme, cap, ecrire, mesure, texte, BASE } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const main = async (p) => (await texte(p, 1500, 'body')).replace(/\n+/g, ' | ')
const boite = async (l) => { const b = await l.boundingBox(); return b ? { x: Math.round(b.x), fin: Math.round(b.x + b.width), h: Math.round(b.height) } : null }
// 1. Arabe, bureau (le bouton AR est hors écran au téléphone), puis relecture au téléphone
let n = await navigateurClient(j, false); let p = n.page
await p.goto(BASE + '/portail/client'); await calme(p, 900)
const ar = p.getByRole('button', { name: 'AR', exact: true }); await ar.click(); await calme(p, 1200)
const routes = ['', 'devis', 'factures', 'chantiers', 'documents', 'sav', 'equipe', 'mes-donnees', 'mot-de-passe', 'contrats', 'consommation', 'livraisons']
for (const nom of routes) {
  await p.goto(BASE + '/portail/client' + (nom ? '/' + nom : '')); await calme(p, 800)
  const cle = 'ar ' + (nom || 'accueil'); await cap(p, `bureau-client-ar-${nom || 'accueil'}-1`, true)
  const m = await mesure(p); log(cle, { lang: m.lang, dir: m.dir, texte: await main(p) })
}
await n.context.storageState({ path: ETAT }); await n.browser.close()
n = await navigateurClient(j, true); p = n.page
for (const nom of ['', 'factures']) { await p.goto(BASE + '/portail/client' + (nom ? '/' + nom : '')); await calme(p, 900); await cap(p, `tel-client-ar-${nom || 'accueil'}-1`) ; const m = await mesure(p); log('tel ar ' + nom, { dir: m.dir, nav: m.nav.map((x) => [x.t, x.x, x.fin]) }) }
await n.browser.close()
// retour au français
n = await navigateurClient(j, false); p = n.page
await p.goto(BASE + '/portail/client'); await calme(p, 900)
const fr = p.getByRole('button', { name: 'FR', exact: true }); if (await fr.count()) { await fr.click(); await calme(p, 900) }
await n.context.storageState({ path: ETAT }); await n.browser.close()
// 2. Demande SAV et équipe, au téléphone
n = await navigateurClient(j, true); p = n.page
try {
  await p.goto(BASE + '/portail/client/sav'); await calme(p, 900)
  const champs = p.locator('main input, main textarea')
  await champs.nth(1).fill('essai-l5-etape0 : demande de test').catch(() => {})
  log('champs sav', await champs.evaluateAll((es) => es.map((e) => e.tagName + ' ' + (e.placeholder || e.id || e.type))))
  const t = p.locator('main form input[type=text], main form input:not([type])').first(); await t.fill('essai-l5-etape0 : demande de test')
  await p.locator('main textarea').fill('essai-l5-etape0 : ceci est un essai de revue, sans suite.')
  const b = p.getByRole('button', { name: 'Envoyer la demande' }); const bb = await boite(b); await cap(p, 'tel-client-sav-1')
  const t0 = Date.now(); await b.click(); await calme(p, 1500)
  log('sav envoi', { bouton: bb, ms: Date.now() - t0, toasts: await p.locator('[data-sonner-toast]').allInnerTexts(), texte: await main(p) }); await cap(p, 'tel-client-sav-2')
  await p.goto(BASE + '/portail/client/equipe'); await calme(p, 900)
  await p.locator('main input[type=email], main form input').first().fill('essai-l5-etape0-collegue@example.invalid')
  const inv = p.getByRole('button', { name: 'Inviter', exact: true }); const bi = await boite(inv)
  await inv.click(); await calme(p, 2000)
  log('equipe', { bouton: bi, toasts: await p.locator('[data-sonner-toast]').allInnerTexts(), texte: await main(p) }); await cap(p, 'tel-client-equipe-1')
} catch (e) { j.etapes.erreur = String(e).slice(0, 500); console.log(String(e).slice(0, 500)); await cap(p, 'tel-client-sav-erreur') }
await n.context.storageState({ path: ETAT }); await n.browser.close()
ecrire('25-ar-sav-equipe.json', j); console.log(JSON.stringify(j.reseau))

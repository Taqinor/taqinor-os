import { chromium, journal, brancher, calme, cap, ecrire, texte, mesure, BASE, TEL, OPTS_TEL } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const browser = await chromium.launch()
const c = await browser.newContext({ viewport: TEL, locale: 'fr-FR', ...OPTS_TEL }); let p = await c.newPage(); brancher(p, j)
await p.goto(BASE + '/portail/invitation/accepter?token=jeton-essai'); await calme(p, 1200)
log('invitation', { url: p.url().replace(BASE, ''), texte: (await texte(p, 500)).replace(/\n+/g, ' | '), largeur: await p.evaluate(() => document.querySelector('main, #root > *')?.getBoundingClientRect().width) })
await cap(p, 'tel-anonyme-invitation-accepter-1'); await browser.close()
const n = await navigateurClient(j, true); p = n.page
for (const essai of [1, 2]) {
  await p.goto(BASE + '/portail/client/devis'); await calme(p, 800)
  const t0 = Date.now()
  try { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.getByText('Voir le devis (PDF)').click()]); log('pdf ' + essai, { ms: Date.now() - t0, fichier: d.suggestedFilename() }) } catch (e) { log('pdf ' + essai, String(e).slice(0, 200)) }
}
const t1 = Date.now(); await p.goto(BASE + '/portail/client'); try { await p.getByText('Factures impayées').waitFor() } catch {}
log('accueil', { ms: Date.now() - t1, mesure: await mesure(p).then((m) => ({ tailles: m.taillesTexte, cibles: m.cibles, sous44: m.ciblesSous44, hauteur: m.hauteurPage, navH: m.nav.map((x) => x.h) })) })
await n.context.storageState({ path: ETAT }); await n.browser.close()
ecrire('28-invitation-pdf.json', j); console.log(JSON.stringify(j.reseau.slice(0, 5)))

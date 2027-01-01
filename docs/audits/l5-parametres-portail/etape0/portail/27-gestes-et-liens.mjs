import { ouvrir, chromium, journal, brancher, calme, cap, ecrire, texte, BASE, BUREAU, TEL, OPTS_TEL } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const dial = (p) => p.locator('[role=dialog],[role=alertdialog]').allInnerTexts()
const toasts = (p) => p.locator('[data-sonner-toast]').allInnerTexts()
// client : révoquer NOTRE invitation d'essai
const n = await navigateurClient(j, false); let p = n.page
try {
  await p.goto(BASE + '/portail/client/equipe'); await calme(p, 900)
  const natif = []; p.on('dialog', async (d) => { natif.push(d.message()); await d.dismiss() })
  await p.getByRole('button', { name: 'Révoquer' }).first().click(); await calme(p, 1500)
  log('revoquer invitation', { natif, dial: await dial(p), toasts: await toasts(p), texte: (await texte(p, 900, 'main')).replace(/\n+/g, ' | ') })
  await cap(p, 'bureau-client-equipe-3')
} catch (e) { log('erreur revoquer', String(e).slice(0, 300)) }
await n.context.storageState({ path: ETAT }); await n.browser.close()
// équipe : prise en charge (sans valider) et bascule Actif sur NOTRE compte
const a = await ouvrir('rev_directeur', BUREAU); p = a.page; brancher(p, j); await calme(p)
await p.goto(BASE + '/portail/administration'); await calme(p, 1200)
try {
  await p.getByRole('tab', { name: /Demandes de ticket/ }).click(); await calme(p, 1000)
  await p.locator('tr', { hasText: 'essai-l5-etape0' }).getByRole('button', { name: 'Prendre en charge' }).click(); await calme(p, 900)
  log('prendre en charge', { dial: await dial(p), texte: (await p.locator('tr', { hasText: 'essai-l5-etape0' }).innerText()).replace(/\s+/g, ' ') }); await cap(p, 'bureau-directeur-prise-1'); await p.keyboard.press('Escape')
  await p.goto(BASE + '/portail/administration'); await calme(p, 1200)
  const r = p.locator('tr', { hasText: 'essai-l5-etape0' }).first(); const s = r.getByRole('switch')
  const natif = []; p.on('dialog', async (d) => { natif.push(d.message()); await d.dismiss() })
  await s.click(); await calme(p, 1200)
  log('revoquer compte', { natif, dial: await dial(p), toasts: await toasts(p), actif: await s.getAttribute('aria-checked') }); await cap(p, 'bureau-directeur-revoquer-1')
  if ((await s.getAttribute('aria-checked')) === 'false') { await s.click(); await calme(p, 1200) }
  log('reactive', { actif: await s.getAttribute('aria-checked') })
} catch (e) { log('erreur admin', String(e).slice(0, 300)) }
await a.browser.close()
// pages ouvertes par lien : sans session, sur l'instrument seulement
const browser = await chromium.launch()
const c = await browser.newContext({ viewport: TEL, locale: 'fr-FR', ...OPTS_TEL }); p = await c.newPage(); brancher(p, j)
await c.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
for (const chemin of ['/proposition/jeton-essai', '/suivi/jeton-essai', '/payer/jeton-essai', '/portail/invitation/jeton-essai', '/portail/client', '/mot-de-passe-oublie']) {
  const rep = await p.goto(BASE + chemin); await calme(p, 900)
  log('lien ' + chemin, { statut: rep?.status(), url: p.url().replace(BASE, ''), texte: (await texte(p, 300)).replace(/\n+/g, ' | ') })
  await cap(p, 'tel-anonyme-' + chemin.split('/').filter(Boolean).join('-') + '-1')
}
await browser.close()
ecrire('27-gestes-et-liens.json', j); console.log(JSON.stringify(j.reseau))

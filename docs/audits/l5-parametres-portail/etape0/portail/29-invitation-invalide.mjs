import { chromium, journal, brancher, calme, cap, ecrire, texte, BASE, TEL, OPTS_TEL } from './outils.mjs'
import { tirer } from './client.mjs'
const j = journal()
const browser = await chromium.launch()
const c = await browser.newContext({ viewport: TEL, locale: 'fr-FR', ...OPTS_TEL }); const p = await c.newPage(); brancher(p, j)
await p.goto(BASE + '/portail/invitation/accepter?token=jeton-essai'); await calme(p, 900)
const m = tirer(); const f = p.locator('input[type=password]'); await f.nth(0).fill(m); await f.nth(1).fill(m)
await p.getByRole('button', { name: 'Créer mon compte' }).click(); await calme(p, 1500)
j.etapes.apres = (await texte(p, 500)).replace(/\n+/g, ' | '); console.log(j.etapes.apres)
await cap(p, 'tel-anonyme-invitation-accepter-2'); ecrire('29-invitation-invalide.json', j); await browser.close()

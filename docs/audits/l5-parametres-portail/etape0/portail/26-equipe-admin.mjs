import { ouvrir, journal, brancher, calme, cap, ecrire, texte, BASE, BUREAU } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const main = async (p, s = 'main') => (await texte(p, 2500, s)).replace(/\n+/g, ' | ')
const n = await navigateurClient(j, false); let p = n.page
try {
  await p.goto(BASE + '/portail/client/equipe'); await calme(p, 900)
  await p.getByLabel('E-mail').fill('essai-l5-etape0-collegue@example.invalid')
  const t0 = Date.now(); await p.getByRole('button', { name: 'Inviter', exact: true }).click(); await calme(p, 2000)
  log('equipe', { ms: Date.now() - t0, dir: await p.evaluate(() => document.querySelector('[dir]')?.getAttribute('dir') || ''), toasts: await p.locator('[data-sonner-toast]').allInnerTexts(), texte: await main(p), boutons: await p.locator('main button').allInnerTexts() })
  await cap(p, 'bureau-client-equipe-2', true)
} catch (e) { log('erreur equipe', String(e).slice(0, 400)) }
await n.context.storageState({ path: ETAT }); await n.browser.close()
const a = await ouvrir('rev_directeur', BUREAU); p = a.page; brancher(p, j); await calme(p)
await p.goto(BASE + '/portail/administration'); await calme(p, 1200)
for (const nom of ['Comptes d’accès', 'Paiements de facture', 'Jalons de chantier', 'Demandes de ticket']) {
  try {
    await p.getByRole('tab', { name: new RegExp(nom.replace('’', '.')) }).click(); await calme(p, 1200)
    const lignes = await p.locator('tr').allInnerTexts()
    log(nom, lignes.filter((l) => /essai-l5|FAC-202701|CHT-202701|PF-1812/.test(l)).map((l) => l.replace(/\s+/g, ' ').slice(0, 220)))
    await cap(p, 'bureau-directeur-apres-' + nom.split(' ')[0].toLowerCase(), true)
  } catch (e) { log('erreur ' + nom, String(e).slice(0, 300)) }
}
await a.browser.close()
ecrire('26-equipe-admin.json', j); console.log(JSON.stringify(j.reseau))

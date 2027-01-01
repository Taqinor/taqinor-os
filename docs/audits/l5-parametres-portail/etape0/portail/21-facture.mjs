import { ouvrir, brancher, journal, calme, cap, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, context, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
await page.goto(BASE + '/ventes/devis'); await calme(page, 2000)
const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
log('ligne', await r.innerText().catch((e) => String(e).slice(0, 200)))
log('boutons', await r.locator('button').allInnerTexts().catch(() => []))
await cap(page, 'bureau-directeur-devis-10')
ecrire('21-facture.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()

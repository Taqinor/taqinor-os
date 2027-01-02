import { journal, calme, cap, ecrire, BASE, texte } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
import { writeFileSync } from 'node:fs'
const SC = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad'
const j = journal()
const { browser, context, page } = await navigateurClient(j, true)
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) || r.request().url().startsWith('blob:') ? r.continue() : r.abort()))
await page.goto(BASE + '/portail/client/devis'); await calme(page, 800)
const pages = []; context.on('page', (p) => pages.push(p))
let dl = null; page.on('download', (d) => { dl = d })
const rep = []; context.on('response', async (r) => { if ((r.headers()['content-type'] || '').includes('pdf')) { try { const b = await r.body(); rep.push({ u: r.url().replace(BASE, ''), n: b.length }); writeFileSync(SC + '/pp-devis.pdf', b) } catch (e) { rep.push({ u: r.url().replace(BASE, ''), e: String(e).slice(0, 80) }) } } })
const t0 = Date.now()
await page.getByText('Voir le devis (PDF)').click()
await page.waitForTimeout(8000)
if (dl) await dl.saveAs(SC + '/pp-devis.pdf')
j.etapes.pdf = { ms: Date.now() - t0, nouvellesPages: pages.map((p) => p.url().slice(0, 60)), telechargement: dl ? dl.suggestedFilename() : null, reponses: rep, urlApres: page.url().replace(BASE, ''), toasts: await page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText)) }
console.log(JSON.stringify(j.etapes.pdf)); await cap(page, 'tel-client-devis-pdf-1')
ecrire('19-devis-pdf.json', j); console.log(JSON.stringify(j.reseau)); await context.storageState({ path: ETAT }); await browser.close()

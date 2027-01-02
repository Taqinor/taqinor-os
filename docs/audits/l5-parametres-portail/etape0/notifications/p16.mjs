// Les trois liens restants, ouverts directement par leur adresse (même navigation qu'un clic)
import { session, shot, dump } from './lib.mjs'
const B = 'http://127.0.0.1:5261'
const out = []
const s = await session('rev_directeur')
const { page } = s
for (const [nom, lien] of [['chantiers-consult', '/chantiers/consultations'], ['crm-clients', '/crm/clients'], ['crm-client-q', '/crm?client=1']]) {
  await page.goto(B + lien); await page.waitForTimeout(4000)
  const v = await page.evaluate(() => ({ url: location.pathname + location.search, h: [...document.querySelectorAll('h1,h2')].map(e => e.innerText).slice(0, 4), main: (document.querySelector('main') || document.body).innerText.slice(0, 200).replace(/\n+/g, ' | ') }))
  await shot(page, `bur-dir-url-${nom}`); out.push({ nom, lien, ...v })
}
dump('p16', out); console.log(JSON.stringify(out, null, 1))
await s.close()

import { session, go, ECRAN } from './outils.mjs'
const s = await session('dir', 'bur'); const { page, log, shot, context } = s
const api = async (u) => { const j = await (await context.request.get(ECRAN + '/api/django/' + u)).json(); return j.results || j }
const confirmer = async () => { const d = page.getByRole('alertdialog'); if (await d.count()) { const t = (await d.innerText()).replace(/\n/g, ' '); await d.getByRole('button').filter({ hasNotText: /annuler/i }).last().click(); await page.waitForTimeout(900); return t } return 'sans confirmation' }
// 1. lien transverse (avant les documents)
await go(page, '/ged/tags', 2000)
await page.getByRole('tab', { name: /liens/i }).click(); await page.waitForTimeout(1200)
await shot('nettoyage-2-liens')
const sup = page.getByRole('button', { name: /supprimer|retirer|délier/i })
console.log('boutons lien', await sup.count())
if (await sup.count()) { await sup.first().click(); await page.waitForTimeout(800); console.log(await confirmer()) }
console.log('liens restants', (await api('ged/liens/')).length)
// 2. documents
await go(page, '/ged', 2000)
await page.getByRole('button', { name: 'essai-l5-etape0-com', exact: true }).click(); await page.waitForTimeout(2000)
for (let i = 0; i < 10; i++) {
  const b = page.getByRole('button', { name: /^Mettre essai-l5-etape0.*corbeille/i })
  if (!(await b.count())) break
  await b.first().click(); await page.waitForTimeout(700); const t = await confirmer(); if (i === 0) console.log(t)
  await page.waitForTimeout(600)
}
await shot('nettoyage-3-vide')
console.log('docs restants', (await api('ged/documents/')).length)
// 3. pièces du lead
await go(page, '/crm/leads?lead=2402', 3000)
await page.getByRole('tab', { name: /pièces/i }).first().click().catch(async () => page.getByRole('button', { name: /^pièces/i }).first().click()); await page.waitForTimeout(1500)
await shot('nettoyage-4-pieces')
console.log(await page.locator('[role=dialog] button:visible').evaluateAll((a) => a.map((b) => (b.getAttribute('aria-label') || b.title || '').trim()).filter((x) => /suppr|retir|corbeille/i.test(x))))
await s.done('55-nettoyage')

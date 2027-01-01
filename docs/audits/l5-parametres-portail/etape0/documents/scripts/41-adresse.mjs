import { session, go, texte, measure, ECRAN } from './outils.mjs'
const s = await session('com'); const { page, log, shot, context } = s
const docs = (await (await context.request.get(ECRAN + '/api/django/ged/documents/?page_size=100')).json())
const list = docs.results || docs; console.log(list.map((d) => [d.id, d.nom, d.created_by_nom].join(' ')))
const reqs = []; page.on('request', (q) => q.url().includes('/api/django/ged/') && reqs.push(q.url().replace(ECRAN, '')))
await go(page, '/ged?document=' + list.find((d) => d.nom === 'essai-l5-etape0-dir.pdf').id, 2000)
await shot('adresse-1-document')
console.log(page.url().replace(ECRAN,''), 'dialogue', await page.getByRole('dialog').count(), (await texte(page, 900, 'main')).replace(/\n/g,' / ').slice(-350))
console.log(reqs)
await s.done('41-adresse')
for (const role of ['com', 'tech']) {
  const t = await session(role, 'tel'); const p = t.page
  await go(p, '/ged')
  await p.getByText('essai-l5-etape0-com', { exact: true }).first().click(); await p.waitForTimeout(1500)
  for (const [nom, k] of [['essai-l5-etape0-image.png', 'png'], ['essai-l5-etape0-dir.pdf', 'pdf']]) {
    const row = p.locator('main tr', { hasText: nom }).first()
    const t0 = Date.now(); await row.getByRole('button', { name: /aperçu/i }).click(); await p.waitForTimeout(2500)
    await t.shot('apercu-' + k)
    const m = await measure(p); console.log(role, k, 'overflow', m.offscreen.map((x) => x.t), (await texte(p, 500, '[role=dialog]')).replace(/\n/g,' / '))
    await p.getByRole('dialog').getByRole('button', { name: /fermer|close/i }).first().click().catch(() => p.keyboard.press('Escape')); await p.waitForTimeout(700)
  }
  await t.done('41-apercu-tel-' + role)
}

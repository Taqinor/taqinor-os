import { carteRefusee, amorcer, creerCal, ouvrir, rect } from './_t1lib'
export async function ouvrirBatterie(page, request, prefixe, w = 1440, h = 900) {
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13, neededPanels: 13 })
  const cal = await creerCal(request, prefixe, (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: w, height: h })
  const posts = []
  page.on('request', (q) => { if (q.method() !== 'GET' && /entree|electrique/i.test(q.url())) posts.push({ m: q.method(), url: q.url().replace(/^.*\/api/, ''), body: q.postData() }) })
  const err = await ouvrir(page, cal.id, '?mode=expert'); await page.waitForTimeout(1500)
  await ouvrirOnglet(page, w)
  return { cal, posts, err }
}
export async function ouvrirOnglet(page, w) {
  const rail = page.getByTestId('cal-rail-etapes')
  await rail.getByText('Résultats', { exact: true }).click().catch(async () => { await page.getByRole('button', { name: /Résultats/ }).click() })
  await page.waitForTimeout(1500)
  if (w < 500) { const po = page.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }); if (await po.count() && (await po.getAttribute('aria-expanded')) !== 'true') { await po.click(); await page.waitForTimeout(800) } }
  await page.getByRole('tab', { name: 'Batterie', exact: true }).click(); await page.waitForTimeout(2500)
}
// hauteurs/largeurs des contrôles visibles du formulaire de déclaration
export const mesurer = (page, sel = '[data-testid=acal167-declaration]') => page.evaluate((sel) => {
  const f = document.querySelector(sel); if (!f) return null
  const fr = f.getBoundingClientRect()
  const out = []
  f.querySelectorAll('input, select, button, [role=checkbox], label').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width === 0) return; out.push({ tag: e.tagName, id: e.id || e.getAttribute('data-testid') || '', type: e.type || '', h: Math.round(r.height * 10) / 10, w: Math.round(r.width), right: Math.round(r.right), val: e.value ?? '', txt: (e.innerText || '').slice(0, 40) }) })
  return { form: { l: fr.left, r: fr.right }, out }
}, sel)

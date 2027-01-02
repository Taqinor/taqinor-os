import { session, go, texte, measure } from './outils.mjs'
const geo = (page) => page.evaluate(() => { const out = []; for (const e of [document.documentElement, ...document.querySelectorAll('*')]) { if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 200) { const s = getComputedStyle(e); out.push({ tag: e.tagName, cls: String(e.className).slice(0, 80), cw: e.clientWidth, sw: e.scrollWidth, sl: e.scrollLeft, ox: s.overflowX }) } } return { iw: innerWidth, vvw: visualViewport.width, out: out.slice(0, 12) } })
for (const role of ['tech','com']) {
  const s = await session(role, 'tel'); const { page, log, shot } = s
  await go(page, '/ged')
  await shot('tel-1-ged-avant'); log.m.g0 = await geo(page)
  await page.getByText('essai-l5-etape0-com', { exact: true }).first().tap(); await page.waitForTimeout(2000)
  await shot('tel-2-dossier-ouvert'); await shot('tel-3-dossier-pleine-page', true); log.m.g1 = await geo(page)
  log.m.m = await measure(page)
  console.log(role, JSON.stringify(log.m.g0), '\n', JSON.stringify(log.m.g1))
  await s.done('16-tel-dossier-' + role)
}

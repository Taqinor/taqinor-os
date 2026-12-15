import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
test('ACAL1737', async ({ page, context, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(context); await amorcer(page)
  const { id } = await creerCal(request, 'T4-1737', (ex) => { const d = rect({ W: 22, H: 30, n: 13 })(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const r = { id }
  r.err = await ouvrir(page, id); await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  const lire = () => page.evaluate(() => {
    const e = document.querySelector('#rp9-allee-reglage'); const m = document.querySelector('#rp9-forme-motif'); const b = document.querySelector('#rp9-allee-bandeau')
    const a = e?.querySelector('a')
    return { reglage: e?.innerText, reglageHtml: e?.innerHTML, lien: a && { href: a.getAttribute('href'), target: a.target, texte: a.innerText, hidden: !a.offsetParent }, motif: m?.hidden ? null : m?.innerText, bandeau: b?.hidden ? null : b?.innerText, visible: !!e?.offsetParent }
  })
  r.heureLegale = await page.evaluate(() => (document.body.innerText.match(/[^\n]*heure légale[^\n]*/gi) || []).slice(0, 4))
  r.avant = await lire()
  const el = page.locator('#rp9-allee-reglage')
  if (await el.count()) await el.scrollIntoViewIfNeeded()
  await cap(page, 'ACAL1737_1_phrase')
  r.avantApres = await lire()
  // tracé d'allée : bouton puis 2 clics sur la carte + double clic
  const tr = page.locator('#rp9-allee-tracer'); r.tracerCount = await tr.count()
  if (r.tracerCount) {
    await tr.scrollIntoViewIfNeeded(); await tr.click(); await page.waitForTimeout(800)
    const mp = page.locator('#rp9-map'); const bx = await mp.boundingBox()
    await page.mouse.click(bx.x + bx.width / 2 - 40, bx.y + bx.height / 2 + 20); await page.waitForTimeout(500)
    await page.mouse.dblclick(bx.x + bx.width / 2 + 40, bx.y + bx.height / 2 + 20); await page.waitForTimeout(1500)
    r.apresTrace = await lire(); r.apresTrace.motifLien = await page.evaluate(() => ({ motifA: document.querySelectorAll('#rp9-forme-motif a').length, toast: [...document.querySelectorAll('[role=status],[role=alert]')].filter(e => /Allée non tracée/.test(e.innerText)).map(e => ({ id: e.id || e.className.slice(0,40), liens: e.querySelectorAll('a').length })) })); await cap(page, 'ACAL1737_2_apres_trace_allee')
  }
  // clic sur le lien
  const lien = page.locator('#rp9-allee-reglage a, #rp9-forme-motif a, #rp9-allee-bandeau a').filter({ visible: true }).first()
  r.lienCount = await lien.count()
  if (r.lienCount) {
    const [nouv] = await Promise.all([context.waitForEvent('page', { timeout: 15000 }).catch(() => null), lien.click()])
    const p2 = nouv || page; await p2.waitForTimeout(3000)
    r.apresClic = { url: p2.url(), nouvelOnglet: !!nouv, hash: new URL(p2.url()).hash }
    if (nouv) await nouv.waitForLoadState('domcontentloaded')
    r.apresClic.sectionSite = await p2.evaluate(() => { const s = document.getElementById('site'); const b = s?.getBoundingClientRect(); return { present: !!s, titre: s?.innerText.slice(0, 120), top: b?.top, hauteurFenetre: innerHeight, h1: document.querySelector('h1,h2')?.innerText } })
    await p2.screenshot({ path: '/tmp/claude-0/s/266761517275/scratchpad/sortie/traces/captures/ACAL1737_3_apres_clic.png' })
  }
  ecrire('ACAL1737', r)
})

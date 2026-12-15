import { test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, OUT, rect } from './_e1lib'
let IDP = null
const LIRE = () => {
  const t = (re) => [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && re.test((e.innerText || '').trim()) && e.getBoundingClientRect().width > 0)
  const b = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }
  const q = (s) => document.querySelector(s)
  const bulle = q('.cal-toit-bulle'), soleil = q('[data-testid=cal-toit-soleil]'), tag = q('.cal-toit-pente-tag')
  const jne = t(/^Je ne la connais pas$/)
  const csTag = tag && getComputedStyle(tag)
  return { bulle: bulle && { texte: bulle.innerText.slice(0, 160), ...b(bulle) }, soleil: soleil && { texte: soleil.innerText.slice(0, 80), ...b(soleil) }, tag: tag && { texte: tag.innerText, fond: csTag.backgroundColor, color: csTag.color, ...b(tag) }, jne: b(jne), jneLignes: jne && Math.round(jne.getBoundingClientRect().height / parseFloat(getComputedStyle(jne).lineHeight)), boussole: b(q('.cal-toit-pente svg, [data-testid*=boussole]')), zoom: b(q('.maplibregl-ctrl-group')), panneauxPoses: document.querySelectorAll('[data-testid=cal-panneau-etape]').length, texteEtape: (q('[data-testid=cal-panneau-etape]') || document.body).innerText.slice(0, 500) }
}
for (const theme of ['clair', 'sombre']) {
  test('1445 ' + theme, async ({ page, context, request }) => {
    test.setTimeout(450_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    if (theme === 'sombre') { await page.emulateMedia({ colorScheme: 'dark' }); await context.addInitScript(() => { try { localStorage.setItem('taqinor-theme', 'dark') } catch {} }) }
    await carteRefusee(context); await amorcer(page)
    if (!IDP) IDP = (await creerCal(request, 'E1-1445p', rect({ W: 12.4, H: 8.6, n: 8 }))).id
    const R = { theme, IDP }
    for (const [cle, id] of [['1931like', 53], ['1943like', IDP]]) {
      await ouvrir(page, id, '?mode=guide'); await page.waitForTimeout(2500)
      await page.getByTestId('cal-rail-etapes').getByText('Toit', { exact: true }).click().catch(() => {}); await page.waitForTimeout(4500)
      R[cle] = await page.evaluate(LIRE)
      await cap(page, `ACAL1445-${theme}-${cle}`)
      if (cle === '1931like') {
        // déplacer un coin : la bulle doit disparaître
        await page.mouse.move(458, 650); await page.mouse.down(); await page.mouse.move(470, 660, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(1500)
        R.apresCoin = await page.evaluate(() => ({ bulle: !!document.querySelector('.cal-toit-bulle') }))
        await cap(page, `ACAL1445-${theme}-apres-coin`)
      }
    }
    writeFileSync(`${OUT}/ACAL1445-${theme}.json`, JSON.stringify(R, null, 2))
    if (theme === 'clair' || theme === 'sombre') {
      const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
      const f = theme === 'clair' ? 'Main' : 'ToitSombre'
      await p2.goto(`file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/${f}.dc.html`); await p2.waitForTimeout(1800)
      await p2.screenshot({ path: `${OUT}/captures/ACAL1445-maquette-${f}.png` })
    }
  })
}

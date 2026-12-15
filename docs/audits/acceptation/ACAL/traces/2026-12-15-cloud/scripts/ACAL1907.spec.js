import { test } from '@playwright/test'
import { carteRefusee, amorcer, creerCal, ouvrir, cap, ecrire, rect } from './_t1lib'
const box = (e) => e.evaluate((x) => { const r = x.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bg: getComputedStyle(x).backgroundColor } }).catch(() => null)
test('ACAL1907', async ({ page, request }) => {
  test.setTimeout(400_000)
  await carteRefusee(page.context()); await amorcer(page)
  const f = rect({ W: 22, H: 30, n: 13 })
  const { id } = await creerCal(request, 'T2-1907', (ex) => { const d = f(ex); delete d.poseSurfaces; return d })
  await page.setViewportSize({ width: 1440, height: 900 })
  const err = await ouvrir(page, id); await page.waitForTimeout(1500)
  const r = { id, err }
  const mesureGuide = async () => page.evaluate(() => {
    const q = (s) => document.querySelector(s); const b = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom } }
    const zoom = [...document.querySelectorAll('button')].filter(x => /zoom|Zoom|^\+$|^[−-]$/.test((x.getAttribute('aria-label') || '') + x.innerText.trim()))
    const rail = q('[data-testid=cal-rail-etapes]'); const bandeaux = [...document.querySelectorAll('[data-testid=cal-coque] *')].filter(e => /Calcul de la conception|Site non localisé/.test(e.innerText || '') && e.children.length < 4 && e.getBoundingClientRect().height > 20 && e.getBoundingClientRect().height < 80).slice(0, 2).map(b)
    return { zoom: zoom.map(z => ({ l: z.getAttribute('aria-label') || z.innerText, ...b(z) })), rail: b(rail), bandeaux, panneau: b(q('[data-testid=cal-panneau-etape]')), barre: b(q('[data-testid=cal-barre-projet]')) }
  })
  r.guideToit = await mesureGuide(); await cap(page, 'ACAL1907_1_guide_toit')
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2500)
  r.expertToit = await mesureGuide(); await cap(page, 'ACAL1907_2_expert_toit')
  const loc = page.getByRole('button', { name: 'Localiser' }).filter({ visible: true }).first()
  r.localiser = await box(loc)
  r.localiserBg = await loc.evaluate((x) => { const cs = getComputedStyle(x); return { bg: cs.backgroundColor, bgImage: cs.backgroundImage, border: cs.border } })
  // barre sombre : éléments sombres dépassant au-dessus du bandeau (y < 88), hors barre projet
  r.sombres = await page.evaluate(() => [...document.querySelectorAll('body *')].map(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.tagName + '.' + String(e.className).slice(0, 40), id: e.id, x: r.x, y: r.y, w: r.width, h: r.height, bg: cs.backgroundColor } }).filter(o => o.h > 3 && o.h < 30 && o.w > 100 && o.y < 100 && /rgb\((\d+), (\d+), (\d+)\)/.test(o.bg) && (([a, b, c]) => a + b + c < 200)(o.bg.match(/\d+/g).slice(0, 3).map(Number))).slice(0, 10))
  await page.getByTestId('cal-rail-etapes').getByText('Résultats', { exact: true }).click(); await page.waitForTimeout(2500)
  r.expertRes = await mesureGuide(); await cap(page, 'ACAL1907_3_expert_resultats')
  // opacité du panneau : qui est au-dessus à chaque point d'une grille dans le panneau plein ?
  r.opacite = await page.evaluate(() => {
    const p = document.querySelector('[data-testid=cal-panneau-etape]'); if (!p) return null
    const pr = p.getBoundingClientRect(); const bad = []
    for (let x = pr.x + 6; x < pr.right - 4; x += 60) for (let y = pr.y + 6; y < pr.bottom - 4; y += 40) {
      const e = document.elementFromPoint(x, y); if (e && !p.contains(e)) bad.push({ x: Math.round(x), y: Math.round(y), e: e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className).slice(0, 30) + ' ' + (e.innerText || '').slice(0, 30) })
    }
    const cs = getComputedStyle(p)
    return { panneau: { x: pr.x, y: pr.y, w: pr.width, h: pr.height, bg: cs.backgroundColor, opacity: cs.opacity }, deborde: bad.slice(0, 10), nbDehors: bad.length, searchVisible: (() => { const s = document.querySelector('#rp9-search'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })() }
  })
  ecrire('ACAL1907', r)
})

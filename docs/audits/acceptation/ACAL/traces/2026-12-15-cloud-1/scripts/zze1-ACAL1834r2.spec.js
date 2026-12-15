import { test } from '@playwright/test'
import { carteRefusee, amorcer, ouvrir, cap, ecrire } from './_e1lib'
test('1834r2', async ({ page, context }) => {
  test.setTimeout(300_000)
  await carteRefusee(context); await amorcer(page); await page.setViewportSize({ width: 1440, height: 900 })
  const R = {}
  await ouvrir(page, 31, '?onglet=documents'); await page.waitForTimeout(7000)
  const mes = (p) => p.evaluate(() => { const out = {}; const b = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }
    out.telecharger = [...document.querySelectorAll('button,a')].filter((e) => /^T[ée]l[ée]charger/.test(e.innerText.trim()) && e.getBoundingClientRect().width > 0).map((e) => [e.innerText.trim(), b(e)])
    out.note = [...document.querySelectorAll('*')].filter((e) => e.children.length < 4 && /ne se fait pas ici/.test(e.innerText || '') && e.getBoundingClientRect().width > 0).slice(-1).map(b)
    out.apercu = [...document.querySelectorAll('button')].filter((e) => /^Aper[çc]u/.test(e.innerText.trim())).map((e) => [e.innerText.trim(), b(e)])
    out.vh = innerHeight; return out })
  R.reel = await mes(page); await cap(page, 'ACAL1834r2-reel-1440x900')
  const p2 = await context.newPage(); await p2.setViewportSize({ width: 1440, height: 900 }); await p2.route(/^https?:/, (r) => r.abort())
  await p2.goto('file:///home/user/pile/docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html'); await p2.waitForTimeout(2000)
  R.maq = await mes(p2); await p2.screenshot({ path: '/home/user/taqinor-os/docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/captures/ACAL1834r2-maquette-1440x900.png' })
  ecrire('ACAL1834r2', R)
})
